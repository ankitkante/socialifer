# Testing

What has been tried live, and what's still to try. Offline checks (`npm test`) are covered in [AGENTS.md](../AGENTS.md). When something is tried live, move it from "To test" to "Tested live" with the date; when it fails, add the problem to [backlog.md](backlog.md).

**How to test:**
- **Web page:** run `npm start`, reload the page after every server restart, and watch the terminal.
- **App:** open the installed app (or Expo Go) on the same Wi-Fi, and watch the terminal and Laptop → Activity log. App changes need the APK rebuilt (`npm run sp-mobile-apk`).

## To test

### LinkedIn video progress (built 2026-12-23)

- **Video to LinkedIn:** shows "Uploading <file> (part n of m)" with a bar, then "Waiting for LinkedIn to process <file>", then "Publishing the post", instead of "Posting…" throughout.

### Post now shows progress (built 2026-12-23)

- **Web page:** Post now in the Calendar or Posts opens Review with a row and bar per platform, updated every 10 seconds; a finished platform shows ✓ and its link while others still post; then "Next: Finish by hand →" (or "Continue without…"). Clicking a post being posted opens the same. "✓ Review" from step 3 shows it with "Back to Finish by hand →".
- **App:** Post now on the phone's own post opens Review with bars and "n of m done", then the cards. A web page's post stays in its sheet.

### Finish by hand as step 3 (built 2026-12-07)

- **Scheduled video (web):** when a scheduled web-page video post goes out, its cards show the saved copy's path.
- **Failure and Retry (web):** with a failure, Retry stays on the results and "Continue without …" moves on; Posts shows one post after a retry.
- **YouTube:** a private upload adds an "Open in YouTube Studio" card, after the results.
- **Video (web):** a video posted now shows the saved copy's path with Copy path; it's deleted once every card is marked.
- **App, old posts:** a phone post from before step 3 shows its Substack and Reddit as cards (marked if Done was pressed).
- **App, not paired:** "Saved on this phone. Pair with your laptop to send it."

### Every post in Posts, with filters (built 2026-11-29)

- **App:** Posts lists web-page posts (finished ones too) with "from the web page", and opens their details. The Status ▾ (All · Drafts · Waiting · Finished · Cancelled) and From ▾ (All · Web page · App) dropdowns filter the list, with counts.
- **App offline:** with the laptop off, the laptop's posts still show, with "Laptop not connected · its posts as of …".
- **Web page:** the Status and From dropdowns replace the filter pills.

### X account picture in post lists (built 2026-11-29)

- **Both:** with two X accounts, Posts rows show the account's picture beside X's logo; Calendar events say "X (@handle)".

### A platform's own text differs from the main post (built 2026-11-29)

- **Web page:** on Review, edit Instagram's box: an amber box under it says "Instagram's text is different from your main post." with "Use the main post's text again"; the tab badge shows an "i" and the checklist before Post a Note. The link brings the main post's text back and the box goes away. Typing the same text as the main post also hides it.
- **App:** the same amber box under the text box when the card is open, and on the card while it's closed.
- **Other platforms:** the same for X, YouTube and the rest, with their names.

### Several X accounts (built 2026-11-29, [platforms.md](platforms.md))

- **Edit post:** open a scheduled X post's Edit on the web page (the app's Edit changes only the text), change its account, save; it should go out from the new account, and its details should name it.
- **Log line:** after a server restart, a post's first log line should name the account, like `Posting to X (@handle)`.
- **One account only:** with `X_ACCESS_TOKEN_2` taken out of `.env` (and a restart), the Account field should disappear and posts go to account 1, even if account 2 was last chosen.

### App: send order (fixed 2026-11-28 on `fix/send-order`)

- **Oldest first:** make two posts while the laptop is unreachable, then connect; the older one should reach the laptop first and get the earlier time.

### Instagram text carousels (built 2026-11-24, [platforms.md](platforms.md))

- **Web page:** Slide style and Background being remembered for the next post; Story hidden.
- **Posting:** a one-slide post; each slide's alt text; a scheduled text post.
- **The app:** Hindi in the phone's own drawing; the rebuilt APK (tested in Expo Go so far).
- **Photo carousels:** the web preview's ‹ › and small slides; on the app, tapping a file and swiping.

### Scheduling (built 2026-11-18, [scheduling.md](scheduling.md))

- **Web page, writing:** Write, then Review; Back to writing; Next free time and Pick a time; the day strip (colours, clicking it picks a time), the warnings and their "next free time" link; the button's wording (Post now, Post at…, Schedule for…).
- **Web page, after:** Schedule clears the post and shows Substack's reminder; the post in Calendar and Posts; Move, Post now, Edit (text and settings) and Cancel; a post going out at its time; Posting now still shows live progress and appears in Calendar afterwards.
- **Rules:** text posts 3 hours apart; image and video posts 4 hours apart, 2 of each a day; an X text post an hour away from an X video, but not from a YouTube-only one; nothing between 11 PM and 9 AM.
- **Laptop off:** stop the server past a post's time and start it again; the post moves to the next free time, and several missed text posts go 3 hours apart.
- **Storage:** posts saved in `Socialifer\posts` in the user folder; any old `queue/` posts moved there on the first start.
- **YouTube at a picked time:** uploaded at once and public at the picked time, with no "make it public" item. Then update the private-upload note in [platforms.md](platforms.md).
- **App:** the two steps, When (day chips, Other…, the time dialog, the strip, warnings), the tabs, a handed post showing its time, "On the laptop. It goes out…" after Post, Calendar's Move, Post now, Edit and Cancel while connected, and web-page posts listed in Posts.
- **App, YouTube at a picked time:** Pick a time on a YouTube video from the phone.

### App fixes from phone testing (built 2026-11-19 on `fix/app-testing-bugs`)

- **Look:** Paper's controls in plum and Inter on every screen; the tab bar's icons (pencil, calendar, list).
- **Pairing on demand:** a fresh install opens on Posts with no camera prompt; drafts are saved while unpaired; the red "isn't paired" note on Posts and its Pair now; Laptop → Pair with your laptop.
- **Posts:** the ＋ button; long press to select, tap to add more, Delete (and the refusal for a post already going to the laptop); Back leaves selecting.
- **Duplicate:** the snackbar on the post's screen; Duplicate in the select bar for one post (not shown for two, or once media is removed).
- **Post to:** only set-up platforms; "Pair once to choose platforms" before pairing; an unset platform on an old post is flagged in red and blocks Next.
- **Web page:** no "+ Set up more" button.
- **APK:** its size after the arm64-only build, and that it installs and runs.
- **When:** the radios; the day chips; Pick a time starting a few minutes ahead with no "passed" message; a time after 11 PM blocks Schedule, with "Use the next free time".
- **Off hours on the web page:** the same block in Pick a time; Move to an off-hours time is refused.
- **Calendar:** the week's day buttons, the day's timeline, This week, the legend; phone posts not yet sent show (dashed grey) and open in Write; posts in the day strip while reviewing another post.
- **Finish by hand:** when unpaired, "Saved on this phone. Pair with your laptop to send it."

### Round 3 fixes (built 2026-11-19 on `fix/app-testing-bugs`; web page and app)

- **Immediately:** posts at once, even at night or right after another post; the button says Post now. Web page: with live progress.
- **Cancel:** from Calendar (web and app) and a post's own screen in the app; the post stays, marked Cancelled, on both; its slot is free again.
- **Delete:** a waiting, finished and cancelled post, from the web page, the app's list (long press) and its own screen; gone from both after the next sync; the YouTube note when YouTube has the video; the app refusing while away from the laptop.
- **Calendar:** web week grid (days by hours, today, the red now line, the side panel's summary); app day view; Scheduled · Posted · Cancelled looks; two posts at the same time side by side; This week; the ⓘ.
- **Posts:** web filter pills with counts; app sections.
- **App:** Posts · Calendar tabs; Write full screen; Save as draft; red, orange and grey messages.
- **Round 4 (2026-11-24):** the Calendar key's sample chips (web and app); the app's Today button (disabled only on today); Share text copying too, with its note; the app in the launcher's Productivity group; the `+05:30` on log lines and a `timing` line per finished post (made, reached, scheduled, posted).
- **Branding:** the splash (plum, white mark and "socialifer", not cut off by Android's circle); the mark before the Posts and Calendar titles; the mark in the empty states.
- **Web page:** Pick a time starting a few minutes ahead; "Choose a day and a time" grey.

### App (phone)

- **The rebranded APK** (built 2026-11-17): the Ring of fire icon and the name Socialifer, pairing the new app (package `com.socialifer.app`), Inter on every screen, and a post. Then uninstall the old Social Post app.
- **The laptop refusing a post:** it returns to draft with the reason; a failed try shows "last try failed" on the post.
- **Video and multi-file hand-over:** a video over the platform's size limit (compressed), several files, and resuming after Wi-Fi drops mid-upload.
- **Previews:** YouTube regular and Short, Instagram Story, Reel, feed and carousel.
- **Media cleanup** a week after posting.
- **LinkedIn from the phone:** LinkedIn showing in "Post to" after the laptop check, a text post, and a non-JPEG/PNG/GIF photo flagged before Post.
- **Built 2026-11-17, needs the APK rebuilt:** placeholders in light and dark mode (compose box, YouTube's title hint); the date dialogs for Recording date, and Clear; Delete on a ready post (and its refusal once sending has started); Duplicate post (hidden once media is pruned); logos in the posts list (failed platforms greyed), the "Post to" pills (TalkBack reads the name) and the cards.
- **Microphone:** the app no longer asks for it (Android's App info → Permissions).

### Web page

- **Private default:** Visibility starts at Private on every post, even after choosing Public on the last one.
- **Old Audio language:** a saved language outside Hindi/English (e.g. French) shows as Not set; the server refuses one sent anyway.
- **Thumbnail over 2 MB:** the message gives its size and what to do.

### Subtitles

- Several videos in one post, Stop during a run, a leftover run after a server restart, a burn-in that also has to fit a size limit, and the platforms besides YouTube, X and Instagram.
- transcribe's messages appear live in the terminal as `[subtitles]` lines.

### Platforms

- **Never posted to:** Bluesky, Mastodon, Threads, Facebook and Telegram. Discord only against a mock. Each one's main risk is in "Verification status" in [platforms.md](platforms.md).
- **LinkedIn:** one photo, several photos (`multiImage`) and a video.
- **Instagram trial reels:** once the account has 200 followers (see Instagram in [platforms.md](platforms.md)).

## Tested live

### Web drafts (2026-12-07, web page)

- Saved as you type; a reload starts an empty Write and the draft is in Posts → Drafts; Save as draft, opening a draft and Delete draft; posting it removes it.

### Finish by hand as step 3 (2026-12-07, web page and app)

- **Web page:** Post now shows results, then "Next: Finish by hand →"; scheduled posts open step 3 at once. Cards for Substack, Reddit and Instagram; Copy, Open and "Back from Reddit. Did you post it?"; Not yet, Not this time, Undo, Skip the rest; Posts' badge, Continue, and "✓ Finish by hand: done". Instagram slides download at 1080 × 1350 in the picked look.
- **App (APK):** Post now waits for results, then the cards; scheduled and offline go straight there, with the status line; offline posts go out once back on Wi-Fi. Save to gallery works. Open Reddit, "Did you post it?", Undo, Skip the rest and Posts' "N of M left".
- **Round 2 (web page and app):** the summary line under the steps; one card open at a time (marking opens the next, Undo reopens it); Substack and Reddit logos; "✓ Review" opens a read-only Review with "Back to Finish by hand →". App: Post now stays on Review with progress and results in the bottom panel; numbered steps, green Mark as posted. Inside a post, "Continue finishing by hand" opens step 3 and "Back to the post" returns.

### Instagram text carousels (2026-11-24, web page and app)

- **Web page:** the note, Slide style and Background, the laptop's preview (‹ ›, clicking a small slide, back to slide 1 on a new style), paragraphs kept together, Hindi in every style, over 10 slides blocked.
- **Posting:** a text-only carousel posted to Instagram from the web page.
- **The app, in Expo Go:** the pickers, the laptop's slides, the phone's own drawing offline (every background matched), Cover first keeping a long first sentence whole, tapping a slide to open it full width and swiping, and a text post from the phone going out as a 4-slide carousel (with X in the same post).

### Platforms

- **X, several accounts (2026-11-29):** `npm run x-auth` added a second account; the startup lookup found both handles and pictures; the Account dropdown with pictures on the web page and in the app; a text post to each account (web to one, app to the other), with "X (@handle)" in the results.
- **X:** text post (2026-11-04); a 447 MB video in 107 parts (2026-11-04; X dropped the connection once, ECONNRESET, and the part retry recovered); Made with AI label and alt text on an image post (2026-11-17).
- **Instagram:** a Reel from a 447 MB video, compressed to fit 300 MB and fetched through the cloudflared tunnel (2026-11-04).
- **YouTube:** a private test upload (2026-11-04). A public video went public at once (2026-11-18), so the forced-private lock may not apply any more; check with a scheduled video.
- **LinkedIn:** a text post with a hashtag and brackets (2026-11-17).

### Web page

- **Subtitles (2026-11-12, one 54-second vertical Hindi talk):** generating Hindi and English, an uploaded SRT with its language, Review lines, two YouTube caption tracks with their real languages (`captions.insert`), and the burned-in English copy on X and Instagram.
- **Finish by hand (2026-11-18):** the dialog with the YouTube Studio link and the Substack part.

### App (2026-11-19)

- **Share text for Substack:** on a text post, the share sheet opened, and picking Substack opened its app with the text filled in.

### App (2026-11-17)

- **Connection:** pairing, the laptop check with Wi-Fi off and on, the installed APK connecting, and the activity log's Connected line.
- **X:** an offline draft handed over and posted; a 4-part thread (thread count, preview with the empty line before each number, terminal and hand-over lines, the result link).
- **YouTube:** a 32 MB video titled from the first line, and one with a typed title, tags, Private and a custom thumbnail.
- **Instagram:** a photo with alt text, and a Reel with an uploaded cover made with Send again.
- **Substack reminder:** Copy text, Share for a photo, Done, "Posting now" or "Saved…" after Post, no Share for videos, and Back not closing it.
