// ATC over abaplint: the host side (tools/adt-atc.mjs). The routes and the
// documents are ABAP (ZCL_OSD_ADT_ATC, its unit test); A4H's documents are
// kept in test/fixtures/adt-atc-a4h.json, and this checks that ours use
// the same elements and attributes.
import {expect} from "chai";
import {readFileSync} from "node:fs";
import * as abaplint from "@abaplint/core";
import {atcFindings} from "../tools/adt-atc.mjs";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/adt-atc-a4h.json", import.meta.url), "utf8"));
const route = readFileSync(new URL("../src/adt/zcl_osd_adt_atc.clas.abap", import.meta.url), "utf8");

function storeOf(files, rules) {
  const config = abaplint.Config.getDefault().get();
  config.rules = rules;
  const registry = new abaplint.Registry(new abaplint.Config(JSON.stringify(config)));
  for (const [name, text] of Object.entries(files)) registry.addFile(new abaplint.MemoryFile(name, text));
  registry.parse();
  return {registry: () => registry, find: (type, name) => registry.getObject(type, name) === undefined ? undefined : {package: "$TMP"}};
}

const CLASS = [
  "CLASS zcl_atc_demo DEFINITION PUBLIC FINAL CREATE PUBLIC.",
  "  PUBLIC SECTION.",
  "    METHODS run.",
  "ENDCLASS.",
  "CLASS zcl_atc_demo IMPLEMENTATION.",
  "  METHOD run.",
  "    data lv TYPE i.",
  "    lv = 1.",
  "  ENDMETHOD.",
  "ENDCLASS.",
].join("\n");

describe("ATC over abaplint (host)", () => {
  it("a finding names its rule, keeps its severity as a priority, and points at the line", () => {
    const store = storeOf({"zcl_atc_demo.clas.abap": CLASS}, {keyword_case: {severity: "Warning", style: "upper"}});
    const [object] = atcFindings(store, [{type: "CLAS", name: "zcl_atc_demo"}]);
    expect(object).to.include({type: "CLAS", name: "ZCL_ATC_DEMO", found: true, package: "$TMP"});
    expect(object.findings).to.have.length(1);
    expect(object.findings[0]).to.include({rule: "keyword_case", priority: 2, line: 7});
    expect(object.findings[0].location).to.equal("/sap/bc/adt/oo/classes/zcl_atc_demo/source/main#start=7");
  });
  it("an error is priority 1 and comes first", () => {
    const store = storeOf({"zcl_atc_demo.clas.abap": CLASS}, {keyword_case: {severity: "Warning", style: "upper"}, method_length: {severity: "Error", statements: 1}});
    const [object] = atcFindings(store, [{type: "CLAS", name: "ZCL_ATC_DEMO"}]);
    expect(object.findings.map((f) => [f.rule, f.priority])).to.deep.equal([["method_length", 1], ["keyword_case", 2]]);
  });
  it("an object the tree does not have is reported as not found, without findings", () => {
    const store = storeOf({"zcl_atc_demo.clas.abap": CLASS}, {});
    expect(atcFindings(store, [{type: "CLAS", name: "ZCL_NOPE"}])).to.deep.equal([{type: "CLAS", name: "ZCL_NOPE", found: false, findings: []}]);
  });
  it("the comparison can fail", () => {
    const store = storeOf({"zcl_atc_demo.clas.abap": CLASS}, {});
    expect(atcFindings(store, [{type: "CLAS", name: "ZCL_ATC_DEMO"}])[0].findings).to.have.length(0);
  });
});

// the element and attribute names of a document, in order of first use
const names = (xml) => [...new Set([...xml.matchAll(/<([a-zA-Z]+:[a-zA-Z]+)|\s([a-zA-Z]+:[a-zA-Z]+)="/g)].map((m) => m[1] ?? m[2]))];

describe("ATC documents (A4H's shape)", () => {
  for (const part of ["run", "worklist"]) {
    it(`the ${part} document uses every element and attribute A4H's has`, () => {
      const ours = new Set(names(route));
      const missing = names(fixture[part].body).filter((n) => !ours.has(n) && !n.startsWith("xmlns:") && n !== "atom:link");
      expect(missing).to.deep.equal([]);
    });
  }
  it("the customizing document has A4H's properties and exemption reasons", () => {
    for (const name of [...fixture.customizing.body.matchAll(/<property name="([^"]+)"/g)].map((m) => m[1])) {
      expect(route).to.include(`<property name="${name}"`);
    }
    for (const id of [...fixture.customizing.body.matchAll(/<reason id="([^"]+)"/g)].map((m) => m[1])) {
      expect(route).to.include(`<reason id="${id}"`);
    }
  });
});
