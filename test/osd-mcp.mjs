import {expect} from "chai";
import {baseUrl, callTool, handle, TOOLS} from "../tools/osd-mcp.mjs";

const answering = (status, body, seen = []) => async (url, init = {}) => {
  seen.push({url, method: init.method ?? "GET", body: init.body && JSON.parse(init.body)});
  return {ok: status < 400, status, text: async () => typeof body === "string" ? body : JSON.stringify(body)};
};

describe("osd mcp: the system's own state over MCP", () => {
  it("speaks the four methods, and nothing for a notification", async () => {
    const init = await handle({jsonrpc: "2.0", id: 1, method: "initialize", params: {protocolVersion: "2025-06-18"}}, "u");
    expect(init.result.capabilities).to.deep.equal({tools: {}});
    expect(await handle({jsonrpc: "2.0", method: "notifications/initialized"}, "u")).to.equal(undefined);
    expect((await handle({jsonrpc: "2.0", id: 2, method: "ping"}, "u")).result).to.deep.equal({});
    const list = await handle({jsonrpc: "2.0", id: 3, method: "tools/list"}, "u");
    expect(list.result.tools.map((t) => t.name)).to.deep.equal(Object.keys(TOOLS));
    expect((await handle({jsonrpc: "2.0", id: 4, method: "resources/list"}, "u")).error.code).to.equal(-32601);
  });

  it("repeats no ADT tool: every tool is one /osd door, or a READ action of packs/vsp", () => {
    for (const [name, tool] of Object.entries(TOOLS)) expect(tool.request({sql: "x", name: "x"}).path, name).to.match(/^(\/osd|\/sap\/bc\/osd\/vsp)\//);
  });

  it("asks packs/vsp with a GET, encodes the names and leaves out what nobody gave", async () => {
    const seen = [];
    await callTool("http://h", "osd_text_elements", {program: "/ABC/R&D", language: "D"}, answering(200, {}, seen));
    await callTool("http://h", "osd_text_elements", {program: "ZX"}, answering(200, {}, seen));
    await callTool("http://h", "osd_variants", {}, answering(200, {}, seen));
    await callTool("http://h", "osd_object_types", {}, answering(200, {}, seen));
    expect(seen.map((s) => s.method)).to.deep.equal(["GET", "GET", "GET", "GET"]);
    expect(seen.map((s) => s.url.slice("http://h/sap/bc/osd/vsp/".length))).to.deep.equal([
      "report/getTextElements?program=%2FABC%2FR%26D&language=D",
      "report/getTextElements?program=ZX", "report/getVariants", "git/getTypes"]);
  });

  it("sends a SELECT with a row cap", async () => {
    const seen = [];
    const r = await callTool("http://h", "osd_sql", {sql: "SELECT * FROM t000", max: 5000}, answering(200, {rows: []}, seen));
    expect(r.isError).to.equal(undefined);
    expect(seen[0]).to.deep.equal({url: "http://h/osd/sql", method: "POST", body: {sql: "SELECT * FROM t000", max: 1000}});
  });

  it("gives the newest dumps, as many as asked, in the door's own order (newest first)", async () => {
    const door = [{n: 3}, {n: 2}, {n: 1}];
    expect(JSON.parse((await callTool("http://h", "osd_dumps", {limit: 2}, answering(200, door))).content[0].text)).to.deep.equal([{n: 3}, {n: 2}]);
    expect(JSON.parse((await callTool("http://h", "osd_dumps", {limit: 0}, answering(200, door))).content[0].text)).to.deep.equal([{n: 3}]);
  });

  it("answers a broken request with an error, not a dead server", async () => {
    expect((await handle(null, "u")).error.code).to.equal(-32600);
    expect((await handle({jsonrpc: "2.0", id: 7, method: "tools/call", params: {name: "nope"}}, "u")).error.code).to.equal(-32602);
    const broken = async () => ({ok: true, status: 200, text: async () => { throw Object.assign(Error("aborted"), {name: "TimeoutError"}); }});
    expect((await callTool("http://h", "osd_status", {}, broken)).content[0].text).to.match(/broke off \(timeout\)/);
  });

  it("answers a protocol version it speaks, and its latest otherwise", async () => {
    const v = async (asked) => (await handle({jsonrpc: "2.0", id: 1, method: "initialize", params: {protocolVersion: asked}}, "u")).result.protocolVersion;
    expect(await v("2025-03-26")).to.equal("2025-03-26");
    expect(await v("1999-01-01")).to.equal("2025-06-18");
  });

  it("passes the system's refusal on as a tool error, with its message", async () => {
    const r = await callTool("http://h", "osd_sql", {sql: "DELETE FROM t000"}, answering(400, {error: {code: "NOT_ALLOWED", message: "only a SELECT"}}));
    expect(r).to.deep.equal({isError: true, content: [{type: "text", text: "/osd/sql: HTTP 400: only a SELECT"}]});
  });

  it("says the system is not started rather than throwing", async () => {
    const r = await callTool("http://h", "osd_status", {}, async () => { throw Object.assign(Error("fetch failed"), {cause: {code: "ECONNREFUSED"}}); });
    expect(r.isError).to.equal(true);
    expect(r.content[0].text).to.match(/ECONNREFUSED.*osd up/);
  });

  it("finds the system from --url, OSD_URL or STG_PORT", () => {
    expect(baseUrl(["--url", "http://x:1/"], {})).to.equal("http://x:1");
    expect(baseUrl([], {OSD_URL: "http://y:2"})).to.equal("http://y:2");
    expect(baseUrl([], {STG_PORT: "3101"})).to.equal("http://127.0.0.1:3101");
  });
});
