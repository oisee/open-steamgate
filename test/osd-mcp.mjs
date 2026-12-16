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

  it("repeats no ADT tool: every tool is one /osd door", () => {
    for (const [name, tool] of Object.entries(TOOLS)) expect(tool.request({sql: "x", name: "x"}).path, name).to.match(/^\/osd\//);
  });

  it("sends a SELECT with a row cap", async () => {
    const seen = [];
    const r = await callTool("http://h", "osd_sql", {sql: "SELECT * FROM t000", max: 5000}, answering(200, {rows: []}, seen));
    expect(r.isError).to.equal(undefined);
    expect(seen[0]).to.deep.equal({url: "http://h/osd/sql", method: "POST", body: {sql: "SELECT * FROM t000", max: 1000}});
  });

  it("gives the newest dumps first, as many as asked", async () => {
    const r = await callTool("http://h", "osd_dumps", {limit: 2}, answering(200, [{n: 1}, {n: 2}, {n: 3}]));
    expect(JSON.parse(r.content[0].text)).to.deep.equal([{n: 3}, {n: 2}]);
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
