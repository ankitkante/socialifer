// Step 3, "Finish by hand" (public/finish.js has the list): after Post, a card for each platform posted by hand, each
// marked Posted or Not this time, kept on the phone's post so Posts shows what's left. Before the cards, a post that
// goes now while the laptop is connected waits for its results (one thing at a time); otherwise the cards come
// straight away, as for a scheduled post. Design: the "Instagram by hand mockup" artifact (docs/backlog.md).
import { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Album, Asset, requestPermissionsAsync } from 'expo-media-library';
import { byHandIds, finishCards } from '../../public/finish.js';
import { FIELDS, savedOr } from '../../public/fields.js';
import { loadPlatforms, loadSettings, mediaFile, saveSettings } from './store';
import { BackgroundPicker, StylePicker, TextSlides } from './Slides';
import { log, short } from './log';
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

// Each platform's buttons, as before the checklist: Substack takes shared text and photos (its app opens with them);
// Reddit and Instagram open their app, and the text is pasted there (shared text opens Reddit's plain Create, which
// posts only to communities, tested 2026-11-29). Videos are added from the gallery inside the platform's app.
function Steps({ post, card, drawSlides, onSave, onOpen }) {
  const text = post.text.trim();
  const media = post.mediaRemoved ? [] : post.media;
  const [copied, setCopied] = useState(false);
  if (card.todo) {
    return <Button kind="secondary" icon="open-in-new" label={card.todo.label} onPress={() => { onOpen(); Linking.openURL(card.todo.url); }} />;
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
  return (
    <View style={{ gap: 10 }}>
      {slides ? <InstagramSlides post={post} drawSlides={drawSlides} onSave={onSave} /> : null}
      {fromGallery.length ? <Text style={styles.note}>Add the {fromGallery.length > 1 ? `${fromGallery.length} files` : 'file'} from your gallery inside {card.name}'s app.</Text> : null}
      <View style={styles.row}>
        {text ? <Button kind="secondary" icon="content-copy" label={`Copy ${caption}`} onPress={copy} /> : null}
        {canShare && text ? <Button kind="secondary" icon="share-variant" label="Share text" onPress={shareText} /> : null}
        {photos.map((item, i) => (
          <Button key={item.file} kind="secondary" label={photos.length > 1 ? `Share photo ${i + 1}` : 'Share photo'} onPress={() => sharePhoto(item)} />
        ))}
        {card.url && !canShare ? <Button kind="secondary" icon="open-in-new" label={`Open ${card.name}`} onPress={() => { onOpen(); Linking.openURL(card.url); }} /> : null}
      </View>
      {copied ? <Text style={styles.note}>Copied. If {card.name} opens empty, paste it there.</Text> : null}
    </View>
  );
}

function Card({ post, card, asking, drawSlides, onSave, onMark, onOpen, onNotYet }) {
  if (card.mark) {
    return (
      <View style={[styles.card, styles.doneCard]}>
        <Text style={styles.doneName}>{card.name}</Text>
        <Text style={card.mark === 'posted' ? styles.ok : styles.note}>{card.mark === 'posted' ? (card.todo ? '✓ Done' : '✓ Posted') : 'Not this time'}</Text>
        <Button kind="secondary" compact label="Undo" onPress={() => onMark({ [card.id]: null })} />
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>{card.todo ? `${card.name}: ${card.todo.text}` : `Post this on ${card.name}`}</Text>
      {asking ? (
        <View style={styles.ask}>
          <Text style={styles.askText}>Back from {card.name}. Did you {card.todo ? 'do it' : 'post it'}?</Text>
          <View style={styles.row}>
            <Button label="Yes, mark as posted" onPress={() => onMark({ [card.id]: 'posted' })} />
            <Button kind="secondary" label="Not yet" onPress={onNotYet} />
          </View>
        </View>
      ) : null}
      <Steps post={post} card={card} drawSlides={drawSlides} onSave={onSave} onOpen={onOpen} />
      <View style={[styles.row, styles.marks]}>
        <Button label={card.todo ? 'Mark as done' : 'Mark as posted'} onPress={() => onMark({ [card.id]: 'posted' })} />
        <Button kind="secondary" label="Not this time" onPress={() => onMark({ [card.id]: 'skipped' })} />
      </View>
    </View>
  );
}

// The cards themselves; also inside a finished post (Compose's Finished).
export function FinishCards({ post: given, drawSlides, onSave }) {
  const post = withFinish(given);
  const cards = finishCards(post);
  const opened = useRef(null);
  const [asking, setAsking] = useState(null);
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
    log(`Post ${short(post.sendId ?? post.id)}: finish by hand: ${Object.entries(marks).map(([id, v]) => `${id} ${v ?? 'undone'}`).join(', ')}`);
  };
  const left = cards.filter((c) => !c.mark);
  if (!cards.length) return <Text style={styles.note}>Nothing to post by hand for this one.</Text>;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head}>
        <Text style={styles.title}>Finish by hand</Text>
        <Text style={styles.note}>{cards.length - left.length} of {cards.length} done</Text>
      </View>
      {cards.map((card) => (
        <Card key={card.id} post={post} card={card} asking={asking === card.id} drawSlides={drawSlides} onSave={onSave} onMark={mark}
          onOpen={() => { opened.current = card.id; setAsking(null); }} onNotYet={() => setAsking(null)} />
      ))}
      {left.length ? <Button kind="secondary" label="Skip the rest" onPress={() => mark(Object.fromEntries(left.map((c) => [c.id, 'skipped'])))} /> : <Text style={styles.ok}>✓ All done.</Text>}
      {left.length ? <Text style={styles.note}>Leaving keeps what's left on this post in Posts, so you can finish later.</Text> : null}
    </View>
  );
}

// ---- The screen after Post ----

// What the laptop is doing with each platform, while the post is out.
function Posting({ post, live, connected, onContinue }) {
  const steps = live?.steps ?? {};
  const where = { ready: 'Waiting to go to the laptop', sending: 'Sending to the laptop', handed: 'On the laptop, posting soon' }[post.state] ?? '';
  const nameOf = (id) => loadPlatforms().find((p) => p.id === id)?.name ?? id;
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.title}>Posting…</Text>
      {post.platforms.map((id) => (
        <Text key={id} style={styles.line}>… {nameOf(id)}: {steps[id]?.step ?? where}{typeof steps[id]?.progress === 'number' ? ` · ${Math.round(steps[id].progress * 100)}%` : ''}</Text>
      ))}
      {connected ? null : (
        <>
          <Text style={styles.note}>The laptop isn't connected. The results come once it's back on the same Wi-Fi.</Text>
          <Button kind="secondary" label="Continue to Finish by hand" onPress={onContinue} />
        </>
      )}
    </View>
  );
}

function Results({ post, onContinue }) {
  const results = post.results ?? [];
  const failed = results.filter((r) => !r.ok);
  const names = failed.map((r) => r.name);
  return (
    <View style={{ gap: 10 }}>
      <Text style={[styles.title, failed.length ? styles.problem : styles.ok]}>
        {failed.length ? `${failed.length} of ${results.length} didn't post` : `Posted to ${results.length} platform${results.length > 1 ? 's' : ''}`}
      </Text>
      {results.map((r) => (
        <View key={r.id}>
          <Text style={r.ok ? styles.ok : styles.problem}>{r.ok ? '✓' : '✕'} {r.name}{r.ok ? '' : `: ${r.error}`}</Text>
          {r.ok && r.url ? <Text style={styles.link} onPress={() => Linking.openURL(r.url)}>View post</Text> : null}
        </View>
      ))}
      {failed.length ? <Text style={styles.note}>To try again, open the post later and use Send again.</Text> : null}
      <Button label={failed.length ? `Continue without ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} →` : 'Next: Finish by hand →'} onPress={onContinue} />
    </View>
  );
}

// Full screen after Post. waitFirst: the post goes now and the laptop was connected, so its results come first.
export function FinishScreen({ post, live, connected, paired, waitFirst, drawSlides, onSave, onClose }) {
  const [cards, setCards] = useState(!waitFirst);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);
  const status = post.state === 'handed' ? (post.at > Date.now() ? '✓ On the laptop. It goes out at its time.' : '✓ Posting now.')
    : post.state !== 'ready' && post.state !== 'sending' ? null
    : !paired ? '✓ Saved on this phone. Pair with your laptop to send it.'
    : connected ? '✓ Sending to the laptop.' : "✓ Saved. It goes to your laptop when they're on the same Wi-Fi.";
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
        <Text style={styles.steps}>✓ Write — {cards ? '✓ Review — ' : ''}<Text style={styles.stepNow}>{cards ? '3 Finish by hand' : 'Review: posting'}</Text></Text>
        {!cards && post.state !== 'done' ? <Posting post={post} live={live} connected={connected} onContinue={() => setCards(true)} /> : null}
        {!cards && post.state === 'done' ? <Results post={post} onContinue={() => setCards(true)} /> : null}
        {cards && status ? <Text style={styles.ok}>{status}</Text> : null}
        {cards ? <FinishCards post={post} drawSlides={drawSlides} onSave={onSave} /> : null}
        {cards ? <Button kind="secondary" label="Next post" onPress={onClose} /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: '700', fontSize: 18, color: colors.text },
  heading: { fontWeight: '600', fontSize: 15, color: colors.text },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  note: { color: colors.muted },
  line: { color: colors.text },
  ok: { color: colors.ok, fontWeight: '600' },
  problem: { color: colors.danger },
  link: { color: colors.accent, textDecorationLine: 'underline' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  marks: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  card: { borderWidth: 1.5, borderColor: colors.accent, borderRadius: 14, padding: 14, gap: 12, backgroundColor: '#fff' },
  doneCard: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft, flexDirection: 'row', alignItems: 'center', gap: 10 },
  doneName: { flex: 1, fontWeight: '600', color: colors.muted },
  ask: { backgroundColor: colors.accentSoft, borderRadius: 10, padding: 12, gap: 8 },
  askText: { fontWeight: '600', color: colors.text },
  steps: { fontSize: 12, color: colors.muted },
  stepNow: { fontSize: 12, fontWeight: '700', color: colors.accent },
});
