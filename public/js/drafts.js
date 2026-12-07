// Drafts, as in the app: the post in Write is saved on the laptop as you type (drafts.js on the server), Save as
// draft says so and goes to Posts, and a draft opens back in Write. Posting or scheduling it deletes the draft.
// A reload starts an empty Write (as the app opens on Posts); the draft is in Posts.
import { $ } from './dom.js';
import { state, hooks, saveSelected } from './state.js';
import { fieldsOf, fieldUploading } from './fields.js';
import { restoreItem, uploadsBusy, renderMedia } from './uploads.js';

const DELAY_MS = 1500;
let timer = null;
let saving = null; // the save in progress (never rejects)
let savedSig = ''; // what was last saved, as JSON
let opening = false;
// Goes up when Write moves on to another post (posted, saved and closed, another draft opened), so a save still on
// its way doesn't attach the old post to the new one.
let generation = 0;

const json = (method, body = {}) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function call(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `The server returned an error (HTTP ${res.status}). Check the terminal.`), { status: res.status });
  return data;
}

const busy = () => uploadsBusy() || fieldUploading();
const isEmpty = () => !$('text').value.trim() && !state.items.length && !Object.values(state.overrides).some((t) => t?.trim());
// Only the post being written is a draft: not while it posts, nor the post kept after posting for a retry.
const writing = () => !state.posting && !opening && state.phase === 'ready' && state.step !== 'finish';

// The post as the laptop keeps it: its text and platforms, every file as an upload id, and the page's own state
// with files as indexes into that list.
function snapshot() {
  const files = [];
  const ref = (id) => { if (!files.includes(id)) files.push(id); return files.indexOf(id); };
  const items = state.items.filter((i) => i.status === 'done' && i.id).map((i) => ({
    file: ref(i.id),
    subs: Object.values(i.subs ?? {}).filter((s) => s.status === 'done' && s.id)
      .map((s) => ({ lang: s.lang, file: ref(s.id), name: s.name, source: s.source, lines: s.lines ?? null, edited: s.edited ?? 0 })),
  }));
  const settings = {};
  for (const [id, values] of Object.entries(state.settings)) {
    settings[id] = {};
    for (const f of fieldsOf(id)) {
      const v = values[f.key];
      settings[id][f.key] = f.type === 'image' ? (v?.id ? { file: ref(v.id), width: v.width ?? null, height: v.height ?? null } : '') : v;
    }
  }
  return {
    text: $('text').value, platforms: [...state.selected], files,
    page: { items, settings, overrides: state.overrides, tracksOff: [...state.tracksOff], when: state.when },
  };
}

// After every change on the page (main.js update()): saves soon if the post differs from what was saved.
export function watchDraft() {
  if (!writing() || JSON.stringify(snapshot()) === savedSig) return;
  clearTimeout(timer);
  timer = setTimeout(saveDraft, DELAY_MS);
}

export async function saveDraft() {
  clearTimeout(timer);
  while (saving) await saving;
  if (!writing()) return;
  // Files still uploading have no upload id yet: wait for them.
  if (busy()) { timer = setTimeout(saveDraft, DELAY_MS); return; }
  const body = snapshot();
  const sig = JSON.stringify(body);
  if (sig === savedSig || (!state.draftId && isEmpty())) return;
  const gen = generation;
  const id = state.draftId;
  saving = (async () => {
    try {
      const data = await call(id ? `/api/drafts/${id}` : '/api/drafts', json(id ? 'PUT' : 'POST', body));
      if (gen !== generation) {
        // Write moved on meanwhile: a draft made just now belongs to nothing.
        if (!id) fetch(`/api/drafts/${data.id}`, { method: 'DELETE' }).catch(() => {});
        return;
      }
      state.draftId = data.id;
      savedSig = sig;
    } catch (err) {
      if (gen !== generation) return;
      // Deleted from another tab: the next save makes a new draft.
      if (err.status === 404) { state.draftId = null; return; }
      hooks.setStatus(`Couldn't save the draft: ${err.message}`, true);
    } finally {
      saving = null;
    }
  })();
  await saving;
}

// Write starts another post (panel.js startNextPost): the draft stays as it was saved.
export function leaveDraft() {
  generation++;
  clearTimeout(timer);
  state.draftId = null;
  savedSig = '';
}

// The post went out or was scheduled: its draft goes.
export function draftPosted() {
  const id = state.draftId;
  leaveDraft();
  if (id) fetch(`/api/drafts/${id}`, { method: 'DELETE' }).catch(() => {});
}

async function fileOf(upload) {
  const res = await fetch(`/media/${upload.id}`);
  if (!res.ok) throw new Error("A file of the draft couldn't be read. Check the terminal.");
  return new File([await res.blob()], upload.name, { type: upload.type });
}

// Opens a draft in Write, after saving the post there.
export async function openDraft(id) {
  if (id === state.draftId) return hooks.setView('write');
  if (state.posting) return hooks.postsNote('Wait until the post going out now is done, then open the draft.');
  if (busy()) return hooks.postsNote('Wait for the files in Write to finish uploading, then open the draft.');
  await saveDraft();
  opening = true;
  hooks.postsNote('Opening the draft…');
  try {
    const { draft, text, page, uploads } = await call(`/api/drafts/${id}/open`, json('POST'));
    hooks.startNextPost();
    $('text').value = text;
    $('text').dispatchEvent(new Event('autosize'));
    state.selected = new Set(draft.platforms.filter((p) => state.platforms.some((x) => x.id === p && x.configured)));
    saveSelected();
    state.overrides = page.overrides && typeof page.overrides === 'object' ? { ...page.overrides } : {};
    for (const lang of page.tracksOff ?? []) state.tracksOff.add(lang);
    if (page.when) state.when = { ...state.when, ...page.when };
    for (const [platform, values] of Object.entries(page.settings ?? {})) {
      if (!state.settings[platform]) continue;
      for (const f of fieldsOf(platform)) {
        if (!(f.key in values)) continue;
        const v = values[f.key];
        if (f.type !== 'image') { state.settings[platform][f.key] = v; continue; }
        const upload = Number.isInteger(v?.file) ? uploads[v.file] : null;
        if (!upload) { state.settings[platform][f.key] = ''; continue; }
        const file = await fileOf(upload);
        state.settings[platform][f.key] = {
          uploading: false, id: upload.id, name: upload.name, type: upload.type, size: upload.size,
          preview: URL.createObjectURL(file), width: v.width, height: v.height,
        };
      }
    }
    for (const item of page.items ?? []) {
      const upload = uploads[item.file];
      if (!upload) continue;
      const subs = {};
      for (const s of item.subs ?? []) {
        if (uploads[s.file]) subs[s.lang] = { lang: s.lang, name: s.name, source: s.source, status: 'done', id: uploads[s.file].id, lines: s.lines, edited: s.edited };
      }
      restoreItem(await fileOf(upload), upload.id, subs);
    }
    state.draftId = draft.id;
    savedSig = JSON.stringify(snapshot());
    hooks.postsNote('');
    hooks.setView('write');
  } catch (err) {
    hooks.postsNote(err.message);
  } finally {
    opening = false;
    state.sectionsKey = '';
    renderMedia();
    hooks.update();
  }
}

// Write's buttons under Post: Save as draft (the post is saved already; this says so and goes to Posts) and,
// for a draft, Delete draft.
export function renderDraftActions() {
  $('draft-actions').hidden = state.step !== 'write' || state.phase !== 'ready';
  $('save-draft').disabled = state.posting || isEmpty();
  $('delete-draft').hidden = !state.draftId;
}

$('save-draft').addEventListener('click', async () => {
  if (busy()) return hooks.setStatus('Wait for the files to finish uploading, then save the draft.', true);
  await saveDraft();
  if (JSON.stringify(snapshot()) !== savedSig) return; // the error is in the status line
  hooks.startNextPost();
  hooks.setView('posts');
  hooks.postsNote('Saved as a draft.');
});

$('delete-draft').addEventListener('click', async () => {
  if (!window.confirm("Delete this draft? It can't be undone.")) return;
  const id = state.draftId;
  try {
    await call(`/api/drafts/${id}`, { method: 'DELETE' });
  } catch (err) {
    if (err.status !== 404) return hooks.setStatus(err.message, true);
  }
  hooks.startNextPost();
  hooks.setView('posts');
  hooks.postsNote('Deleted the draft.');
});

// Closing or reloading the page: the last few keystrokes are saved too.
window.addEventListener('pagehide', () => {
  if (!writing() || busy() || JSON.stringify(snapshot()) === savedSig || (!state.draftId && isEmpty())) return;
  const id = state.draftId;
  fetch(id ? `/api/drafts/${id}` : '/api/drafts', { ...json(id ? 'PUT' : 'POST', snapshot()), keepalive: true }).catch(() => {});
});
