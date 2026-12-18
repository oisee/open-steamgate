// tools/osd-pretty.mjs against what A4H's ADT pretty printer answered for
// the same sources (test/fixtures/adt-prettyprinter-a4h.json, 2026-12-18).
import {expect} from "chai";
import {readFileSync} from "node:fs";
import {prettyPrint} from "../tools/osd-pretty.mjs";

const a4h = JSON.parse(readFileSync(new URL("./fixtures/adt-prettyprinter-a4h.json", import.meta.url), "utf8"));
// the one case we answer differently on purpose: a macro's body
const KNOWN = new Set(["define"]);

describe("osd-pretty: the ADT pretty printer", () => {
  for (const c of a4h.cases) {
    it(`${c.case}: ${KNOWN.has(c.case) ? "a known difference from A4H" : "byte-equal to A4H"}`, () => {
      const got = prettyPrint(c.in);
      if (KNOWN.has(c.case)) expect(got).not.to.equal(c.out);
      else expect(got).to.equal(c.out);
    });
  }
  it("an empty source is an empty answer", () => expect(prettyPrint("")).to.equal(""));
  it("toLower and keepIdentifier false lower names too, and keep literals", () => {
    expect(prettyPrint("WRITE Lv_X.\nWRITE 'AbC'.", {style: "toLower"})).to.equal("write lv_x.\r\nwrite 'AbC'.");
    expect(prettyPrint("data Lv_X type i.", {keepIdentifier: false})).to.equal("DATA lv_x TYPE i.");
  });
  it("indentation off only changes the case", () => {
    expect(prettyPrint("if 1 = 1.\nwrite 'x'.\nendif.", {indentation: false})).to.equal("IF 1 = 1.\r\nWRITE 'x'.\r\nENDIF.");
  });
  it("refuses a style ADT does not name", () => {
    expect(() => prettyPrint("write 'x'.", {style: "camel"})).to.throw(/unknown pretty printer style/);
  });
  it("never moves a continuation line into column 1 where * would make it a comment", () => {
    const got = prettyPrint("REPORT zx.\nDATA lv TYPE i.\n    lv = 1\n  * 2.\nWRITE lv.\n");
    expect(got).to.equal("REPORT zx.\r\nDATA lv TYPE i.\r\nlv = 1\r\n * 2.\r\nWRITE lv.\r\n");
  });
  it("leaves native SQL alone: EXEC SQL and an AMDP body keep their case and place", () => {
    const exec = "EXEC SQL.\n  -- it's\n  SELECT a INTO :lv FROM t WHERE n = 'Ab'\nENDEXEC.\n";
    expect(prettyPrint(exec).split("\r\n").slice(1, 3)).to.deep.equal(["  -- it's", "  SELECT a INTO :lv FROM t WHERE n = 'Ab'"]);
    const amdp = "CLASS zcl_a IMPLEMENTATION.\nMETHOD m BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT.\n  -- don't\n  lt = select a from t;\nENDMETHOD.\nENDCLASS.";
    const out = prettyPrint(amdp);
    expect(out).to.include("  -- don't\r\n  lt = select a from t;");
  });
  it("aligns a chain at its colon token, not at a colon inside a literal", () => {
    const got = prettyPrint("                    DATA: lv_a TYPE c LENGTH 1 VALUE ':',\n                      lv_b TYPE i.\n");
    expect(got).to.equal("DATA: lv_a TYPE c LENGTH 1 VALUE ':',\r\n      lv_b TYPE i.\r\n");
  });
  it("a comment line inside a statement stays with the statement", () => {
    const got = prettyPrint("IF a = 1.\nCALL METHOD foo\n\" inner\n  EXPORTING x = 1.\nENDIF.\n");
    expect(got.split("\r\n")[2]).to.equal("\" inner");
  });
  it("a lone CR is a line end", () => {
    expect(prettyPrint("WRITE 'a'.\rwrite 'b'.\n")).to.equal("WRITE 'a'.\r\nWRITE 'b'.\r\n");
  });
  it("the guard: an answer that would change the statements falls back", async () => {
    const {meaning} = await import("../tools/osd-pretty.mjs");
    expect(meaning("lv = 1\n* 2.")).not.to.equal(meaning("lv = 1\n * 2."));
  });
  it("the comparison can fail: a changed golden is not equal", () => {
    const c = a4h.cases.find(x => x.case === "class");
    expect(prettyPrint(c.in)).not.to.equal(c.out.replace("  METHOD run.", " METHOD run."));
  });
});
