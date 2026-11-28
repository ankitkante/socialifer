# Socialifer

Write a post once, attach photos or videos, and publish it to several social platforms at the same time, from a single page.

Supported platforms: **X, Bluesky, Mastodon, Threads, Instagram, YouTube (videos and Shorts), LinkedIn, Facebook Pages, Telegram and Discord**. Reddit isn't supported (see below).

## About this project

- **What it is:** a personal, self-hosted tool. One person runs it on their own computer to share their own posts. There is no hosted service, no other users and no accounts to sign up for.
- **Who it's for:** creators who write or film something once and want it on every platform they use, without opening each app in turn. It's built by and for its author, a writer and video creator who posts in Hindi and English.
- **Official APIs only:** every platform is reached through its documented API with the user's own credentials, kept in a local `.env` file. Where there's no official API (Substack), the app doesn't post; it reminds you to post by hand instead.
- **Write-only:** it publishes the user's own posts. It doesn't read feeds, collect other people's content, scrape, or train any AI model on platform data.
- **Low volume:** each post is started by a person clicking Post, typically a few posts a day.
- **Private by design:** the server listens only on `127.0.0.1`, keys never reach the browser, and a phone app talks to it only over signed requests on the home Wi-Fi.

### Reddit (not supported)

- **API access declined:** Reddit stopped accepting public API access requests in October 2026, and declined this app's request on 2026-11-17. New apps must run on Reddit's Developer Platform (Devvit) instead.
- **Why Devvit doesn't fit:** a Devvit app runs inside Reddit and can only post as a user when that user clicks a button on Reddit, so it can't post from this app.
- **If access ever opens:** posts would go only to the signed-in user's own Reddit profile, never to a subreddit, each one started by a person. No voting, commenting, messaging or reading other users' content.
- **For now:** post on Reddit by hand.

## Setup

Requires Node.js 22.9 or newer.

```sh
npm install             # one package: qrcode, for pairing the phone app
cp .env.example .env    # then fill in the platforms you use
npm start               # opens on http://localhost:3000
```

`.env.example` explains where to get each credential. Platforms without credentials show up greyed out on the page. Restart the server after you edit `.env`.

## Phone app (in progress)

- **What it is:** an Android app in `mobile/`. Write posts anywhere; tapping Post queues them, and they go to this server automatically the next time the phone is on the same Wi-Fi with the app open.
- **Write, Calendar, Posts:** writing is two steps (Write, then Review with each platform and **When**). Calendar shows the laptop's posts by week; tap one to move, post now, edit its text or cancel it while connected.
- **Platform settings:** tap **Settings ›** on a platform's card for its own text and options (X threads, YouTube title, Instagram cover...). Dates open Android's date and time pickers.
- **Previews:** each platform's card shows a preview under its settings.
- **Duplicate and Delete:** **Duplicate post** copies any post into a new draft. A post marked ready can be deleted until it starts going to the laptop.
- **After posting:** links to each post, **Send again** for platforms that failed, and a reminder to post it on Substack by hand (Copy text, Share for photos, Done), which opens right after Post.
- **Storage:** the app keeps copies of attached photos and videos; they're deleted a week after a post went out everywhere. Finished posts stay in the list until you delete them.
- **Install it:** `npm run sp-mobile-apk` builds an APK on Expo's servers (needs a free Expo account; takes 10–20 minutes). Open the link it prints on the phone and install it, allowing installs from unknown sources if asked.
- **Develop it:** `cd mobile && npm install` once, then `npm run sp-mobile-app` from here and open it in **Expo Go**.
- **Pair:** `npm start` prints a pairing QR code. Scan it in the app (not the camera app). The phone and laptop must be on the same Wi-Fi; allow Node.js on private networks if Windows asks.
- **Unpair every phone:** delete `phone/pairing.json` and restart the server.

## Using it

The page has three views in the header: **Write**, **Calendar** and **Posts**. Writing is two steps: **Write** (your post, files and where it goes), then **Review and post** (each platform's tab, previews and When). The **Post panel** stays pinned on the right; on a phone or narrow window, a bar at the bottom keeps its button within reach.

- **When:** **Next free time** lets the laptop pick, 9 AM to 11 PM: text posts at least 1 hour apart; image and video posts at least 4 hours apart, at most 2 of each a day; and a text post 1 hour from an image or video post on the same platform. **Pick a time** shows that day's strip (green free, orange too close to another post); a time that's too close is a warning, not a block. Posts go out only while the server is running; one missed while it was off moves to the next free time. A YouTube video at a picked time is uploaded at once and goes public at that time.
- **Calendar and Posts:** every post the laptop keeps, from this page and the phone, waiting or finished. A waiting post can be moved, posted now, edited (text and settings) or cancelled; one already posted is changed on the platform (YouTube links to YouTube Studio). Posts are kept in `Socialifer\posts` in your user folder (`POSTS_DIR` in `.env` to change it).

- **Your post:** type it once, and attach photos or videos with **+ Add photo or video**, by dragging files onto the box, or by pasting an image.
- **Subtitles:** a Subtitles strip appears under an attached video.
  - **Languages:** Hindi and English for now.
  - **Generate:** say which language the video is in and which subtitles to make (that language and/or English), then Generate. It runs Whisper on this PC through the separate transcribe project, takes a few minutes, and you can keep writing meanwhile. Each language shows up as a chip as soon as it's done; **Stop** keeps the languages already made. Posting waits until it's done or stopped. Needs `TRANSCRIBE_DIR` in `.env` (see below); without it, only Upload SRT shows.
  - **Upload SRT:** or drop an `.srt` file. Its chip has a language dropdown, because YouTube needs each track's language. With several videos, each video has its own row; drop an SRT on the row it belongs to.
  - **Review lines:** the video plays beside its lines, the line being spoken is highlighted, and clicking a line jumps there. Fix words by typing (timings stay as they are). Preview it burned in or as a YouTube track; for vertical videos the part Reels and Shorts buttons cover is shaded. Edits change the app's copy, never your file; **Download SRT** saves the corrected one. Closing without Done asks before discarding edits.
  - **Where they go:** YouTube gets one subtitle track per language (untick a language in its tab to leave it off), and its Audio language follows the video's language. X and Instagram get one language burned into the video, chosen in their tab ("Burned in · English", "Burned in · Hindi" or "None"; remembered per platform). Other platforms get English burned in, or the only language there is. Burning in needs ffmpeg; it starts as soon as the subtitles are ready, and the Post panel shows its progress. Platforms with the same language share one copy.
  - Overlapping subtitle lines (as in YouTube's auto captions) are trimmed everywhere, so only one line shows at a time. Your SRT file itself is left as it is.
- **Post to:** click the YouTube, Instagram or X pills (or any other platform you've set up) to choose where it goes. **+ Set up more** lists the platforms that aren't set up yet and the `.env` values each one needs.
- **Platform tabs:** each chosen platform gets a tab with a badge: ✓ ready, ! with a count of issues, or i for a note such as "will be compressed". A tab has that platform's own text box (it shows your post as you type until you edit it; **↺ Use main post** switches it back), its options, problems shown right under the field they concern, and a **live preview**:
  - **YouTube:** title (your first line unless you type one; the rest becomes the description), visibility, category, tags, custom thumbnail, made for kids, altered or synthetic (AI) content; more: recording date and languages. The preview shows the title as search results cut it and whether the video will be a Short. For a Short, it shows the thumbnail in the Shorts player, the Shorts shelf and a 16:9 frame. It notes a thumbnail whose shape doesn't match the video, or one under 640 px wide.
  - **Instagram:** post or Story, cover frame or cover image, also share the Reel to Feed, alt text, AI label; more: audio name and trial reel. The preview shows the caption where the feed cuts it ("… more"). A Reel's cover appears full screen, with the areas Instagram's header and caption cover and the middle square every view keeps. It also appears in the profile grid (3:4), the Reels tab (about 2:3) and, when shared to the feed, as a square. Those grid crops aren't documented, so they're approximate. A photo post shows at its own shape (4:5 to 1.91:1) next to its grid tile. @mentions in the caption link to those accounts and notify them.
  - **X:** the account to post as (when you've added more than one), split long posts into a numbered thread, alt text, made-with-AI label. The preview shows every post in the thread. A thread breaks at the end of a sentence when one is close to the limit; a post cut mid-sentence ends with "...", and every post ends with its number after an empty line, like `(1/2)`. Each post in a thread is billed separately.
  - Not possible through the APIs: YouTube end screens, cards and monetisation; Instagram library music, filters and stickers; X quote posts (Enterprise plan only).
- **Post panel:** before posting, one row per platform shows ✓ Ready, a note, or its issues (click a row to open that tab), and the button says why it's disabled. While posting, each platform shows its current step with a progress bar (upload parts, compression). Afterwards you get **View post** and **Copy link** for each one. A failed post keeps your text and files, and only the failed platforms stay selected, so the button retries just those. Press **Ctrl+Enter** to post from anywhere on the page.
- **Header:** the dots show whether the cloudflared **tunnel** reaches this server (needed for Instagram and Threads media) and whether **ffmpeg** is installed. The theme switch follows your system by default; choose Light or Dark to override it.
- The terminal logs every step, with any error's full details.

Supported files: JPEG, PNG, GIF and WebP images, MP4 and MOV videos, and SRT subtitles. PNG and WebP images are converted to high-quality JPEG when you add them, because Instagram only accepts JPEG and every platform takes it. Transparent areas become white, and images larger than 4,096 px on the longest side are scaled down. GIFs are left as they are.

## What each platform accepts

| Platform | Text limit | Media per post | Video length | Notes |
|---|---|---|---|---|
| X | 280 (links count as 23) | 4 images or 1 video | Up to 20 min | Images up to 5 MB, video up to 512 MB. Set `X_CHAR_LIMIT` and `X_VIDEO_MAX_MINUTES` for Premium. |
| Bluesky | 300 | 4 images or 1 video | Not checked | Images up to 1 MB, video up to 100 MB. |
| Mastodon | 500 (links count as 23) | 4 images or 1 video | Not checked | Limits vary by server. |
| Threads | 500 | Up to 20, mixed | Up to 5 min | Media needs `TUNNEL_URL`. |
| Instagram | 2,200 | 1 to 10, mixed | Up to 15 min; up to 1 min in a multi-file post | **Needs an image or video.** JPEG images only (PNG and WebP are converted automatically). Video up to 300 MB. A single video becomes a Reel. Needs `TUNNEL_URL`. |
| YouTube | 5,000 (description) | **Exactly 1 video** | Up to 15 min (`YOUTUBE_MAX_MINUTES` once your channel is phone-verified) | Needs a title (up to 100 characters). By default the first line of your post is the title and the rest is the description. No `<` or `>`. |
| LinkedIn | 3,000 | Up to 20 images or 1 video | 3 s to 30 min | |
| Facebook | 63,206 | Up to 10 images or 1 video | Up to 20 min | Posts to a Facebook Page. Facebook's API can't post to personal profiles. |
| Telegram | 4,096 | Up to 10, mixed | Not checked | Captions are capped at 1,024 characters, so longer text is sent as a separate message. |
| Discord | 2,000 | Up to 10, mixed | Not checked | 10 MB per file on servers without boosts. |

You can't mix images and videos in one post on X, Bluesky, Mastodon, LinkedIn or Facebook.

Video lengths are read in the browser when you attach a video, and again on the server if ffmpeg is installed, so a video that's too long is flagged before anything uploads.

## Videos that are too big for a platform

With [ffmpeg](https://ffmpeg.org/) installed, a video that's over a platform's size limit is **compressed automatically for that platform only**. For example, a 450 MB video goes to YouTube as it is and to Instagram as a copy under 300 MB. The platform shows a note like "will be compressed to fit 300 MB" before you post. Compression runs when you click Post, can take several minutes for a large video, and leaves your original file untouched. Videos are never trimmed, so if one is too long to fit a size limit at watchable quality, that platform says so instead.

To install ffmpeg on Windows, run `winget install --id Gyan.FFmpeg` (on a Mac, `brew install ffmpeg`; on Linux, your package manager), then restart the server. The startup message says whether ffmpeg was found. If it's installed somewhere unusual, set `FFMPEG_DIR` in `.env` to the folder containing `ffmpeg.exe` and `ffprobe.exe`. Without ffmpeg, oversized videos are simply rejected for that platform.

## Generating subtitles

**Generate** uses the separate transcribe project, which runs Whisper (`large-v3`) on this PC. It's optional, like ffmpeg: without it you can still upload an SRT. Set it up in this order:

1. **ffmpeg**, for burning subtitles into videos (see above). Without it, YouTube tracks still work, but X, Instagram and the rest can't get subtitles.
2. **transcribe:** get the project and follow its README. That sets up its `.venv` and downloads the Whisper model once (`python subtitles.py --download-model large-v3`, about 3 GB). Socialifer never downloads the model.
3. **`TRANSCRIBE_DIR`** in `.env`: the transcribe folder, e.g. `C:\projects\transcribe`.
4. **Restart** the server. The startup message and the header say whether it was found:
   - **Subtitles ready:** done; Generate appears under an attached video.
   - **Subtitles not set up:** hover it (or read the startup message) for what's wrong: a wrong path, a folder that isn't transcribe, or a missing `.venv`.
   - **No subtitle generator:** `TRANSCRIBE_DIR` isn't set.

- **Model missing:** Generate fails with transcribe's message, which gives the command to run once.
- **Same environment:** start Socialifer from a terminal that has the same environment variables you used for the model download (such as `HF_HOME`, if transcribe's README has you set it). Otherwise transcribe looks for the model in the wrong place.
- **Fonts outside Windows:** burned-in text uses Noto Sans. Install **Noto Sans** and **Noto Sans Devanagari**, or Hindi burns in as empty boxes. Check with Review lines' Burned in preview first; on Windows, Nirmala UI is used and nothing is needed.
- **Speed:** about 5 minutes for a 1-minute clip in Hindi and English, on this laptop's CPU.
- **One at a time:** Whisper needs more than 4 GB of free memory, so several videos wait in a queue. Close Resolve or Chrome if it fails for lack of memory.
- **Files:** Whisper's transcripts are kept in `uploads/transcripts/` for a day after their last use, so adding the same video again is quick. The finished SRTs are attached like uploaded ones.
- **One thing at a time:** burning subtitles in waits while Whisper runs, so the two don't slow each other down.
- **Server stopped mid-job:** when it starts again, it stops the Whisper run it left behind, to free the memory.

## Images and video on Threads and Instagram

Meta doesn't accept file uploads for Threads or Instagram. Instead, it downloads each file from a public web address. To make that work:

1. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) and run `npm run tunnel` in its own terminal. It starts the tunnel and saves the `https://….trycloudflare.com` address to `TUNNEL_URL` in `.env`.
2. Restart the server so it uses the address. Keep the tunnel's terminal open; Ctrl+C stops it.

**Or, in one step:** with the server stopped, run `npm run start-all`. It starts the tunnel, saves the address, then starts the server in the same terminal. Ctrl+C stops both.

Only uploaded files are reachable through the tunnel. The page and the posting API reject any request that arrives through it. A quick tunnel's address changes each time you start it; `npm run tunnel` updates `.env` each time, so only the restart is left to you. Text-only Threads posts work without a tunnel.

## YouTube

When YouTube is selected, its tab also has the title, visibility (private unless you change it for that post; after posting, "Finish by hand" links to the video in YouTube Studio to make it public) and the "made for kids" setting. With no title typed, the first line of your post becomes the title and the rest becomes the description. If you type a title, the whole post is the description. YouTube's box shows exactly what the description will be.

**Shorts:** YouTube has no separate Shorts upload. A video becomes a Short automatically when it's vertical or square and 3 minutes or less. After you attach a video, the panel tells you which kind it will be.

**Setup (once):**

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable **YouTube Data API v3**.
2. Set up the **OAuth consent screen** (External), add yourself as a test user, then set its publishing status to **In production**. In Testing mode, the sign-in expires after 7 days. Google will warn that the app is unverified when you sign in; that's expected for a personal app.
3. Under **Credentials**, create an **OAuth client ID** of type **Desktop app**. Put its ID and secret in `.env` as `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`.
4. Run `npm run youtube-auth`. A Google sign-in opens; choose the account or brand account that owns your channel. The command saves `YOUTUBE_REFRESH_TOKEN` to `.env`. Restart the server. It asks to upload videos, to view your YouTube account, and to manage your YouTube account. View access lets the app wait until YouTube has finished processing a video before setting its custom thumbnail. Manage access is what YouTube requires for adding subtitle tracks. If you signed in before 2026-11-12, run it again to grant these.

**Uploads stay private at first.** YouTube locks every video uploaded through an API project it hasn't audited to private, whatever visibility you choose. Until your project passes the audit, publish each video by hand in YouTube Studio. To remove the lock for good, request an audit for your Google Cloud project using YouTube's API compliance audit form.

## Notes

- The server listens on `127.0.0.1` only and has no login. Don't expose it to a network.
- Uploaded files are kept in `uploads/` and deleted after a successful post, when you remove them from the page, or after 24 hours.
- Video posts can take a few minutes, because the app waits for each platform to finish processing.
- On LinkedIn, simple hashtags like `#AI` become real hashtags, but `#with_underscore` is posted as plain text.
- **X** has no free API plan for new developer accounts (pay-per-use since February 2026). Buy credits at [console.x.com](https://console.x.com) before posting; a post costs about $0.01. Set the app permissions to **Read and write** *before* generating the access token.
  - **More X accounts:** run `npm run x-auth`, with X signed in as the other account in your browser (a private window is easiest), click **Authorize app**, and type the PIN it shows. Restart the server, then choose the account under **Account** in X's settings. All accounts share the same app and credits.
- **LinkedIn** API versions expire after about a year. If you see a version error, set `LINKEDIN_VERSION` to a recent `YYYYMM` value.
- **Substack** isn't supported: it has no official API for posting, and its website blocks Notes posted from outside a browser. After Post, a dialog reminds you to post it on Substack yourself, with a button that copies the text. For a video post it opens once every platform has finished, with the path of a copy saved in `Videos\Socialifer` in your user folder (the one X got, with any burned-in subtitles). The copy is deleted when you click Done.

## Ideas for later

Feedback and ideas not built yet are kept in one list: [docs/backlog.md](docs/backlog.md).

## Further reading

- [AGENTS.md](AGENTS.md): conventions, the platform module contract, security rules that must hold, and decisions made so far. Coding agents read this first.
- [docs/architecture.md](docs/architecture.md): how posting, media storage and the security model work.
- [docs/platforms.md](docs/platforms.md): per-platform API details, limits, edge cases, and what has been verified.

Run `npm test` to check your changes. It needs no credentials and no network.
