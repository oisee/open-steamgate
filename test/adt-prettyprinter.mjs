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
  it("the comparison can fail: a changed golden is not equal", () => {
    const c = a4h.cases.find(x => x.case === "class");
    expect(prettyPrint(c.in)).not.to.equal(c.out.replace("  METHOD run.", " METHOD run."));
  });
});
