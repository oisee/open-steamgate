// ADT type hierarchy against what A4H answered
// (test/fixtures/adt-typehierarchy-a4h.json): every case byte for byte.
import {expect} from "chai";
import {readFileSync, readdirSync} from "node:fs";
import {typeHierarchy, fileObject} from "../tools/osd-typehierarchy.mjs";
import {singleFile} from "../tools/osd-complete.mjs";
import * as abaplint from "@abaplint/core";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/adt-typehierarchy-a4h.json", import.meta.url), "utf8"));
const FILE = "zosg_th2.prog.abap";
const ask = (c, source = fixture.source) => typeHierarchy({source, line: c.line, column: c.column,
  superTypes: c.type === "superTypes", filename: FILE, withFile: singleFile(FILE), uri: fixture.uri, type: "PROG", name: "ZOSG_TH2"});

describe("ADT type hierarchy (A4H's answers)", () => {
  for (const [name, c] of Object.entries(fixture.cases)) {
    it(`${name}: the same body`, async () => {
      expect(await ask(c)).to.equal(c.body);
    });
  }
  it("the comparison can fail: the other direction, another type, another package answer other bodies", async () => {
    const {cases} = fixture;
    expect(await ask({...cases["a_def/subTypes"], type: "superTypes"})).not.to.equal(cases["a_def/subTypes"].body);
    expect(await ask(cases["b_def/superTypes"])).not.to.equal(cases["c_def/superTypes"].body);
    const elsewhere = await typeHierarchy({source: fixture.source, line: 5, column: 7, superTypes: false, filename: FILE,
      withFile: singleFile(FILE), uri: fixture.uri, type: "PROG", name: "ZOSG_TH2", packageOf: () => "ZOSD_OTHER"});
    expect(elsewhere).not.to.equal(cases["a_def/subTypes"].body);
    expect(elsewhere).to.include('<package_ref adtcore:uri="/sap/bc/adt/packages/zosd_other" adtcore:type="DEVC/K" adtcore:name="ZOSD_OTHER"/>');
  });
});

describe("ADT type hierarchy (this tree's own cases)", () => {
  it("a CRLF source answers as its LF twin", async () => {
    const c = fixture.cases["lif_def/subTypes"];
    expect(await ask(c, fixture.source.replace(/\n/g, "\r\n"))).to.equal(c.body);
  });
  it("a cursor past the end is nothing", async () => {
    expect(await ask({line: 999, column: 0, type: "subTypes"})).to.equal("");
  });

  // the abapfs demo class (editor.typehierarchy: cursor 1,7, superTypes), in
  // a registry of its folder; global types are unmeasured guesses
  const folder = new URL("../src/zosd_test/src/", import.meta.url);
  const demo = "zcl_zosd_test_demo.clas.abap";
  const inFolder = (text, fn) => {
    const registry = new abaplint.Registry();
    for (const file of readdirSync(folder).sort()) {
      if (!/\.(abap|xml)$/.test(file)) continue;
      registry.addFile(new abaplint.MemoryFile(file, file === demo ? text : readFileSync(new URL(file, folder), "utf8")));
    }
    registry.parse();
    return fn(registry, registry.getObject("CLAS", "ZCL_ZOSD_TEST_DEMO"));
  };
  const askDemo = (superTypes, line = 1, column = 7) => typeHierarchy({source: readFileSync(new URL(demo, folder), "utf8"),
    line, column, superTypes, filename: demo, withFile: inFolder, uri: "/sap/bc/adt/oo/classes/zcl_zosd_test_demo/source/main",
    type: "CLAS", name: "ZCL_ZOSD_TEST_DEMO", packageOf: (type, name) => (name.startsWith("ZOSG") ? "$TMP" : "$ZOSD_TEST")});
  const pkg = `<package_ref adtcore:uri="/sap/bc/adt/packages/%24zosd_test" adtcore:type="DEVC/K" adtcore:name="$ZOSD_TEST"/>`;
  const ns = `xmlns:adtcore="http://www.sap.com/adt/core"`;
  it("the demo class: superTypes is the class and its interface, global codes, no brackets (abapfs editor.typehierarchy)", async () => {
    expect(await askDemo(true)).to.equal(`<?xml version="1.0" encoding="utf-8"?><hierarchy:info xmlns:hierarchy="http://www.sap.com/adt/core/hierarchy">`
      + `<origin typeName="ZCL_ZOSD_TEST_DEMO" methodName=""/><entries>`
      + `<entry adtcore:uri="/sap/bc/adt/oo/classes/zcl_zosd_test_demo/source/main#start=1,6" adtcore:type="CLAS/OC" adtcore:name="ZCL_ZOSD_TEST_DEMO" hasDefOrImpl="true" ${ns}>${pkg}</entry>`
      + `<entry adtcore:uri="/sap/bc/adt/oo/interfaces/zif_zosd_test_greeter/source/main#start=1,10" adtcore:type="INTF/OI" adtcore:name="ZIF_ZOSD_TEST_GREETER" adtcore:parentUri="/sap/bc/adt/oo/classes/zcl_zosd_test_demo/source/main#start=1,6" hasDefOrImpl="true" ${ns}>${pkg}</entry>`
      + `</entries></hierarchy:info>`);
  });
  it("the demo's interface: subTypes from the class's INTERFACES line names the implementing class", async () => {
    const lines = readFileSync(new URL(demo, folder), "utf8").split("\n");
    const line = lines.findIndex((l) => /INTERFACES zif_zosd_test_greeter/i.test(l)) + 1;
    const got = await askDemo(false, line, lines[line - 1].toLowerCase().indexOf("zif_zosd_test_greeter") + 2);
    expect(got).to.include(`<origin typeName="ZIF_ZOSD_TEST_GREETER" methodName=""/>`);
    expect(got).to.include(`adtcore:type="CLAS/OC" adtcore:name="ZCL_ZOSD_TEST_DEMO" adtcore:parentUri="/sap/bc/adt/oo/interfaces/zif_zosd_test_greeter/source/main#start=1,10"`);
  });

  it("an interface method implemented as METHOD lif~m: the class's block, the interface's declaration", async () => {
    const lines = fixture.source.split("\n");
    const got = await ask({line: 19, column: lines[18].indexOf("lif~m") + 4, type: "superTypes"});
    expect(got).to.include(`<origin typeName="LCL_A" methodName="M"/>`);
    expect(got).to.include(`${fixture.uri}#start=19,9" adtcore:type="CLAS/OCL" adtcore:name="LCL_A (ZOSG_TH2)" hasDefOrImpl="true"`);
    expect(got).to.include(`${fixture.uri}#start=3,10" adtcore:type="CLAS/ON" adtcore:name="LIF (ZOSG_TH2)" adtcore:parentUri="${fixture.uri}#start=19,9" hasDefOrImpl="true"`);
  });

  it("the URI of a file: a class include, an interface, a program, a namespace", () => {
    expect(fileObject("/src/zcl_x.clas.locals_imp.abap")).to.deep.equal({type: "CLAS", name: "ZCL_X", uri: "/sap/bc/adt/oo/classes/zcl_x/includes/implementations"});
    expect(fileObject("zif_x.intf.abap").uri).to.equal("/sap/bc/adt/oo/interfaces/zif_x/source/main");
    expect(fileObject("zp.prog.abap").uri).to.equal("/sap/bc/adt/programs/programs/zp/source/main");
    expect(fileObject("#ns#cl_x.clas.abap").uri).to.equal("/sap/bc/adt/oo/classes/%2fns%2fcl_x/source/main");
  });
});
