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
  direction: c.type ?? "", filename: FILE, withFile: singleFile(FILE), uri: fixture.uri, type: "PROG", name: "ZOSG_TH2"});
const FILE3 = "zosg_th3.prog.abap";
const ask3 = (c, source = fixture.th3.source) => typeHierarchy({source, line: c.line, column: c.column,
  direction: c.type ?? "", filename: FILE3, withFile: singleFile(FILE3), uri: fixture.th3.uri, type: "PROG", name: "ZOSG_TH3"});
// a registry of several files: [filename, text]
const files = (list) => (text, fn) => {
  const registry = new abaplint.Registry();
  for (const [name, raw] of list) registry.addFile(new abaplint.MemoryFile(name, raw));
  registry.parse();
  return fn(registry, registry.getObject("PROG", list[0][0].split(".")[0].toUpperCase()));
};
const at = (source, direction, filename = "z.prog.abap", withFile = singleFile(filename)) => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes("@@")) + 1;
  return typeHierarchy({source: source.replace("@@", ""), line, column: lines[line - 1].indexOf("@@"), direction,
    filename, withFile, uri: "/u", type: "PROG", name: filename.split(".")[0].toUpperCase()});
};
const names = (xml) => [...xml.matchAll(/adtcore:name="([^"]+) \(/g)].map((m) => m[1]);

describe("ADT type hierarchy (A4H's answers)", () => {
  for (const [name, c] of Object.entries(fixture.cases)) {
    it(`${name}: the same body`, async () => {
      expect(await ask(c)).to.equal(c.body);
    });
  }
  for (const [name, c] of Object.entries(fixture.th3.cases)) {
    it(`ZOSG_TH3 ${name}: the same body`, async () => {
      expect(await ask3(c)).to.equal(c.body);
    });
  }
  it("the comparison can fail: the other direction, another type, another package answer other bodies", async () => {
    const {cases} = fixture;
    expect(await ask({...cases["a_def/subTypes"], type: "superTypes"})).not.to.equal(cases["a_def/subTypes"].body);
    expect(await ask(cases["b_def/superTypes"])).not.to.equal(cases["c_def/superTypes"].body);
    const elsewhere = await typeHierarchy({source: fixture.source, line: 5, column: 7, filename: FILE,
      withFile: singleFile(FILE), uri: fixture.uri, type: "PROG", name: "ZOSG_TH2", packageOf: () => "ZOSD_OTHER", direction: "subTypes"});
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
    line, column, direction: superTypes ? "superTypes" : "subTypes", filename: demo, withFile: inFolder, uri: "/sap/bc/adt/oo/classes/zcl_zosd_test_demo/source/main",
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

  it("critic 1: a CRLF source with a broken statement answers as its LF twin", async () => {
    const c = fixture.th3.cases["a_def/subTypes"];
    const broken = fixture.th3.source.replace("  lo->run( ).", "  lo->run( ).\n  lo = lo +");
    expect(await ask3(c, broken.replace(/\n/g, "\r\n"))).to.equal(c.body);
  });
  it("critic 1: an interface reached twice (INTERFACES lif1, lif2; lif2 includes lif1) is listed once", async () => {
    const source = "REPORT z.\nINTERFACE lif1.\nENDINTERFACE.\nINTERFACE lif2.\n  INTERFACES lif1.\nENDINTERFACE.\n"
      + "CLASS @@lcl DEFINITION.\n  PUBLIC SECTION.\n    INTERFACES: lif1, lif2.\nENDCLASS.\nCLASS lcl IMPLEMENTATION.\nENDCLASS.";
    expect(names(await at(source, "superTypes"))).to.deep.equal(["LCL", "LIF2", "LIF1"]);
  });
  it("critic 1: a cycle in INHERITING FROM ends", async () => {
    const source = "REPORT z.\nCLASS lcl_a DEFINITION DEFERRED.\nCLASS lcl_b DEFINITION INHERITING FROM lcl_a.\nENDCLASS.\n"
      + "CLASS lcl_a DEFINITION INHERITING FROM lcl_b.\n  PUBLIC SECTION.\n    METHODS @@m.\nENDCLASS.";
    // abaplint's lookup gives up on the cycle; a method's own name is found without it
    expect(names(await at(source, "superTypes"))).to.deep.equal(["LCL_A", "LCL_B"]);
    expect(names(await at(source, "subTypes"))).to.deep.equal(["LCL_A", "LCL_B"]);
  });
  it("critic 1: a local class in a program's INCLUDE is seen, with the include's URI", async () => {
    const includeXml = `<?xml version="1.0" encoding="utf-8"?><abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values><PROGDIR><NAME>ZR_CLS</NAME><SUBC>I</SUBC></PROGDIR></asx:values></asx:abap></abapGit>`;
    const main = "REPORT zr.\nINCLUDE zr_cls.\nSTART-OF-SELECTION.\n  DATA lo TYPE REF TO @@lcl_b.";
    const withFile = files([["zr.prog.abap", main.replace("@@", "")], ["zr_cls.prog.abap",
      "CLASS lcl_a DEFINITION.\nENDCLASS.\nCLASS lcl_b DEFINITION INHERITING FROM lcl_a.\nENDCLASS."], ["zr_cls.prog.xml", includeXml]]);
    const got = await at(main, "superTypes", "zr.prog.abap", withFile);
    expect(names(got)).to.deep.equal(["LCL_B", "LCL_A"]);
    expect(got).to.include(`adtcore:uri="/sap/bc/adt/programs/includes/zr_cls/source/main#start=3,6" adtcore:type="CLAS/OCL" adtcore:name="LCL_B (ZR)"`);
  });
  it("critic 1: a type parameter other than the two is subTypes, with the origin first (unmeasured)", async () => {
    const c = fixture.th3.cases["a_def/subTypes"];
    expect(await ask3({...c, type: "sideways"})).to.equal(c.body);
  });

  it("the URI of a file: a class include, an interface, a program, a namespace", () => {
    expect(fileObject("/src/zcl_x.clas.locals_imp.abap")).to.deep.equal({type: "CLAS", name: "ZCL_X", uri: "/sap/bc/adt/oo/classes/zcl_x/includes/implementations"});
    expect(fileObject("zif_x.intf.abap").uri).to.equal("/sap/bc/adt/oo/interfaces/zif_x/source/main");
    expect(fileObject("zp.prog.abap").uri).to.equal("/sap/bc/adt/programs/programs/zp/source/main");
    expect(fileObject("#ns#cl_x.clas.abap").uri).to.equal("/sap/bc/adt/oo/classes/%2fns%2fcl_x/source/main");
  });
});
