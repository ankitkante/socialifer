// Adds another X account: `npm run x-auth`.
// X's developer console makes an access token only for the account that owns the app (account 1 in .env).
// Any other account signs in here with X's PIN-based OAuth 1.0a flow, and its token is saved as
// X_ACCESS_TOKEN_n / X_ACCESS_SECRET_n. It posts through the same app, so the same API credits pay for it.
import { exec } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { oauthHeader, accounts } from '../platforms/x.js';
import { request, hasEnv } from '../platforms/http.js';

const ENV_FILE = new URL('../.env', import.meta.url);
const REQUEST_TOKEN = 'https://api.x.com/oauth/request_token';
const AUTHORIZE = 'https://api.x.com/oauth/authorize';
const ACCESS_TOKEN = 'https://api.x.com/oauth/access_token';

if (!hasEnv('X_API_KEY', 'X_API_SECRET')) {
  console.error('Set X_API_KEY and X_API_SECRET in .env first. .env.example explains where to get them.');
  process.exit(1);
}

function openBrowser(url) {
  const command = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(command, () => {});
}

// X answers these two steps with form-encoded text, not JSON.
async function oauthStep(url, { token = '', secret = '', extra }) {
  const { data } = await request(url, { method: 'POST', headers: () => ({ Authorization: oauthHeader('POST', url, { token, secret, extra }) }) });
  return new URLSearchParams(String(data ?? ''));
}

// Puts the new lines after the last X_ACCESS_SECRET line, so X's settings stay together in .env.
async function saveAccount(n, token, secret) {
  let contents = '';
  try {
    contents = await readFile(ENV_FILE, 'utf8');
  } catch {}
  const lines = [`X_ACCESS_TOKEN_${n}=${token}`, `X_ACCESS_SECRET_${n}=${secret}`];
  const all = contents.split('\n');
  const last = all.findLastIndex((line) => /^X_ACCESS_SECRET(_\d+)?=/.test(line));
  if (last === -1) all.splice(all.length - (all.at(-1) === '' ? 1 : 0), 0, ...lines);
  else all.splice(last + 1, 0, ...lines);
  await writeFile(ENV_FILE, all.join('\n'));
}

try {
  // "oob" asks X to show a PIN instead of sending the browser back to a web address.
  const requested = await oauthStep(REQUEST_TOKEN, { extra: { oauth_callback: 'oob' } });
  const requestToken = requested.get('oauth_token');
  if (!requestToken) throw new Error('X did not return a sign-in token. Check X_API_KEY and X_API_SECRET.');

  const authUrl = `${AUTHORIZE}?oauth_token=${encodeURIComponent(requestToken)}`;
  console.log('Opening X in your browser. If it does not open, visit:\n');
  console.log(`${authUrl}\n`);
  console.log('Make sure X is signed in as the account you want to add (not the one already set up),');
  console.log('then click "Authorize app". X then shows a PIN.\n');
  openBrowser(authUrl);

  const input = createInterface({ input: process.stdin, output: process.stdout });
  const pin = (await input.question('Type the PIN here and press Enter: ')).trim();
  input.close();
  if (!/^\d+$/.test(pin)) throw new Error('That is not a PIN. Run the command again.');

  const granted = await oauthStep(ACCESS_TOKEN, { token: requestToken, secret: requested.get('oauth_token_secret') ?? '', extra: { oauth_verifier: pin } });
  const token = granted.get('oauth_token');
  const secret = granted.get('oauth_token_secret');
  const handle = granted.get('screen_name');
  if (!token || !secret) throw new Error('X did not return an access token. Run the command again.');

  const existing = accounts();
  const same = existing.find((a) => a.token === token);
  if (same) {
    console.log(`@${handle} is already set up as X account ${same.id}. Nothing was changed.`);
    console.log('To add a different account, sign out of X in your browser (or switch accounts) and run this again.');
  } else {
    const n = Math.max(1, ...existing.map((a) => Number(a.id))) + 1;
    await saveAccount(n, token, secret);
    console.log(`Added @${handle} as X account ${n} (X_ACCESS_TOKEN_${n} and X_ACCESS_SECRET_${n} in .env).`);
    console.log('Restart the server, then choose the account under Account in X\'s settings.');
  }
} catch (err) {
  console.error(`Adding the X account failed: ${err.message}`);
  process.exitCode = 1;
}
