import {expect} from "chai";
import {readFileSync} from "node:fs";
import {argsFor, classesOf, EXPECTED, fixturesFor, refusedLogon, verdict} from "../tools/adt-mcp-matrix.mjs";

describe("adt-mcp-matrix: the pieces that decide a verdict", () => {
  it("reads vsp's tool classes off its test file", () => {
    const go = ['\t"tool GetSource":     clsRead, // reads', '\t"tool WriteSource": clsMutate,', '\t"tool RunReport":  clsExecute,', '\t"SAP x=y": clsRead,'].join("\n");
    expect([...classesOf(go)]).to.deep.equal([["GetSource", "READ"], ["WriteSource", "MUTATE"], ["RunReport", "EXECUTE"]]);
  });

  it("fills required parameters from the fixtures, and says which one it cannot", () => {
    const fx = fixturesFor("0001");
    expect(argsFor({inputSchema: {required: ["object_url"]}}, fx)).to.deep.equal({args: {object_url: "/sap/bc/adt/oo/classes/zcl_osd_mx_0001"}});
    expect(argsFor({inputSchema: {required: ["table_name"]}}, fx)).to.deep.equal({missing: "table_name"});
  });

  it("names the object for a tool that requires nothing but takes one", () => {
    const tool = {inputSchema: {properties: {object_type: {}, object_name: {}, depth: {}}}};
    expect(argsFor(tool, fixturesFor("0001")).args).to.deep.equal({object_type: "CLAS", object_name: "ZCL_OSD_MX_0001"});
  });

  it("calls a refusal on both sides unmeasured, never a pass or a gap", () => {
    const ok = {ok: true}, no = {ok: false};
    expect([verdict(ok, ok), verdict(no, ok), verdict(ok, no), verdict(no, no), verdict(ok, undefined), verdict(no, undefined)])
      .to.deep.equal(["pass", "gap", "osd-only", "unmeasured", "pass", "gap"]);
  });

  it("knows vsp's refused logon, which ends a run against the oracle", () => {
    expect(refusedLogon("WriteSource failed: fetching CSRF token: authentication failed (401): check username/password")).to.equal(true);
    expect(refusedLogon("ADT API error: status 404 at /sap/bc/adt/st05/trace")).to.equal(false);
  });

  it("keeps the expectation to verdicts: no answer text, nothing of the oracle's", () => {
    const expected = JSON.parse(readFileSync(EXPECTED, "utf8"));
    const allowed = new Set(["pass", "gap", "osd-only", "unmeasured", "no-fixture"]);
    expect(Object.values(expected.verdicts).every((v) => allowed.has(v))).to.equal(true);
    expect(Object.keys(expected).sort()).to.deep.equal(["client", "measured", "mode", "oracle", "verdicts"]);
  });
});
