// "Finish by hand": what's left to do by hand after posting. Posting on Substack and Reddit, which have no API (see AGENTS.md),
// and platforms' own items from their results (YouTube: make a private video public in YouTube Studio).
// The dialog opens right after Post (once the post is on the laptop, or saved here when the laptop isn't
// around), before any results, so it covers Substack and Reddit only. The finished post shows everything until Done.
import { useState } from 'react';
import { Linking, Modal, Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { loadPlatforms, mediaFile } from './store';
import { log, short } from './log';
import { Button, colors, Text } from './ui';
import { whenLabel } from './When';

const isVideo = (item) => item.type.startsWith('video/');

// Platforms' items still open: post.todoDone is set by the finished post's Done.
export const todosOf = (post) => (post.todoDone ? [] : (post.results ?? []).filter((r) => r.ok && r.todo).map((r) => r.todo));
export const needsFinishing = (post) => (post.results ?? []).some((r) => r.ok) && (!post.substackDone || todosOf(post).length > 0);

// Substack and Reddit have no API for this app (see AGENTS.md), so each gets a part with much the same buttons.
const BY_HAND = [
  // No Open: Share text already opens Substack's app with the text in it.
  { name: 'Substack', share: true },
  // Reddit's home, which Android opens in Reddit's app. Its user/me link (your own profile) opened only in the
  // browser (tested 2026-11-29), so it isn't used. To post to your profile, open it in Reddit's app and use Create there.
  // No Share buttons: shared text and photos open Reddit's plain Create, which posts only to communities, not
  // your profile (tested 2026-11-29). Photos are added from the gallery inside Reddit's app instead.
  { name: 'Reddit', url: 'https://www.reddit.com/', share: false },
];

// Instagram joins them while the laptop has it paused (platforms/instagram.js). Like Reddit: open the app, then
// copy the text and add the photos and videos from the gallery there (sharing into Instagram hasn't been tried).
const INSTAGRAM = { name: 'Instagram', url: 'https://www.instagram.com/', share: false, why: 'Instagram is paused in this app (Meta restricted the business account)' };
const byHand = () => (loadPlatforms().some((p) => p.id === 'instagram' && p.paused) ? [...BY_HAND, INSTAGRAM] : BY_HAND);

// Share text (Android's share sheet: pick the platform's app and the text is already in it, decided 2026-11-19, so
// text posts reach Substack too), Copy text, Share for each photo, and Open (Reddit only). Videos aren't shared: Substack's app
// isn't offered for them in the share sheet, so they're picked from the gallery inside the platform's app instead.
function ByHandPart({ post, name, url, share: canShare, why }) {
  // Shown in the part itself: a snackbar would sit behind the Finish by hand dialog.
  const [copied, setCopied] = useState(false);
  const media = post.mediaRemoved ? [] : post.media;
  const photos = canShare ? media.filter((item) => !isVideo(item)) : [];
  // Added from the gallery inside the platform's app: videos, and photos too without Share.
  const fromGallery = post.media.filter((item) => !canShare || isVideo(item));
  const s = fromGallery.length > 1 ? 's' : '';
  const galleryWord = fromGallery.every(isVideo) ? `video${s}` : fromGallery.some(isVideo) ? 'photos and videos' : `photo${s}`;
  const copy = async () => {
    await Clipboard.setStringAsync(post.text);
    log(`Post ${short(post.sendId)}: text copied for ${name}`);
  };
  // The full text goes to Android as shared text, but Substack's app has opened empty for posts with several
  // paragraphs (2026-11-20), so it's copied too: if the app opens empty, paste it.
  const shareText = async () => {
    await Clipboard.setStringAsync(post.text);
    setCopied(true);
    await Share.share({ message: post.text });
    log(`Post ${short(post.sendId)}: text shared (and copied) for ${name}`);
  };
  const share = async (item) => {
    if (!(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(mediaFile(post, item).uri, { mimeType: item.type, dialogTitle: `Share to ${name}` });
  };
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.heading}>Post this on {name} too</Text>
      <Text style={styles.note}>
        {why ?? `${name} has no way for this app to post`}, so {canShare ? `copy the text, or share it to ${name}'s app` : 'copy the text'}{photos.length ? ', and share the photos' : ''}.
        {fromGallery.length ? ` Add the ${galleryWord} from your gallery inside ${name}'s app.` : ''}
      </Text>
      <View style={styles.row}>
        {post.text.trim() ? <Button kind="secondary" icon="content-copy" label="Copy text" onPress={copy} /> : null}
        {canShare && post.text.trim() ? <Button kind="secondary" icon="share-variant" label="Share text" onPress={shareText} /> : null}
        {photos.map((item, i) => (
          <Button key={item.file} kind="secondary" label={photos.length > 1 ? `Share photo ${i + 1}` : 'Share photo'} onPress={() => share(item)} />
        ))}
        {url ? <Button kind="secondary" icon="open-in-new" label={`Open ${name}`} onPress={() => Linking.openURL(url)} /> : null}
      </View>
      {copied ? <Text style={styles.note}>The text is copied too. If {name} opens empty, paste it there.</Text> : null}
    </View>
  );
}

// note: an extra line, e.g. that YouTube's link comes later. onDone: Done was tapped.
export function FinishByHand({ post, note, onDone }) {
  const todos = todosOf(post);
  const done = () => {
    onDone();
    log(`Post ${short(post.sendId)}: finish by hand marked done`);
  };
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.title}>Finish by hand</Text>
      {todos.map((t) => (
        <View key={t.url} style={{ gap: 8 }}>
          <Text style={styles.note}>{t.text}</Text>
          <Button kind="secondary" label={t.label} onPress={() => Linking.openURL(t.url)} />
        </View>
      ))}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {post.substackDone ? null : byHand().map((p) => <ByHandPart key={p.name} post={post} {...p} />)}
      <Button label="Done" onPress={done} />
    </View>
  );
}

// A private YouTube video is only uploaded later, so its Studio link can't be in the dialog yet.
function youtubeNote(post) {
  const yt = post.options?.youtube;
  // A video for a time you picked goes public by itself then.
  if (post.results || !post.platforms.includes('youtube') || !post.media.some(isVideo) || yt?.publishAt || post.when?.mode === 'picked') return null;
  return (yt?.privacy ?? 'private') === 'private'
    ? 'YouTube: the video goes up private. Once it\'s posted, this post shows a link to make it public.'
    : null;
}

// Closes only with Done, so it can't be dismissed by accident: the back button does nothing.
// paired: false while the phone has never been paired, so the post can't go anywhere yet.
export function FinishByHandDialog({ post, paired, onDone }) {
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.status}>
            {post.state === 'done' ? '✓ Posted.'
              : post.state === 'handed' ? (post.at > Date.now() ? `✓ On the laptop. It goes out ${whenLabel(post.at)}.` : '✓ Posting now.')
              : paired ? '✓ Saved. It goes to your laptop when they\'re on the same Wi-Fi.'
              : '✓ Saved on this phone. Pair with your laptop to send it.'}
          </Text>
          <FinishByHand post={post} note={youtubeNote(post)} onDone={onDone} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: '600', fontSize: 16, color: colors.text },
  heading: { fontWeight: '600', color: colors.text },
  note: { color: colors.muted },
  status: { color: colors.ok, fontWeight: '500' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: colors.bg, borderRadius: 12, padding: 20, gap: 12 },
});
