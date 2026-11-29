// npm run start-all: starts the tunnel, waits until its address is saved to .env, then starts the server, so the
// server uses the new address with no restart. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startTunnel } from './tunnel.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Both logs share one terminal, so a box marks where each section starts.
const BANNER_WIDTH = 50;
function banner(text) {
  const line = '─'.repeat(BANNER_WIDTH);
  const left = Math.floor((BANNER_WIDTH - text.length) / 2);
  const inner = ' '.repeat(left) + text + ' '.repeat(BANNER_WIDTH - text.length - left);
  console.log(`\n┌${line}┐\n│${inner}│\n└${line}┘\n`);
}

banner('Starting tunnel');
const { child: tunnel, address } = startTunnel();
let server = null;

tunnel.on('exit', (code) => {
  server?.kill();
  process.exitCode = code ?? 0;
});

try {
  const { url, changed, error } = await address;
  if (changed) banner('Updated tunnel host');
  console.log(error
    ? `\nTunnel ready at ${url}, but .env couldn't be updated (${error.message}). Starting the server with it anyway; set TUNNEL_URL in .env by hand for next time.`
    : `\nTunnel ready at ${url}.`);
  banner('Starting server');
  // --env-file never overrides a variable that's already set, and this process loaded the old TUNNEL_URL from
  // .env, so the new address is passed explicitly.
  server = spawn(process.execPath, ['--env-file-if-exists=.env', 'server.js'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, TUNNEL_URL: url },
  });
  // If the server stops (port already in use, say), the tunnel has nothing to serve, so stop it too.
  server.on('exit', (code) => {
    tunnel.kill();
    process.exit(code ?? 0);
  });
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
