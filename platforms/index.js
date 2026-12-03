import x from './x.js';
import bluesky from './bluesky.js';
import mastodon from './mastodon.js';
import threads from './threads.js';
import instagram from './instagram.js';
import linkedin from './linkedin.js';
import facebook from './facebook.js';
import telegram from './telegram.js';
import discord from './discord.js';
import youtube from './youtube.js';

// Each platform exports:
//   { id, name, limit, media: rules (see public/rules.js), title?, textForbids?, envVars, isConfigured(),
//     post(text, media, options) -> { url }, paused? }
// paused: a sentence saying why the platform is switched off. It isn't offered, posts to it fail with that
// sentence, and "Finish by hand" asks to post there by hand.
// Display order on the page: the user's main platforms first.
export const platforms = [x, youtube, instagram, linkedin, discord, facebook, bluesky, mastodon, threads, telegram];
