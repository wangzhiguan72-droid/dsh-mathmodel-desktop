'use strict';

/**
 * Pure helpers for the desktop main process. This module must stay free of
 * the electron import so it can be unit-tested with plain node --test.
 */

const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

/**
 * Loopback ports a plain `dsh web` install owns (its CLI defaults). The
 * desktop app always spawns its own separate host and never binds these, so
 * the desktop instance and the user's own instance run side by side.
 */
const RESERVED_PORTS = new Set([3080, 3081]);

/** Preferred loopback range for the desktop host: DESKTOP_PORT_BASE + SPAN. */
const DESKTOP_PORT_BASE = 3082;
const DESKTOP_PORT_SPAN = 100;

/** Marker file written into a profile directory this app seeded itself. */
const SEED_MARKER = '.dsh-desktop-seed.json';

/** Active 0.4.5 shell rows; direct external inserts and disabled opt-ins are absent from /rows. */
const EXPECTED_WEB_FAMILY_ROWS = Object.freeze([
  'dsh-client-ui-web-ui-settings', 'dsh-client-ui-plugin-manager',
  'dsh-client-ui-market',
  'dsh-client-ui-task-board', 'dsh-client-ui-task-board-github',
  'dsh-client-ui-git-graph', 'dsh-remote-web-ui', 'dsh-update',
  'dsh-usage', 'dsh-session-archive', 'dsh-client-ui-model-capabilities',
].map((name) => '@linxin666/' + name));
const OPTIONAL_WEB_FAMILY_ROWS = new Set([
  '@linxin666/dsh-ssh', '@linxin666/dsh-liangshen',
  '@linxin666/dsh-client-ui-skill-explorer',
]);

/** 0.4.7's shell ledger excludes retired model-capabilities; win-bash is Windows-only. */
const WEB_FAMILY_ROWS_047 = Object.freeze([
  ...EXPECTED_WEB_FAMILY_ROWS.filter(name => name !== '@linxin666/dsh-client-ui-model-capabilities'),
  ...(process.platform === 'win32' ? ['@linxin666/dsh-win-bash'] : []),
]);
const OPTIONAL_WEB_FAMILY_ROWS_047 = new Set([
  '@linxin666/dsh-ssh', '@linxin666/dsh-liangshen',
  '@linxin666/dsh-client-ui-skill-explorer',
]);

const LEGACY_WEB_FAMILY_ROWS = Object.freeze([
  'dsh-client-ui-web-ui-settings', 'dsh-client-ui-plugin-manager',
  'dsh-client-ui-community-plugins', 'dsh-client-ui-market',
  'dsh-client-ui-task-board', 'dsh-client-ui-git-graph', 'dsh-remote-web-ui',
  'dsh-pet', 'dsh-usage', 'dsh-session-archive',
  'dsh-client-ui-model-capabilities', 'dsh-client-ui-preset-center', 'dsh-client-ui-skin-center',
].map(name => '@linxin666/' + name));

/**
 * 0.4.11 dropped /api/dsh-web-all/rows: each family row mounts its real package,
 * so health reads the active @linxin666 rows from the plugin manager inventory.
 * Default-off ssh/skill-explorer and user-switchable liangshen may be absent.
 */
const WEB_FAMILY_ROWS_0411 = Object.freeze([
  'dsh-web-all', 'dsh-client-ui-web-ui-settings', 'dsh-client-ui-plugin-manager',
  'dsh-client-ui-market', 'dsh-client-ui-task-board', 'dsh-client-ui-task-board-github',
  'dsh-agents', 'dsh-client-ui-git-graph', 'dsh-remote-web-ui', 'dsh-update',
  'dsh-remote-bridge', 'dsh-task-board-remote', 'dsh-usage', 'dsh-session-archive',
  'dsh-client-ui-message-edit', 'dsh-i18n', 'dsh-client-ui-browser-view',
  'dsh-client-ui-community-plugins', 'dsh-pet', 'dsh-client-ui-preset-center', 'dsh-client-ui-skin-center',
  ...(process.platform === 'win32' ? ['dsh-win-bash'] : []),
].map(name => '@linxin666/' + name));
const OPTIONAL_WEB_FAMILY_ROWS_0411 = new Set([
  '@linxin666/dsh-ssh', '@linxin666/dsh-liangshen',
  '@linxin666/dsh-client-ui-skill-explorer',
]);

const WEB_FAMILY_ROWS_0419 = Object.freeze([
  ...WEB_FAMILY_ROWS_0411.filter(name => name !== '@linxin666/dsh-client-ui-message-edit'),
  '@linxin666/dsh-client-ui-task-board-team', '@linxin666/dsh-client-ui-diagrams',
]);

// 0.4.21 keeps the 0.4.19 tree-era ledger and adds the always-active task-board-ssh
// row (ssh itself stays opt-in). Last web-all/remote-web-ui line on the rc.5 kernel;
// 0.4.22+ moved to the >=0.2.3-alpha channel.
const WEB_FAMILY_ROWS_0421 = Object.freeze([
  ...WEB_FAMILY_ROWS_0419,
  '@linxin666/dsh-client-ui-task-board-ssh',
]);

/** Active family package names from a plugin-manager listPlugins result. */
function activeWebFamilyRows(inventory) {
  const rows = Array.isArray(inventory) ? inventory : inventory?.plugins;
  if (!Array.isArray(rows)) return null;
  return rows.filter(row => typeof row?.moduleName === 'string' && row.moduleName.startsWith('@linxin666/') &&
    row.enabled === true && row.fiberPhase === 'active').map(row => row.moduleName);
}

function hasCompleteWebFamily(rows, version = '0.4.5') {
  if (version === '0.4.11' || version === '0.4.12' || version === '0.4.19' || version === '0.4.21') {
    const children = rows?.children;
    if (!Array.isArray(children) || new Set(children).size !== children.length) return false;
    const names = version === '0.4.21' ? WEB_FAMILY_ROWS_0421 : version === '0.4.19' ? WEB_FAMILY_ROWS_0419 : WEB_FAMILY_ROWS_0411;
    const required = new Set(names);
    return names.every(name => children.includes(name)) &&
      children.every(name => required.has(name) || OPTIONAL_WEB_FAMILY_ROWS_0411.has(name));
  }
  const children = rows?.children;
  if (!Array.isArray(children) || new Set(children).size !== children.length) return false;
  const names = version === '0.4.5' ? EXPECTED_WEB_FAMILY_ROWS
    : version === '0.4.7' ? WEB_FAMILY_ROWS_047
    : version === '0.3.23' ? LEGACY_WEB_FAMILY_ROWS : null;
  if (!names) return false;
  const required = new Set(names);
  return names.every((name) => children.includes(name)) &&
    children.every((name) => required.has(name) ||
      version === '0.4.5' && OPTIONAL_WEB_FAMILY_ROWS.has(name) ||
      version === '0.4.7' && OPTIONAL_WEB_FAMILY_ROWS_047.has(name));
}

/**
 * argv fragments that mark a second launch as a programmatic spawn of this
 * executable (doctor supervisor/provisioning children, CLI helpers) rather
 * than a real user double-click. Raising the main window for such launches
 * is the #1382 focus-stealing loop: every background retry repaints and
 * focuses the window while the child itself fails the single-instance lock.
 */
const PROGRAMMATIC_LAUNCH_MARKERS = ['cli.mjs', 'supervisor', 'provision', '--parent-pid'];

/**
 * Decide whether a `second-instance` argv belongs to a programmatic spawn of
 * the app executable. A genuine user launch carries no arguments.
 * @param {readonly string[]} argv - full second-instance argv (exe path first).
 * @returns {boolean}
 */
function isProgrammaticLaunch(argv) {
  return argv.some((arg) => PROGRAMMATIC_LAUNCH_MARKERS.some((marker) => String(arg).includes(marker)));
}

/** Version stamp file produced by scripts/build-runtime.mjs. */
const RUNTIME_STAMP = 'VERSION.json';

/**
 * Resolve the on-disk locations of the bundled runtime payload.
 * @param {string} resourcesRoot - process.resourcesPath when packaged, else
 *   the desktop/resources directory in a development checkout.
 * @param {string} platform - process.platform.
 * @param {string} arch - process.arch.
 */
function resolveRuntimePaths(resourcesRoot, platform, arch, packaged = true) {
  const runtimeRoot = path.join(resourcesRoot, 'runtime');
  // Packaged builds map node-<os>-<arch> to runtime/node via extraResources;
  // a development checkout keeps the per-platform directory name in the same
  // electron-builder os spelling (mac/win) the staged layout uses.
  const runtimeOs = platform === 'darwin' ? 'mac' : platform === 'win32' ? 'win' : platform;
  const nodeRoot = packaged ? path.join(runtimeRoot, 'node') : path.join(runtimeRoot, 'node-' + runtimeOs + '-' + arch);
  return {
    runtimeRoot,
    nodeBin: platform === 'win32'
      ? path.join(nodeRoot, 'node.exe')
      : path.join(nodeRoot, 'bin', 'node'),
    nodeHome: nodeRoot,
    hostBin: path.join(runtimeRoot, 'host', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'),
    profileSeed: path.join(runtimeRoot, 'profile-web'),
    stampFile: path.join(runtimeRoot, RUNTIME_STAMP),
  };
}

/**
 * Resolve the DSH profile name this desktop edition manages: an explicit
 * DSH_PROFILE from the environment wins, everything else falls back to the
 * edition's dedicated profile — so the desktop app seeds and drives its own
 * profile and never touches the user-managed `web` profile a plain `dsh web`
 * run would use, while $DSH_HOME (skills, sessions, credentials) stays shared.
 * @param {NodeJS.ProcessEnv} env
 */
function resolveProfileName(env) {
  const configured = env.DSH_PROFILE;
  if (configured === undefined || configured.trim() === '') return 'mathmodel';
  const name = configured.trim();
  if (name === '.' || name === '..' || /[\\/:\0]/.test(name)) {
    throw new Error(`invalid DSH_PROFILE name: ${name}`);
  }
  return name;
}

/** Changes when a new runtime build or installation location needs fresh links. */
function profileSeedStamp(stamp, runtimeRoot) {
  return [
    'framework-singleton-v1',
    stamp?.node ?? 'unknown',
    stamp?.host ?? 'unknown',
    stamp?.webAll ?? 'unknown',
    stamp?.builtAt ?? 'unknown',
    path.resolve(runtimeRoot),
  ].join(' / ');
}

/**
 * Resolve the DSH home the desktop app manages: an explicit DSH_HOME from the
 * environment wins, everything else falls back to this edition's own
 * `~/.dsh-mathmodel` — a dedicated home so the desktop host and a CLI `dsh web`
 * install never fight over the shared module-fallback links in one `$DSH_HOME`.
 * Shared assets (skills, agent presets) are junctioned into it at setup.
 * @param {NodeJS.ProcessEnv} env
 * @param {string} homedir
 */
function resolveDshHome(env, homedir) {
  const configured = env.DSH_HOME;
  if (configured === undefined || configured.trim() === '') return path.join(homedir, '.dsh-mathmodel');
  const trimmed = configured.trim();
  if (trimmed === '~') return homedir;
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) return path.join(homedir, trimmed.slice(2));
  return path.resolve(trimmed);
}

/**
 * Construct the environment block for the spawned dsh host child process.
 * Prepends the bundled Node distribution's bin directory to PATH so anything
 * the host shells out to resolves against the bundled runtime.
 *
 * Normalizes PATH across platforms: on Windows, process.env frequently exposes 'Path'
 * rather than 'PATH'. Spreading process.env into a plain JS object preserves 'Path',
 * so assigning env.PATH directly would leave the existing system PATH under 'Path'
 * while env.PATH only contains nodeBinDir. In Windows process creation, this duplicate
 * or shadowed key causes spawned children (such as powershell.exe for DPAPI decryption)
 * to fail with ENOENT. We normalize all case variants of PATH into a single env.PATH.
 *
 * Normalizes NODE_PATH across platforms: ensures node_modules search fallback
 * reaches the bundled host runtime, the user's $DSH_HOME/profiles/node_modules,
 * and any specified extra paths so dynamically installed profile plugins find
 * their peer and shared dependencies without relying on CLI pre-healing.
 *
 * @param {string} home - resolved DSH_HOME.
 * @param {string} nodeHome - bundled node runtime directory.
 * @param {string} [platform] - process.platform override for testing.
 * @param {NodeJS.ProcessEnv} [baseEnv] - environment to derive from.
 * @param {readonly string[]} [extraNodePaths] - additional node_modules paths.
 * @returns {Record<string, string | undefined>}
 */
function childEnv(home, nodeHome, platform = process.platform, baseEnv = process.env, extraNodePaths = []) {
  const env = { ...baseEnv, DSH_HOME: home };
  const delimiter = platform === 'win32' ? ';' : ':';
  const nodeBinDir = platform === 'win32' ? nodeHome : path.posix.join(nodeHome, 'bin');

  let existingPath = '';
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === 'PATH') {
      if (!existingPath && typeof env[key] === 'string' && env[key] !== '') {
        existingPath = env[key];
      }
      delete env[key];
    }
  }

  env.PATH = nodeBinDir + (existingPath ? delimiter + existingPath : '');
  delete env.ELECTRON_RUN_AS_NODE;

  let existingNodePath = '';
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === 'NODE_PATH') {
      if (!existingNodePath && typeof env[key] === 'string' && env[key] !== '') {
        existingNodePath = env[key];
      }
      delete env[key];
    }
  }

  const nodePaths = [];
  for (const entry of extraNodePaths) {
    if (entry && !nodePaths.includes(entry)) nodePaths.push(entry);
  }
  if (existingNodePath) {
    for (const entry of existingNodePath.split(delimiter)) {
      if (entry && !nodePaths.includes(entry)) nodePaths.push(entry);
    }
  }
  if (nodePaths.length > 0) {
    env.NODE_PATH = nodePaths.join(delimiter);
  }

  return env;
}

/**
 * Ensure fallback module junctions exist for installed profile plugins so
 * missing peer dependencies (such as @deepseek-ai/dsh-client-ui-primitives)
 * resolve immediately on boot without requiring a terminal `dsh web` run.
 *
 * @param {string} home - $DSH_HOME.
 * @param {string} hostRuntimeDir - runtimeRoot/host.
 * @param {string} [profileName] - profile directory name under profiles/.
 */
function ensureProfileFallbacks(home, hostRuntimeDir, profileName = 'web') {
  const profileDir = path.join(home, 'profiles', profileName);
  const profilePkgFile = path.join(profileDir, 'package.json');

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(profilePkgFile, 'utf8'));
  } catch {
    return;
  }

  const bundles = manifest && manifest.dsh && manifest.dsh.profile && Array.isArray(manifest.dsh.profile.bundles)
    ? manifest.dsh.profile.bundles
    : [];
  const dependencies = Object.keys((manifest && manifest.dependencies) || {});
  const allPluginNames = new Set([...bundles, ...dependencies]);
  if (allPluginNames.size === 0) return;

  const candidateSourceDirs = [
    path.join(hostRuntimeDir, 'node_modules'),
    path.join(home, 'profiles', 'node_modules'),
  ];
  if (process.platform === 'win32' && process.env.APPDATA) {
    candidateSourceDirs.push(path.join(process.env.APPDATA, 'npm', 'node_modules'));
  }

  const profileModulesDir = path.join(profileDir, 'node_modules');
  const fallbackModulesDir = path.join(profileDir, '.dsh-module-fallback', 'node_modules');

  const ensureJunction = (target, linkPath) => {
    try {
      if (fs.existsSync(linkPath)) return;
      fs.mkdirSync(path.dirname(linkPath), { recursive: true });
      fs.symlinkSync(target, linkPath, 'junction');
    } catch {
      // Best-effort; continue
    }
  };

  const presentPeers = new Set();
  for (const pluginName of allPluginNames) {
    const pluginPkg = path.join(profileModulesDir, pluginName, 'package.json');
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(pluginPkg, 'utf8'));
    } catch {
      continue;
    }
    const peers = Object.keys(pkg.peerDependencies || {});
    for (const peer of peers) {
      if (presentPeers.has(peer)) continue;
      const targetInProfile = path.join(profileModulesDir, peer);
      if (fs.existsSync(targetInProfile)) {
        presentPeers.add(peer);
        continue;
      }

      for (const sourceRoot of candidateSourceDirs) {
        const candidate = path.join(sourceRoot, peer);
        if (fs.existsSync(candidate)) {
          const fallbackLink = path.join(fallbackModulesDir, peer);
          ensureJunction(candidate, fallbackLink);
          ensureJunction(fallbackLink, targetInProfile);
          break;
        }
      }
    }
  }
}

/** Make shared official packages resolve to the host's single physical copy. */
function ensureFrameworkCohort(home, hostRuntimeDir, profileName = 'web', expectedStamp) {
  const profileDir = path.join(home, 'profiles', profileName);
  const markerFile = path.join(profileDir, SEED_MARKER);
  if (!fs.existsSync(markerFile)) return { linked: [] };
  const marker = readStampFile(markerFile);
  if (typeof marker?.stamp !== 'string' || marker.stamp.trim() === '') {
    throw new Error(`framework cohort: invalid profile seed marker: ${markerFile}`);
  }
  if (!fs.existsSync(path.join(profileDir, 'package.json'))) {
    throw new Error(`framework cohort: seeded profile package.json is missing: ${profileDir}`);
  }
  if (expectedStamp !== undefined && marker.stamp !== expectedStamp) {
    throw new Error(`framework cohort: profile seed stamp differs from runtime (${marker.stamp} != ${expectedStamp})`);
  }

  const samePath = (left, right) => process.platform === 'win32'
    ? path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase()
    : path.resolve(left) === path.resolve(right);
  const requireLocalDirectory = (directory, parent) => {
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink() ||
        !samePath(fs.realpathSync(directory), path.join(fs.realpathSync(parent), path.basename(directory)))) {
      throw new Error(`framework cohort: profile directory escapes its owner: ${directory}`);
    }
  };
  requireLocalDirectory(path.join(home, 'profiles'), home);
  requireLocalDirectory(profileDir, path.join(home, 'profiles'));
  const profileModules = path.join(profileDir, 'node_modules');
  const profileScope = path.join(profileModules, '@deepseek-ai');
  if (!fs.existsSync(profileScope)) {
    throw new Error(`framework cohort: seeded profile official package scope is missing: ${profileScope}`);
  }
  requireLocalDirectory(profileModules, profileDir);
  requireLocalDirectory(profileScope, profileModules);

  const hostScope = path.join(hostRuntimeDir, 'node_modules', '@deepseek-ai');
  if (!fs.existsSync(hostScope)) return { linked: [] };
  if (!fs.lstatSync(hostScope).isDirectory() || fs.lstatSync(hostScope).isSymbolicLink()) {
    throw new Error(`framework cohort: host scope is not a real directory: ${hostScope}`);
  }
  const toLink = [];
  for (const entry of fs.readdirSync(profileScope, { withFileTypes: true })) {
    const profilePkg = path.join(profileScope, entry.name);
    const hostPkg = path.join(hostScope, entry.name);
    if (!fs.existsSync(path.join(hostPkg, 'package.json'))) continue;
    if (!fs.lstatSync(hostPkg).isDirectory() || fs.lstatSync(hostPkg).isSymbolicLink()) continue;
    if (entry.isSymbolicLink()) {
      if (!samePath(fs.realpathSync(profilePkg), fs.realpathSync(hostPkg))) {
        throw new Error(`framework cohort: profile package points outside host runtime: ${profilePkg}`);
      }
      continue;
    }
    if (!entry.isDirectory()) continue;
    requireLocalDirectory(profilePkg, profileScope);
    if (!fs.existsSync(path.join(profilePkg, 'package.json'))) continue;
    const profileManifest = JSON.parse(fs.readFileSync(path.join(profilePkg, 'package.json'), 'utf8'));
    const hostManifest = JSON.parse(fs.readFileSync(path.join(hostPkg, 'package.json'), 'utf8'));
    if (profileManifest.name !== hostManifest.name || profileManifest.version !== hostManifest.version) {
      throw new Error(`framework cohort: ${entry.name} differs between profile (${profileManifest.name}@${profileManifest.version}) and host (${hostManifest.name}@${hostManifest.version})`);
    }
    toLink.push({ name: entry.name, profilePkg, hostPkg });
  }
  const linked = [];
  let backupDir;
  const moved = [];
  try {
    for (const { name, profilePkg, hostPkg } of toLink) {
      if (!backupDir) backupDir = fs.mkdtempSync(path.join(profileDir, '.dsh-framework-cohort-backup-'));
      const backupPkg = path.join(backupDir, name);
      fs.renameSync(profilePkg, backupPkg);
      moved.push({ name, profilePkg, backupPkg });
      fs.symlinkSync(hostPkg, profilePkg, 'junction');
      linked.push(name);
    }
  } catch (error) {
    const restoreErrors = [];
    for (const { name, profilePkg, backupPkg } of moved.reverse()) {
      try {
        let current;
        try { current = fs.lstatSync(profilePkg); } catch (probeError) {
          if (probeError.code !== 'ENOENT') throw probeError;
        }
        if (current) {
          if (!current.isSymbolicLink()) throw new Error(`unexpected replacement at ${profilePkg}`);
          fs.unlinkSync(profilePkg);
        }
        fs.renameSync(backupPkg, profilePkg);
      } catch (restoreError) {
        restoreErrors.push(`${name}: ${restoreError.message}; original remains at ${backupPkg}`);
      }
    }
    const recovery = restoreErrors.length > 0 ? `; rollback failed: ${restoreErrors.join('; ')}` : '; previous packages restored';
    throw new Error(`framework cohort: package alignment failed: ${error.message}${recovery}`, { cause: error });
  }
  return { linked, backupDir };
}

/**
 * Check whether required Visual C++ runtime libraries exist on Windows.
 * Returns true on non-Windows platforms or when the required DLLs are present.
 *
 * @param {string} [platform] - process.platform override for testing.
 * @param {string} [systemRoot] - Windows system directory override.
 * @returns {boolean}
 */
function checkVcRuntime(platform = process.platform, systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows') {
  if (platform !== 'win32') return true;
  const sys32 = path.join(systemRoot, 'System32');
  const vcruntime = path.join(sys32, 'vcruntime140.dll');
  return fs.existsSync(vcruntime);
}

/**
 * Read a JSON stamp file; undefined when missing or unreadable.
 * @param {string} stampFile
 */
function readStampFile(stampFile) {
  try {
    return JSON.parse(fs.readFileSync(stampFile, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Decide how the live web profile relates to the bundled seed.
 * @param {string} profileDir - $DSH_HOME/profiles/web.
 * @param {string} stamp - current runtime stamp string.
 * @returns {'seed' | 'reseed' | 'leave'} - seed when missing, reseed when we
 *   seeded it before and the stamp moved, leave when it is user-managed.
 */
function profileAction(profileDir, stamp) {
  if (!fs.existsSync(path.join(profileDir, 'package.json'))) return 'seed';
  const marker = readStampFile(path.join(profileDir, SEED_MARKER));
  if (marker === undefined) return 'leave';
  return marker.stamp === stamp ? 'leave' : 'reseed';
}

function isDesktopSeededProfile(profileDir) {
  const marker = readStampFile(path.join(profileDir, SEED_MARKER));
  return Boolean(marker && typeof marker.stamp === 'string' && marker.stamp.length > 0);
}

/**
 * Copy the bundled seed profile into place. Only ever touches profiles this
 * app seeded itself; user-managed profiles are left untouched. On reseed the
 * user's patch layer and its backups survive: node_modules and the manifests
 * are replaced, cordis.patch.yml* files are kept.
 */
function applyProfileSeed(seedDir, profileDir, action, stamp, extra) {
  for (const directory of [path.dirname(profileDir), profileDir]) {
    let stat;
    try {
      stat = fs.lstatSync(directory);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error(`profile seed: target is not a local directory: ${directory}`);
    }
  }
  const keep = (source) => path.resolve(path.dirname(source)) === path.resolve(seedDir) &&
    path.basename(source).startsWith('cordis.patch.yml');
  if (action === 'reseed') {
    // Electron's recursive rm can follow junctions into shared host packages,
    // even via original-fs. Inspect each entry with native lstat and unlink
    // links directly; never descend into their targets.
    const removalFs = process.versions.electron ? require('original-fs') : fs;
    const removeEntry = (target) => {
      let stat;
      try { stat = removalFs.lstatSync(target); } catch (error) {
        if (error.code === 'ENOENT') return;
        throw error;
      }
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        removalFs.unlinkSync(target);
        return;
      }
      for (const name of removalFs.readdirSync(target)) removeEntry(path.join(target, name));
      removalFs.rmdirSync(target);
    };
    for (const name of ['node_modules', 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml']) {
      removeEntry(path.join(profileDir, name));
    }
  }
  fs.mkdirSync(profileDir, { recursive: true });
  fs.cpSync(seedDir, profileDir, {
    recursive: true,
    dereference: true,
    filter: (source) => action !== 'reseed' || !keep(source),
  });
  // pnpm records the build machine's store and virtual store paths; left as
  // is, the next `pnpm install` in this profile sees a mismatch and purges
  // node_modules. The store is the seed workspace's `storeDir: ../../.pnpm-store`
  // under the layout directory of the bundled pnpm 11.
  const modulesYaml = path.join(profileDir, 'node_modules', '.modules.yaml');
  if (fs.existsSync(modulesYaml)) {
    const virtualStore = path.join(profileDir, 'node_modules', '.pnpm');
    const store = path.resolve(profileDir, '..', '..', '.pnpm-store', 'v11');
    fs.writeFileSync(modulesYaml, fs.readFileSync(modulesYaml, 'utf8')
      .replace(/^virtualStoreDir: .*?(\r?)$/m, (_, cr) => `virtualStoreDir: ${virtualStore}${cr}`)
      .replace(/^storeDir: .*?(\r?)$/m, (_, cr) => `storeDir: ${store}${cr}`));
  }
  // Bundled plugins are file:..\..\plugins\X dependencies; that pnpm install
  // fails with ENOENT (and leaves node_modules empty) unless each folder
  // exists. Fill missing ones from the seeded copy; existing ones are the user's.
  const manifestFile = path.join(profileDir, 'package.json');
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
  for (const [name, spec] of Object.entries(manifest.dependencies ?? {})) {
    if (!/^file:\.\.[\\/]\.\.[\\/]plugins[\\/]/.test(spec)) continue;
    const target = path.resolve(profileDir, spec.slice('file:'.length));
    const seeded = path.join(profileDir, 'node_modules', ...name.split('/'));
    if (!fs.existsSync(target) && fs.existsSync(seeded)) fs.cpSync(seeded, target, { recursive: true, dereference: true });
  }
  const marker = { stamp, seededAt: new Date().toISOString(), ...extra };
  fs.writeFileSync(path.join(profileDir, SEED_MARKER), JSON.stringify(marker, null, 2) + '\n');
}

/**
 * Probe whether a dsh web GUI already answers at the given URL.
 * @param {string} url
 * @param {number} timeoutMs
 * @returns {Promise<boolean>}
 */
function probeGui(url, timeoutMs) {
  return new Promise((resolvePromise) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolvePromise(response.statusCode !== undefined && response.statusCode < 500);
    });
    request.setTimeout(timeoutMs, () => {
      request.destroy();
      resolvePromise(false);
    });
    request.on('error', () => resolvePromise(false));
  });
}

/**
 * Ask the OS for a free loopback port.
 * @returns {Promise<number>}
 */
function findFreePort() {
  return new Promise((resolvePromise, rejectPromise) => {
    const server = net.createServer();
    server.once('error', rejectPromise);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolvePromise(port));
    });
  });
}

/**
 * Bind-test one loopback port.
 * @param {number} port
 * @returns {Promise<boolean>}
 */
function isPortFree(port) {
  return new Promise((resolvePromise) => {
    const server = net.createServer();
    server.once('error', () => resolvePromise(false));
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolvePromise(true));
    });
  });
}

/**
 * Pick the loopback port for the desktop host: the dedicated range right
 * above the reserved pair first (a stable address across launches while it
 * has room), then an OS-assigned port. The user's own CLI defaults 3080/3081
 * are excluded by contract on both paths — the desktop host never takes them.
 * @returns {Promise<number>}
 */
async function findHostPort() {
  for (let port = DESKTOP_PORT_BASE; port < DESKTOP_PORT_BASE + DESKTOP_PORT_SPAN; port++) {
    if (await isPortFree(port)) return port;
  }
  for (;;) {
    const port = await findFreePort();
    if (!RESERVED_PORTS.has(port)) return port;
  }
}

/**
 * Wait until the spawned host serves the GUI, or fail when the host exits
 * first or the deadline passes.
 */
async function waitForGui(port, options) {
  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + options.deadlineMs;
  for (;;) {
    if (!options.isAlive()) throw new Error('the dsh host process exited before the GUI became ready');
    const tokenUrl = options.getTokenUrl?.();
    if (tokenUrl || !options.getTokenUrl) {
      if (tokenUrl) {
        const endpoint = new URL(tokenUrl);
        if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1'
          || endpoint.port !== String(port) || endpoint.username || endpoint.password
          || !endpoint.searchParams.get('token')) {
          throw new Error('the dsh host published an unexpected GUI endpoint');
        }
      }
      if (await probeGui(url, 1500)) return tokenUrl;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`timed out after ${Math.round(options.deadlineMs / 1000)}s waiting for ${url}`);
    // When stdout announces readiness, verify HTTP immediately. Until then,
    // requesting the index repeatedly makes the host render it during startup.
    const signal = !tokenUrl && !options.announcement?.aborted ? options.announcement : undefined;
    try { await delay(Math.min(remaining, 500), undefined, { signal }); }
    catch (error) { if (error.name !== 'AbortError') throw error; }
  }
}

/**
 * The host prints its tokenized GUI URL on this stdout line. A non-loopback
 * bind makes the host append a ` (LAN: …)` suffix (#1377), so the suffix is
 * optional here; the line anchor stays so only full URL lines match.
 */
const TOKEN_URL_PATTERN = /^dsh web: (\S+)(?: \(LAN: \S+\))?$/;

/**
 * Extract the tokenized GUI URL from one host stdout line, if any.
 * @param {string} line
 * @returns {string | undefined}
 */
function parseTokenUrlLine(line) {
  const match = TOKEN_URL_PATTERN.exec(line);
  return match === null ? undefined : match[1];
}

/**
 * Parse a Node.js SHASUMS256.txt into a name -> hash map.
 * @param {string} text
 * @returns {Map<string, string>}
 */
function parseShasums(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const match = /^([0-9a-f]{64})\s+(\S+)$/.exec(line.trim());
    if (match !== null) map.set(match[2], match[1]);
  }
  return map;
}

module.exports = {
  RESERVED_PORTS,
  DESKTOP_PORT_BASE,
  DESKTOP_PORT_SPAN,
  SEED_MARKER,
  EXPECTED_WEB_FAMILY_ROWS,
  WEB_FAMILY_ROWS_0411,
  WEB_FAMILY_ROWS_0419,
  WEB_FAMILY_ROWS_0421,
  activeWebFamilyRows,
  hasCompleteWebFamily,
  RUNTIME_STAMP,
  resolveRuntimePaths,
  resolveDshHome,
  resolveProfileName,
  profileSeedStamp,
  childEnv,
  isProgrammaticLaunch,
  readStampFile,
  profileAction,
  isDesktopSeededProfile,
  applyProfileSeed,
  probeGui,
  findFreePort,
  isPortFree,
  findHostPort,
  waitForGui,
  parseTokenUrlLine,
  parseShasums,
  ensureProfileFallbacks,
  ensureFrameworkCohort,
  checkVcRuntime,
};
