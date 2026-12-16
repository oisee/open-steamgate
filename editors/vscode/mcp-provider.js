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
function vspDefinition({url, vsp, env = process.env, platform = process.platform}) {
  if (!url) return undefined;
  const command = findExecutable(vsp || "vsp", env, platform);
  if (!command) return undefined;
  return {
    label: "OSD (vsp)",
    command,
    args: ["--url", url.replace(/\/+$/, ""), "--user", "OSD", "--password", "any", "--client", "001", "--mode", "focused"],
  };
}

/** Register the provider (a no-op where the API is absent: vscode.dev, an
 * older VS Code). Returns a disposable. */
function registerMcpProvider(vscode, context, output) {
  if (typeof vscode.lm?.registerMcpServerDefinitionProvider !== "function" || typeof vscode.McpStdioServerDefinition !== "function") {
    return {dispose() {}};
  }
  const emitter = new vscode.EventEmitter();
  let warned = false;
  const provider = {
    onDidChangeMcpServerDefinitions: emitter.event,
    provideMcpServerDefinitions() {
      const config = vscode.workspace.getConfiguration("osd");
      if (config.get("mcp.enabled", true) === false) return [];
      const asked = config.get("mcp.vsp", "");
      const def = vspDefinition({url: config.get("url", "http://localhost:3030"), vsp: asked});
      if (!def) {
        if (asked && !warned) { warned = true; output?.appendLine(`osd mcp: osd.mcp.vsp is "${asked}", which is not an executable file or a command on PATH`); }
        return [];
      }
      return [new vscode.McpStdioServerDefinition(def.label, def.command, def.args)];
    },
  };
  const registration = vscode.lm.registerMcpServerDefinitionProvider(PROVIDER_ID, provider);
  const onConfig = vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration("osd.url") || event.affectsConfiguration("osd.mcp")) { warned = false; emitter.fire(); }
  });
  const disposable = {dispose: () => { registration.dispose(); onConfig.dispose(); emitter.dispose(); }};
  context?.subscriptions?.push(disposable);
  return disposable;
}

module.exports = {PROVIDER_ID, findExecutable, vspDefinition, registerMcpProvider};
