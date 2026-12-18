// ADT code completion against what A4H answered (test/fixtures/
// adt-codecompletion-a4h.json): the names, in A4H's order, with A4H's kind
// numbers, and the text an insertion puts in, byte for byte.
import {expect} from "chai";
import {readFileSync} from "node:fs";
import {proposals, proposalXml, insertion, singleFile, LIMIT} from "../tools/osd-complete.mjs";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/adt-codecompletion-a4h.json", import.meta.url), "utf8"));
const FILE = "zosg_cc.prog.abap";
const sourceOf = (c) => c.source ?? fixture.header + c.tail;
const ask = (c, extra = {}) => proposals({source: sourceOf(c), line: c.line, column: c.column, filename: FILE, withFile: singleFile(FILE), ...extra});
const FIELDS = ["KIND", "ICON", "SUBICON", "ROLE", "LOCATION", "VISIBILITY", "PROP1", "SYNTCNTXT", "GRADE", "PREFIXLENGTH"];
const shape = (r) => ({IDENTIFIER: r.identifier, ...Object.fromEntries(FIELDS.map((f) => [f, f === "PREFIXLENGTH" ? r.prefixLength : (r.fields[f] ?? 0)]).filter(([, v]) => v !== 0))});

describe("ADT code completion (A4H's answers)", () => {
  for (const c of fixture.cases.filter((c) => c.case !== "type")) {
    it(`${c.case}: the same names and numbers`, async () => {
      expect((await ask(c)).map(shape)).to.deep.equal(c.proposals);
    });
  }
  it("type: the built-in type first; the system's own DDIC types are not here", async () => {
    const c = fixture.cases.find((x) => x.case === "type");
    const got = (await ask(c)).map(shape);
    expect(got[0]).to.deep.equal(c.proposals[0]);
  });
  for (const i of fixture.insertions) {
    it(`insertion ${i.tail} ${i.patternKey}`, async () => {
      const source = fixture.header + i.tail;
      expect(await insertion({source, line: source.split("\n").length, column: i.tail.length, filename: FILE,
        withFile: singleFile(FILE), patternKey: i.patternKey})).to.equal(i.text);
    });
  }
});

describe("ADT code completion (this tree's own cases)", () => {
  const H = fixture.header;
  const at = (text) => ({source: H + text, line: (H + text).split("\n").length, column: text.split("\n").pop().length});
  it("a long list is cut with A4H's @end row", async () => {
    const many = Array.from({length: LIMIT + 5}, (_, i) => `DATA lv_m${String(i).padStart(3, "0")} TYPE i.`).join("\n") + "\nlv_m";
    const got = await proposals({...at(many), filename: FILE, withFile: singleFile(FILE)});
    expect(got).to.have.length(LIMIT + 1);
    expect(shape(got.at(-1))).to.deep.equal({IDENTIFIER: "@end", GRADE: 2});
  });
  it("an IF typed from the top, without its ENDIF, still knows the variables", async () => {
    const got = await proposals({...at("IF lv_count = 1.\n  lv_t"), filename: FILE, withFile: singleFile(FILE)});
    expect(got.map((r) => r.identifier)).to.deep.equal(["LV_TEXT"]);
  });
  it("inside a method: me-> lists the class's own private members too", async () => {
    const source = H.replace("DATA mv_x TYPE i. ENDCLASS.", "DATA mv_x TYPE i. PRIVATE SECTION. DATA mv_secret TYPE i. ENDCLASS.")
      .replace("METHOD run. ENDMETHOD.", "METHOD run.\nme->mv_\nENDMETHOD.");
    const line = source.split("\n").indexOf("me->mv_") + 1;
    const got = await proposals({source, line, column: 7, filename: FILE, withFile: singleFile(FILE)});
    expect(got.map((r) => r.identifier)).to.deep.equal(["MV_SECRET", "MV_X"]);
  });
  it("from outside, a private member is not offered", async () => {
    const source = H.replace("DATA mv_x TYPE i. ENDCLASS.", "DATA mv_x TYPE i. PRIVATE SECTION. DATA mv_secret TYPE i. ENDCLASS.");
    const got = await proposals({...at("lo->mv_"), source: source + "lo->mv_", filename: FILE, withFile: singleFile(FILE)});
    expect(got.map((r) => r.identifier)).to.deep.equal(["MV_X"]);
  });
  it("SORT t BY offers the row's components", async () => {
    const got = await proposals({...at("SORT lt_s BY c"), filename: FILE, withFile: singleFile(FILE)});
    expect(got.map((r) => r.identifier)).to.deep.equal(["CARRID", "CONNID"]);
  });
  it("the XML is A4H's shape: nineteen fields in order", () => {
    const xml = proposalXml([{identifier: "LV_COUNT", fields: {KIND: 1, ICON: 6, ROLE: 10}, prefixLength: 4}]);
    expect(xml).to.equal("<?xml version=\"1.0\" encoding=\"utf-8\"?><asx:abap version=\"1.0\" xmlns:asx=\"http://www.sap.com/abapxml\"><asx:values><DATA><SCC_COMPLETION><KIND>1</KIND><IDENTIFIER>LV_COUNT</IDENTIFIER><ICON>6</ICON><SUBICON>0</SUBICON><BOLD>1</BOLD><COLOR>0</COLOR><QUICKINFO_EVENT>1</QUICKINFO_EVENT><INSERT_EVENT>1</INSERT_EVENT><IS_META>0</IS_META><PREFIXLENGTH>4</PREFIXLENGTH><ROLE>10</ROLE><LOCATION>0</LOCATION><GRADE>0</GRADE><VISIBILITY>0</VISIBILITY><IS_INHERITED>0</IS_INHERITED><PROP1>0</PROP1><PROP2>0</PROP2><PROP3>0</PROP3><SYNTCNTXT>0</SYNTCNTXT></SCC_COMPLETION></DATA></asx:values></asx:abap>");
  });
  it("the comparison can fail", async () => {
    const c = fixture.cases.find((x) => x.case === "var2");
    expect((await ask(c)).map(shape)).not.to.deep.equal(fixture.cases.find((x) => x.case === "var").proposals);
  });
});

describe("ADT code completion (critic round 1)", () => {
  const ask = (source, marker = "|") => {
    const lines = source.split("\n");
    const line = lines.findIndex((l) => l.includes(marker)) + 1;
    const column = lines[line - 1].indexOf(marker);
    const clean = source.replace(marker, "");
    return proposals({source: clean, line, column, filename: FILE, withFile: singleFile(FILE)}).then((rows) => rows.map((r) => r.identifier));
  };
  const CLS = "REPORT zx.\nCLASS lcl DEFINITION. PUBLIC SECTION. METHODS m. DATA mv TYPE i. ENDCLASS.\n";
  it("typed from the top inside a method: the open IF, METHOD and CLASS are closed", async () => {
    expect(await ask(CLS + "CLASS lcl IMPLEMENTATION.\nMETHOD m.\nIF mv = 1.\nme->|")).to.deep.equal(["MV", "M"]);
  });
  it("a statement that swallows ENDMETHOD on the next line, in a method", async () => {
    expect(await ask(CLS + "CLASS lcl IMPLEMENTATION.\nMETHOD m.\nDATA lv_loc TYPE i.\nWRITE lv_l|\nENDMETHOD.\nENDCLASS.")).to.deep.equal(["LV_LOC"]);
  });
  it("AT FIRST ... ENDAT inside a LOOP keeps the blocks balanced", async () => {
    const src = "REPORT zx.\nDATA lt TYPE STANDARD TABLE OF i.\nDATA lv_count TYPE i.\nDATA lv_text TYPE string.\nLOOP AT lt INTO lv_count.\nAT FIRST.\nENDAT.\nIF lv_count = 1.\nlv_t|";
    expect(await ask(src)).to.deep.equal(["LV_TEXT"]);
  });
  it("a subclass sees its superclass's protected members, not its private ones", async () => {
    const src = "REPORT zx.\nCLASS lp DEFINITION. PUBLIC SECTION. DATA pub TYPE i. PROTECTED SECTION. DATA mv_prot TYPE i. PRIVATE SECTION. DATA mv_priv TYPE i. ENDCLASS.\n"
      + "CLASS lp IMPLEMENTATION. ENDCLASS.\nCLASS lc DEFINITION INHERITING FROM lp. PUBLIC SECTION. METHODS x. ENDCLASS.\nCLASS lc IMPLEMENTATION.\nMETHOD x.\nme->|\nENDMETHOD.\nENDCLASS.";
    expect(await ask(src)).to.include.members(["MV_PROT", "PUB"]).and.not.include("MV_PRIV");
  });
  it("after ] or ) nothing is offered rather than the wrong names", async () => {
    const H = "REPORT zx.\nTYPES: BEGIN OF ty, carrid TYPE c LENGTH 3, END OF ty.\nDATA lt_s TYPE STANDARD TABLE OF ty WITH EMPTY KEY.\nDATA ls_s TYPE ty.\nDATA lo TYPE i.\n";
    expect(await ask(H + "lv = lt_s[ 1 ]-l|")).to.deep.equal([]);
    expect(await ask(H + "lv = get( )->l|")).to.deep.equal([]);
  });
  it("no keywords inside a chain", async () => {
    const H = "REPORT zx.\nDATA lv_count TYPE i.\nDATA lv_w TYPE i.\n";
    expect(await ask(H + "WRITE: / lv_count, w|")).to.deep.equal([]);
    expect(await ask(H + "DATA: a TYPE i, d|")).to.deep.equal([]);
    expect(await ask(H + "WRITE lv_count. w|")).to.include("WRITE");
  });
  it("inside a string template's { } it is code again", async () => {
    expect(await ask("REPORT zx.\nDATA lv_count TYPE i.\nWRITE |a{ lv_c§", "§")).to.deep.equal(["LV_COUNT"]);
    expect(await ask("REPORT zx.\nDATA lv_count TYPE i.\nWRITE |a lv_c§", "§")).to.deep.equal([]);
  });
  it("a method with classic EXCEPTIONS gets them in its call pattern", async () => {
    const src = "REPORT zx.\nCLASS lcl DEFINITION. PUBLIC SECTION. METHODS g IMPORTING iv TYPE i EXCEPTIONS fail. ENDCLASS.\nCLASS lcl IMPLEMENTATION. METHOD g. ENDMETHOD. ENDCLASS.\nDATA lo TYPE REF TO lcl.\nSTART-OF-SELECTION.\nlo->g";
    const text = await insertion({source: src, line: src.split("\n").length, column: 5, filename: FILE, withFile: singleFile(FILE), patternKey: "G"});
    expect(text).to.equal("g(\r\n  EXPORTING\r\n    iv = \r\n  EXCEPTIONS\r\n    fail = 1\r\n    others = 2\r\n).");
  });
  it("literals end at their line, and a template's { } holds code", async () => {
    // an unclosed literal does not swallow the lines after it; a quote
    // literal inside a template's { } may hold a bar
    expect(await ask("REPORT zx.\nWRITE 'abc.\nw§", "§")).to.deep.equal([]);
    expect(await ask("REPORT zx.\nWRITE |{ 'a|b' }|.\nw§", "§")).to.include("WRITE");
  });
  it("a template's escapes: \\{ stays text, \\| does not end it", async () => {
    expect(await ask("REPORT zx.\nDATA lv_count TYPE i.\nWRITE |a\\{ lv_c§", "§")).to.deep.equal([]);
    expect(await ask("REPORT zx.\nWRITE |a\\|b|.\nw§", "§")).to.include("WRITE");
  });
  it("a file kind abaplint does not know answers nothing instead of throwing", async () => {
    const f = "zx.xyz.abap";
    expect(await proposals({source: "x", line: 1, column: 1, filename: f, withFile: singleFile(f)})).to.deep.equal([]);
  });
});
