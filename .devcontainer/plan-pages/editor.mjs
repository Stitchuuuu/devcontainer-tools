// The link base of the cards page : which opener a file link takes (the table is render.mjs's OPENERS). Read once, when
// the hub starts. PLAN_PAGES_LINKS = file (unset : the plain container path, as before) | remote (the dev container's
// window open on /workspace — vscode://vscode-remote/dev-container+<hex>/workspace/<file>:<line>) | host (a local window
// on the host path) | auto (remote in a dev container whose authority is known, else file).
// The authority is the extension's own (<root>/.devcontainer/tmp/notify/.authority, the file notify-queue reads), else
// rebuilt from HOST_WORKSPACE_PATH exactly as notify-queue does.
import fs from 'node:fs';
import path from 'node:path';
import { openerOf } from './render.mjs';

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
  // Unset : the plain form until the Mac confirms the remote link (a line-less remote link replaced the folder of the
  // /workspace window and restarted it, 2026-12-20 ; the :<line> form is proved from VS Code's source).
  const want = env.PLAN_PAGES_LINKS || 'file';
  const isContainer = fs.existsSync(path.join(root, '.devcontainer/devcontainer.json'));
  const asked = want === 'auto' ? (isContainer ? 'remote' : 'file') : want;
  const base = { form: 'file', root: '/workspace', source };
  if (authority) base.authority = authority;
  if (env.HOST_WORKSPACE_PATH) base.host = env.HOST_WORKSPACE_PATH;
  base.form = openerOf(asked, base).setting;
  return base;
}
