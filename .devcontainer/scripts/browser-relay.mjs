// `wtf browser relay <port> [path]` — show a page in the agent browser : relay a local port onto
// the first free port of the agent browser's pool (devcontainer/browser-1…4 : 25003-25006, the
// only ports it may open with 25002 — ports.tsv). A plain TCP relay : Host, cookies, websockets
// pass as they are ; a page that writes its own port into its URLs leaves the pool and is refused.
// Detached (port.sh run : lease, stop with wtf port stop <pool port>). Never stops anything.
//   node .devcontainer/scripts/browser-relay.mjs 25100 /drafts/x/
//   node .devcontainer/scripts/browser-relay.mjs --serve 25100     (what port.sh run runs)
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const PORT_SH = path.join(HERE, 'port.sh');
const POOL = ['browser-1', 'browser-2', 'browser-3', 'browser-4'];
const args = process.argv.slice(2);

if (args[0] === '--serve') {
  const target = Number(args[1]);
  net.createServer((a) => {
    const b = net.connect(target, '127.0.0.1');
    a.pipe(b).pipe(a);
    a.on('error', () => b.destroy());
    b.on('error', () => a.destroy());
  }).listen(Number(process.env.PORT), '127.0.0.1', () => console.log(`relay ${process.env.PORT} → ${target}`));
} else {
  const target = Number(args[0]);
  const page = args[1] || '/';
  if (!target) { console.error('usage : wtf browser relay <port> [path]'); process.exit(2); }
  const listens = (port) => new Promise((ok) => {
    const s = net.connect(port, '127.0.0.1', () => { s.end(); ok(true); });
    s.on('error', () => ok(false));
  });
  if (!(await listens(target))) console.log(`  ⚠︎ rien n'écoute sur ${target} pour l'instant : le relais attend qu'il démarre`);
  let started = 0;
  for (const name of POOL) {
    const got = spawnSync('bash', [PORT_SH, 'get', 'devcontainer/' + name], { encoding: 'utf8' });
    if (got.status !== 0) continue;
    const port = Number(got.stdout.trim());
    const log = fs.openSync(`/tmp/browser-relay-${port}.log`, 'a');
    spawn('bash', [PORT_SH, 'run', 'devcontainer/' + name, '--', 'node', path.join(HERE, 'browser-relay.mjs'), '--serve', String(target)],
      { detached: true, stdio: ['ignore', log, log] }).unref();
    for (let i = 0; i < 30 && !(await listens(port)); i++) await new Promise((r) => setTimeout(r, 100));
    started = port;
    break;
  }
  if (!started) {
    console.log('  ⚠︎ les 4 ports du navigateur de l\'agent sont pris (wtf port list) : libère-en un, ou lance la page avec PORT= sur l\'un d\'eux');
    process.exit(1);
  }
  console.log(`  ${target} relayé sur ${started} : agent-browser up http://localhost:${started}${page}`);
  console.log(`  arrêt : wtf port stop ${started}`);
}
