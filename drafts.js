// The web page's drafts: posts being written, saved as you type, as the app saves its own. They stay on the laptop
// (the app's stay on the phone) and are never posted from here: opening one puts it back in Write.
// Each lives in DRAFTS_DIR/<id>/ (draft.json, and its files named by index), by default Socialifer/drafts in the
// home folder, next to the posts. Files are copied out of uploads/, so the 24-hour cleanup can't touch them.
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import { platforms } from './platforms/index.js';
import { postKind } from './public/rules.js';
import { EXTENSIONS, httpError, getMedia, importFile } from './media.js';
import { log } from './log.js';

const ID_RE = /^[a-f0-9]{32}$/;
const MAX_FILES = 40; // a post's photos and videos, plus thumbnails, covers and subtitles
const MAX_TEXT = 100_000;
const MAX_PAGE = 200_000; // the page's own state (settings, subtitles' details), as JSON
const KNOWN = new Set(platforms.map((p) => p.id));

export function draftsDir() {
  return process.env.DRAFTS_DIR?.trim() || join(homedir(), 'Socialifer', 'drafts');
}
export const draftsUrl = () => pathToFileURL(join(draftsDir(), '/'));

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

// body: { text, platforms, files: [upload id], page } where page is the page's own state, with files as indexes.
function check(body) {
  const bad = () => httpError(400, 'Invalid request');
  if (!isPlainObject(body)) throw bad();
  const { text = '', platforms: ids = [], files = [], page = {} } = body;
  if (typeof text !== 'string' || text.length > MAX_TEXT) throw bad();
  if (!Array.isArray(ids) || ids.some((id) => !KNOWN.has(id)) || new Set(ids).size !== ids.length) throw bad();
  if (!Array.isArray(files) || files.length > MAX_FILES || files.some((id) => !ID_RE.test(id)) || new Set(files).size !== files.length) throw bad();
  if (!isPlainObject(page) || JSON.stringify(page).length > MAX_PAGE) throw bad();
  return { text, platforms: ids, files, page };
}

export function createDrafts({ dir, now = () => Date.now() }) {
  const drafts = new Map();
  const folder = (id) => new URL(`${id}/`, dir);
  const fileUrl = (id, file, n) => new URL(`${n}.${EXTENSIONS[file.type]}`, folder(id));

  // Saves of one draft take turns: the page saves as you type, and two saves at once would move the same files.
  const turns = new Map();
  function inTurn(id, work) {
    const next = (turns.get(id) ?? Promise.resolve()).catch(() => {}).then(work);
    turns.set(id, next);
    const done = () => { if (turns.get(id) === next) turns.delete(id); };
    next.then(done, done);
    return next;
  }

  async function write(draft) {
    const tmp = new URL('draft.json.tmp', folder(draft.id));
    await writeFile(tmp, JSON.stringify(draft, null, 2));
    await rename(tmp, new URL('draft.json', folder(draft.id)));
  }

  // What Posts shows: as a post, with state 'draft'. Each platform's own text comes from the page's edited boxes.
  function summary(d) {
    const media = (d.page.items ?? []).map((i) => d.files[i?.file]).filter(Boolean);
    const overrides = isPlainObject(d.page.overrides) ? d.page.overrides : {};
    return {
      id: d.id, source: 'web', state: 'draft', text: d.text.trim(), platforms: d.platforms,
      options: Object.fromEntries(Object.entries(overrides).filter(([, t]) => typeof t === 'string').map(([id, t]) => [id, { text: t }])),
      files: media.map(({ name, type, size }) => ({ name, type, size })), media: media.map((_, n) => n),
      kind: postKind(media), createdAt: d.createdAt, editedAt: d.editedAt,
    };
  }

  function find(id) {
    const draft = ID_RE.test(id) ? drafts.get(id) : null;
    if (!draft) throw httpError(404, "This draft isn't on the laptop any more. It may have been posted or deleted.");
    return draft;
  }

  async function load() {
    await mkdir(dir, { recursive: true });
    for (const name of await readdir(dir)) {
      if (!ID_RE.test(name)) continue;
      try {
        drafts.set(name, JSON.parse(await readFile(new URL('draft.json', folder(name)), 'utf8')));
      } catch (err) {
        log.warn(`Couldn't read draft ${name} (${err.message}); left it alone.`);
      }
    }
  }

  // A new draft (id null) or a newer version of one. A file the draft already has (same upload id) is moved, not
  // copied again, so saving as you type doesn't copy a video each time; new files are copied from uploads/.
  function save(id, body) {
    const checked = check(body);
    const existing = id === null ? null : find(id);
    const draftId = existing?.id ?? crypto.randomBytes(16).toString('hex');
    return inTurn(draftId, async () => {
      const old = existing ?? { id: draftId, files: [], sources: [], createdAt: now() };
      await mkdir(folder(draftId), { recursive: true });
      const files = [];
      const moved = []; // [from, to] for putting files back if a copy fails
      const temp = (file, n) => new URL(`new-${n}.${EXTENSIONS[file.type]}`, folder(draftId));
      try {
        for (const [n, uploadId] of checked.files.entries()) {
          const k = old.sources.indexOf(uploadId);
          if (k >= 0) {
            const file = old.files[k];
            await rename(fileUrl(draftId, file, k), temp(file, n));
            moved.push([fileUrl(draftId, file, k), temp(file, n)]);
            files.push(file);
            continue;
          }
          const meta = await getMedia(uploadId);
          if (!meta || !EXTENSIONS[meta.type]) throw httpError(400, 'An attached file has expired. Remove it and add it again.');
          const file = { name: meta.name, type: meta.type, size: meta.size };
          await copyFile(meta.path, temp(file, n));
          files.push(file);
        }
      } catch (err) {
        for (const [from, to] of moved) await rename(to, from).catch(() => {});
        for (const [n, file] of files.entries()) if (!moved.some(([, to]) => to.href === temp(file, n).href)) await rm(temp(file, n), { force: true });
        if (!existing) await rm(folder(draftId), { recursive: true, force: true });
        throw err;
      }
      // Files no longer in the draft go; the new ones take their numbers.
      for (const [k, file] of old.files.entries()) await rm(fileUrl(draftId, file, k), { force: true });
      for (const [n, file] of files.entries()) await rename(temp(file, n), fileUrl(draftId, file, n));
      const draft = { ...old, ...checked, files, sources: [...checked.files], editedAt: now() };
      await write(draft);
      drafts.set(draftId, draft);
      if (!existing) log.info(`Web draft ${draftId.slice(0, 8)}: saved`);
      return summary(draft);
    });
  }

  // Back into Write: each file is copied to uploads/ again (the page attaches them as if just added), and the draft
  // remembers those uploads, so the next save moves nothing.
  function open(id) {
    const existing = find(id);
    return inTurn(existing.id, async () => {
      const draft = find(id);
      const uploads = [];
      for (const [n, file] of draft.files.entries()) {
        const meta = await importFile(fileURLToPath(fileUrl(draft.id, file, n)), file.type, file.name);
        uploads.push({ id: meta.id, name: meta.name, type: meta.type, size: meta.size });
      }
      draft.sources = uploads.map((u) => u.id);
      await write(draft);
      log.info(`Web draft ${draft.id.slice(0, 8)}: opened`);
      return { draft: summary(draft), text: draft.text, page: draft.page, uploads };
    });
  }

  function remove(id) {
    const existing = find(id);
    return inTurn(existing.id, async () => {
      drafts.delete(existing.id);
      await rm(folder(existing.id), { recursive: true, force: true });
      log.info(`Web draft ${existing.id.slice(0, 8)}: deleted`);
    });
  }

  const list = () => [...drafts.values()].map(summary);

  return { load, save, open, remove, list };
}
