import crypto from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { request, poll, env, hasEnv, UPLOAD_TIMEOUT, ApiError } from './http.js';
import { isVideo, splitThread } from '../public/rules.js';
import { log, step } from '../log.js';

const ENV = ['X_API_KEY', 'X_API_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_SECRET'];
const TWEETS = 'https://api.x.com/2/tweets';
const UPLOAD = 'https://api.x.com/2/media/upload';
const METADATA = 'https://api.x.com/2/media/metadata';
const CHUNK_BYTES = 4 * 1024 * 1024;

// RFC 3986 percent-encoding, as OAuth 1.0a requires.
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// Several X accounts can post through the one X app (one API key, one credit balance): account 1 uses
// X_ACCESS_TOKEN/X_ACCESS_SECRET, and account n uses X_ACCESS_TOKEN_n/X_ACCESS_SECRET_n (npm run x-auth adds them).
export function accounts() {
  const ids = Object.keys(process.env).map((k) => k.match(/^X_ACCESS_TOKEN_(\d+)$/)?.[1]).filter(Boolean);
  return ['1', ...ids.filter((n) => n !== '1').sort((a, b) => a - b)]
    .map((id) => {
      const suffix = id === '1' ? '' : `_${id}`;
      return { id, token: env(`X_ACCESS_TOKEN${suffix}`), secret: env(`X_ACCESS_SECRET${suffix}`) };
    })
    .filter((a) => a.token && a.secret);
}

function accountFor(id = '1') {
  const account = accounts().find((a) => a.id === String(id));
  if (!account) throw new ApiError(`X account ${id} isn't set up in .env any more. Pick another account under X's settings`);
  return account;
}

// Each account's @handle and profile picture, looked up once and kept in accounts/x.json. A user lookup is a
// paid read (about $0.01), so it's made only for a token not seen before. Keyed by a hash, never the token itself.
const PROFILES_DIR = new URL('../accounts/', import.meta.url);
const PROFILES_FILE = new URL('x.json', PROFILES_DIR);
const ME = 'https://api.x.com/2/users/me?user.fields=profile_image_url';
const tokenKey = (token) => crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
let profiles = {};

async function lookUpProfile(account) {
  const { data } = await request(ME, { headers: () => ({ Authorization: oauthHeader('GET', ME, account) }), retries: 2 });
  const user = data?.data ?? {};
  let picture = null;
  // "_normal" is 48 px; "_bigger" (73 px) stays sharp on high-density screens. Saved as a data URL, so the
  // page and the phone show it without reaching X themselves.
  const imageUrl = user.profile_image_url?.replace('_normal.', '_bigger.');
  if (imageUrl?.startsWith('https://')) {
    try {
      const res = await fetch(imageUrl, { signal: AbortSignal.timeout(30_000) });
      const type = res.headers.get('content-type') ?? '';
      if (res.ok && type.startsWith('image/')) picture = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
    } catch {}
  }
  return { handle: user.username ?? null, picture };
}

// Called at startup. Accounts that fail are tried again on the next start; the dropdown shows "Account n" meanwhile.
async function loadProfiles() {
  try {
    profiles = JSON.parse(await readFile(PROFILES_FILE, 'utf8'));
  } catch {}
  if (!hasEnv('X_API_KEY', 'X_API_SECRET')) return;
  const missing = accounts().filter((a) => !profiles[tokenKey(a.token)]?.handle);
  if (accounts().length < 2 || !missing.length) return;
  for (const account of missing) {
    try {
      profiles[tokenKey(account.token)] = await lookUpProfile(account);
      log.info(`X account ${account.id} is @${profiles[tokenKey(account.token)].handle}`);
    } catch (err) {
      log.warn(`Couldn't look up X account ${account.id}'s name and picture: ${err.message}`);
    }
  }
  await mkdir(PROFILES_DIR, { recursive: true });
  await writeFile(PROFILES_FILE, JSON.stringify(profiles, null, 2));
}

// token and secret: the access token pair of the account posting (account 1 when left out). token '' leaves
// oauth_token out, and extra adds oauth_* parameters, for the sign-in steps in scripts/x-auth.js.
export function oauthHeader(method, url, { token = env('X_ACCESS_TOKEN'), secret = env('X_ACCESS_SECRET'), extra = {} } = {}) {
  const { origin, pathname, searchParams } = new URL(url);
  const oauth = {
    oauth_consumer_key: env('X_API_KEY'),
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    ...(token && { oauth_token: token }),
    oauth_version: '1.0',
    ...extra,
  };
  // Query parameters are signed; JSON and multipart bodies are not.
  const paramString = [...Object.entries(oauth), ...searchParams]
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .sort()
    .join('&');
  const baseString = [method, enc(origin + pathname), enc(paramString)].join('&');
  const signingKey = `${enc(env('X_API_SECRET'))}&${enc(secret)}`;
  oauth.oauth_signature = crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');
  return 'OAuth ' + Object.entries(oauth).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(', ');
}

async function api(account, method, url, { json, form, timeout, retries = 0 } = {}) {
  const contentType = json ? { 'Content-Type': 'application/json' } : {};
  try {
    const { data } = await request(url, {
      method,
      // Signed afresh on every attempt: X rejects a reused OAuth nonce.
      headers: () => ({ Authorization: oauthHeader(method, url, account), ...contentType }),
      body: json ? JSON.stringify(json) : form,
      timeout,
      retries,
    });
    return data;
  } catch (err) {
    // Pay-per-use accounts get 402 Payment Required once their credits are used up.
    if (err.details?.status === 402 || /credit/i.test(err.message)) {
      throw new ApiError(`${err.message}. Your X API credits may have run out; check console.x.com`, err.details);
    }
    throw err;
  }
}

async function upload(account, m) {
  const category = m.type === 'image/gif' ? 'tweet_gif' : isVideo(m) ? 'tweet_video' : 'tweet_image';
  step(`Starting the upload of ${m.name}`);
  const { data: init } = await api(account, 'POST', `${UPLOAD}/initialize`, {
    json: { media_type: m.type, total_bytes: m.size, media_category: category },
  });
  const id = init.id;

  // Large videos go up in many 4 MB parts. Re-sending a part is safe, so a dropped connection
  // is retried instead of failing the whole upload.
  const blob = await m.blob();
  const parts = Math.ceil(m.size / CHUNK_BYTES);
  for (let index = 0, offset = 0; offset < m.size; index++, offset += CHUNK_BYTES) {
    step(`Uploading ${m.name} (part ${index + 1} of ${parts})`, { quiet: index % 10 !== 0 && index !== parts - 1, progress: index / parts });
    const form = new FormData();
    form.append('segment_index', String(index));
    form.append('media', blob.slice(offset, offset + CHUNK_BYTES), m.name);
    await api(account, 'POST', `${UPLOAD}/${id}/append`, { form, timeout: UPLOAD_TIMEOUT, retries: 3 });
  }

  step(`Waiting for X to process ${m.name}`);
  // The connection can drop the instant finalize is sent (an idle pooled socket X has closed),
  // so it's retried like the parts; a repeat after a real finalize just fails as before.
  let info = (await api(account, 'POST', `${UPLOAD}/${id}/finalize`, { retries: 2 })).data?.processing_info;
  await poll(async () => {
    if (!info || info.state === 'succeeded') return true;
    if (info.state === 'failed') throw new ApiError(`X could not process ${m.name}: ${info.error?.message || 'unknown error'}`);
    info = (await api(account, 'GET', `${UPLOAD}?command=STATUS&media_id=${id}`, { retries: 2 })).data?.processing_info;
  }, { what: `X to process ${m.name}` });
  return id;
}

const LIMIT = Number(process.env.X_CHAR_LIMIT) || 280;

// Alt text is set on the uploaded media before it's attached to a post.
async function setAltText(account, mediaId, text) {
  await api(account, 'POST', METADATA, {
    json: { id: mediaId, metadata: { alt_text: { text } } },
  });
}

export default {
  id: 'x',
  name: 'X',
  // X Premium accounts can post up to 25,000 characters.
  limit: LIMIT,
  // Long text can be split into a numbered thread (see splitThread in public/rules.js).
  threads: true,
  // X's upload docs give a 20-minute video cap by default (125 minutes for Premium).
  media: {
    maxImages: 4, maxVideos: 1, maxItems: 4, mix: false, imageMB: 5, videoMB: 512,
    videoMaxSeconds: (Number(process.env.X_VIDEO_MAX_MINUTES) || 20) * 60,
    videoMaxSecondsHint: 'X Premium allows longer videos; set X_VIDEO_MAX_MINUTES in .env',
  },
  envVars: ENV,
  isConfigured: () => hasEnv(...ENV),
  // Each account's @handle and picture, cached (see loadProfiles); only shown when there's more than one.
  accounts: () => accounts().map(({ id, token }) => {
    const { handle = null, picture = null } = profiles[tokenKey(token)] ?? {};
    return { id, label: handle ? `@${handle}` : `Account ${id}`, picture };
  }),
  loadProfiles,
  // options: { account, thread, altText, madeWithAi }
  async post(text, media, options = {}) {
    const o = options;
    // With one account set up, a remembered choice of another (since removed from .env) doesn't matter.
    const account = accounts().length > 1 ? accountFor(o.account) : accountFor('1');
    const warnings = [];
    const mediaIds = [];
    for (const m of media) {
      const id = await upload(account, m);
      mediaIds.push(id);
      if (o.altText?.trim() && !isVideo(m)) {
        try {
          await setAltText(account, id, o.altText.trim());
        } catch (err) {
          warnings.push(`Alt text wasn't added to ${m.name} (${err.message}).`);
        }
      }
    }

    const parts = o.thread ? splitThread('x', text, LIMIT) : [text];

    // Media and labels go on the first post; the rest of a thread are replies to it.
    step(parts.length > 1 ? `Publishing the thread (1 of ${parts.length})` : 'Publishing the post');
    const { data: first } = await api(account, 'POST', TWEETS, {
      json: {
        ...(parts[0] && { text: parts[0] }),
        ...(mediaIds.length && { media: { media_ids: mediaIds } }),
        ...(o.madeWithAi && { made_with_ai: true }),
      },
    });

    let previous = first.id;
    for (const [i, part] of parts.slice(1).entries()) {
      step(`Publishing the thread (${i + 2} of ${parts.length})`);
      try {
        const { data } = await api(account, 'POST', TWEETS, {
          json: { text: part, reply: { in_reply_to_tweet_id: previous } },
        });
        previous = data.id;
      } catch (err) {
        warnings.push(`Only ${i + 1} of ${parts.length} posts in the thread were published (${err.message}).`);
        break;
      }
    }
    return { url: `https://x.com/i/web/status/${first.id}`, warnings };
  },
};
