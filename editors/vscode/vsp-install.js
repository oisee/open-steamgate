"use strict";
// vsp, the ADT MCP client the extension offers as "OSD (vsp)", in the one
// version that is tested against this system: vsp-release.json names the
// release and the hash of each platform's binary, and CI's ADT lifecycle
// builds the same commit (.github/ci/vsp.ref). The extension never runs a
// vsp it downloaded without that hash matching.
//
// Where a vsp comes from, in order: the osd.mcp.vsp setting (the user's
// own, taken as it is); the copy this extension installed; a vsp on PATH,
// if it is at least the pinned version. Anything else is "missing" or
// "too old", and the extension offers to install the pinned one.
//
// The pure half (version parsing, the platform's asset, the install with
// an injected fetch) is tested in test/vscode-vsp-install.mjs.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {execFile} = require("node:child_process");

const RELEASE = require("./vsp-release.json");

/** "vsp version v2.61.0-5-g2a47b87 (commit: ...)" -> [2, 61, 0] */
function parseVersion(text) {
  const m = /\bv?(\d+)\.(\d+)\.(\d+)/.exec(String(text ?? ""));
  return m ? m.slice(1, 4).map(Number) : undefined;
}

/** a >= b, for [major, minor, patch]. A build past a tag ("v2.62.1-3-g...")
 * counts as that tag. */
function atLeast(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

function assetFor(platform = process.platform, arch = process.arch) {
  return RELEASE.assets[`${platform}-${arch}`];
}

/** Whether the copy at `file` is the pinned artefact's size: a truncated,
 * emptied or quarantined file is not taken, and is downloaded again. */
function intact(file, platform = process.platform, arch = process.arch) {
  try { return fs.statSync(file).size === assetFor(platform, arch)?.size; } catch { return false; }
}

/** Where this extension keeps its own copy. */
function installedPath(storageDir, platform = process.platform) {
  return path.join(storageDir, "vsp", RELEASE.tag, platform === "win32" ? "vsp.exe" : "vsp");
}

const versionCache = new Map();
/** The version a vsp binary reports, cached per path and mtime; "pending"
 * while the first `--version` runs. Never blocks: the provider is called on
 * the extension host's thread, and a vsp that hangs must not hang it.
 * `onKnown` is called once the answer is in. */
function versionOf(binary, onKnown = () => {}) {
  let stat;
  try { stat = fs.statSync(binary); } catch { return undefined; }
  const key = `${binary}:${stat.mtimeMs}`;
  if (versionCache.has(key)) return versionCache.get(key);
  versionCache.set(key, "pending");
  // a .cmd/.bat on Windows needs a shell (Node refuses to spawn one without)
  const shell = process.platform === "win32" && /\.(cmd|bat)$/i.test(binary);
  try {
    execFile(binary, ["--version"], {encoding: "utf8", timeout: 5000, shell}, (error, stdout) => {
      versionCache.set(key, error ? undefined : parseVersion(stdout) ?? undefined);
      onKnown();
    });
  } catch {
    versionCache.set(key, undefined);
    return undefined;
  }
  return "pending";
}

/** Which vsp to run: {command, source}, {pending} while a PATH vsp's version
 * is being asked, or {missing: "absent" | "too old" | "no version", found}. */
function chooseVsp({configured, storageDir, findOnPath, platform = process.platform, version = versionOf, onKnown}) {
  if (configured) return {command: configured, source: "setting"};
  const own = storageDir && installedPath(storageDir, platform);
  if (own && intact(own, platform)) return {command: own, source: "installed"};
  const onPath = findOnPath?.("vsp");
  if (!onPath) return {missing: "absent"};
  const v = version(onPath, onKnown);
  if (v === "pending") return {pending: true, found: onPath};
  if (v && atLeast(v, parseVersion(RELEASE.tag))) return {command: onPath, source: "path"};
  // a source build without a version stamp says "dev": not provably the pin
  if (!v) return {missing: "no version", found: onPath};
  return {missing: "too old", found: onPath, version: `v${v.join(".")}`};
}

/** Download the platform's binary, check its hash, put it in place. */
async function installVsp(storageDir, {fetchImpl = fetch, platform = process.platform, arch = process.arch, timeoutMs = 600000} = {}) {
  const asset = assetFor(platform, arch);
  if (!asset) throw new Error(`vsp ${RELEASE.tag} has no binary for ${platform}-${arch}`);
  const target = installedPath(storageDir, platform);
  // already there: a running vsp.exe cannot be replaced on Windows anyway
  if (intact(target, platform, arch)) return target;
  const url = `https://github.com/${RELEASE.repository}/releases/download/${RELEASE.tag}/${asset.name}`;
  const response = await fetchImpl(url, {redirect: "follow", signal: AbortSignal.timeout(timeoutMs)});
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== asset.sha256) throw new Error(`${asset.name}: sha256 ${sha256}, expected ${asset.sha256}; not installed`);
  fs.mkdirSync(path.dirname(target), {recursive: true});
  const partial = `${target}.partial-${process.pid}`;
  try {
    fs.writeFileSync(partial, bytes, {mode: 0o755});
    fs.renameSync(partial, target);
  } catch (error) {
    try { fs.rmSync(partial, {force: true}); } catch { /* nothing left to do */ }
    // another window put it there first
    if (intact(target, platform, arch)) return target;
    throw error;
  }
  return target;
}

module.exports = {RELEASE, parseVersion, atLeast, assetFor, intact, installedPath, versionOf, chooseVsp, installVsp};
