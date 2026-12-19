// ADT element info (the editor's hover) against what A4H answered
// (test/fixtures/adt-elementinfo-a4h.json): every case byte for byte.
import {expect} from "chai";
import {readFileSync} from "node:fs";
import {elementInfo, typeText, repair} from "../tools/osd-elementinfo.mjs";
import {singleFile} from "../tools/osd-complete.mjs";
import * as abaplint from "@abaplint/core";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/adt-elementinfo-a4h.json", import.meta.url), "utf8"));
const FILE = "zosg_ei.prog.abap";
const ask = (c, source = fixture.source, filename = FILE) =>
  elementInfo({source, line: c.line, column: c.column, filename, withFile: singleFile(filename)});

describe("ADT element info (A4H's answers)", () => {
  for (const [name, c] of Object.entries(fixture.cases)) {
    it(`${name}: the same body`, async () => {
      expect(await ask(c)).to.equal(c.body);
    });
  }
  it("the comparison can fail: another position answers another body", async () => {
    expect(await ask(fixture.cases.attribute)).not.to.equal(fixture.cases.class_data.body);
    expect(await ask({...fixture.cases.variable, column: fixture.cases.variable.column + 20})).not.to.equal(fixture.cases.variable.body);
  });
});

describe("ADT element info (this tree's own cases)", () => {
  it("a CRLF source answers as its LF twin", async () => {
    expect(await ask(fixture.cases.method, fixture.source.replace(/\n/g, "\r\n"))).to.equal(fixture.cases.method.body);
  });
  it("a cursor past the end is nothing", async () => {
    expect(await ask({line: 999, column: 0})).to.equal("");
  });
  it("the class fixture: iv_prefix in mv_prefix = iv_prefix names the parameter (abapfs editor.elementinfo)", async () => {
    const filename = "zcl_zosd_test_demo.clas.abap";
    const source = readFileSync(new URL(`../src/zosd_test/src/${filename}`, import.meta.url), "utf8");
    const lines = source.split("\n");
    const line = lines.findIndex((l) => l.includes("mv_prefix = iv_prefix")) + 1;
    const got = await ask({line, column: lines[line - 1].indexOf("iv_prefix") + 2}, source, filename);
    expect(got).to.match(/^<\?xml version="1\.0" encoding="utf-8"\?><abapsource:elementInfo adtcore:name="IV_PREFIX" /);
    expect(got).to.include("<abapsource:entry abapsource:key=\"paramType\">importing</abapsource:entry>");
  });
  it("type text: packed, hex, a data reference", () => {
    const reg = new abaplint.Registry();
    reg.addFile(new abaplint.MemoryFile("z.prog.abap", "REPORT z.\nDATA p TYPE p LENGTH 8 DECIMALS 2.\nDATA x TYPE x LENGTH 4.\nDATA r TYPE REF TO i."));
    reg.parse();
    const vars = new abaplint.SyntaxLogic(reg, reg.getFirstObject()).run().spaghetti.getTop().getFirstChild().getFirstChild().getData().vars;
    expect([vars.P, vars.X, vars.R].map((v) => typeText(v.getType()))).to.deep.equal(
      ["TYPE P LENGTH 8 DECIMALS 2", "TYPE X LENGTH 4", "TYPE REF TO I"]);
  });
});

// critic round 1: the source carries a marker @@ where the cursor is
describe("ADT element info (critic round 1)", () => {
  const at = (source, filename = "z.prog.abap") => {
    const lines = source.split("\n");
    const line = lines.findIndex((l) => l.includes("@@")) + 1;
    return elementInfo({source: source.replace("@@", ""), line, column: lines[line - 1].indexOf("@@"), filename, withFile: singleFile(filename)});
  };
  const abapType = (xml) => /abapsource:key="abapType">([^<]*)</.exec(xml)?.[1] ?? (/abapsource:key="abapType"\/>/.test(xml) ? "" : undefined);
  const klass = (broken, cursor = "@@mv = 1.") => `REPORT z.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA mv TYPE i.
    METHODS a.
    METHODS b.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD a.
    ${cursor}
  ENDMETHOD.
  METHOD b.
    ${broken}
  ENDMETHOD.
ENDCLASS.`;
  for (const broken of ["mv = mv +", "IF mv = 1.", "foo bar baz."]) {
    it(`1: '${broken}' in another method does not empty the answer`, async () => {
      expect(await at(klass(broken))).to.include('adtcore:type="PROG/PLA" adtcore:name="MV"');
    });
  }
  it("1: the cursor's own statement unfinished still names the attribute", async () => {
    expect(await at(klass("", "@@mv = mv +"))).to.include('adtcore:type="PROG/PLA" adtcore:name="MV"');
    expect(await at(klass("", "mv = @@mv +"))).to.include('adtcore:type="PROG/PLA" adtcore:name="MV"');
  });
  const report = (decl, use) => `REPORT z.\n${decl}\nSTART-OF-SELECTION.\n  ${use}`;
  it("2: a table names its kind, its row and its key", async () => {
    const kinds = {
      "DATA lt TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.": "TYPE SORTED TABLE OF I WITH UNIQUE KEY TABLE_LINE",
      "DATA lt TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line.": "TYPE HASHED TABLE OF I WITH UNIQUE KEY TABLE_LINE",
      "DATA lt TYPE STANDARD TABLE OF i WITH EMPTY KEY.": "TYPE STANDARD TABLE OF I WITH EMPTY KEY",
      "DATA lt TYPE STANDARD TABLE OF i.": "TYPE STANDARD TABLE OF I",
      "DATA lt TYPE RANGE OF i.": "TYPE RANGE OF I"};
    for (const [decl, text] of Object.entries(kinds)) expect(abapType(await at(report(decl, "CLEAR @@lt.")))).to.equal(text);
  });
  it("3: an attribute at its declaration answers as at its use; an interface's too", async () => {
    const source = klass("").replace("    DATA mv TYPE i.", "    DATA @@mv TYPE i.").replace("@@mv = 1.", "mv = 1.");
    const use = await at(klass(""));
    expect(await at(source)).to.equal(use);
    const intf = "REPORT z.\nINTERFACE lif.\n  DATA @@mv TYPE i.\nENDINTERFACE.";
    expect(await at(intf)).to.include('adtcore:type="PROG/PLA" adtcore:name="MV"');
  });
  it("4: own types, untyped TABLES, generic types", async () => {
    const own = "CLASS zcl_x DEFINITION PUBLIC CREATE PUBLIC.\n  PUBLIC SECTION.\n    TYPES ty TYPE i.\n    DATA mv TYPE @@ty.\nENDCLASS.\nCLASS zcl_x IMPLEMENTATION.\nENDCLASS.";
    expect(abapType(await at(own, "zcl_x.clas.abap"))).to.equal("TYPE I");
    const form = await at("REPORT z.\nDATA lt TYPE STANDARD TABLE OF i.\nFORM f TABLES t USING u.\nENDFORM.\nSTART-OF-SELECTION.\n  PERFORM @@f TABLES lt USING 1.");
    expect(form.match(/key="abapType">[^<]*/g)).to.deep.equal(['key="abapType">TYPE STANDARD TABLE', 'key="abapType">TYPE ANY']);
    expect(abapType(await at("REPORT z.\nFORM f USING u TYPE clike.\n  WRITE @@u.\nENDFORM."))).to.equal("TYPE CLIKE");
    expect(abapType(await at("REPORT z.\nDATA: BEGIN OF ls, a TYPE i, END OF ls.\nSTART-OF-SELECTION.\n  CLEAR @@ls."))).to.equal("");
  });
  it("6: an unknown statement answers nothing, a real keyword the keyword document", async () => {
    expect(await at(report("DATA a TYPE i.", "@@WRIT a."))).to.equal("");
    expect(await at(report("DATA a TYPE i.", "@@foo bar baz."))).to.equal("");
    expect(await at(report("DATA a TYPE i.", "@@WRITE a."))).to.match(/<abapsource:properties\/><\/abapsource:elementInfo>$/);
  });
  it("7: the second definition on a line has no ABAP Doc of the first", async () => {
    const source = klass("").replace("    METHODS a.\n    METHODS b.", "    \"! doc of a\n    METHODS a. METHODS b.")
      .replace("@@mv = 1.", "@@b( ).");
    const got = await at(source);
    expect(got).to.include('adtcore:name="B"');
    expect(got).not.to.include("doc of a");
    expect(await at(source.replace("@@b( ).", "@@a( )."))).to.include("doc of a");
  });
  it("8: ABAP Doc and a constant value are escaped", async () => {
    const source = "REPORT z.\n\"! a <b> & \"c\"\nCLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    CONSTANTS co TYPE string VALUE `<&\"`.\nENDCLASS.\n"
      + "CLASS lcl IMPLEMENTATION.\nENDCLASS.\nSTART-OF-SELECTION.\n  WRITE lcl=>@@co.\n  DATA lo TYPE REF TO lcl.";
    const got = await at(source);
    expect(got).to.include('<abapsource:entry abapsource:key="paramDefaultValue">`&lt;&amp;&quot;`</abapsource:entry>');
    const klassDoc = await at(source.replace("lcl=>@@co", "@@lcl=>co"));
    expect(klassDoc).to.include(">a &lt;b&gt; &amp; &quot;c&quot;</abapsource:documentation>");
  });
  it("8: a global class source answers CLAS/OM (a guess, see the module header)", async () => {
    const source = "CLASS zcl_x DEFINITION PUBLIC CREATE PUBLIC.\n  PUBLIC SECTION.\n    METHODS run.\nENDCLASS.\nCLASS zcl_x IMPLEMENTATION.\n  METHOD run.\n    @@run( ).\n  ENDMETHOD.\nENDCLASS.";
    expect(await at(source, "zcl_x.clas.abap")).to.match(/^<\?xml version="1\.0" encoding="utf-8"\?><abapsource:elementInfo adtcore:type="CLAS\/OM" adtcore:name="RUN" /);
  });
});

describe("ADT element info (critic round 2)", () => {
  const at = (source, filename = "z.prog.abap") => {
    const lines = source.split("\n");
    const line = lines.findIndex((l) => l.includes("@@")) + 1;
    return elementInfo({source: source.replace("@@", ""), line, column: lines[line - 1].indexOf("@@"), filename, withFile: singleFile(filename)});
  };
  const MV = 'adtcore:type="PROG/PLA" adtcore:name="MV"';
  const head = "REPORT z.\nCLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    DATA mv TYPE i.\n    METHODS a.\n    METHODS b.\nENDCLASS.\nCLASS lcl IMPLEMENTATION.\n";
  for (const [name, cursorIn] of [["the open method's body", "b"], ["an earlier method", "a"]]) {
    const a = `  METHOD a.\n    ${cursorIn === "a" ? "@@" : ""}mv = 1.\n  ENDMETHOD.\n`;
    const body = `  METHOD b.\n    ${cursorIn === "b" ? "@@" : ""}mv = 2.\n    mv = 3.\n`;
    it(`1: METHOD b without ENDMETHOD before ENDCLASS, cursor in ${name}`, async () => {
      expect(await at(head + a + body + "ENDCLASS.")).to.include(MV);
    });
    it(`1: METHOD b open at the end of the file, cursor in ${name}`, async () => {
      expect(await at(head + a + body)).to.include(MV);
    });
  }
  it("1: CLASS lcl DEFINITION open before the next class's PUBLIC SECTION", async () => {
    const source = "REPORT z.\nCLASS lcx DEFINITION.\nCLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    DATA mv TYPE i.\n    METHODS a.\nENDCLASS.\n"
      + "CLASS lcl IMPLEMENTATION.\n  METHOD a.\n    @@mv = 1.\n  ENDMETHOD.\nENDCLASS.";
    expect(await at(source)).to.include(MV);
  });
  const cursorLine = (text) => head + `  METHOD a.\n${text}\n  ENDMETHOD.\n  METHOD b.\n  ENDMETHOD.\nENDCLASS.`;
  it("2: an earlier statement on the cursor's line, the cursor's own unfinished", async () => {
    expect(await at(cursorLine("    mv = 1. mv = mv * 2 + @@mv +"))).to.include(MV);
    expect(await at(cursorLine("    mv = 1. @@mv = mv +"))).to.include(MV);
  });
  it("2: with room before the name, WRITE goes into the blanks and no column moves", () => {
    const source = cursorLine("    mv = 1 + mv +").replace("@@", "");
    const line = source.split("\n").indexOf("    mv = 1 + mv +") + 1;
    const got = repair(source, "z.prog.abap", line, 13);
    expect(got.column).to.equal(13);
    expect(got.text.split("\n")[line - 1].trimEnd()).to.equal("       WRITE mv.");
  });
  it("3: the line before does not matter, a comment line neither", async () => {
    for (const before of ["    mv = mv * 2.", "    WRITE '*'.", "    WRITE '\"'.", "    mv = 1. \" note"]) {
      expect(await at(cursorLine(`${before}\n    @@mv = mv +`)), before).to.include(MV);
    }
    expect(await at(cursorLine("* a comment line\n    @@mv = mv +"))).to.include(MV);
  });
  it("4: a broken statement on line 1", async () => {
    expect(await at("DATA lv TYPE i. lv = 1 + 1 + @@lv +")).to.include('adtcore:name="LV"');
    expect(await at("DATA lv TYPE i. @@lv = lv +")).to.include('adtcore:name="LV"');
  });
});

describe("ADT element info (critic round 2, more)", () => {
  it("1: CLASS lcl DEFINITION without ENDCLASS before its IMPLEMENTATION", async () => {
    const source = "REPORT z.\nCLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    DATA mv TYPE i.\n    METHODS a.\n"
      + "CLASS lcl IMPLEMENTATION.\n  METHOD a.\n    mv = 1.\n  ENDMETHOD.\nENDCLASS.";
    const lines = source.split("\n");
    expect(await elementInfo({source, line: 8, column: lines[7].indexOf("mv"), filename: FILE, withFile: singleFile(FILE)}))
      .to.include('adtcore:type="PROG/PLA" adtcore:name="MV"');
  });
});
