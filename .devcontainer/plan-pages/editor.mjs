// The link base of the cards page : which window a file link opens, and how to name it. Read once, when the hub starts.
//   remote : the dev container's window — vscode://vscode-remote/dev-container+<hex>/workspace/<file> (default when the
//            authority is known) ; host : a local window on the host path ; file : the plain container path.
// The authority is the extension's own (<root>/.devcontainer/tmp/notify/.authority, the file notify-queue reads), else
// rebuilt from HOST_WORKSPACE_PATH exactly as notify-queue does. PLAN_PAGES_LINKS = auto | remote | host | file.
import fs from 'node:fs';
import path from 'node:path';

const PREFIX = 'dev-container+';

// Bit-exact : VS Code compares the authority verbatim, so key order and fields are the Dev Containers extension's.
export function rebuildAuthority(env) {
  const hostPath = env.HOST_WORKSPACE_PATH;
  if (!hostPath) return null;
  const win = /^[A-Za-z]:[\\/]/.test(hostPath);
  const sep = win ? '\\' : '/';
  const cfg = hostPath + sep + '.devcontainer' + sep + 'devcontainer.json';
  const configFile = { $mid: 1, fsPath: cfg };
  if (win) configFile._sep = 1;
  const uri = win ? cfg.replace(/\\/g, '/') : cfg;
  configFile.external = 'file://' + (win ? '/' : '') + uri;
  configFile.path = (win ? '/' : '') + uri;
  configFile.scheme = 'file';
  const payload = { hostPath, localDocker: env.DEVCONTAINER_LOCAL_DOCKER === 'true',
    settings: { context: env.DEVCONTAINER_DOCKER_CONTEXT || 'desktop-linux' }, configFile };
  return PREFIX + Buffer.from(JSON.stringify(payload), 'utf8').toString('hex');
}

// { form, authority?, root, host?, source } — source says which layer gave the authority : file, env or none.
export function editorBase(root, env = process.env) {
  let authority = null;
  let source = 'none';
  try {
    const cached = fs.readFileSync(path.join(root, '.devcontainer/tmp/notify/.authority'), 'utf8').trim();
    if (cached.startsWith(PREFIX) && /^[0-9a-fA-F]+$/.test(cached.slice(PREFIX.length))) { authority = cached; source = 'file'; }
  } catch { /* no file : not an error */ }
  if (!authority) { authority = rebuildAuthority(env); if (authority) source = 'env'; }
  const want = ['remote', 'host', 'file'].includes(env.PLAN_PAGES_LINKS) ? env.PLAN_PAGES_LINKS : 'auto';
  // auto = the plain form until the Mac has proved which link opens the right window (a wrong
  // remote link opened another folder and restarted Kev's container, 2026-12-20) : remote is opt-in.
  let form = want === 'auto' ? 'file' : want;
  if (form === 'remote' && !authority) form = 'file';
  if (form === 'host' && !env.HOST_WORKSPACE_PATH) form = 'file';
  const base = { form, root: '/workspace', source };
  if (authority) base.authority = authority;
  if (env.HOST_WORKSPACE_PATH) base.host = env.HOST_WORKSPACE_PATH;
  return base;
}
