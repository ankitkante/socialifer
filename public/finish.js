// "Finish by hand", step 3 of a post: a checklist of what's left to post by hand. Shared by the web page, the
// server and the phone app. Plain data and functions: no page code here.
//
// The checklist is post.finish = { cards: [ids], marks: { [id]: 'posted' | 'skipped' } }. cards are the by-hand
// platforms when the post was made; platforms' own items (result.todo: YouTube's "make it public") join once their
// results are in, with the platform's id. A card without a mark is still to do.

// Platforms the app can't post to: Substack and Reddit have no usable API (see AGENTS.md), and Instagram joins
// them while it's paused (platforms/instagram.js). Every one shows on every post, each with Not this time.
export const BY_HAND = [
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/' },
  { id: 'substack', name: 'Substack', url: 'https://substack.com/' },
  { id: 'reddit', name: 'Reddit', url: 'https://www.reddit.com/' },
];

export const MARKS = ['posted', 'skipped'];

// The by-hand platforms for a new post, given what /api/platforms says (platforms: [{ id, paused }]).
export const byHandIds = (platforms) => BY_HAND
  .filter((b) => b.id !== 'instagram' || platforms.some((p) => p.id === 'instagram' && p.paused))
  .map((b) => b.id);

// The post's cards in order, each { id, name, url?, todo?, mark }. Posts from before the checklist have none.
export function finishCards(post) {
  const finish = post?.finish;
  if (!finish) return [];
  const byHand = finish.cards.map((id) => BY_HAND.find((b) => b.id === id)).filter(Boolean);
  const todos = (post.results ?? []).filter((r) => r.ok && r.todo).map((r) => ({ id: r.id, name: r.name, todo: r.todo }));
  return [...byHand, ...todos].map((c) => ({ ...c, mark: finish.marks?.[c.id] ?? null }));
}

export const cardsLeft = (post) => finishCards(post).filter((c) => !c.mark);

// "Finish by hand · 2 of 3 left" for lists; '' when there's nothing left (or no checklist).
export function finishLabel(post) {
  const cards = finishCards(post);
  const left = cards.filter((c) => !c.mark).length;
  return left ? `Finish by hand · ${left} of ${cards.length} left` : '';
}
