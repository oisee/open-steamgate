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
