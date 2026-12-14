import {expect} from "chai";
import {existsSync, mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {check, defaultDeps, indexList, listCache, loadList} from "../tools/cloud-check.mjs";

// The fixture's names are made up: no SAP object is named here. The list
// beside it has the shape of SAP's release-state list (docs/cloud-check.md).
const folder = "test/fixtures/cloud-check/src";
const list = indexList(JSON.parse(readFileSync("test/fixtures/cloud-check/release-info.json", "utf8")));

describe("cloud-check: would this code pass in ABAP Cloud", function () {
  this.timeout(30000);
  let findings;
  before(() => { findings = check(folder, list); });
  const at = (row, file = "zcl_cloud_check_demo.clas.abap") => findings.filter((f) => f.file === file && f.row === row);

  it("looks at the references, so that a clean result means something", () => {
    expect(findings.stats).to.deep.equal({objects: 1, references: 7, apis: 7, released: 3, namespace: "^(Z|Y|LCL_|LTCL_|LIF_|TY_)"});
  });

  it("passes a released class, data element and function module without a word", () => {
    expect(at(8)).to.deep.equal([]);
    expect(at(11)).to.deep.equal([]);
    expect(at(15)).to.deep.equal([]);
  });

  it("warns on a deprecated API and names its successor", () => {
    expect(at(9).map((f) => [f.severity, f.rule, f.message])).to.deep.equal([
      ["warning", "deprecated", "CLAS CL_OSD_DEMO_OLD is deprecated; use CL_OSD_DEMO_RELEASED"]]);
  });

  it("refuses what the list does not release or does not have", () => {
    expect(at(10).map((f) => [f.severity, f.rule])).to.deep.equal([["error", "not-released"]]);
    expect(at(13).map((f) => [f.severity, f.rule, f.object])).to.deep.equal([["error", "not-released", "OSD_DEMO_TABLE"]]);
    expect(at(14).map((f) => [f.severity, f.rule, f.message])).to.deep.equal([["error", "notToBeReleased", "FUNC OSD_DEMO_FUNC is notToBeReleased"]]);
  });

  it("refuses a statement the language version does not have", () => {
    expect(at(16).map((f) => [f.severity, f.half, f.rule])).to.deep.equal([["error", "language", "parser_error"]]);
  });

  it("calls a valid statement abaplint cannot parse unchecked, not a violation", () => {
    expect(at(9, "zcl_cloud_check_demo.clas.testclasses.abap").map((f) => [f.severity, f.rule])).to.deep.equal([["unchecked", "parser_error"]]);
  });

  it("takes a built-in type in an unparsed statement for no API", () => {
    expect(at(21, "zcl_cloud_check_demo.clas.testclasses.abap").map((f) => [f.severity, f.rule, f.object ?? ""])).to.deep.equal([["unchecked", "parser_error", ""]]);
  });

  it("does not report abaplint's own refusal of a function module it has no source for", () => {
    expect(findings.filter((f) => /^Function module/.test(f.message))).to.deep.equal([]);
  });
});

describe("cloud-check: what is not ours is looked up", function () {
  this.timeout(30000);
  const more = "test/fixtures/cloud-check/more";
  let findings;
  before(() => { findings = check(more, list); });
  const rows = (file) => findings.filter((f) => f.file === file).map((f) => [f.row, f.severity, f.rule, f.object ?? ""]);

  it("looks up a /namespace/ the folder does not own, type, class and function module alike", () => {
    expect(rows("zcl_cloud_check_ns.clas.abap").filter(([, , rule]) => rule === "not-released")).to.deep.equal([
      [9, "error", "not-released", "/XNS/CL_PARTNER"],
      [10, "error", "not-released", "/XNS/T_KEY"],
      [12, "error", "not-released", "/XNS/PARTNER_FUNC"],
    ]);
  });

  it("takes a /namespace/ as ours when it is named", () => {
    const named = check(more, list, [], ["/xns/"]);
    expect(named.filter((f) => f.object?.startsWith("/XNS/"))).to.deep.equal([]);
  });

  it("does not take a class announced with DEFINITION DEFERRED for a local one", () => {
    expect(rows("zcl_cloud_check_ns.clas.locals_def.abap")).to.deep.equal([[1, "error", "not-released", "CL_OSD_DEMO_DEFERRED"]]);
  });

  it("keeps a typing error an error when only a comment mentions an entity", () => {
    expect(rows("zcl_cloud_check_ns.clas.abap").filter(([, , rule]) => rule === "check_syntax")).to.deep.equal([[13, "error", "check_syntax", ""]]);
  });

  it("finds a class called inside a statement abaplint could not parse", () => {
    expect(rows("zcl_cloud_check_eml.clas.abap")).to.deep.equal([
      [8, "unchecked", "parser_error", ""],
      [8, "error", "not-released", "CL_OSD_DEMO_HIDDEN"],
    ]);
  });

  it("reads abapGit files only, not a package.json beside them", () => {
    expect(findings.stats.objects).to.equal(2);
  });
});

describe("cloud-check: what a view and the dictionary reach", function () {
  this.timeout(30000);
  let findings;
  before(() => { findings = check("test/fixtures/cloud-check/ddic", list); });

  it("looks up a view's source and association targets", () => {
    expect(findings.filter((f) => f.file === "zi_cloud_check_view.ddls.asddls").map((f) => [f.row, f.severity, f.object])).to.deep.equal([[4, "error", "OSD_DEMO_TABLE"]]);
  });

  it("looks up the data element of each table field", () => {
    expect(findings.filter((f) => f.file === "zcloud_check_tab.tabl.xml").map((f) => [f.row, f.severity, f.object])).to.deep.equal([[22, "error", "OSD_DEMO_INTERNAL_DTEL"]]);
  });

  it("looks up a projection's base and its redirection targets", () => {
    expect(findings.filter((f) => f.file === "zc_cloud_check_proj.ddls.asddls").map((f) => [f.row, f.object])).to.deep.equal([[4, "I_OSD_DEMO_HIDDEN_VIEW"], [7, "I_OSD_DEMO_HIDDEN_CHILD"]]);
  });

  it("looks up the class a table function is implemented by", () => {
    expect(findings.filter((f) => f.file === "zi_cloud_check_tf.ddls.asddls").map((f) => [f.row, f.object])).to.deep.equal([[6, "CL_OSD_DEMO_TF"]]);
  });

  it("reports a view abaplint cannot parse as unchecked, not as clean", () => {
    expect(findings.filter((f) => f.file === "zi_cloud_check_broken.ddls.asddls").map((f) => [f.severity, f.rule])).to.deep.equal([["unchecked", "ddic_unread"]]);
  });

  it("looks up an include, a check table, and passes a released class behind a reference field or data element", () => {
    expect(findings.filter((f) => f.file === "zcloud_check_inc.tabl.xml").map((f) => [f.row, f.object])).to.deep.equal([[17, "OSD_DEMO_CHECK"], [23, "OSD_DEMO_INCLUDE"]]);
    expect(findings.filter((f) => f.file === "zcloud_check_ref.dtel.xml")).to.deep.equal([]);
  });

  it("counts the released ones it passed", () => {
    expect(findings.stats).to.include({references: 12, apis: 10, released: 5});
  });
});

// The numbers docs/cloud-check.md gives, reproduced: SAP's public RAP
// reference scenario as packs/rap-flight fetches it, against the pinned
// list. Skipped, saying why, when either has not been fetched.
describe("cloud-check over the rap-flight pack", function () {
  this.timeout(120000);
  const pack = "packs/rap-flight/upstream";
  before(function () {
    if (!existsSync(pack)) { console.log("    skipped: node tools/osd-fetch.mjs rap-flight"); this.skip(); }
    if (!existsSync(listCache())) { console.log("    skipped: npm run cloud:check -- <folder> once, to fetch the list"); this.skip(); }
  });

  it("finds no violation in code written for ABAP Cloud, and says how much it looked at", () => {
    const findings = check(pack, indexList(JSON.parse(readFileSync(listCache(), "utf8"))), defaultDeps());
    const count = {};
    for (const f of findings) count[`${f.severity} ${f.rule}`] = (count[`${f.severity} ${f.rule}`] ?? 0) + 1;
    expect(count).to.deep.equal({"unchecked parser_error": 4, "unchecked check_syntax": 2, "unchecked cloud_types": 2});
    expect(findings.stats).to.deep.equal({objects: 255, references: 790, apis: 43, released: 790, namespace: "^(Z|Y|LCL_|LTCL_|LIF_|TY_|\\/DMO\\/)"});
  });
});

describe("cloud-check: the list's cache", function () {
  let root, fetch;
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), "cloud-check-")); fetch = globalThis.fetch; });
  afterEach(() => { globalThis.fetch = fetch; rmSync(root, {recursive: true, force: true}); });

  it("keeps nothing from a download that does not parse, so the next run fetches again", async () => {
    globalThis.fetch = async () => new Response("<html>rate limited</html>", {status: 200});
    const error = await loadList(root).catch((e) => e);
    expect(error).to.be.instanceOf(SyntaxError);
    expect(existsSync(listCache(root))).to.equal(false);
  });

  it("keeps a download that parses", async () => {
    globalThis.fetch = async () => new Response(readFileSync("test/fixtures/cloud-check/release-info.json", "utf8"), {status: 200});
    expect((await loadList(root)).size).to.equal(6);
    expect(existsSync(listCache(root))).to.equal(true);
  });
});
