// Starts a cloudflared quick tunnel to this server and saves its address to .env as TUNNEL_URL, since a quick
// tunnel gets a new random address on every run. The server reads .env only at startup, so restart it after
// (npm run start-all does that for you, through startTunnel()). Stop the tunnel with Ctrl+C.
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENV_FILE = new URL('../.env', import.meta.url);
const PORT = Number(process.env.PORT) || 3000;
// api.trycloudflare.com is the service cloudflared asks for the tunnel, not the tunnel itself.
const ADDRESS_RE = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/;

// Returns false when .env already has this address.
async function saveTunnelUrl(url) {
  let contents = '';
  try {
    contents = await readFile(ENV_FILE, 'utf8');
  } catch {}
  const line = `TUNNEL_URL=${url}`;
  if (contents.split(/\r?\n/).some((l) => l.trim() === line)) return false;
  contents = /^TUNNEL_URL=.*$/m.test(contents)
    ? contents.replace(/^TUNNEL_URL=.*$/m, line)
    : `${contents.replace(/\n*$/, '\n')}${line}\n`;
  await writeFile(ENV_FILE, contents);
  return true;
}

// Starts the tunnel. `address` resolves once its address is known and saved: { url, changed }, or { url, error }
// if .env couldn't be written. It rejects, with a message for the user, if cloudflared can't start.
export function startTunnel() {
  const child = spawn('cloudflared', ['tunnel', '--url', `http://localhost:${PORT}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const address = new Promise((resolveAddress, reject) => {
    let found = false;
    // cloudflared writes its log, including the new address, to stderr; it's passed through as it arrives.
    async function watch(chunk, out) {
      out.write(chunk);
      if (found) return;
      const match = ADDRESS_RE.exec(chunk.toString());
      if (!match) return;
      found = true;
      try {
        resolveAddress({ url: match[0], changed: await saveTunnelUrl(match[0]) });
      } catch (error) {
        resolveAddress({ url: match[0], error });
      }
    }
    child.stdout.on('data', (chunk) => watch(chunk, process.stdout));
    child.stderr.on('data', (chunk) => watch(chunk, process.stderr));
    child.on('error', (err) => reject(new Error(err.code === 'ENOENT'
      ? "cloudflared isn't installed or isn't on PATH. Install it (see \"Images and video on Threads and Instagram\" in the README), then open a new terminal."
      : `Couldn't start cloudflared: ${err.message}`)));
    child.on('exit', (code) => {
      if (!found) reject(new Error(`cloudflared stopped (exit code ${code}) before the tunnel had an address. Check its log above.`));
    });
  });
  return { child, address };
}

// npm run tunnel. Compared case-insensitively because Windows paths can differ in the drive letter's case.
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const { child, address } = startTunnel();
  // exitCode rather than exit(), so a rejection's message still gets printed.
  child.on('exit', (code) => { process.exitCode = code ?? 0; });
  address.then(({ url, changed, error }) => {
    if (error) console.log(`\nTunnel ready at ${url}, but .env couldn't be updated (${error.message}). Set TUNNEL_URL to it by hand.\n`);
    else if (!changed) console.log(`\nTunnel ready at ${url}, the same address .env already has.\n`);
    else console.log(`\nSaved TUNNEL_URL=${url} to .env. Restart the server (npm start) so it uses the new address.\n`);
  }, (err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
