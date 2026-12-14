import {expect} from "chai";
import {readFileSync} from "node:fs";
import {check, indexList} from "../tools/cloud-check.mjs";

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
    expect(findings.stats).to.deep.equal({objects: 1, references: 7, apis: 7, released: 3});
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

  it("does not report abaplint's own refusal of a function module it has no source for", () => {
    expect(findings.filter((f) => /^Function module/.test(f.message))).to.deep.equal([]);
  });
});
