// Calendar and Posts: every post the laptop keeps (from this page and the phone), waiting, finished or cancelled,
// and the changes a waiting one allows: Post now, Move, Edit (text and settings) and Cancel. Any post can be
// deleted for good. Anything already on a platform is changed there; YouTube's link opens YouTube Studio.
import { $, el, logo, truncate } from './dom.js';
import { formatTime, formatDay, problemsFor, platformLabel, accountOf, sideBySide, SCHEDULE } from '/rules.js';
import { FIELDS, fieldsOf } from '/fields.js';
import { state, hooks } from './state.js';
import { accountPicker, dropdown } from './fields.js';
import { schedule, loadSchedule, timeOf, whenLabel, picker, dayValue, timeValue, fromInputs } from './when.js';
import { finishCards, finishLabel } from '/finish.js';
import { openFinish } from './byhand.js';

const DAY_MS = 24 * 60 * 60 * 1000;
let weekStart = mondayOf(Date.now());
let openId = null; // the post shown in the side panel
let note = ''; // what the last change said (YouTube keeps its own time…)
let filter = 'all'; // Posts: all, waiting, finished or cancelled
let source = 'all'; // Posts: all, web (this page) or phone (the app)
let postsMessage = ''; // what the last draft action said (Saved as a draft.)

function mondayOf(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };

// ---- What a post is ----

const youtubeAhead = (p) => p.youtube === 'done' && p.state === 'waiting';

function statusOf(p) {
  if (p.state === 'draft') return { className: 'draft', text: 'Draft' };
  if (p.state === 'cancelled') return { className: 'cancelled', text: 'Cancelled' };
  if (p.state === 'waiting') return { className: 'waiting', text: p.at <= Date.now() ? 'Going out now' : 'Waiting' };
  if (p.state === 'posting') return { className: 'posting', text: 'Posting' };
  if (p.state === 'unknown') return { className: 'fail', text: 'Unknown' };
  const results = p.results ?? [];
  const failed = results.filter((r) => !r.ok).length;
  if (p.platforms.length === 1 && p.platforms[0] === 'youtube' && p.at > Date.now() && results[0]?.ok) {
    return { className: 'waiting', text: 'Scheduled on YouTube' };
  }
  if (!failed) return { className: 'ok', text: 'Posted' };
  return { className: 'fail', text: failed === results.length ? 'Failed' : `${failed} failed` };
}

// With a post's options, X's name says which account: "X (@handle)".
const nameOf = (id, options) => {
  const platform = state.platforms.find((p) => p.id === id);
  return platform ? platformLabel(platform, options?.[id]) : id;
};
const snippet = (p, n) => {
  const text = p.text || Object.values(p.options ?? {}).find((o) => o.text)?.text || p.files.map((f) => f.name).join(', ') || 'No text';
  const t = truncate(text.replace(/\s+/g, ' '), n);
  return t.cut ? `${t.text}…` : t.text;
};
const kindLabel = { text: 'Text', image: 'Image', video: 'Video' };

// A post being posted opens its progress (step 2, Review); any other opens in the side panel. One that's due but
// still waiting its turn opens in the panel too, so it can still be cancelled.
function open(p) {
  if (p.state === 'posting') return openFinish(p.id, { watch: true });
  openId = p.id; note = ''; render();
}

// Each platform's logo; with several X accounts, the account's picture beside X's, so posts can be told apart.
function logos(p) {
  return el('span', { className: 'logos' }, ...p.platforms.map((id) => {
    const account = accountOf(state.platforms.find((x) => x.id === id), p.options?.[id]);
    if (!account?.picture) return logo(id);
    return el('span', { className: 'logo-account', title: account.label }, logo(id), el('img', { className: 'mini-avatar', src: account.picture, alt: account.label }));
  }));
}

// A YouTube watch or Shorts link → its page in YouTube Studio, where an uploaded video is changed.
function studioLink(url) {
  const id = /(?:v=|youtu\.be\/|shorts\/)([\w-]{6,})/.exec(url ?? '')?.[1];
  return id ? `https://studio.youtube.com/video/${id}/edit` : 'https://studio.youtube.com/';
}

// ---- Changing a waiting post ----

async function change(p, action, body = {}) {
  const res = await fetch(action === 'edit' ? `/api/schedule/${p.id}` : `/api/schedule/${p.id}/${action}`, {
    method: action === 'edit' ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `The server returned an error (HTTP ${res.status}). Check the terminal.`);
  note = data.note ?? '';
  if ((action === 'cancel' || action === 'delete') && !data.post) openId = null;
  await loadSchedule();
  return data;
}

function act(p, action, label, { confirm: ask, primary = false } = {}) {
  const kind = primary ? 'primary' : action === 'cancel' || action === 'delete' ? 'secondary danger' : 'secondary';
  const button = el('button', { type: 'button', className: `${kind} wide-action`, textContent: label });
  button.addEventListener('click', async () => {
    if (action === 'move') return openMove(p);
    if (action === 'edit') return openEdit(p);
    if (ask && !window.confirm(ask)) return;
    button.disabled = true;
    try {
      await change(p, action);
      // Its progress shows as after Post in Write: step 2, Review, then Finish by hand.
      if (action === 'now') { openId = null; openFinish(p.id, { watch: true }); }
    } catch (err) {
      note = err.message;
      render();
    }
  });
  return button;
}

function openMove(p) {
  const dialog = $('move-dialog');
  let value = { day: dayValue(p.at), time: timeValue(p.at) };
  const draw = () => $('move-body').replaceChildren(picker(value, p.kind, { except: p.id, platforms: p.platforms, onChange: (v) => { value = v; draw(); } }));
  draw();
  $('move-status').textContent = '';
  $('move-cancel').onclick = () => dialog.close();
  $('move-save').onclick = async () => {
    const at = fromInputs(value.day, value.time);
    try {
      await change(p, 'move', { at });
      dialog.close();
    } catch (err) {
      Object.assign($('move-status'), { textContent: err.message, className: 'status err' });
    }
  };
  dialog.showModal();
}

// One control for a platform field, bound to values (no image fields: the files stay as they are).
function control(f, values, id) {
  let input;
  if (f.type === 'account') {
    const platform = state.platforms.find((p) => p.id === id);
    return el('div', { className: 'field' }, el('span', { textContent: f.label }),
      accountPicker(platform, values[f.key] ?? f.initial, (account) => { values[f.key] = account; }));
  }
  if (f.type === 'check') {
    input = el('input', { type: 'checkbox', checked: Boolean(values[f.key]) });
    input.addEventListener('change', () => { values[f.key] = input.checked; });
    return el('label', { className: 'field check' }, input, f.label);
  }
  if (f.type === 'select') {
    input = el('select', {}, ...f.choices.map(([value, label]) => el('option', { value, textContent: label })));
    input.value = values[f.key] ?? f.initial ?? '';
  } else {
    input = f.type === 'textarea' ? el('textarea', { className: 'small' }) : el('input', { type: f.type, autocomplete: 'off' });
    Object.assign(input, { value: values[f.key] ?? '', placeholder: f.placeholder ?? '' });
  }
  input.addEventListener(f.type === 'select' ? 'change' : 'input', () => { values[f.key] = input.value; });
  return el('label', { className: 'field' + (f.wide ? ' wide' : '') }, f.label, input);
}

function openEdit(p) {
  const dialog = $('edit-dialog');
  const media = p.media.map((n) => p.files[n]);
  const options = structuredClone(p.options ?? {});
  const main = el('textarea', { value: p.text });
  const parts = [el('label', { className: 'field wide' }, 'Your post', main)];
  if (p.files.length) parts.push(el('p', { className: 'hint', textContent: `Files can't be changed: ${p.files.map((f) => f.name).join(', ')}` }));
  if (p.youtube === 'done') parts.push(el('p', { className: 'when-warning', textContent: 'YouTube already has this video. Changes here reach the other platforms; change YouTube in YouTube Studio.' }));
  for (const id of p.platforms) {
    const values = options[id] ??= {};
    const platform = state.platforms.find((x) => x.id === id);
    const fields = fieldsOf(id).filter((f) => f.type !== 'image' && (!f.when || f.when({ media, values, platform })));
    const own = typeof values.text === 'string'
      ? [(() => {
        const box = el('textarea', { value: values.text });
        box.addEventListener('input', () => { values.text = box.value; });
        return el('label', { className: 'field wide' }, `${FIELDS[id]?.textLabel ?? 'Text'} (${nameOf(id)} only)`, box);
      })()]
      : [];
    if (!fields.length && !own.length) continue;
    parts.push(el('section', { className: 'edit-platform' }, el('h3', {}, logo(id), nameOf(id)),
      el('div', { className: 'fields' }, ...own, ...fields.map((f) => control(f, values, id)))));
  }
  $('edit-body').replaceChildren(...parts);
  $('edit-status').textContent = '';
  $('edit-cancel').onclick = () => dialog.close();
  $('edit-save').onclick = async () => {
    const text = main.value.trim();
    // The same checks as the server, so problems show here first.
    const problems = p.platforms.flatMap((id) => {
      const platform = state.platforms.find((x) => x.id === id);
      // Image fields hold { file: n }; they're checked by that file's type and size, as on the server.
      const own = Object.fromEntries(Object.entries(options[id] ?? {}).map(([key, v]) => [key, Number.isInteger(v?.file) ? p.files[v.file] : v]));
      return platform ? problemsFor(platform, text, media, own).map((m) => `${platform.name}: ${m}`) : [];
    });
    if (problems.length) return Object.assign($('edit-status'), { textContent: problems.join('. '), className: 'status err' });
    try {
      await change(p, 'edit', { text, options });
      dialog.close();
    } catch (err) {
      Object.assign($('edit-status'), { textContent: err.message, className: 'status err' });
    }
  };
  dialog.showModal();
}

// ---- The side panel: one post in full ----

// readOnly: step 2 or 3's look at Review (byhand.js): the post and its results, without the panel's actions.
// platforms: false leaves out each platform's line, for when the progress panel shows them.
export function detail(p, { readOnly = false, platforms = true } = {}) {
  const status = statusOf(p);
  const when = p.state === 'waiting' ? `${p.at <= Date.now() ? 'Now' : whenLabel(p.at)}` : whenLabel(timeOf(p));
  const how = p.when === 'picked' ? 'Time you picked' : p.when === 'now' ? 'Immediately' : 'Next free time';
  const parts = [
    el('div', { className: 'detail-head' },
      el('span', { className: `badge ${status.className}`, textContent: status.text }),
      ...(readOnly ? [] : [el('button', { type: 'button', className: 'icon-button', textContent: '×', ariaLabel: 'Close', onclick: () => { openId = null; render(); } })])),
    el('strong', { className: 'detail-when', textContent: when }),
    el('p', { className: 'hint', textContent: `${how} · ${kindLabel[p.kind]} · from the ${p.source === 'web' ? 'web page' : 'phone'}` }),
  ];
  if (p.moved) parts.push(el('p', { className: 'when-warning', textContent: `Moved here: its time, ${whenLabel(p.moved.from)}, passed while the laptop was off.` }));
  parts.push(el('p', { className: 'detail-text', textContent: p.text || 'No main text' }));
  if (p.files.length) parts.push(el('p', { className: 'hint', textContent: `${p.filesRemoved ? 'Posted with' : 'Files'}: ${p.files.map((f) => f.name).join(', ')}` }));

  const results = new Map((p.results ?? []).map((r) => [r.id, r]));
  if (platforms) parts.push(el('ul', { className: 'detail-platforms' }, ...p.platforms.map((id) => {
    const r = results.get(id);
    const live = p.steps?.[id];
    const label = id === 'youtube' && youtubeAhead(p) ? `On YouTube, public ${whenLabel(p.at)}` : 'View post';
    const line = r?.ok ? (r.url ? el('a', { href: r.url, target: '_blank', rel: 'noopener', textContent: label }) : 'Posted')
      : live ? `${live.step}…` : p.state === 'waiting' ? 'Waiting' : '';
    return el('li', { className: r ? (r.ok ? 'ok' : 'fail') : '' }, logo(id), el('span', {}, el('b', { textContent: nameOf(id, p.options) }), ' ',
      r && !r.ok ? el('span', { className: 'err', textContent: r.error }) : line));
  })));

  // Steps a platform left to do by hand (YouTube: make a private video public).
  for (const r of results.values()) {
    if (r.ok && r.todo) {
      parts.push(el('div', { className: 'studio' }, el('p', { textContent: r.todo.text }),
        el('a', { href: r.todo.url, target: '_blank', rel: 'noopener', textContent: r.todo.label })));
    }
  }
  const onYoutube = results.get('youtube')?.ok && !results.get('youtube').todo;
  if (onYoutube) {
    parts.push(el('div', { className: 'studio' },
      el('p', { textContent: 'YouTube already has this video. Change its time, text or settings in YouTube Studio.' }),
      el('a', { href: studioLink(results.get('youtube').url), target: '_blank', rel: 'noopener', textContent: 'Open in YouTube Studio' })));
  }
  if (readOnly) return parts;
  const remove = act(p, 'delete', 'Delete post', { confirm: "Delete this post everywhere, from this page and the phone? It can't be undone." });
  if (p.state === 'waiting') {
    parts.push(el('div', { className: 'detail-actions' },
      act(p, 'now', 'Post now', { confirm: 'Post this now?', primary: true }), act(p, 'move', 'Move to another time…'), act(p, 'edit', 'Edit text and settings'),
      act(p, 'cancel', 'Cancel post', { confirm: onYoutube ? 'Cancel the other platforms? YouTube keeps its video.' : 'Cancel this post? It stays in Posts, marked cancelled.' }),
      remove));
  } else if (p.state === 'cancelled') {
    parts.push(el('p', { className: 'hint', textContent: "Cancelled: it didn't go out." }), el('div', { className: 'detail-actions' }, remove));
  } else if (p.state !== 'posting') {
    parts.push(el('p', { className: 'hint', textContent: 'Already on the platforms: change it there.' }), el('div', { className: 'detail-actions' }, remove));
  }
  // What's left to post by hand (web posts; the app keeps its own posts' lists).
  const left = p.state !== 'cancelled' && finishLabel(p);
  if (left) {
    parts.push(el('div', { className: 'studio' }, el('p', { textContent: `${left}: ${finishCards(p).filter((c) => !c.mark).map((c) => c.name).join(', ')}` }),
      el('button', { type: 'button', className: 'primary small', textContent: 'Continue finishing by hand', onclick: () => openFinish(p.id) })));
  } else if (finishCards(p).length) {
    parts.push(el('p', { className: 'hint', textContent: '✓ Finish by hand: done' }));
  }
  if (note) parts.push(el('p', { className: 'status', textContent: note }));
  return parts;
}

// empty: what the panel shows with no post selected (the Calendar's summary), or nothing to hide it.
function showDetail(aside, empty = null) {
  const p = schedule.posts.find((x) => x.id === openId);
  aside.hidden = !p && !empty;
  if (p) aside.replaceChildren(...detail(p));
  else if (empty) aside.replaceChildren(...empty);
}

// ---- Calendar: a week, Monday first, as a grid of days by hours (the Scheduling mockup's Web Calendar) ----

const HOUR_PX = 40;
const HOUR_MS = 60 * 60 * 1000;
const at = (p) => (p.state === 'waiting' || p.state === 'cancelled' ? p.at : timeOf(p));
// Three looks only (decided 2026-11-19): scheduled, posted (✓, or ✕ when a platform failed) and cancelled.
// Everything else (who picked the time, where it came from) is in the post's details.
const lookOf = (p) => (p.state === 'cancelled' ? 'cancelled' : p.state === 'waiting' || p.state === 'posting' ? 'scheduled' : 'posted');

function event(p, top, place) {
  const status = statusOf(p);
  const look = lookOf(p);
  const media = p.kind === 'image' || p.kind === 'video';
  const mark = look === 'posted' ? (status.className === 'fail' ? '✕ ' : '✓ ') : '';
  // "X (@handle)" with several X accounts.
  const names = p.platforms.map((id) => nameOf(id, p.options)).join(', ');
  const width = 100 / place.cols;
  const button = el('button', {
    type: 'button', className: `event ${look}${media ? '' : ' chip'}${status.className === 'fail' ? ' failed' : ''}${p.id === openId ? ' open' : ''}`,
    title: `${formatTime(at(p))} · ${kindLabel[p.kind]} · ${names} · ${status.text}`,
  },
  el('b', { textContent: `${mark}${formatTime(at(p))} ${kindLabel[p.kind]}` }),
  ...(media ? [el('span', { textContent: names })] : [el('span', { textContent: ` · ${names}` })]));
  Object.assign(button.style, { top: `${top}px`, left: `calc(${place.col * width}% + 4px)`, width: `calc(${width}% - 6px)` });
  button.addEventListener('click', () => open(p));
  return button;
}

export function renderCalendar() {
  const end = addDays(weekStart, 7);
  const now = Date.now();
  const first = new Date(weekStart);
  const last = new Date(addDays(weekStart, 6));
  $('calendar-title').textContent = first.getMonth() === last.getMonth()
    ? `${first.getDate()} – ${last.getDate()} ${MONTHS[first.getMonth()]}`
    : `${first.getDate()} ${MONTHS[first.getMonth()].slice(0, 3)} – ${last.getDate()} ${MONTHS[last.getMonth()].slice(0, 3)}`;
  $('calendar-today').disabled = weekStart === mondayOf(now);
  $('calendar-note').textContent = schedule.error || '';
  const posts = schedule.posts.filter((p) => Number.isFinite(at(p)) && at(p) >= weekStart && at(p) < end);
  // 9 AM to 11 PM, wider when a post is outside them (one sent Immediately at night).
  const hourOf = (p) => new Date(at(p)).getHours();
  const startHour = Math.min(SCHEDULE.startHour, ...posts.map(hourOf));
  const endHour = Math.max(SCHEDULE.endHour, ...posts.map((p) => hourOf(p) + 1));
  const height = (endHour - startHour) * HOUR_PX;
  const y = (ms) => { const d = new Date(ms); return (d.getHours() - startHour + d.getMinutes() / 60) * HOUR_PX; };

  const head = el('div', { className: 'grid-row grid-head' }, el('span'), ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const day = addDays(weekStart, i);
    const today = new Date(day).toDateString() === new Date(now).toDateString();
    return el('span', { className: `grid-day${today ? ' today' : ''}`, textContent: `${formatDay(day).split(' ').slice(0, 2).join(' ')}${today ? ' · today' : ''}` });
  }));
  const axis = el('div', { className: 'grid-axis', style: `height: ${height}px` });
  for (let h = startHour; h <= endHour; h += 2) {
    axis.append(el('span', { className: 'grid-hour', style: `top: ${(h - startHour) * HOUR_PX}px`, textContent: formatTime(new Date(weekStart).setHours(h, 0, 0, 0)).replace(':00', '') }));
  }
  const columns = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const day = addDays(weekStart, i);
    const today = new Date(day).toDateString() === new Date(now).toDateString();
    const col = el('div', { className: `grid-col${today ? ' today' : ''}${day + DAY_MS <= now ? ' past' : ''}`, style: `height: ${height}px` });
    for (let h = startHour; h <= endHour; h += 2) col.append(el('span', { className: 'grid-line', style: `top: ${(h - startHour) * HOUR_PX}px` }));
    const own = posts.filter((p) => new Date(at(p)).toDateString() === new Date(day).toDateString()).sort((a, b) => at(a) - at(b));
    const boxes = own.map((p) => { const top = y(at(p)); return { top, bottom: top + (p.kind === 'text' ? 24 : 44) }; });
    sideBySide(boxes).forEach((place, n) => col.append(event(own[n], boxes[n].top, place)));
    if (today && y(now) >= 0 && y(now) <= height) col.append(el('span', { className: 'grid-now', style: `top: ${y(now)}px` }));
    return col;
  });
  const body = el('div', { className: 'grid-row grid-body' }, axis, ...columns);
  $('week').replaceChildren(el('div', { className: 'grid' }, head, body));
  showDetail($('calendar-detail'), summary(now));
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The side panel with nothing selected: today's counts and what's waiting (as in the mockup).
function summary(now) {
  const today = schedule.posts.filter((p) => p.state !== 'cancelled' && Number.isFinite(at(p)) && new Date(at(p)).toDateString() === new Date(now).toDateString());
  const count = (kind) => today.filter((p) => p.kind === kind).length;
  const waiting = schedule.posts.filter((p) => p.state === 'waiting').sort((a, b) => a.at - b.at);
  return [
    el('p', { className: 'hint', textContent: 'Click a post to see it in full and change it.' }),
    el('p', {}, el('b', { textContent: 'Today: ' }), `videos ${count('video')} of ${SCHEDULE.perDay.video}, images ${count('image')} of ${SCHEDULE.perDay.image}`),
    el('p', {}, el('b', { textContent: 'Waiting: ' }), waiting.length ? `${waiting.length} post${waiting.length > 1 ? 's' : ''} · next ${whenLabel(waiting[0].at)}` : 'nothing'),
  ];
}

$('calendar-prev').addEventListener('click', () => { weekStart = addDays(weekStart, -7); renderCalendar(); });
$('calendar-next').addEventListener('click', () => { weekStart = addDays(weekStart, 7); renderCalendar(); });
$('calendar-today').addEventListener('click', () => { weekStart = mondayOf(Date.now()); renderCalendar(); });

// ---- Posts: two filter dropdowns, status (All, Waiting, Finished, Cancelled) and where it was written (a dropdown
// each, as Gmail and Drive do): drafts first (this page's; the app's stay on the phone), then waiting soonest first,
// the rest newest first. A draft opens in Write, as in the app. ----

const FILTERS = [
  ['all', 'All', () => true],
  ['drafts', 'Drafts', (p) => p.state === 'draft'],
  ['waiting', 'Waiting', (p) => p.state === 'waiting' || p.state === 'posting'],
  ['finished', 'Finished', (p) => p.state === 'done' || p.state === 'unknown'],
  ['cancelled', 'Cancelled', (p) => p.state === 'cancelled'],
];
const SOURCES = [
  ['all', 'All', () => true],
  ['web', 'Web page', (p) => p.source === 'web'],
  ['phone', 'App', (p) => p.source === 'phone'],
];

function row(p) {
  const status = statusOf(p);
  const t = at(p);
  const button = el('button', { type: 'button', className: `post-row ${status.className}${p.id === openId ? ' open' : ''}` },
    el('span', { className: 'row-text', textContent: snippet(p, 140) }),
    el('span', { className: `row-status ${status.className}` },
      logos(p),
      p.state === 'draft' ? status.text : `${status.className === 'ok' ? '✓ ' : ''}${Number.isFinite(t) ? whenLabel(t) : ''} · ${status.text}`,
      ...(p.state !== 'cancelled' && finishLabel(p) ? [el('span', { className: 'finish-badge', textContent: finishLabel(p) })] : [])));
  button.addEventListener('click', () => {
    if (p.state === 'draft') return hooks.openDraft(p.id);
    open(p);
  });
  return button;
}

export function renderPosts() {
  const waitingFirst = (a, b) => {
    const da = a.state === 'draft';
    if (da !== (b.state === 'draft')) return da ? -1 : 1;
    if (da) return b.editedAt - a.editedAt;
    const wa = a.state === 'waiting' || a.state === 'posting';
    const wb = b.state === 'waiting' || b.state === 'posting';
    if (wa !== wb) return wa ? -1 : 1;
    return wa ? a.at - b.at : (at(b) ?? 0) - (at(a) ?? 0);
  };
  $('posts-note').textContent = schedule.error || postsMessage || 'Waiting posts are kept on the laptop and can be changed until they go out.';
  const testOf = (list, id) => list.find(([key]) => key === id)[2];
  // "Status: All ▾": the page's dropdown, as X's Account picker (fields.js). Each choice says how many posts it
  // has, counted among those the other dropdown lets through.
  const menu = (title, list, current, pick, others) => dropdown(
    list.map(([id, label, test]) => ({ id, label, count: [...schedule.drafts, ...schedule.posts].filter((p) => others(p) && test(p)).length })),
    current, (id) => { pick(id); renderPosts(); }, { title, className: `filter${current === 'all' ? '' : ' on'}` });
  const bySource = testOf(SOURCES, source);
  const byStatus = testOf(FILTERS, filter);
  const all = [...schedule.drafts, ...schedule.posts];
  const shown = all.filter((p) => byStatus(p) && bySource(p)).sort(waitingFirst);
  $('post-lists').replaceChildren(
    el('div', { className: 'filter-pills' },
      menu('Status', FILTERS, filter, (id) => { filter = id; }, bySource),
      menu('From', SOURCES, source, (id) => { source = id; }, byStatus)),
    shown.length
    ? el('div', { className: 'post-rows' }, ...shown.map(row))
    : el('p', { className: 'hint', textContent: filter === 'all' && source === 'all' ? 'No posts yet. Drafts, and posts you schedule or post, show here.' : 'Nothing here.' }));
  showDetail($('posts-detail'));
}

function render() {
  if (state.view === 'calendar') renderCalendar();
  if (state.view === 'posts') renderPosts();
}

// Drafts' messages in Posts (drafts.js): Saved as a draft, Deleted the draft, or why one didn't open.
hooks.postsNote = (message) => {
  postsMessage = message;
  if (state.view === 'posts') renderPosts();
};
