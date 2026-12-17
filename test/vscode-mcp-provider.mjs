import {expect} from "chai";
import {chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {delimiter, join} from "node:path";
import {createRequire} from "node:module";

const require = createRequire(import.meta.url);
const {vspDefinition, osdDefinition, registerMcpProvider, findExecutable} = require("../editors/vscode/mcp-provider.js");

describe("vscode: the MCP server the extension offers", () => {
  let dir;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "osd-mcp-")); writeFileSync(join(dir, "vsp"), "#!/bin/sh\n"); chmodSync(join(dir, "vsp"), 0o755); });
  afterEach(() => rmSync(dir, {recursive: true, force: true}));

  it("points vsp at osd.url with the local logon, as CI's client does", () => {
    const def = vspDefinition({url: "http://localhost:3101/", vsp: "", env: {PATH: dir}, platform: "linux"});
    expect(def).to.deep.equal({label: "OSD (vsp)", command: join(dir, "vsp"),
      args: ["--url", "http://localhost:3101", "--user", "OSD", "--password", "any", "--client", "001", "--mode", "focused"]});
  });

  it("offers nothing without vsp", () => {
    expect(vspDefinition({url: "http://localhost:3030", vsp: "", env: {PATH: join(dir, "none")}, platform: "linux"})).to.equal(undefined);
  });

  it("takes osd.mcp.vsp as a path", () => {
    expect(vspDefinition({url: "http://localhost:3030", vsp: join(dir, "vsp"), env: {PATH: ""}, platform: "linux"}).command).to.equal(join(dir, "vsp"));
  });

  it("finds vsp.exe on Windows through PATHEXT", () => {
    writeFileSync(join(dir, "vsp.EXE"), "");
    expect(findExecutable("vsp", {Path: `x${delimiter}${dir}`, PATHEXT: ".EXE;.CMD"}, "win32")).to.equal(join(dir, "vsp.EXE"));
  });

  it("registers with VS Code and follows osd.url", () => {
    let provider, listener, fired = 0;
    const settings = {url: "http://localhost:3030", "mcp.enabled": true, "mcp.vsp": join(dir, "vsp")};
    const vscode = {
      lm: {registerMcpServerDefinitionProvider: (id, p) => { provider = p; expect(id).to.equal("osd.mcp"); return {dispose() {}}; }},
      McpStdioServerDefinition: class { constructor(label, command, args, env) { Object.assign(this, {label, command, args, env}); } },
      Uri: {file: (p) => ({fsPath: p})},
      EventEmitter: class { constructor() { this.event = () => {}; } fire() { fired++; } dispose() {} },
      workspace: {
        getConfiguration: () => ({get: (key, fallback) => settings[key] ?? fallback}),
        onDidChangeConfiguration: (f) => { listener = f; return {dispose() {}}; },
      },
    };
    registerMcpProvider(vscode, {subscriptions: [], globalStorageUri: {fsPath: dir}});
    const [first] = provider.provideMcpServerDefinitions();
    expect(first.args[1]).to.equal("http://localhost:3030");
    // a home and a folder of its own: no ~/.vsp.json, no .env, no SAP_* of the shell
    expect(first.env.HOME).to.equal(join(dir, "vsp-home"));
    expect(first.env.SAP_PASSWORD).to.equal(null);
    expect(first.cwd.fsPath).to.equal(join(dir, "vsp-home"));
    settings.url = "http://localhost:3101";
    listener({affectsConfiguration: (k) => k === "osd.url"});
    expect(fired).to.equal(1);
    expect(provider.provideMcpServerDefinitions()[0].args[1]).to.equal("http://localhost:3101");
    settings["mcp.enabled"] = false;
    expect(provider.provideMcpServerDefinitions()).to.deep.equal([]);
  });

  it("offers osd mcp from the system's home, with the editor's own runtime", () => {
    expect(osdDefinition({url: "http://localhost:3101", home: dir})).to.equal(undefined); // no script there yet
    mkdirSync(join(dir, "tools"));
    writeFileSync(join(dir, "tools", "osd-mcp.mjs"), "");
    expect(osdDefinition({url: "http://localhost:3101/", home: dir, execPath: "/code", electron: true})).to.deep.equal({
      label: "OSD (system state)", command: "/code", args: [join(dir, "tools", "osd-mcp.mjs"), "--url", "http://localhost:3101"],
      env: {ELECTRON_RUN_AS_NODE: "1"}, cwd: dir});
  });

  it("lists osd mcp before vsp, once a start has made the home", () => {
    let fired = 0;
    mkdirSync(join(dir, "tools"));
    writeFileSync(join(dir, "tools", "osd-mcp.mjs"), "");
    let provider;
    const vscode = {
      lm: {registerMcpServerDefinitionProvider: (id, p) => { provider = p; return {dispose() {}}; }},
      McpStdioServerDefinition: class { constructor(label, command, args, env) { Object.assign(this, {label, command, args, env}); } },
      EventEmitter: class { constructor() { this.event = () => {}; } fire() { fired++; } dispose() {} },
      Uri: {file: (p) => ({fsPath: p})},
      workspace: {getConfiguration: () => ({get: (k, f) => ({"mcp.vsp": join(dir, "vsp")})[k] ?? f}), onDidChangeConfiguration: () => ({dispose() {}})},
    };
    let home;
    const servers = registerMcpProvider(vscode, {subscriptions: [], globalStorageUri: {fsPath: dir}}, undefined, () => home);
    expect(provider.provideMcpServerDefinitions().map((d) => d.label)).to.deep.equal(["OSD (vsp)"]);
    home = dir;                       // a start made the home
    servers.refresh();
    expect(fired).to.equal(1);
    expect(provider.provideMcpServerDefinitions().map((d) => d.label)).to.deep.equal(["OSD (system state)", "OSD (vsp)"]);
  });

  it("is a no-op where VS Code has no MCP API (vscode.dev, an older VS Code)", () => {
    expect(() => registerMcpProvider({workspace: {}}, {subscriptions: []}).dispose()).to.not.throw();
  });
});
