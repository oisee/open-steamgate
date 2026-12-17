"use strict";
// MCP for the local system, with no mcp.json to write (README, "AI
// assistants and MCP"). The extension offers VS Code an MCP server
// definition for vsp pointed at osd.url, so an agent in this window reaches
// the running system's ADT as soon as it is up, and follows it when a start
// moves it to another port (osd.url changes, the definition changes with it).
//
// vsp is not bundled: it is looked up as osd.mcp.vsp, a path or a command on
// PATH. Without it there is no definition and nothing is said, except once
// in the OSD output when someone has asked for it (osd.mcp.vsp set). Desktop
// only: vscode.dev has no process to start.
//
// The pure half (what to offer, given a setting, a PATH and a URL) is
// exported for test/vscode-mcp-provider.mjs, which runs without VS Code.

const fs = require("node:fs");
const path = require("node:path");

const PROVIDER_ID = "osd.mcp";

/** The first executable called `command` on PATH, or the path itself if it
 * names a file. Windows tries PATHEXT's extensions as well. */
function findExecutable(command, env = process.env, platform = process.platform) {
  if (!command) return undefined;
  // Windows: PATHEXT's extensions first; a bare "vsp" there is a shell script
  // for Git Bash, which Windows cannot start
  const exts = platform === "win32" ? [...(env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").filter(Boolean), ""] : [""];
  const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
  if (command.includes("/") || command.includes("\\")) return exts.map((e) => command + e).find(isFile);
  for (const dir of (env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean)) {
    const hit = exts.map((e) => path.join(dir, command + e)).find(isFile);
    if (hit) return hit;
  }
  return undefined;
}

/** What to offer: one stdio definition for vsp against `url`, or none.
 * The logon is the local system's: any user, any password, client 001 --
 * the same arguments CI's lifecycle client uses (tools/adt-lifecycle-vsp.mjs). */
function vspDefinition({url, vsp, command: chosen, env = process.env, platform = process.platform}) {
  if (!url) return undefined;
  const command = chosen ?? findExecutable(vsp || "vsp", env, platform);
  if (!command) return undefined;
  return {
    label: "OSD (vsp)",
    command,
    args: ["--url", url.replace(/\/+$/, ""), "--user", "OSD", "--password", "any", "--client", "001", "--mode", "focused"],
  };
}

/** `osd mcp` (tools/osd-mcp.mjs, docs/osd-mcp.md): the system's own state --
 * status, dumps, requests nothing answered, a SELECT, a classrun. Started as
 * the system itself is, with the editor's own runtime (process.execPath,
 * ELECTRON_RUN_AS_NODE), from the system's home; the script imports nothing
 * but node:readline, so the home needs no node_modules for it. */
function osdDefinition({url, home, execPath = process.execPath, electron = Boolean(process.versions.electron)}) {
  if (!url || !home) return undefined;
  const script = path.join(home, "tools", "osd-mcp.mjs");
  if (!fs.existsSync(script)) return undefined;
  return {label: "OSD (system state)", command: execPath, args: [script, "--url", url.replace(/\/+$/, "")],
    env: electron ? {ELECTRON_RUN_AS_NODE: "1"} : {}, cwd: home};
}

/** The environment vsp starts in: a home and a working folder of its own.
 * vsp reads ~/.vsp.json and a .env in its working folder, and either can
 * pin a real system, whose identity check then refuses the local logon
 * (tools/adt-lifecycle-vsp.mjs starts it the same way, for the same reason).
 * SAP_* variables inherited from the shell are removed for the same reason:
 * null unsets a variable in an MCP server definition. */
const INHERITED_LOGON = ["SAP_URL", "SAP_USER", "SAP_PASSWORD", "SAP_CLIENT", "SAP_LANGUAGE", "SAP_SYSTEM"];
function vspEnvironment(home) {
  return {HOME: home, USERPROFILE: home, ...Object.fromEntries(INHERITED_LOGON.map((k) => [k, null]))};
}

/** The offer to install the pinned vsp: a notification once per window,
 * none after "Don't ask again" for this version, and the command
 * osd.mcp.installVsp, which installs whatever was answered. */
function vspOffer(vscode, context, output, vspInstall, storageDir, done) {
  const {RELEASE} = vspInstall;
  const declinedKey = "osd.mcp.vspDeclined";
  let asked = false, running;
  const install = async () => {
    if (!storageDir) { void vscode.window.showWarningMessage("osd: this window has no extension storage to install vsp into."); return; }
    if (running) return running;
    const asset = vspInstall.assetFor();
    if (!asset) { void vscode.window.showWarningMessage(`osd: vsp ${RELEASE.tag} has no binary for ${process.platform}-${process.arch}.`); return; }
    running = Promise.resolve(vscode.window.withProgress
      ? vscode.window.withProgress({location: vscode.ProgressLocation?.Notification ?? 15, title: `osd: downloading vsp ${RELEASE.tag} (${Math.round(asset.size / 1e6)} MB)`}, () => vspInstall.installVsp(storageDir))
      : vspInstall.installVsp(storageDir))
      .then((target) => {
        output?.appendLine(`osd mcp: vsp ${RELEASE.tag} at ${target} (sha256 checked)`);
        const own = vscode.workspace?.getConfiguration?.("osd")?.get?.("mcp.vsp", "");
        void vscode.window.showInformationMessage(own
          ? `osd: vsp ${RELEASE.tag} is installed, but osd.mcp.vsp ("${own}") names another vsp, and the setting wins. Clear it to use this one.`
          : `osd: vsp ${RELEASE.tag} is installed; VS Code's agent now has "OSD (vsp)".`);
        done();
      })
      .catch((error) => { output?.appendLine(`osd mcp: vsp install failed: ${error.message}`); void vscode.window.showErrorMessage(`osd: vsp could not be installed: ${error.message}`); })
      .finally(() => { running = undefined; });
    return running;
  };
  context?.subscriptions?.push(vscode.commands?.registerCommand?.("osd.mcp.installVsp", install) ?? {dispose() {}});
  return {
    install,
    maybe(choice) {
      if (asked || !storageDir || !vscode.window?.showInformationMessage) return;
      if (context?.globalState?.get?.(declinedKey) === RELEASE.tag) return;
      asked = true;
      const why = choice.missing === "too old"
        ? `The vsp on PATH (${choice.version}) is older than ${RELEASE.tag}, the version tested against this system.`
        : choice.missing === "no version"
          ? `The vsp on PATH reports no version, so it may not be ${RELEASE.tag}, the version tested against this system (set osd.mcp.vsp to use it anyway).`
          : `VS Code's agent reaches the system's ABAP through vsp, which is not installed.`;
      void Promise.resolve(vscode.window.showInformationMessage(`osd: ${why} Download vsp ${RELEASE.tag} from GitHub (checked by its sha256)?`, "Install", "Not now", "Don't ask again"))
        .then((answer) => {
          if (answer === "Install") return install();
          if (answer === "Don't ask again") return context?.globalState?.update?.(declinedKey, RELEASE.tag);
        });
    },
  };
}

/** Register the provider (a no-op where the API is absent: vscode.dev, an
 * older VS Code). Returns a disposable. */
function registerMcpProvider(vscode, context, output, homeOf = () => undefined) {
  const vspInstall = require("./vsp-install.js");
  const storageDir = context?.globalStorageUri?.fsPath;
  let refresh = () => {};
  // the command exists wherever the extension runs; the servers only where
  // VS Code has the MCP API
  const offer = vspOffer(vscode, context, output, vspInstall, storageDir, () => refresh());
  if (typeof vscode.lm?.registerMcpServerDefinitionProvider !== "function" || typeof vscode.McpStdioServerDefinition !== "function") {
    return {refresh() {}, dispose() {}};
  }
  const emitter = new vscode.EventEmitter();
  let warned = false;
  const provider = {
    onDidChangeMcpServerDefinitions: emitter.event,
    provideMcpServerDefinitions() {
      const config = vscode.workspace.getConfiguration("osd");
      if (config.get("mcp.enabled", true) === false) return [];
      const url = config.get("url", "http://localhost:3030");
      const servers = [];
      let home;
      try { home = homeOf(); } catch { home = undefined; }
      const own = osdDefinition({url, home});
      if (own) {
        const server = new vscode.McpStdioServerDefinition(own.label, own.command, own.args, own.env);
        if (vscode.Uri?.file) server.cwd = vscode.Uri.file(own.cwd);
        servers.push(server);
      }
      const asked = config.get("mcp.vsp", "");
      const configured = asked ? findExecutable(asked) : undefined;
      if (asked && !configured) {
        if (!warned) { warned = true; output?.appendLine(`osd mcp: osd.mcp.vsp is "${asked}", which is not an executable file or a command on PATH`); }
        return servers;
      }
      const choice = vspInstall.chooseVsp({configured, storageDir, findOnPath: (c) => findExecutable(c), onKnown: () => refresh()});
      if (choice.pending) return servers;          // asked again when --version answers
      if (choice.missing) { offer.maybe(choice); return servers; }
      const def = vspDefinition({url, command: choice.command});
      const vspHome = path.join(context?.globalStorageUri?.fsPath ?? require("node:os").tmpdir(), "vsp-home");
      try { fs.mkdirSync(vspHome, {recursive: true}); } catch { /* vsp then reports it */ }
      const server = new vscode.McpStdioServerDefinition(def.label, def.command, def.args, vspEnvironment(vspHome));
      if (vscode.Uri?.file) server.cwd = vscode.Uri.file(vspHome);
      return [...servers, server];
    },
  };
  const registration = vscode.lm.registerMcpServerDefinitionProvider(PROVIDER_ID, provider);
  // the definitions depend on osd.url, osd.mcp.*, and the system's home,
  // which a start, osd.home or another workspace folder can change without
  // osd.url changing (a first start on 3030 materializes the home): each of
  // them asks VS Code to ask again, and refresh() is the start's own hook
  refresh = () => { warned = false; emitter.fire(); };
  const onConfig = vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration("osd.url") || event.affectsConfiguration("osd.mcp") || event.affectsConfiguration("osd.home")) refresh();
  });
  const onFolders = vscode.workspace.onDidChangeWorkspaceFolders?.(refresh);
  const disposable = {refresh, dispose: () => { registration.dispose(); onConfig.dispose(); onFolders?.dispose(); emitter.dispose(); }};
  context?.subscriptions?.push(disposable);
  return disposable;
}

module.exports = {PROVIDER_ID, findExecutable, vspDefinition, vspEnvironment, osdDefinition, registerMcpProvider};
