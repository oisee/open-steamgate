// vsp's own server part, ZADT_VSP, run out of packs/vsp: the WebSocket a vsp
// client opens at /sap/bc/apc/sap/zadt_vsp, and the three READ tools of the
// MCP matrix it serves here (docs/adt-mcp-matrix.md, "VSP bridge"). The
// shapes asserted are vsp's Go types at the pinned commit: TextElements and
// GetVariantsResult (pkg/adt/reports.go), GitTypes' {count, types}
// (pkg/adt/git.go), WSResponse/WSError (pkg/adt/websocket_types.go).
import {expect} from "chai";
import {spawn} from "node:child_process";
import {existsSync, mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {runtimeRootFixture} from "./helpers/runtime-root.mjs";
import {callTool} from "../tools/osd-mcp.mjs";

describe("vsp bridge: ZADT_VSP over a real WebSocket", function () {
  this.timeout(180000);
  const runtimeFixture = runtimeRootFixture();
  let server, directory, port, ws, welcome;
  const inbox = [];
  const waiting = new Map();

  before(async function () {
    if (!existsSync(new URL("../packs/vsp/upstream", import.meta.url))) {
      throw new Error("packs/vsp is not fetched: node tools/osd-fetch.mjs vsp");
    }
    directory = mkdtempSync(join(tmpdir(), "vsp-bridge-"));
    server = spawn(process.execPath, ["--input-type=module", "-e", `
      const {startServer} = await import('./test/start.mjs');
      const server = startServer(true);
      server.on('listening', () => process.send({port: server.address().port}));
    `], {cwd: runtimeFixture.root, env: {...process.env, STG_SERVE: "inline", STG_PORT: "0", STG_TLS: "0",
      STG_DB: "file", STG_DB_PATH: join(directory, "test.sqlite")},
      stdio: ["ignore", "pipe", "pipe", "ipc"]});
    let log = "";
    server.stdout.on("data", (data) => { log += data; });
    server.stderr.on("data", (data) => { log += data; });
    port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`startup timed out: ${log}`)), 120000);
      server.once("exit", (code) => { clearTimeout(timer); reject(new Error(`server exited ${code}: ${log}`)); });
      server.once("message", (message) => { clearTimeout(timer); resolve(message.port); });
    });
    // the URL vsp dials (pkg/adt/websocket_base.go, Connect)
    ws = new WebSocket(`ws://127.0.0.1:${port}/sap/bc/apc/sap/zadt_vsp?sap-client=001`);
    welcome = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no welcome within 5 s (vsp's limit): ${log}`)), 5000);
      ws.onerror = () => { clearTimeout(timer); reject(new Error(`upgrade failed: ${log}`)); };
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.id === "welcome") { clearTimeout(timer); resolve(message); return; }
        const done = waiting.get(message.id);
        if (done) { waiting.delete(message.id); done(message); } else inbox.push(message);
      };
    });
  });

  after(async () => {
    ws?.close();
    if (server && server.exitCode === null && server.signalCode === null) {
      const stopped = new Promise((resolve) => server.once("exit", resolve));
      server.kill("SIGTERM");
      await stopped;
    }
    if (directory) rmSync(directory, {recursive: true, force: true});
  });

  let next = 0;
  // vsp's request frame: {id, domain, action, params, timeout}
  const ask = (domain, action, params = {}) => new Promise((resolve, reject) => {
    const id = `t${++next}`;
    const timer = setTimeout(() => reject(new Error(`${domain}.${action}: no answer`)), 20000);
    waiting.set(id, (message) => { clearTimeout(timer); resolve(message); });
    ws.send(JSON.stringify({id, domain, action, params, timeout: 30000}));
  });

  // push = false is the AMC check of tools/osd-amc.mjs: ZADT_VSP binds to
  // ZVSP_TRANSPORT and ZVSP_GIT, which no SAMC here declares; a system
  // refuses such a binding with CX_APC_ERROR and the handler goes on
  // without push. Before the check the upgrade answered 503 instead.
  it("welcomes first, with the domains it serves and no push (no AMC application for it here)", () => {
    expect(welcome.success).to.equal(true);
    expect(welcome.data).to.include({version: "2.4.0", push: false, git_push: false});
    expect(welcome.data.session).to.match(/^[0-9A-F]{32}$/);
    expect(welcome.data.domains).to.include.members(["report", "git"]);
    expect(welcome.data.domains, "the transport service is optional and not in the pack").to.not.include("transport");
  });

  it("report.getTextElements: the pack's report, its pool in vsp's TextElements shape", async () => {
    const answer = await ask("report", "getTextElements", {program: "zosd_vsp_texts", language: "EN"});
    expect(answer.success, JSON.stringify(answer)).to.equal(true);
    expect(answer.data).to.deep.equal({
      program: "ZOSD_VSP_TEXTS", language: "E",
      selection_texts: {P_CARR: "Airline carrier", P_DDIC: "."},
      text_symbols: {"001": "Bridge text symbol"},
      heading_texts: {},
    });
  });

  it("report.getTextElements: a program without a pool answers, empty, as the matrix fixture does", async () => {
    const answer = await ask("report", "getTextElements", {program: "ZOSD_NO_SUCH_POOL"});
    expect(answer.success).to.equal(true);
    expect(answer.data).to.include({program: "ZOSD_NO_SUCH_POOL"});
    expect(answer.data.selection_texts).to.deep.equal({});
    expect(answer.data.text_symbols).to.deep.equal({});
  });

  it("report.getVariants: VARID's rows in vsp's GetVariantsResult shape", async () => {
    const answer = await ask("report", "getVariants", {report: "zosd_vsp_texts"});
    expect(answer.success, JSON.stringify(answer)).to.equal(true);
    expect(answer.data).to.deep.equal({report: "ZOSD_VSP_TEXTS", variants: [
      {name: "DEFAULT", protected: false}, {name: "LOCKED", protected: true}]});
  });

  it("git.getTypes: ZCL_OSD_ADT_TYPES=>all( ) without INCL, {count, types}", async () => {
    const answer = await ask("git", "getTypes");
    expect(answer.success, JSON.stringify(answer)).to.equal(true);
    expect(answer.data.count).to.equal(answer.data.types.length);
    expect(answer.data.types).to.include.members(["CLAS", "INTF", "PROG", "TABL", "DEVC"]);
    expect(answer.data.types).to.not.include("INCL");
    expect([...answer.data.types].sort()).to.deep.equal(answer.data.types);
  });

  // `osd mcp` reaches the same services without the socket
  // (ZCL_OSD_VSP_HTTP): the two answers must be one answer
  it("osd mcp gives what the socket gives, for all three", async () => {
    const pairs = [
      ["osd_text_elements", {program: "zosd_vsp_texts", language: "E"}, "report", "getTextElements"],
      ["osd_variants", {report: "zosd_vsp_texts"}, "report", "getVariants"],
      ["osd_object_types", {}, "git", "getTypes"],
    ];
    for (const [tool, args, domain, action] of pairs) {
      const direct = await callTool(`http://127.0.0.1:${port}`, tool, args);
      expect(direct.isError, `${tool}: ${direct.content[0].text}`).to.equal(undefined);
      const socket = await ask(domain, action, args);
      expect(socket.success, action).to.equal(true);
      expect(JSON.parse(direct.content[0].text), tool).to.deep.equal(socket.data);
    }
  });

  it("the HTTP route refuses in words: a missing parameter, an action that is not a READ, a POST", async () => {
    const german = await callTool(`http://127.0.0.1:${port}`, "osd_text_elements", {program: "ZOSD_VSP_TEXTS", language: "D"});
    expect(JSON.parse(german.content[0].text), "the language arrives: the pool is English only").to.include({language: "D"});
    const missing = await callTool(`http://127.0.0.1:${port}`, "osd_variants", {});
    expect(missing.isError).to.equal(true);
    expect(missing.content[0].text).to.match(/HTTP 400: Parameter report is required/);
    const base = `http://127.0.0.1:${port}/sap/bc/osd/vsp`;
    expect((await fetch(`${base}/report/runReport?report=ZOSD_VSP_TEXTS`)).status).to.equal(404);
    expect((await fetch(`${base}/git/getTypes`, {method: "POST"})).status).to.equal(405);
    // an escape the decoder drops would answer in the default language
    expect((await fetch(`${base}/report/getTextElements?program=ZOSD_VSP_TEXTS&language=%00`)).status).to.equal(400);
    expect((await fetch(`${base}/report/getTextElements?program=ZA%0AB`)).status).to.equal(400);
  });

  it("what is not served answers in vsp's WSError shape, and the socket stays up", async () => {
    const missing = await ask("transport", "list");
    expect(missing).to.deep.include({success: false, error: {code: "UNKNOWN_DOMAIN", message: "Domain 'transport' not found"}});
    const job = await ask("report", "runReport", {report: "ZOSD_VSP_TEXTS"});
    expect(job.success).to.equal(false);
    expect(job.error.code).to.equal("NOT_AVAILABLE");
    const ping = await ask("system", "ping");
    expect(ping.success).to.equal(true);
    expect(ping.data.pong).to.equal(true);
  });
});
