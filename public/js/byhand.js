// Step 3, "Finish by hand": after a post is out (or scheduled), a card for each platform posted by hand
// (public/finish.js): get the content, copy it, open the platform, then Mark as posted or Not this time. The
// checklist is kept on the laptop's post, so leaving keeps what's left; Posts shows it and Continue comes back here.
// Design: the "Instagram by hand mockup" artifact (docs/backlog.md has the link until it's built).
import { $, el, logo } from './dom.js';
import { finishCards } from '/finish.js';
import { FIELDS, renderField } from './fields.js';
import { textCarousel } from './previews.js';
import { state, hooks } from './state.js';
import { schedule, loadSchedule, whenLabel } from './when.js';
import { detail } from './schedule.js';

// The post shown (its laptop id), the card whose platform was just opened (asked about when the page is back in
// view), the card opened by hand (else the first not done), whether Review is shown instead (looking back, read
// only), and the last error from the server.
const finish = { id: null, opened: null, asking: null, openId: null, review: false, error: '' };

export function openFinish(id) {
  Object.assign(finish, { id, opened: null, asking: null, openId: null, review: false, error: '' });
  hooks.setView('write');
  hooks.setStep('finish');
  // Loaded again so a post saved a moment ago is there.
  loadSchedule();
}

export const finishPost = () => schedule.posts.find((p) => p.id === finish.id) ?? null;

// Back from the platform's site: ask whether it was posted, on the card that was opened.
window.addEventListener('focus', () => {
  if (state.step !== 'finish' || !finish.opened) return;
  finish.asking = finish.opened;
  finish.opened = null;
  renderFinish();
});

async function mark(post, marks) {
  try {
    const res = await fetch(`/api/schedule/${post.id}/finish`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ marks }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `The server returned an error (HTTP ${res.status}). Check the terminal.`);
    const i = schedule.posts.findIndex((p) => p.id === post.id);
    if (i >= 0 && data.post) schedule.posts[i] = data.post;
    finish.error = '';
    // Marking a card opens the next one; Undo opens the card again.
    const [card, value] = Object.entries(marks)[0] ?? [];
    finish.openId = value === null ? card : null;
  } catch (err) {
    finish.error = err.message;
  }
  finish.asking = null;
  renderFinish();
}

function copyButton(label, value) {
  const button = el('button', { type: 'button', className: 'secondary small', textContent: label });
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = 'Copied';
    } catch {
      button.textContent = "Couldn't copy";
    }
  });
  return button;
}

function openLink(card, label, url) {
  const link = el('a', { className: 'secondary small', href: url, target: '_blank', rel: 'noopener', textContent: `${label} ↗` });
  link.addEventListener('click', () => { finish.opened = card.id; finish.asking = null; });
  return link;
}

// Full-size slides as JPEG files, one download each (the browser may ask once to allow several).
async function downloadSlides(button, text, o) {
  button.disabled = true;
  const label = button.textContent;
  button.textContent = 'Drawing the slides…';
  try {
    const res = await fetch('/api/slides', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, style: o.slideStyle, background: o.slideBackground, full: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `The slides couldn't be drawn (${res.status})`);
    for (const [i, src] of data.slides.entries()) {
      el('a', { href: src, download: `instagram-slide-${i + 1}.jpg` }).click();
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    button.textContent = 'Downloaded';
  } catch (err) {
    finish.error = err.message;
    button.textContent = label;
    renderFinish();
  } finally {
    button.disabled = false;
  }
}

// One numbered step of a card: ① Get the slides, ② Copy the caption…
const step = (n, title, ...body) => el('div', { className: 'finish-step-row' },
  el('span', { className: 'num', textContent: String(n) }),
  el('div', { className: 'finish-step-body' }, el('strong', { textContent: title }), ...body));

// What was attached, to add again on the platform: the saved video copies (with Copy path), else the file names.
function files(post) {
  const kept = post.finish?.kept ?? [];
  if (kept.length) {
    return el('div', { className: 'finish-files' },
      el('p', { className: 'hint', textContent: `Saved for you (deleted once every card here is done):` }),
      ...kept.map((path) => el('div', { className: 'finish-file' }, el('code', { textContent: path }), copyButton('Copy path', path))));
  }
  return el('p', { className: 'hint', textContent: `Add the same ${post.files.length > 1 ? 'files' : 'file'} you attached: ${post.files.map((f) => f.name).join(', ')}` });
}

function steps(post, card) {
  if (card.todo) return [step(1, card.todo.text, el('div', { className: 'finish-actions' }, openLink(card, card.todo.label, card.todo.url)))];
  const list = [];
  const text = post.text.trim();
  const caption = card.id === 'instagram' ? 'caption' : 'text';
  if (card.id === 'instagram' && !post.files.length && text) {
    const o = state.settings.instagram;
    const pickers = FIELDS.instagram.main.filter((f) => f.type === 'slideStyle' || f.type === 'slideBackground').map((f) => renderField('instagram', f));
    const download = el('button', { type: 'button', className: 'primary small', textContent: '⤓ Download the slides' });
    download.addEventListener('click', () => downloadSlides(download, text, o));
    list.push(step(1, 'Get the slides', el('div', { className: 'fields' }, ...pickers), el('div', { className: 'finish-actions' }, download),
      el('p', { className: 'hint', textContent: '1080 × 1350 JPEGs, named instagram-slide-1.jpg and on.' })));
  } else if (post.files.length) {
    list.push(step(1, 'Get the files', files(post)));
  }
  if (text) list.push(step(list.length + 1, `Copy the ${caption}`, el('div', { className: 'finish-actions' }, copyButton(`Copy ${caption}`, text))));
  list.push(step(list.length + 1, `Post it on ${card.name}`, el('div', { className: 'finish-actions' }, openLink(card, `Open ${card.name}`, card.url))));
  return list;
}

function openCard(post, card) {
  const parts = [el('h2', {}, logo(card.id), card.todo ? `${card.name}: ${card.todo.label}` : card.name)];
  if (finish.asking === card.id) {
    const yes = el('button', { type: 'button', className: 'primary small ok', textContent: 'Yes, mark as posted' });
    const notYet = el('button', { type: 'button', className: 'secondary small', textContent: 'Not yet' });
    yes.addEventListener('click', () => mark(post, { [card.id]: 'posted' }));
    notYet.addEventListener('click', () => { finish.asking = null; renderFinish(); });
    parts.push(el('div', { className: 'finish-ask' }, el('strong', { textContent: `Back from ${card.name}. Did you ${card.todo ? 'do it' : 'post it'}?` }), yes, notYet));
  }
  const body = el('div', { className: 'finish-card-steps' }, ...steps(post, card));
  const posted = el('button', { type: 'button', className: 'primary small ok', textContent: card.todo ? 'Mark as done' : 'Mark as posted' });
  const skip = el('button', { type: 'button', className: 'secondary small', textContent: 'Not this time' });
  posted.addEventListener('click', () => mark(post, { [card.id]: 'posted' }));
  skip.addEventListener('click', () => mark(post, { [card.id]: 'skipped' }));
  parts.push(body, el('div', { className: 'finish-actions finish-marks' }, posted, skip));

  // Instagram's text slides: the preview beside the steps, as on the Review step.
  const slides = card.id === 'instagram' && !post.files.length && post.text.trim();
  const section = el('section', { className: `card finish-card${slides ? ' with-preview' : ''}` });
  if (slides) section.append(el('div', { className: 'finish-card-main' }, ...parts), el('div', { className: 'preview-slot' }, textCarousel(post.text.trim(), state.settings.instagram)));
  else section.append(...parts);
  return section;
}

// A card not done that isn't the open one: its header only, which opens it.
function closedCard(card) {
  const button = el('button', { type: 'button', className: 'finish-card-toggle' }, logo(card.id),
    el('strong', { textContent: card.todo ? `${card.name}: ${card.todo.label}` : card.name }), el('span', { className: 'hint', textContent: 'Open ▾' }));
  button.addEventListener('click', () => { finish.openId = card.id; finish.asking = null; renderFinish(); });
  return el('section', { className: 'card finish-card closed' }, button);
}

function doneCard(post, card) {
  const undo = el('button', { type: 'button', className: 'link small', textContent: 'Undo' });
  undo.addEventListener('click', () => mark(post, { [card.id]: null }));
  return el('section', { className: 'card finish-card done' }, logo(card.id),
    el('strong', { textContent: card.name }),
    el('span', { className: card.mark === 'posted' ? 'ok' : 'hint', textContent: card.mark === 'posted' ? (card.todo ? '✓ Done' : '✓ Posted') : 'Not this time' }),
    undo);
}

// What happened at step 2, in a line: when a scheduled post goes out, or each platform's result.
function summaryLine(post) {
  const name = (id) => state.platforms.find((p) => p.id === id)?.name ?? id;
  const look = el('button', { type: 'button', className: 'link', textContent: 'See it in Review' });
  look.addEventListener('click', () => showReview(true));
  if (post.state === 'waiting') {
    return el('p', { className: 'finish-summary' }, `Scheduled for ${whenLabel(post.at)} · ${post.platforms.map(name).join(', ')} · `, look);
  }
  if (post.state === 'posting') return el('p', { className: 'finish-summary' }, `Posting now to ${post.platforms.map(name).join(', ')} · `, look);
  const results = (post.results ?? []).flatMap((r, i) => [
    ...(i ? [', '] : []),
    r.ok && r.url ? el('a', { href: r.url, target: '_blank', rel: 'noopener', textContent: `${r.name} ✓` })
      : el('span', { className: r.ok ? 'ok' : 'err', textContent: `${r.name} ${r.ok ? '✓' : '✕'}` }),
  ]);
  return el('p', { className: 'finish-summary' }, 'Posted: ', ...results, ' · ', look);
}

function showReview(on) {
  finish.review = on;
  finish.asking = null;
  renderFinish();
  window.scrollTo({ top: 0 });
}

// Looking back at step 2: the post as it went out, with its results or time. Nothing can be changed here.
function renderReview(root, post) {
  const back = el('button', { type: 'button', className: 'primary small', textContent: 'Back to Finish by hand →' });
  back.addEventListener('click', () => showReview(false));
  root.replaceChildren(
    el('div', { className: 'finish-head' }, el('h1', { textContent: 'Review' }),
      el('span', { className: 'hint', textContent: "As it went out. It can't be changed now." })),
    el('section', { className: 'card finish-review' }, ...detail(post, { readOnly: true })),
    el('div', { className: 'finish-foot' }, el('span', { className: 'hint' }), back),
  );
}

// "✓ Review" in the steps looks back from step 3.
const reviewStep = document.querySelector('#steps .two');
reviewStep.addEventListener('click', () => { if (state.step === 'finish' && finishPost() && !finish.review) showReview(true); });
reviewStep.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reviewStep.click(); } });

export function renderFinish() {
  const root = $('finish-step');
  // The Review step is a link only in step 3, and shows as current while looking back.
  const canLook = state.step === 'finish' && Boolean(finishPost());
  reviewStep.tabIndex = canLook ? 0 : -1;
  if (canLook) reviewStep.setAttribute('role', 'button');
  else reviewStep.removeAttribute('role');
  document.body.dataset.lookback = canLook && finish.review ? 'review' : canLook ? 'finish' : '';
  if (state.step !== 'finish') return;
  const post = finishPost();
  if (post && finish.review) return renderReview(root, post);
  if (!post) {
    root.replaceChildren(el('p', { className: 'hint', textContent: schedule.error || (schedule.loaded ? "This post isn't on the laptop any more." : 'Loading…') }), nextButton());
    return;
  }
  const cards = finishCards(post);
  const left = cards.filter((c) => !c.mark);
  // One card open at a time: the one opened by hand, else the first not done.
  const open = left.find((c) => c.id === finish.openId) ?? left[0];
  const skipRest = el('button', { type: 'button', className: 'link', textContent: 'Skip the rest' });
  skipRest.hidden = !left.length;
  skipRest.addEventListener('click', () => mark(post, Object.fromEntries(left.map((c) => [c.id, 'skipped']))));
  root.replaceChildren(
    summaryLine(post),
    el('div', { className: 'finish-head' },
      el('h1', { textContent: 'Finish by hand' }),
      el('span', { className: 'hint', textContent: cards.length ? `${cards.length - left.length} of ${cards.length} done` : '' }),
      skipRest),
    ...(finish.error ? [el('p', { className: 'status err', textContent: finish.error })] : []),
    ...(cards.length ? cards.map((c) => (c.mark ? doneCard(post, c) : c === open ? openCard(post, c) : closedCard(c))) : [el('p', { className: 'hint', textContent: 'Nothing to post by hand for this one.' })]),
    el('div', { className: 'finish-foot' },
      el('span', { className: 'hint', textContent: left.length ? "Leaving keeps what's left on this post in Posts, so you can finish later." : '✓ All done.' }),
      nextButton()),
  );
}

function nextButton() {
  const next = el('button', { type: 'button', className: 'primary small', textContent: 'Write the next post' });
  next.addEventListener('click', () => {
    finish.id = null;
    finish.review = false;
    document.body.dataset.lookback = '';
    hooks.setStep('write');
    $('text').focus();
  });
  return next;
}
