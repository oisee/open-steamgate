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
  const incl = (name) => [`${name}.prog.xml`, `<?xml version="1.0" encoding="utf-8"?><abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values><PROGDIR><NAME>${name.toUpperCase()}</NAME><SUBC>I</SUBC></PROGDIR></asx:values></asx:abap></abapGit>`];
  const globalRoot = [["zcl_root.clas.abap", "CLASS zcl_root DEFINITION PUBLIC.\nENDCLASS.\nCLASS zcl_root IMPLEMENTATION.\nENDCLASS."],
    ["zcl_a.clas.abap", "CLASS zcl_a DEFINITION PUBLIC INHERITING FROM zcl_root.\nENDCLASS.\nCLASS zcl_a IMPLEMENTATION.\nENDCLASS."],
    ["zcl_b.clas.abap", "CLASS zcl_b DEFINITION PUBLIC INHERITING FROM zcl_root.\nENDCLASS.\nCLASS zcl_b IMPLEMENTATION.\nENDCLASS."],
    ["zif_root.intf.abap", "INTERFACE zif_root PUBLIC.\nENDINTERFACE."]];
  const globalNames = (xml) => [...xml.matchAll(/adtcore:name="([A-Z_0-9]+)(?: \([A-Z_0-9]+\))?"/g)].map((m) => m[1]);
  it("critic 2: a global class and a global interface at TYPE REF TO are the origin", async () => {
    const main = "REPORT z.\nDATA lo TYPE REF TO @@zcl_root.";
    const got = await at(main, "superTypes", "z.prog.abap", files([["z.prog.abap", main.replace("@@", "")], ...globalRoot]));
    expect(got).to.include(`<origin typeName="ZCL_ROOT" methodName=""/><entries><entry adtcore:uri="/sap/bc/adt/oo/classes/zcl_root/source/main#start=1,6" adtcore:type="CLAS/OC"`);
    const intf = "REPORT z.\nDATA li TYPE REF TO @@zif_root.";
    expect(await at(intf, "subTypes", "z.prog.abap", files([["z.prog.abap", intf.replace("@@", "")], ...globalRoot])))
      .to.include(`<origin typeName="ZIF_ROOT" methodName=""/><entries><entry adtcore:uri="/sap/bc/adt/oo/interfaces/zif_root/source/main#start=1,10" adtcore:type="INTF/OI"`);
  });
  it("critic 2: local and global neighbours: globals by name Z to A, then locals last-defined first (unmeasured)", async () => {
    const main = "REPORT z.\nCLASS lcl_1 DEFINITION INHERITING FROM zcl_root.\nENDCLASS.\nCLASS lcl_2 DEFINITION INHERITING FROM zcl_root.\nENDCLASS.\n"
      + "START-OF-SELECTION.\n  DATA lo TYPE REF TO @@zcl_root.";
    const got = await at(main, "subTypes", "z.prog.abap", files([["z.prog.abap", main.replace("@@", "")], ...globalRoot]));
    expect(globalNames(got)).to.deep.equal(["ZCL_ROOT", "ZCL_B", "ZCL_A", "LCL_2", "LCL_1"]);
  });
  it("critic 2: inside an include, a sibling include's class is seen and the name is the main program's", async () => {
    const b = "CLASS @@lcl_b DEFINITION INHERITING FROM lcl_a.\nENDCLASS.";
    const withFile = files([["zr_b.prog.abap", b.replace("@@", "")], incl("zr_b"), ["zr.prog.abap", "REPORT zr.\nINCLUDE zr_a.\nINCLUDE zr_b."],
      ["zr_a.prog.abap", "CLASS lcl_a DEFINITION.\nENDCLASS."], incl("zr_a")]);
    const got = await at(b, "superTypes", "zr_b.prog.abap", withFile);
    expect(names(got)).to.deep.equal(["LCL_B", "LCL_A"]);
    expect(got).to.include(`adtcore:uri="/u#start=1,6" adtcore:type="CLAS/OCL" adtcore:name="LCL_B (ZR)"`);
    expect(got).to.include(`adtcore:uri="/sap/bc/adt/programs/includes/zr_a/source/main#start=1,6" adtcore:type="CLAS/OCL" adtcore:name="LCL_A (ZR)"`);
  });
  it("critic 2: includes that include each other are read once", async () => {
    // the cursor in the include: abaplint's lookup gives up on the cycle
    const a = "INCLUDE zr_b.\nCLASS @@lcl_a DEFINITION.\nENDCLASS.";
    const withFile = files([["zr_a.prog.abap", a.replace("@@", "")], incl("zr_a"), ["zr.prog.abap", "REPORT zr.\nINCLUDE zr_a."],
      ["zr_b.prog.abap", "INCLUDE zr_a.\nCLASS lcl_b DEFINITION INHERITING FROM lcl_a.\nENDCLASS."], incl("zr_b")]);
    expect(names(await at(a, "subTypes", "zr_a.prog.abap", withFile))).to.deep.equal(["LCL_A", "LCL_B"]);
  });
  it("critic 2: neighbours in source order also across classes and interfaces of one file", async () => {
    const source = "REPORT z.\nINTERFACE @@lif0.\nENDINTERFACE.\nINTERFACE lif1.\n  INTERFACES lif0.\nENDINTERFACE.\n"
      + "CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    INTERFACES lif0.\nENDCLASS.\nCLASS lcl IMPLEMENTATION.\nENDCLASS.";
    expect(names(await at(source, "subTypes"))).to.deep.equal(["LIF0", "LCL", "LIF1"]);
  });
  it("critic 2: the type parameter is compared without case; an explicit empty one is no type", async () => {
    const c = fixture.th3.cases["c_def/superTypes"];
    expect(await ask3({...c, type: "SUPERTYPES"})).to.equal(c.body);
    expect(await ask3({...fixture.th3.cases["a_def/notype"], type: ""})).to.equal(fixture.th3.cases["a_def/notype"].body);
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
