# Scheduling

Built 2026-11-18 on `feature/scheduling`, from the "Scheduling mockup" artifact, https://claude.ai/artifact/CqDbwARqdQ1H9tKemwL8ch (private to the user; flow C: Write, then Review and post). Not yet tested live: see [testing.md](testing.md).

## Rules

- **Three ways to post:** **Next free time** (the laptop picks), **Pick a time** (you pick) or **Immediately** (`when: 'now'`: as soon as the laptop has it, whatever the posting hours and gaps), on the Review step of the web page and the app.
- **Posting hours:** 9 AM to 11 PM laptop time, for every post (`SCHEDULE` in `public/rules.js`). A post goes to all its platforms at once. A picked time outside them can't be scheduled (`outsideHours`; refused by the laptop too, except for a phone post whose time already passed, which is moved).
- **Pick a time starts** at the next free time at least 5 minutes ahead (`firstPick` in the app's `When.js`).
- **Text posts:** at least 3 hours apart (so at most 5 a day: 9 AM, 12, 3, 6 and 9 PM; the rest carry on from 9 AM the next day). A burst of text posts on one account looks like spam and risks the platforms' limits (2026-11-18); 1 hour until 2026-11-30, when a day's app posts reaching the laptop together went out an hour apart.
- **Image and video posts share one pace:** at least 4 hours between any two, and at most 2 image posts and 2 video posts a day.
- **Text next to an image or video post:** 1 hour apart, but only when they share a platform (an X text post and an X video). Otherwise they don't hold each other back. No other per-platform counting.
- **Checking the timing:** each finished post gets a `timing` line in `logs/server-YYYY-MM.log` (made, reached the laptop, scheduled for, posted, lateness), see [mobile.md](mobile.md).
- **Calendar (2026-11-19):** three looks only: **Scheduled** (plum), **Posted** (grey, ✓ or a red ✕) and **Cancelled** (grey, struck through); who picked the time, where it came from and "not sent yet" are in the post's details. An ⓘ explains them (no legend row). Posts at overlapping times sit side by side (`sideBySide` in `public/rules.js`). ‹ › change week; **This week** goes back to today. Web page: the mockup's week grid (days by hours) with a side panel. App: the week's days as buttons, then the chosen day's timeline.
- **Posts (2026-11-19, every post on both since 2026-11-29):** both list every post the laptop has, from the web page and the app, finished ones too, with two filter dropdowns, a dropdown each as Gmail and Drive do: Status (All · Drafts · Waiting · Finished · Cancelled; the app's ready posts count as Waiting) and From (All · Web page · App). The app also groups them in sections Drafts · Waiting · Finished · Cancelled. The app's laptop posts come from its last schedule, so they show offline ("Laptop not connected · its posts as of …"); those not on the phone open their details as in Calendar, without photos. Drafts stay on the device they were written on: the app's on the phone, the web page's on the laptop (below).
- **Several X accounts in lists:** Posts rows show the account's picture beside X's logo; Calendar names it, "X (@handle)".
- **Too close is a warning, not a block:** a picked time near another post shows the orange range on the day strip, the reason, and the next free time.
- **Laptop off:** posts only go out while the server runs. A post whose time passed while it was off (or asleep) moves to the next free time on start (`moveMissed` in `queue.js`), so missed text posts go 3 hours apart, not all at once.
- **YouTube at a picked time:** uploaded as soon as the laptop has the post, with YouTube's `publishAt`, so it goes public by itself; the other platforms wait for the time. With the laptop's next free time, YouTube is uploaded at that time like the others. YouTube's own Schedule field was removed.
- **Changing a waiting post:** Post now, Move, Edit (text and settings; files can't change) and Cancel. **Cancel** keeps the post as history (state `cancelled`, files deleted, no slot held). **Delete** works on any post, waiting or history: it removes the post's folder and keeps only its id in `POSTS_DIR/deleted.json`, so the phone removes its own copy on the next sync (`GET /app/schedule` returns `deleted`; `GET /app/posts?ids=` says `deleted`). Videos YouTube already has stay there, with a link to YouTube Studio. A post already on a platform is changed there: the details link to YouTube Studio. The app edits the text only; settings are edited on the web page.
- **App posts not yet on the laptop:** Calendar and the day strip also show the phone's posts that haven't been handed over (`withPhonePosts` in `src/Calendar.js`). A picked time is shown as is; for Next free time it's the phone's guess, since the laptop decides when the post arrives. Tapping one opens it in Write.
- **Finish by hand** (step 3) opens right after scheduling: work done by hand can't wait for a reminder, so it happens now.
- **Posting now from the web page** keeps the live progress panel (`POST /api/post`), and the post is saved as history afterwards.
- **Post now on a waiting post** (Calendar or Posts) opens step 2, Review, with the same progress rows, then "Next: Finish by hand →" (decided 2026-12-23; design: the "Post now progress mockup" artifact, https://claude.ai/artifact/VGUChZG5mXhFEyCuKPZFY3). Web: `renderProgress` in `byhand.js`; a post being posted opens there too. App: its own posts open `FinishScreen` with `waitFirst`; a web page's post stays in its sheet. The laptop's summary includes each platform's result as soon as it's in (`liveResults` in `queue.js`).
- **Refresh while posting:** the web page asks the laptop every 10 seconds while a post is going out, else every minute; the app checks every 5 seconds.

## How posts are saved

- **Where:** `POSTS_DIR`, by default `Socialifer/posts` in the user's home folder (`os.homedir()`), outside the project so `git clean` or a fresh clone can't delete it. Changing it: move the folder, set `POSTS_DIR`, restart. Posts in the old `queue/` folder move to the default folder once (not when `POSTS_DIR` is set).
- **One folder per post:** `<id>/post.json` (text, platforms, settings, `when`, `at`, state, results) and its files by number. Written to a temporary file, then renamed.
- **States:** receiving (phone files arriving) → waiting → posting → done, or unknown (cut off mid-posting, never retried).
- **Web posts:** on Schedule the server copies the uploads (media, thumbnail or cover, SRTs) into the post's folder, so the 24-hour upload cleanup can't touch them.
- **History:** a finished post's files are deleted; `post.json` stays forever. The phone's collect marks it `collected` instead of deleting it.
- **Never removed by the app:** a waiting post. The only automatic removal is a phone post whose files never all arrived within 7 days.
- **Files, not a database (2026-11-18):** a few hundred small records a year fit in memory, search works there, and the media must be files anyway. Node's SQLite is still experimental.
- **Web drafts (2026-12-07):** as the app's: the post in Write is saved as you type (`drafts.js`, `public/js/drafts.js`), in `DRAFTS_DIR`, by default `Socialifer/drafts` next to the posts. Save as draft and Delete draft are on the Write step; Posts lists drafts first, and one opens in Write. A reload starts an empty Write, as the app opens on Posts; the draft is in Posts. Posting or scheduling it deletes it. Drafts aren't posts: no time, not in the Calendar, the slot rules or the phone's list. Each save moves the files it already has and copies only new uploads; opening copies them back into `uploads/`.

## Endpoints

- **Web page:** `GET /api/schedule` (every post), `POST /api/schedule` (as `/api/post`, plus `when: 'auto' | 'picked' | 'now'` and `at`), `POST /api/schedule/<id>/move { at }`, `/cancel`, `/now`, `/delete`, and `PUT /api/schedule/<id> { text, options }`. Drafts: `GET /api/drafts`, `POST /api/drafts`, `PUT /api/drafts/<id>` (`{ text, platforms, files: [upload id], page }`), `POST /api/drafts/<id>/open`, `DELETE /api/drafts/<id>`.
- **Phone:** `PUT /app/posts/<id>` also takes `when` and `at`; `GET /app/schedule`; `POST /app/posts/<id>/move|cancel|now|delete`; `PATCH /app/posts/<id>`. All signed as before.

## Code

- **`public/rules.js`:** `postKind`, `nextFreeTime`, `slotProblems`, `dayStrip`, `formatTime`, `formatDay`.
- **`queue.js`:** the store and runner (one post at a time; YouTube uploads for picked times first; a timer for the next time; a 30-second clock check that notices sleep).
- **Web page:** `public/js/when.js` (When, the day strip, the schedule), `public/js/schedule.js` (Calendar, Posts, details, Move and Edit). The steps and views are in `main.js`; `panel.js` posts or schedules.
- **App:** `src/When.js` (When, day chips, strip), `src/Calendar.js` (Calendar, post sheet with the actions, also used by Posts), the two steps in `Compose.js`, the tabs in `App.js`; `handover.js` sends `when` and keeps the laptop's time.
