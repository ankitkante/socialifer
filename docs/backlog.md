# Backlog

Everything still to do: features and fixes not built. What's built but not yet tried live is in [testing.md](testing.md). Grouped by feature. Discuss each item with the user before building it; items marked "design first" need options shown first. Remove an item once it's built, tested or dropped.

**Where:** W = web app, P = app (the phone app), B = both, S = server only.
**From:** where the item came from, kept for history: *live test* (first live web test, 2026-11-12), *phone test* (phone testing, 2026-11-17), *phone build* (building the phone app, 2026-11-16 to 17), *idea* (ideas for later).

## 1. YouTube

- **Tags as chips** (B · phone test, design first, good to have): the Tags field is one comma-separated text box today. Wanted: type a tag, it becomes a chip, tap to remove.

## 2. X

- **Account picture in post lists** (B · idea, 2026-11-29): with several X accounts, the Posts list and Calendar show only the X logo; the account is named in a post's details. Show the account's small picture beside the X logo so posts can be told apart at a glance.
- **Sign in to X with OAuth 2.0** (S · idea, 2026-11-29): X's OAuth 1.0a (used today) only has app-wide levels, and "Read and write" also lets the app follow and block accounts, change the profile and read the timeline. OAuth 2.0 asks only for what's used: `tweet.read`, `tweet.write`, `users.read`, `media.write`, `offline.access`. Cost: every account signs in again, and its 2-hour token must be renewed with a refresh token kept in `.env` (as YouTube does).

## 3. Instagram

- **A Story from text** (B · idea, 2026-11-24): text-only posts go to Instagram as a carousel and Story is hidden for them. Later: a one-slide 9:16 Story when the text fits. (Text carousels themselves are built and tested: see [platforms.md](platforms.md) and [decisions.md](decisions.md).)
- **Custom slide styles for text carousels** (B · idea, 2026-11-24, after the presets round): the first round has neutral background presets only. Later, let each brand set its own look: background and text colours, a font from a short list, a logo, the @handle and slide numbers, saved once rather than per post. Nothing hard-coded, since many brands use the app; once there are several accounts, each gets its own style.
- **LinkedIn: text posts as a document carousel** (B · idea, 2026-11-24): LinkedIn's swipeable "carousels" are document posts (a PDF shown a page at a time). The text slides could become those pages, so a text-only post goes to LinkedIn as a swipeable document too. Today LinkedIn takes 2–20 images as a `multiImage` grid, not a swipe. **First:** check LinkedIn's Documents API (upload, then `content.media` with the document) and whether `w_member_social` is enough; then whether `@napi-rs/canvas` can write the PDF.

## 4. Subtitles (web page only for now)

The whole feature will be re-reviewed separately; these items wait for that.

- **Review: edit timing as well as text** (W · live test): like YouTube's subtitle editor, each line should show its start and end time and let both be changed. Example: the English line "And it is very important for" was on screen for 0.6 s and flashed by. Still open: whether adding, deleting, merging and splitting lines are also wanted.
- **Review: two-line subtitles** (W · live test): a 35-character English line reached the edges of a vertical video when burned in. The editor's single-line text box can't add a line break. Also check the burn-in's side margins on vertical videos.
- **"Replace with SRT" removes every language** (W · live test): without warning (`pickSrt(item, true)` in `public/js/subtitles.js`). The user replaced English and lost Hindi. Decide with the user: replace one language only, or ask first.

## 5. Composing and layout

- **Drafts on the web page** (W · parity, wanted 2026-11-19): the web page can't save drafts (a reload or closing it loses the post); the app saves every draft. Features must match on both, so the web page gets drafts: saved as you type, Save as draft, a Drafts pill in Posts (as in the mockup's Web Posts), opening one in Write. Post history already exists (Posts). Decide where web drafts live (the laptop's `POSTS_DIR`, likely) and whether they show in the app.
- **"Post to" pills look like the tabs** (W · live test, design first): the pills choose platforms; the tabs right below (All / YouTube / X / Instagram) open each platform's settings. The user keeps clicking a pill when they mean the tab, which also unselects the platform.
- **Web Review as platform cards** (W · mockup check, 2026-11-19): the Scheduling mockup's web Review (`WebC_Review`) shows a card per platform, its preview beside its settings; the page still has a tab per platform. A redesign; overlaps "Post to pills look like the tabs" above.
- **Thumbnail title tool** (B · live test, design first): add a title to an existing thumbnail inside the app. The user does this today in a separate Claude conversation ("Add caption to thumbnails"); ask what it does and what goes wrong. The previews already know the safe areas: an Instagram cover keeps 7.5–92.5% of the width and 21.875–78.125% of the height (`.safe-box` in `styles.css`); the Shorts player covers the bottom 25%. Hindi needs Nirmala UI on Windows.
- **Rethink image handling on the phone** (P · phone test, 2026-11-17, design first): photos taken on a phone are often too big for the platforms (Instagram 8 MB, X 5 MB, YouTube thumbnails 2 MB), so in practice photos and thumbnails can't be posted from the phone. Today the app takes photos as they are (`quality: 1` in `Compose.js`) and only reports the size. This revisits the thumbnail decision in AGENTS.md ("never shrink it for the user"); discuss the options with the user first.
- **Say when a platform's own text didn't follow the main post** (B · carousel test, 2026-11-24): once a platform's box on Review is edited, it stops following the main post, so going back to Write and changing the text leaves that platform with the old text, unnoticed (it happened with Instagram's caption). Proposed: a note in that platform's tab (and card on the app), e.g. "Instagram has its own text, so it didn't change. Use the main post's text again", with the link doing just that.
- **Posts lists every post, with filters** (B · carousel testing, agreed 2026-11-24; build directly, no mockup decided yet): the app's Posts shows only the phone's own posts plus web-page posts while waiting, so finished web-page posts are easy to miss (they're only in Calendar). Agreed:
  - **Every post on both sides:** the app's Posts lists every post the laptop has, from the web page and the phone, finished ones included, as the web page's Posts already does. A post from the web page gets a small "From the web page" label and opens its details and links, as in Calendar.
  - **Filters, the same on both:** status All · Drafts · Waiting · Finished · Cancelled, and source All · Web page · App. Drafts is a pill like the others (not a pinned section): on the app now, on the web page once web drafts exist. Ready posts (not yet sent to the laptop) count as Waiting. Drafts stay only on the device they were written on.
  - **Offline:** the app already keeps the laptop's posts from the last sync (`saveSchedule` in `store.js`), so Posts shows those with a line like "Laptop not connected · posts as of 6:40 PM"; a fresh install shows only its own posts until it first connects.
  - **Limit:** web-page posts show text, platforms, results and links but no photos (the laptop deletes a post's files after posting); phone posts keep theirs.
  - **Why it matters:** each copy of the app keeps its own posts (Expo Go and the installed APK don't share them, and a reinstall starts empty), so the laptop's history is the only full list.
- **Posts screen redesign** (P · idea, 2026-11-17, design first): the app's landing screen feels crude, just the working screen. Suggested: New post as a round plum ＋ button at the bottom right; the "Connected to laptop" line as a small green/amber chip by the Laptop link; rows with a photo thumbnail, the start of the text and platform logos, grouped under Ready, On the laptop and Finished; an empty screen with the Ring of fire mark and a line on how posting works; a splash screen like traditional apps; a small Ring of fire burst when a post goes live (on the web app too).

## 6. Phone ↔ laptop

- **"Needs your attention" after a sync** (B · phone test, 2026-11-19, design first): when the phone syncs with the laptop, flag posts that need a look. Proposed: a "2 posts need your attention" banner on Posts (tap to show only those), a count on the Posts tab, and a reason line on each post with its action: too close to another post (a picked time made offline that clashes with one scheduled on the laptop meanwhile; the laptop keeps both today, since too close is only a warning, and nobody sees it), moved because its time passed while away, refused by the laptop, or failed on a platform. A post clears once it's acted on or "Okay" is tapped.
  - **Both sides (agreed 2026-11-29):** the banner shows in the app and on the web page, so it's seen whichever is opened. Flagged posts still go out at their time.
  - **Later:** a phone notification (the app has none today and syncs only while open), and holding a clashing post until the clash is resolved.
- **Where the Activity log lives** (P · phone test, 2026-11-19, to think about): it's under Laptop, but it shows the phone's own log (`phone-*.log` on the laptop plus lines not yet sent), not the laptop's `server-*.log`. Decide where it belongs, and whether the laptop's lines about phone posts (received, scheduled) should be shown too.
- **Filter the logs** (idea, 2026-11-17, lowest priority): find log lines by date/time and by a keyword or text. The logs are in `logs/server-YYYY-MM.log` and `logs/phone-YYYY-MM.log`; the phone's Activity log shows the laptop's last 500 phone lines.

## 7. Housekeeping

- **One-click start** (S · idea, 2026-11-28): start the server with one click (a desktop shortcut, say), instead of opening VS Code and running a command in its terminal. Since 2026-11-28 `npm run start-all` runs the tunnel and the server together, so it's down to one command. Discuss the options first.

- **Uploads left behind by a page reload** (W · live test): reloading or closing the page with files attached leaves them in `uploads/` until the 24-hour cleanup (about 430 MB after a day of testing). The page also forgets a running subtitle job. Both are the deferred "post survives a reload" idea.
- **Automated tests for the app** (P · idea, 2026-11-18): the app has none today. Start with logic tests of the plain JS files (`sign.js`, `store.js`, `handover.js`) via `node --test`, with no new packages. Later, maybe end-to-end tests with **Maestro** on the user's own phone over `adb` (USB or Wi-Fi): it supports Expo APKs, installs on Windows and needs Java 17+ and platform-tools. Cloud phones (Maestro Cloud, EAS Workflows, BrowserStack, Firebase Test Lab) can't reach the laptop, so they'd only cover offline screens. Screen tests (Jest + React Native Testing Library) would need new dev packages, so ask first.
- **Automated tests for the web app** (W · idea, 2026-11-18): `npm test` covers the server, but nothing in `public/js/` is tested; the page is only checked by hand. Start with `node --test` for any `public/js` files that don't touch the page (check which ones). For clicks, previews and the calendar, one option is **Playwright** (drives the installed Chrome, tests are plain Node scripts); it's an npm package, so it needs the user's okay (dev-only).

## 8. New platforms and big ideas

- **Calendar from a library** (P · phone test, 2026-11-19): replace the hand-built Calendar (`Calendar.js`: week day buttons and the day timeline) with **react-native-calendars** (Wix): its week strip and `Timeline` day view (events, a "now" line) match the mockup's layout. Plain JS, works in Expo Go; 10.3k stars, last release Jan 2026, code changed Oct 2026. Its theme is separate from Paper's, so plum and Inter are set on it by hand. Checked 2026-11-19: react-native-big-calendar (v5 still beta, 0.6k stars) and @howljs/calendar-kit (last release Oct 2025, needs Reanimated and gesture handler). Ask before installing.
- **Calendar from Pick a time** (B · idea, 2026-11-18): open the Calendar while picking a time, to see the whole week; for now the day strip shows the picked day.
- **Edit a scheduled post's settings in the app** (P · scheduling build): the app edits the text only; settings are edited on the web page.
- **Retry a failed scheduled post** (B · scheduling build): its files are deleted after posting, so a failed platform can't be retried from Calendar. The phone's own copy still has Send again.
- **Better "Finish by hand"** (B · idea, 2026-11-29, design first, later): today Substack's reminder shows after every post, with one Done for everything. Proposed:
  - **By-hand platforms in "Post to":** Substack and Reddit become pills marked "by hand", so only the picked ones are reminded about.
  - **A checklist:** one card per platform (e.g. "Reddit: Copy text · Share photo · Open Reddit ✓"), each ticked off on its own; YouTube's "make it public" joins the same list.
  - **Progress in Posts:** "Finish by hand · 1 of 2 left" until every card is ticked.
  - **Fill in what's possible:** Reddit gets its own title and text on Review; check whether Reddit's submit link takes a title and text, so Open Reddit lands pre-filled.
- **Image paths in the web page's "Finish by hand"** (W · idea, 2026-11-29, low priority): video posts list the saved video's path (with Copy path) for Substack and Reddit; image posts list nothing, since images go out as picked and the user uploads the same file. Show each image's name or path too, as a reminder of which files to upload. The app already has Share photo for Substack.
- **Settings page** (idea, 2026-11-18): change settings from the web page or the app instead of editing `.env`. Needs its own design first. Wanted:
  - **Where posts are saved** (`POSTS_DIR`).
  - **Scheduling rules** (`SCHEDULE` in `public/rules.js`): posting hours, the gaps between posts (text, image and video, and text next to an image or video), posts per day, and possibly per-platform limits.
- **Daily backup of saved posts** (idea, 2026-11-18): once scheduling keeps posts' history in `POSTS_DIR`, copy the `post.json` files (they're tiny) to a second folder each day and keep the last 30 days.

## 9. Branding: Socialifer

The brand itself (name, logo, colours, fonts, voice) is in [brand/README.md](../brand/README.md) and the one-page guide `brand/guide.html`. It's in the web app, the app and the docs since 2026-11-17.

- **Share image crop** (from 2026-11-18): WhatsApp desktop shows a small square cut from the middle of `website/share.png`, which catches the gap between the name (left) and the ring (right). Make the middle square carry the brand: ring centred, or the logo-and-name line centred without the ring. Show the user both, full size and as the square crop.
- **Website copy** (from 2026-11-18): go through the home page's text with the user line by line; it isn't final. Also decide whether the ring of platform logos stays on the home page (user unsure).
- **Social profiles:** the user's own accounts' names and pictures where the app is mentioned, with hello@socialifer.com as the contact.
- **Claim the handles:** @socialifer on X, Instagram, YouTube, Threads, Bluesky, LinkedIn, Reddit and Substack. The user will do this last.
- **Wordmark lockup:** one image file with the mark plus "socialifer", the text turned into outlines so it doesn't need Inter. Only needed for images (share image, profile banners, email signature); make it when those are made.
- **Sending email as @socialifer.com** (low priority): from Gmail through an outgoing mail service (for example Brevo's free plan). Receiving already works.

## 10. More ideas

- **Several accounts on other platforms** (B · idea, 2026-11-19): built for X on 2026-11-29 (see [decisions.md](decisions.md)); other platforms still take one account. Discuss before building.

## 11. Ready for other users

Making Socialifer something others can download and run with their own accounts, or use hosted.

- **Open source or not:** the GitHub repo is public but has no license, so it's "all rights reserved" (readable, not reusable). Kept as is on 2026-11-17; decide later, for example MIT, together with how others would use it (run it themselves with their own developer apps, or a hosted version). The website doesn't call it open source until then.
- **README for an open source project** (from 2026-11-18): the website now points visitors to GitHub, but the README still reads as a private tool ("built by and for its author", "no other users"). Rewrite its opening for visitors, and write step-by-step setup instructions a newcomer can follow: Node, `.env`, and creating each platform's developer app and credentials (today that's only in `.env.example` comments and docs/platforms.md). Tied to the license decision above.
- **Before going public:** a trademark search in India, and a check of the Play Store and App Store for the name.
- **Google branding check (parked):** appeal it when Socialifer opens to other users. Details in [brand/README.md](../brand/README.md), "Developer apps".
- **Hosted server** (idea, not for now): run the server in the cloud instead of on your PC, so scheduled posts go out while the PC is off and the phone app can post from anywhere. Put off on 2026-11-16 to save costs. It needs a login on the API (today there is none, because it only listens on your PC), the `.env` keys stored on the server, and storage for uploads and queued posts that survives restarts. Instagram would no longer need the cloudflared tunnel, because the server can give Meta public media links itself. The aim is a free or pay-as-you-go plan; any plan must stay awake for scheduled posts, have enough storage and bandwidth for videos, and allow ffmpeg.

## 12. Desktop app

- **Socialifer as a desktop program** (idea, 2026-11-28): an installer for Windows, Mac and Linux; double-clicking its icon starts the server and opens the web app in its own window. Phones install the app (Play Store, or an APK from socialifer.com) and pair with the desktop program by QR code, as with the laptop today. Likely **Electron**, since the server is plain Node and runs inside it unchanged (about 100+ MB per install, a build per system). Decide whether closing the window stops the server or keeps it in the tray so scheduled posts still go out. Would also cover **One-click start** in section 7.
