// Every post: the phone's own (draft, ready, on the laptop, finished) and the laptop's others (from the web page,
// or from another copy of the app), from its last schedule, so they show offline too. Filter pills as on the web
// page's Posts (status, and where it was written: a filter each, as Gmail and Drive do), plus Drafts, which stay on the phone they were written on.
// Long press selects the phone's own posts to delete (one or several) or, for one post, to duplicate; the laptop's
// others open their details, as in Calendar. The round ＋ button starts a new post.
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { Checkbox, Chip, FAB, IconButton, Menu } from 'react-native-paper';
import { Button, Screen, colors, Text, useToast } from './ui';
import { tunnelProblem } from './status';
import { BrandMark, PostLogo } from './Logo';
import { finishText } from './Finish';
import { PostSheet, snippet, statusOf } from './Calendar';
import { whenLabel } from './When';
import { canDeleteState, copyPost, deleteByHand } from './store';
import { log, short } from './log';

// The post's state, then what's left to post by hand (Finish.js) once Post was tapped.
function statusLine(post, live) {
  const left = finishText(post);
  const line = stateLine(post, live);
  return left ? `${line} · ${left}` : line;
}

function stateLine(post, live) {
  if (post.state === 'draft') return post.error ? `Draft · the laptop refused it: ${post.error}` : 'Draft';
  if (post.state === 'ready') {
    const at = post.when?.mode === 'picked' ? ` · for ${whenLabel(post.when.at)}` : '';
    return `Ready${at} · goes to the laptop when connected`;
  }
  if (post.state === 'sending') {
    const progress = post.files ? `Sending to laptop · ${post.sent ?? 0} of ${post.files} files` : 'Sending to laptop';
    return post.retryError ? `${progress} · last try failed: ${post.retryError}` : progress;
  }
  if (post.state === 'handed') {
    const info = live?.[post.id];
    if (info?.state === 'posting') {
      const steps = Object.values(info.steps ?? {}).map((s) => s.step).filter(Boolean);
      return `Posting${steps.length ? ` · ${steps[0]}` : '…'}`;
    }
    return post.at > Date.now() ? `On the laptop · goes out ${whenLabel(post.at)}` : 'On the laptop · going out now';
  }
  if (post.state === 'cancelled') return "Cancelled · it didn't go out";
  const ok = (post.results ?? []).filter((r) => r.ok).length;
  const failed = (post.results ?? []).length - ok;
  return `Finished · ${ok} posted${failed ? `, ${failed} failed` : ''}`;
}

// A laptop post that isn't on this phone: its status as Calendar says it, and where it came from.
function laptopLine(p) {
  const status = statusOf(p);
  const time = Number.isFinite(p.postedAt ?? p.at) ? `${whenLabel(p.postedAt ?? p.at)} · ` : '';
  return `${time}${status.text}${p.source === 'web' ? ' · from the web page' : ''}`;
}

// Sections as in the Scheduling mockup's Posts tab (Drafts, Waiting, Finished), plus Cancelled; they're also the
// status pills. Phone states: draft, ready, sending, handed, done, cancelled; the laptop's: receiving, waiting,
// posting, done, unknown, cancelled. Ready posts (not sent yet) count as Waiting.
const SECTIONS = [
  ['drafts', 'Drafts', (p) => p.state === 'draft'],
  ['waiting', 'Waiting', (p) => ['ready', 'sending', 'handed', 'receiving', 'waiting', 'posting'].includes(p.state)],
  ['finished', 'Finished', (p) => p.state === 'done' || p.state === 'unknown'],
  ['cancelled', 'Cancelled', (p) => p.state === 'cancelled'],
];
const SOURCES = [
  ['all', 'All', () => true],
  ['web', 'Web page', (p) => p.source === 'web'],
  ['phone', 'App', (p) => p.source !== 'web'],
];
// When a post goes or went out, for the order within a section: waiting soonest first, the rest newest first.
const timeOfItem = (p) => (p.fromLaptop ? p.postedAt ?? p.at : p.finishedAt ?? p.at ?? p.when?.at ?? p.updatedAt ?? p.createdAt) ?? 0;

// A filter: Paper's filter chip, "Status: All", selected (with its tick) while it narrows the list, opening
// Paper's Menu in the app's theme, each choice with how many posts it has.
function FilterMenu({ title, list, current, onPick, count }) {
  const [open, setOpen] = useState(false);
  const label = list.find(([id]) => id === current)?.[1];
  return (
    <Menu
      visible={open}
      onDismiss={() => setOpen(false)}
      anchorPosition="bottom"
      anchor={(
        <Chip
          mode="outlined"
          selected={current !== 'all'}
          showSelectedOverlay
          onPress={() => setOpen(true)}
          closeIcon="menu-down"
          onClose={() => setOpen(true)}
          accessibilityLabel={`${title}: ${label}`}
        >
          {title}: {label}
        </Chip>
      )}
    >
      {list.map(([id, name]) => (
        <Menu.Item
          key={id}
          title={id === 'all' ? name : `${name} · ${count(id)}`}
          trailingIcon={id === current ? 'check' : undefined}
          onPress={() => { setOpen(false); onPick(id); }}
        />
      ))}
    </Menu>
  );
}

// onAct(post, 'delete'): deletes a post the laptop has, everywhere.
export default function Posts({ posts, live, platforms, connection, schedule, act, onWatch, onAct, onOpen, onNew, onPair, onPairNow, onChange }) {
  const tunnel = connection.state === 'connected' ? tunnelProblem(connection.status, platforms) : null;
  const [openId, setOpenId] = useState(null);
  const [selected, setSelected] = useState(null); // null, or the ids picked for deleting
  const toast = useToast();
  const [status, setStatus] = useState('all');
  const [source, setSource] = useState('all');
  // The laptop's posts this phone doesn't have: not its own (matched by sendId), nor its own not sent yet.
  const mine = new Set(posts.map((p) => p.sendId).filter(Boolean));
  const others = (schedule?.posts ?? []).filter((p) => !p.onPhone && !mine.has(p.id)).map((p) => ({ ...p, fromLaptop: true }));
  const everything = [...posts, ...others];
  const open = (schedule?.posts ?? []).find((p) => p.id === openId);
  const selecting = selected !== null;

  // Back leaves selecting first.
  useEffect(() => {
    if (!selecting) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setSelected(null); return true; });
    return () => sub.remove();
  }, [selecting]);

  const toggle = (post) => {
    const next = selected?.includes(post.id) ? selected.filter((id) => id !== post.id) : [...(selected ?? []), post.id];
    setSelected(next.length ? next : null);
  };
  // One post only, and not once its media copies are gone (as on the post's own screen).
  const single = selected?.length === 1 ? posts.find((p) => p.id === selected[0]) : null;
  const canCopy = single && !single.mediaRemoved && (single.text.trim() || single.media.length);
  const duplicate = () => {
    copyPost(single, single.platforms, { fresh: true });
    log(`${single.sendId ? `Post ${short(single.sendId)}` : 'A draft'}: duplicated into a new draft`);
    setSelected(null);
    onChange();
    toast("Copy made. It's at the top of the list.");
  };
  // Drafts and ready posts are deleted here; posts the laptop has are deleted everywhere (needs the laptop). A post
  // part-way through being sent can be selected (to duplicate) but not deleted.
  const onLaptop = (p) => p?.sendId && ['handed', 'done', 'cancelled'].includes(p.state);
  const deletable = (selected ?? []).some((id) => { const p = posts.find((x) => x.id === id); return canDeleteState(p?.state) || onLaptop(p); });
  const remove = async () => {
    const picked = selected.map((id) => posts.find((p) => p.id === id)).filter(Boolean);
    setSelected(null);
    let gone = 0;
    let kept = 0;
    for (const p of picked) {
      if (!onLaptop(p)) { if (deleteByHand(p.id)) gone++; else kept++; continue; }
      if (connection.state !== 'connected') { kept++; continue; }
      try { await onAct(p, 'delete'); gone++; } catch { kept++; }
    }
    onChange();
    toast(kept
      ? `Deleted ${gone}. ${kept} couldn't be deleted now: ${connection.state === 'connected' ? 'still being sent' : 'connect to the laptop to delete posts it has'}.`
      : `Deleted ${gone} post${gone > 1 ? 's' : ''}.`);
  };
  const statusPills = [['all', 'All'], ...SECTIONS];
  const testOf = (list, id) => (id === 'all' ? () => true : list.find(([key]) => key === id)[2]);
  const bySource = testOf(SOURCES, source);
  const byStatus = testOf(SECTIONS, status);
  const sections = SECTIONS
    .map(([id, title, test]) => {
      const data = everything.filter((p) => test(p) && byStatus(p) && bySource(p));
      data.sort(id === 'waiting' ? (a, b) => timeOfItem(a) - timeOfItem(b) : id === 'drafts' ? () => 0 : (a, b) => timeOfItem(b) - timeOfItem(a));
      return { title, data };
    })
    .filter((section) => section.data.length);

  return (
    <Screen>
      {selecting ? (
        <View style={styles.header}>
          <View style={styles.brand}>
            <IconButton icon="close" accessibilityLabel="Stop selecting" onPress={() => setSelected(null)} style={{ margin: 0 }} />
            <Text style={styles.title}>{selected.length} selected</Text>
          </View>
          <View style={styles.brand}>
            {canCopy ? <Button kind="secondary" icon="content-copy" label="Duplicate" compact onPress={duplicate} /> : null}
            {deletable ? <Button kind="danger" icon="delete-outline" label="Delete" compact onPress={remove} /> : null}
          </View>
        </View>
      ) : (
        <View style={styles.header}>
          <View style={styles.brand}>
            {/* The mark before every tab's title keeps the brand on each screen (decided 2026-11-19). */}
            <BrandMark size={24} />
            <Text style={styles.title}>Posts</Text>
          </View>
          <Pressable onPress={onPair} hitSlop={8}><Text style={styles.link}>Laptop ›</Text></Pressable>
        </View>
      )}
      {connection.state === 'unpaired' ? (
        // Posts can still be written and saved; they wait on the phone until it's paired.
        <Pressable onPress={onPairNow} accessibilityRole="button" style={styles.unpaired}>
          <Text style={styles.unpairedText}>
            This phone isn't paired with your laptop yet, so posts stay here and nothing goes out. <Text style={styles.unpairedLink}>Pair now ›</Text>
          </Text>
        </Pressable>
      ) : (
        <Text style={[styles.connection, connection.state === 'connected' ? (tunnel ? styles.warn : styles.on) : styles.off]}>
          {connection.state === 'connected' ? `● Connected to laptop${tunnel ? ` · ${tunnel}` : ''}` : connection.state === 'checking' ? '○ Looking for the laptop…' : `○ ${connection.message}`}
        </Text>
      )}
      <SectionList
        sections={sections}
        keyExtractor={(p) => p.id}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <Text style={styles.group}>{section.title.toUpperCase()} · {section.data.length}</Text>}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 96 }}
        ListEmptyComponent={everything.length ? <Text style={[styles.empty, { marginTop: 24 }]}>Nothing here.</Text> : (
          <View style={styles.emptyBox}>
            <BrandMark size={56} />
            <Text style={styles.empty}>No posts yet. Tap ＋ to write one.</Text>
          </View>
        )}
        ListHeaderComponent={everything.length ? (
          <View style={{ gap: 8 }}>
            <View style={styles.pills}>
              <FilterMenu title="Status" list={statusPills} current={status} onPick={setStatus} count={(id) => everything.filter((p) => testOf(SECTIONS, id)(p) && bySource(p)).length} />
              <FilterMenu title="From" list={SOURCES} current={source} onPick={setSource} count={(id) => everything.filter((p) => testOf(SOURCES, id)(p) && byStatus(p)).length} />
            </View>
            {/* Offline, the laptop's posts are as of its last schedule. */}
            {others.length > 0 && connection.state !== 'connected' && schedule?.at
              ? <Text style={styles.status}>Laptop not connected · its posts as of {whenLabel(schedule.at)}</Text>
              : null}
          </View>
        ) : null}
        renderItem={({ item }) => {
          if (item.fromLaptop) {
            return (
              <Pressable style={styles.row} onPress={() => (selecting ? null : setOpenId(item.id))}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.logos}>
                    {item.platforms.map((id) => {
                      const failed = item.state === 'done' && (item.results ?? []).some((r) => r.id === id && !r.ok);
                      const name = platforms.find((p) => p.id === id)?.name ?? id;
                      return <PostLogo key={id} id={id} platforms={platforms} options={item.options?.[id]} name={failed ? `${name}: failed` : name} color={failed ? colors.line : undefined} />;
                    })}
                  </View>
                  <Text style={styles.text} numberOfLines={2}>{snippet(item)}</Text>
                  <Text style={[styles.status, statusOf(item).tone === 'fail' && { color: colors.danger }]}>{laptopLine(item)}</Text>
                </View>
              </Pressable>
            );
          }
          const on = selected?.includes(item.id);
          return (
            <Pressable
              style={[styles.row, on && styles.rowOn]}
              onPress={() => (selecting ? toggle(item) : onOpen(item))}
              onLongPress={() => toggle(item)}
              accessibilityState={selecting ? { checked: on } : undefined}
              accessibilityHint={selecting ? undefined : 'Long press to select for deleting'}
            >
              {selecting ? <Checkbox.Android status={on ? 'checked' : 'unchecked'} color={colors.accent} onPress={() => toggle(item)} /> : null}
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.logos}>
                  {item.platforms.map((id) => {
                    // A platform that failed is greyed; the status line below says how many.
                    const failed = item.state === 'done' && (item.results ?? []).some((r) => r.id === id && !r.ok);
                    const name = platforms.find((p) => p.id === id)?.name ?? id;
                    return <PostLogo key={id} id={id} platforms={platforms} options={item.options?.[id]} name={failed ? `${name}: failed` : name} color={failed ? colors.line : undefined} />;
                  })}
                </View>
                <Text style={styles.text} numberOfLines={2}>{item.text.trim() || (item.media.length ? `${item.media.length} file${item.media.length > 1 ? 's' : ''}` : '(empty)')}</Text>
                <Text style={[styles.status, item.state === 'done' && (item.results ?? []).some((r) => !r.ok) && { color: colors.danger }]}>
                  {statusLine(item, live)}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      {selecting ? null : <FAB icon="plus" label={posts.length ? undefined : 'New post'} accessibilityLabel="New post" onPress={onNew} style={styles.fab} color="#fff" />}
      {open ? <PostSheet p={open} posts={schedule.posts} platforms={platforms} connected={connection.state === 'connected'} act={act} onWatch={onWatch} onClose={() => setOpenId(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: colors.text },
  link: { fontSize: 15, color: colors.accent, fontWeight: '500' },
  connection: { marginTop: 6, fontSize: 13 },
  on: { color: colors.ok },
  off: { color: colors.muted },
  warn: { color: colors.warn },
  unpaired: { marginTop: 8, backgroundColor: '#fdecee', borderWidth: 1, borderColor: '#e8a3ab', borderRadius: 10, padding: 10 },
  unpairedText: { fontSize: 13, color: colors.danger },
  unpairedLink: { fontWeight: '600', textDecorationLine: 'underline' },
  emptyBox: { alignItems: 'center', gap: 12, marginTop: 48 },
  empty: { color: colors.muted, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowOn: { backgroundColor: colors.accentSoft },
  logos: { flexDirection: 'row', gap: 8 },
  text: { fontSize: 15, color: colors.text },
  status: { fontSize: 13, color: colors.muted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  group: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.5, paddingTop: 16, paddingBottom: 4 },
  fab: { position: 'absolute', right: 16, bottom: 16, backgroundColor: colors.accent },
});
