// Step 3, "Finish by hand" (public/finish.js has the list): after Post, a card for each platform posted by hand, each
// marked Posted or Not this time, kept on the phone's post so Posts shows what's left. Before the cards, a post that
// goes now while the laptop is connected waits for its results (one thing at a time); otherwise the cards come
// straight away, as for a scheduled post. Design: the "Instagram by hand mockup" artifact (docs/backlog.md).
import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ProgressBar } from 'react-native-paper';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Album, Asset, requestPermissionsAsync } from 'expo-media-library';
import { byHandIds, finishCards } from '../../public/finish.js';
import { FIELDS, savedOr } from '../../public/fields.js';
import { loadPlatforms, loadSettings, mediaFile, saveSettings } from './store';
import { BackgroundPicker, StylePicker, TextSlides } from './Slides';
import { log, short } from './log';
import Logo from './Logo';
import { whenLabel } from './When';
import { Button, colors, Screen, Text } from './ui';

const isVideo = (item) => item.type.startsWith('video/');
const field = (key) => FIELDS.instagram.main.find((f) => f.key === key);

// The checklist for a new post (Compose's Post), from the platforms the laptop last reported.
export const newFinish = (platforms) => ({ cards: byHandIds(platforms), marks: {} });

// Posts from before the checklist had one "Done" for Substack and Reddit (substackDone) and one for platforms' own
// items (todoDone); they're shown as cards with those marks. A post that never got anywhere has nothing to finish.
export function withFinish(post) {
  if (post.finish || !(post.results ?? []).some((r) => r.ok)) return post;
  const cards = ['substack', 'reddit'];
  const marks = post.substackDone ? Object.fromEntries(cards.map((id) => [id, 'posted'])) : {};
  if (post.todoDone) for (const r of post.results) if (r.ok && r.todo) marks[r.id] = 'posted';
  return { ...post, finish: { cards, marks } };
}

export const finishLeft = (post) => (post.state === 'draft' || post.state === 'cancelled' ? [] : finishCards(withFinish(post)).filter((c) => !c.mark));

// "Finish by hand · 2 of 3 left", or ''.
export function finishText(post) {
  const left = finishLeft(post).length;
  return left ? `Finish by hand · ${left} of ${finishCards(withFinish(post)).length} left` : '';
}

// Inside a post, as on the web page's Posts: what's left, with a button to step 3, or that it's done.
export function FinishLine({ post, onOpen }) {
  if (post.state === 'draft' || post.state === 'cancelled') return null;
  const cards = finishCards(withFinish(post));
  if (!cards.length) return null;
  const left = cards.filter((c) => !c.mark);
  if (!left.length) return <Text style={styles.note}>✓ Finish by hand: done</Text>;
  return (
    <View style={styles.line3}>
      <Text style={styles.line}>{finishText(post)}: {left.map((c) => c.name).join(', ')}</Text>
      <Button label="Continue finishing by hand" onPress={onOpen} />
    </View>
  );
}

// ---- Save to gallery ----

// The laptop draws the slides full size; each is saved to the gallery, in a Socialifer album when the phone allows.
async function saveSlides(drawSlides, text, style, background) {
  const { granted } = await requestPermissionsAsync(true, ['photo']);
  if (!granted) throw new Error('Allow Socialifer to save photos, then try again.');
  const { slides } = await drawSlides({ text, style, background, full: true });
  const stamp = Date.now();
  const assets = [];
  for (const [i, src] of slides.entries()) {
    const file = new File(Paths.cache, `instagram-slide-${stamp}-${i + 1}.jpg`);
    await file.write(src.slice(src.indexOf(',') + 1), { encoding: 'base64' });
    assets.push(await Asset.create(file.uri));
    file.delete();
  }
  // The album is a nicety: the slides are in the gallery either way.
  try {
    const album = await Album.get('Socialifer');
    if (album) await album.add(assets);
    else await Album.create('Socialifer', assets, true);
  } catch {}
  return slides.length;
}

// ---- One card ----

function InstagramSlides({ post, drawSlides, onSave }) {
  const { width } = useWindowDimensions();
  const sticky = loadSettings().sticky?.instagram ?? {};
  const pick = (key) => post.finish?.slides?.[key] ?? savedOr(field(key), sticky[key]);
  const style = pick('slideStyle');
  const background = pick('slideBackground');
  const [saving, setSaving] = useState('');
  const set = (key, value) => {
    onSave({ ...post, finish: { ...post.finish, slides: { slideStyle: style, slideBackground: background, [key]: value } } });
    const settings = loadSettings();
    saveSettings({ ...settings, sticky: { ...settings.sticky, instagram: { ...settings.sticky?.instagram, [key]: value } } });
  };
  const save = async () => {
    setSaving('Saving…');
    try {
      const n = await saveSlides(drawSlides, post.text.trim(), style, background);
      setSaving(`✓ ${n} slide${n > 1 ? 's' : ''} saved to the gallery`);
      log(`Post ${short(post.sendId ?? post.id)}: ${n} Instagram slides saved to the gallery`);
    } catch (err) {
      setSaving(err.message || "Couldn't save the slides.");
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <StylePicker f={field('slideStyle')} value={style} background={background} editable onChange={(v) => set('slideStyle', v)} />
      <BackgroundPicker f={field('slideBackground')} value={background} editable onChange={(v) => set('slideBackground', v)} />
      <TextSlides text={post.text.trim()} styleId={style} backgroundId={background} drawSlides={drawSlides} width={Math.min(width - 72, 320)} />
      <Button icon="download" label="Save the slides to the gallery" onPress={save} disabled={!drawSlides || saving === 'Saving…'} />
      <Text style={styles.note}>{drawSlides ? saving || 'Full size (1080 × 1350), in a Socialifer album.' : 'Connect to the laptop to make the slides.'}</Text>
    </View>
  );
}

// One numbered step of a card, as on the web page: ① Get the slides, ② Copy the caption…
function Step({ n, title, children }) {
  return (
    <View style={styles.step}>
      <View style={styles.num}><Text style={styles.numText}>{n}</Text></View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

// Each platform's steps. One filled button per card for its main action, the rest light. Substack takes shared text
// and photos (its app opens with them); Reddit and Instagram open their app, and the text is pasted there (shared
// text opens Reddit's plain Create, which posts only to communities, tested 2026-11-29). Videos are added from the
// gallery inside the platform's app.
function Steps({ post, card, drawSlides, onSave, onOpen }) {
  const text = post.text.trim();
  const media = post.mediaRemoved ? [] : post.media;
  const [copied, setCopied] = useState(false);
  if (card.todo) {
    return (
      <Step n={1} title={card.todo.text}>
        <Button icon="open-in-new" label={card.todo.label} onPress={() => { onOpen(); Linking.openURL(card.todo.url); }} />
      </Step>
    );
  }
  const copy = async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    log(`Post ${short(post.sendId ?? post.id)}: text copied for ${card.name}`);
  };
  // Substack's app has opened empty for posts with several paragraphs (2026-11-20), so the text is copied too.
  const shareText = async () => {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    onOpen();
    await Share.share({ message: text });
  };
  const sharePhoto = async (item) => {
    if (!(await Sharing.isAvailableAsync())) return;
    onOpen();
    await Sharing.shareAsync(mediaFile(post, item).uri, { mimeType: item.type, dialogTitle: `Share to ${card.name}` });
  };
  const canShare = card.id === 'substack';
  const photos = canShare ? media.filter((item) => !isVideo(item)) : [];
  const fromGallery = post.media.filter((item) => !canShare || isVideo(item));
  const slides = card.id === 'instagram' && !post.media.length && text;
  const caption = card.id === 'instagram' ? 'caption' : 'text';
  const copiedNote = copied ? <Text style={styles.note}>Copied. If {card.name} opens empty, paste it there.</Text> : null;
  const gallery = fromGallery.length ? `Add the ${fromGallery.length > 1 ? `${fromGallery.length} files` : 'file'} from your gallery inside ${card.name}'s app.` : '';
  const steps = [];
  if (slides) {
    steps.push(['Get the slides', <InstagramSlides key="s" post={post} drawSlides={drawSlides} onSave={onSave} />]);
  } else if (gallery && !canShare) {
    steps.push(['Get the files', <Text key="g" style={styles.note}>{gallery}</Text>]);
  }
  if (canShare) {
    if (text) {
      steps.push(['Share the text', <View key="t" style={styles.stepActions}>
        <Button icon="share-variant" label="Share text" onPress={shareText} />
        <Button kind="tonal" icon="content-copy" label="Copy text" onPress={copy} />
        <Text style={styles.note}>Share opens Substack's app with it.</Text>
        {copiedNote}
      </View>]);
    }
    if (photos.length) {
      steps.push([photos.length > 1 ? 'Share the photos' : 'Share the photo', <View key="p" style={styles.stepActions}>
        {photos.map((item, i) => (
          <Button key={item.file} kind={text ? 'tonal' : 'primary'} icon="image-outline" label={photos.length > 1 ? `Share photo ${i + 1}` : 'Share photo'} onPress={() => sharePhoto(item)} />
        ))}
      </View>]);
    }
    if (gallery) steps.push([fromGallery.length > 1 ? 'Add the videos' : 'Add the video', <Text key="v" style={styles.note}>{gallery}</Text>]);
  } else {
    if (text) {
      steps.push([`Copy the ${caption}`, <View key="c" style={styles.stepActions}>
        <Button kind="tonal" icon="content-copy" label={`Copy ${caption}`} onPress={copy} />
        {copiedNote}
      </View>]);
    }
    if (card.url) {
      steps.push([`Post it on ${card.name}`, <Button key="o" kind={slides ? 'tonal' : 'primary'} icon="open-in-new" label={`Open ${card.name}`} onPress={() => { onOpen(); Linking.openURL(card.url); }} />]);
    }
  }
  return steps.map(([title, body], i) => <Step key={title} n={i + 1} title={title}>{body}</Step>);
}

function Card({ post, card, open, asking, drawSlides, onSave, onMark, onOpen, onNotYet, onShow }) {
  if (card.mark) {
    return (
      <View style={[styles.card, styles.doneCard]}>
        <View style={{ opacity: 0.5 }}><Logo id={card.id} size={20} /></View>
        <Text style={styles.doneName}>{card.name} · {card.mark === 'posted' ? (card.todo ? '✓ Done' : '✓ Posted') : 'Not this time'}</Text>
        <Button kind="text" compact label="Undo" onPress={() => onMark({ [card.id]: null })} />
      </View>
    );
  }
  const title = card.todo ? `${card.name}: ${card.todo.label}` : card.name;
  if (!open) {
    return (
      <Pressable style={[styles.card, styles.closedCard]} onPress={onShow} accessibilityRole="button" accessibilityLabel={`${title}, open`}>
        <Logo id={card.id} size={20} />
        <Text style={styles.closedName}>{title}</Text>
        <Text style={styles.note}>Open ▾</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Logo id={card.id} size={20} />
        <Text style={styles.heading}>{title}</Text>
      </View>
      {asking ? (
        <View style={styles.ask}>
          <Text style={styles.askText}>Back from {card.name}. Did you {card.todo ? 'do it' : 'post it'}?</Text>
          <View style={styles.row}>
            <Button kind="ok" label={card.todo ? 'Yes, mark as done' : 'Yes, mark as posted'} onPress={() => onMark({ [card.id]: 'posted' })} />
            <Button kind="text" label="Not yet" onPress={onNotYet} />
          </View>
        </View>
      ) : null}
      <Steps post={post} card={card} drawSlides={drawSlides} onSave={onSave} onOpen={onOpen} />
      <View style={styles.marks}>
        <Button kind="ok" icon="check" label={card.todo ? 'Mark as done' : 'Mark as posted'} onPress={() => onMark({ [card.id]: 'posted' })} style={{ flex: 1 }} />
        <Button kind="text" label="Not this time" onPress={() => onMark({ [card.id]: 'skipped' })} />
      </View>
    </View>
  );
}

// The cards themselves; also inside a finished post (Compose's Finished). One is open at a time: the one opened by
// hand, else the first not done; marking it opens the next.
export function FinishCards({ post: given, drawSlides, onSave }) {
  const post = withFinish(given);
  const cards = finishCards(post);
  const opened = useRef(null);
  const [asking, setAsking] = useState(null);
  const [openId, setOpenId] = useState(null);
  // Back from the platform's app (or the share sheet): ask about the card that sent us there.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && opened.current) {
        setAsking(opened.current);
        opened.current = null;
      }
    });
    return () => sub.remove();
  }, []);
  const mark = (marks) => {
    const next = { ...post.finish.marks };
    for (const [id, value] of Object.entries(marks)) {
      if (value) next[id] = value;
      else delete next[id];
    }
    onSave({ ...post, finish: { ...post.finish, marks: next } });
    setAsking(null);
    // Undo opens the card again; a mark opens the next one.
    const [card, value] = Object.entries(marks)[0] ?? [];
    setOpenId(value === null ? card : null);
    log(`Post ${short(post.sendId ?? post.id)}: finish by hand: ${Object.entries(marks).map(([id, v]) => `${id} ${v ?? 'undone'}`).join(', ')}`);
  };
  const left = cards.filter((c) => !c.mark);
  const open = left.find((c) => c.id === openId) ?? left[0];
  if (!cards.length) return <Text style={styles.note}>Nothing to post by hand for this one.</Text>;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head}>
        <Text style={styles.title}>Finish by hand</Text>
        <Text style={styles.note}>{cards.length - left.length} of {cards.length} done</Text>
      </View>
      {cards.map((card) => (
        <Card key={card.id} post={post} card={card} open={card === open} asking={asking === card.id} drawSlides={drawSlides} onSave={onSave} onMark={mark}
          onOpen={() => { opened.current = card.id; setAsking(null); }} onNotYet={() => setAsking(null)} onShow={() => { setOpenId(card.id); setAsking(null); }} />
      ))}
      {left.length ? <Button kind="secondary" label="Skip the rest" onPress={() => mark(Object.fromEntries(left.map((c) => [c.id, 'skipped'])))} /> : <Text style={styles.ok}>✓ All done.</Text>}
      {left.length ? <Text style={styles.note}>Leaving keeps what's left on this post in Posts, so you can finish later.</Text> : null}
    </View>
  );
}

// ---- The screen after Post: Review (step 2) while posting, then Finish by hand (step 3) ----

const nameOf = (id) => loadPlatforms().find((p) => p.id === id)?.name ?? id;

// Where the post is when it isn't out yet.
function statusOf(post, paired, connected) {
  if (post.state === 'handed') return post.at > Date.now() ? `On the laptop. It goes out ${whenLabel(post.at)}.` : 'Posting now.';
  if (post.state !== 'ready' && post.state !== 'sending') return '';
  if (!paired) return 'Saved on this phone. Pair with your laptop to send it.';
  return connected ? 'Sending to the laptop.' : "Saved. It goes to your laptop when they're on the same Wi-Fi.";
}

// The post as it went out, greyed: it can't be changed now.
function PostSummary({ post }) {
  const files = post.media.length;
  return (
    <View style={{ gap: 12, opacity: 0.75 }}>
      <View style={styles.sumCard}>
        <Text style={styles.cap}>Your post</Text>
        <Text style={styles.line}>{post.text.trim() || 'No main text'}</Text>
        {files ? <Text style={styles.note}>{files} file{files > 1 ? 's' : ''} attached</Text> : null}
      </View>
      <View style={styles.sumCard}>
        <Text style={styles.cap}>Posting to</Text>
        {post.platforms.map((id) => (
          <View key={id} style={styles.platformRow}><Logo id={id} size={18} /><Text style={styles.line}>{nameOf(id)}</Text></View>
        ))}
      </View>
    </View>
  );
}

// What the laptop is doing with each platform while the post is out, with a bar each, and those already done.
function Posting({ post, live, connected }) {
  const steps = live?.steps ?? {};
  const done = new Map((live?.results ?? []).map((r) => [r.id, r]));
  const where = { ready: 'Waiting to go to the laptop', sending: 'Sending to the laptop', handed: 'On the laptop, posting soon' }[post.state] ?? '';
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.title}>Posting… {done.size} of {post.platforms.length} done</Text>
      {post.platforms.map((id) => {
        const r = done.get(id);
        if (r) {
          return (
            <View key={id} style={styles.platformRow}>
              <Text style={r.ok ? styles.ok : styles.problem}>{r.ok ? '✓' : '✕'}</Text><Logo id={id} size={18} />
              <Text style={[styles.line, { flex: 1 }]}>{nameOf(id)}</Text>
              {r.ok && r.url ? <Text style={styles.link} onPress={() => Linking.openURL(r.url)}>View</Text> : null}
            </View>
          );
        }
        const progress = steps[id]?.progress;
        return (
          <View key={id} style={{ gap: 4 }}>
            <View style={styles.platformRow}>
              <Text style={styles.note}>…</Text><Logo id={id} size={18} />
              <Text style={[styles.line, { flex: 1 }]}>{nameOf(id)}</Text>
              <Text style={styles.note}>{steps[id]?.step ?? where}{typeof progress === 'number' ? ` · ${Math.round(progress * 100)}%` : ''}</Text>
            </View>
            {steps[id] ? <ProgressBar progress={typeof progress === 'number' ? progress : undefined} indeterminate={typeof progress !== 'number'} color={colors.accent} style={styles.bar} /> : null}
          </View>
        );
      })}
      <Text style={styles.note}>{connected ? 'Nothing to press: the results show here when they are in. You can leave; it keeps going on the laptop.' : "The laptop isn't connected. The results come once it's back on the same Wi-Fi."}</Text>
    </View>
  );
}

function Results({ post }) {
  const results = post.results ?? [];
  const failed = results.filter((r) => !r.ok);
  return (
    <View style={{ gap: 10 }}>
      <Text style={[styles.title, failed.length ? styles.problem : styles.ok]}>
        {failed.length ? `${failed.length} of ${results.length} didn't post` : `Posted to ${results.length} platform${results.length > 1 ? 's' : ''}`}
      </Text>
      {results.map((r) => (
        <View key={r.id} style={[styles.platformRow, { alignItems: 'flex-start' }]}>
          <Text style={r.ok ? styles.ok : styles.problem}>{r.ok ? '✓' : '✕'}</Text><Logo id={r.id} size={18} />
          <View style={{ flex: 1 }}>
            <Text style={styles.line}>{r.name}</Text>
            {r.ok ? null : <Text style={styles.note}>{r.error}</Text>}
          </View>
          {r.ok && r.url ? <Text style={styles.link} onPress={() => Linking.openURL(r.url)}>View</Text> : null}
        </View>
      ))}
      {failed.length ? <Text style={styles.note}>To try again, open the post later and use Send again.</Text> : null}
    </View>
  );
}

// What happened at step 2, in a line, at the top of step 3.
function Summary({ post, paired, connected, onLook }) {
  const results = post.results ?? [];
  const text = post.state === 'done' && results.length
    ? `Posted: ${results.map((r) => `${r.name} ${r.ok ? '✓' : '✕'}`).join(', ')}`
    : statusOf(post, paired, connected);
  return (
    <Text style={styles.note}>
      {text ? `${text} · ` : ''}<Text style={styles.link} onPress={onLook}>See it in Review</Text>
    </Text>
  );
}

// Full screen after Post. waitFirst: the post goes now and the laptop was connected, so Review shows its progress and
// results first. "✓ Review" in the steps looks back at it from step 3.
// closeLabel: "Next post" after Post, "Back to the post" when opened from one.
export function FinishScreen({ post, live, connected, paired, waitFirst, drawSlides, onSave, onClose, closeLabel = 'Next post' }) {
  const [view, setView] = useState(waitFirst ? 'review' : 'cards');
  const [reached, setReached] = useState(!waitFirst);
  const toCards = () => { setReached(true); setView('cards'); };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (view === 'review' && reached) setView('cards');
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, view, reached]);
  const failed = (post.results ?? []).filter((r) => !r.ok).map((r) => r.name);
  const next = reached ? 'Back to Finish by hand →'
    : post.state === 'done' && failed.length ? `Continue without ${failed.length > 1 ? `${failed.slice(0, -1).join(', ')} and ${failed.at(-1)}` : failed[0]} →`
    : 'Next: Finish by hand →';
  // While a post that goes now is still out (and the laptop is there to say so), there's nothing to press yet.
  const waiting = !reached && post.state !== 'done' && connected;
  const steps = (
    <Text style={styles.steps}>
      ✓ Write — {view === 'cards'
        ? <Text style={styles.stepLink} onPress={() => setView('review')}>✓ Review</Text>
        : <Text style={styles.stepNow}>2 Review</Text>} — {view === 'cards' ? <Text style={styles.stepNow}>3 Finish by hand</Text> : 'Finish by hand'}
    </Text>
  );
  if (view === 'review') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
          {steps}
          <PostSummary post={post} />
          <Text style={styles.note}>{reached ? "As it went out. It can't be changed now." : "The post can't be changed while it goes out."}</Text>
        </ScrollView>
        <View style={styles.dock}>
          {post.state === 'done' ? <Results post={post} />
            : post.when?.mode === 'now' ? <Posting post={post} live={live} connected={connected} />
            : <Text style={styles.ok}>✓ {statusOf(post, paired, connected)}</Text>}
          {waiting ? null : <Button label={next} onPress={toCards} />}
        </View>
      </Screen>
    );
  }
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
        {steps}
        <Summary post={post} paired={paired} connected={connected} onLook={() => setView('review')} />
        <FinishCards post={post} drawSlides={drawSlides} onSave={onSave} />
        <Button kind="secondary" label={closeLabel} onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: '700', fontSize: 18, color: colors.text },
  bar: { height: 5, borderRadius: 3, backgroundColor: colors.accentSoft },
  heading: { flex: 1, fontWeight: '700', fontSize: 16, color: colors.text },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  note: { color: colors.muted },
  line: { color: colors.text },
  ok: { color: colors.ok, fontWeight: '600' },
  problem: { color: colors.danger },
  link: { color: colors.accent, textDecorationLine: 'underline' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  marks: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  closedCard: { borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10 },
  closedName: { flex: 1, fontWeight: '700', fontSize: 15, color: colors.text },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  numText: { fontSize: 13, fontWeight: '700', color: colors.accent },
  stepBody: { flex: 1, gap: 8 },
  stepTitle: { fontWeight: '600', fontSize: 15, color: colors.text },
  stepActions: { gap: 8 },
  sumCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14, gap: 8 },
  cap: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: colors.muted },
  platformRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dock: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, gap: 10, backgroundColor: '#fff', marginBottom: 12 },
  line3: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, gap: 10, backgroundColor: colors.soft },
  stepLink: { fontSize: 12, color: colors.accent, textDecorationLine: 'underline' },
  card: { borderWidth: 1.5, borderColor: colors.accent, borderRadius: 14, padding: 14, gap: 12, backgroundColor: '#fff' },
  doneCard: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft, flexDirection: 'row', alignItems: 'center', gap: 10 },
  doneName: { flex: 1, fontWeight: '600', color: colors.muted },
  ask: { backgroundColor: colors.accentSoft, borderRadius: 10, padding: 12, gap: 8 },
  askText: { fontWeight: '600', color: colors.text },
  steps: { fontSize: 12, color: colors.muted },
  stepNow: { fontSize: 12, fontWeight: '700', color: colors.accent },
});
