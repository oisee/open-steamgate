// ADT element info (the editor's hover) against what A4H answered
// (test/fixtures/adt-elementinfo-a4h.json): every case byte for byte.
import {expect} from "chai";
import {readFileSync} from "node:fs";
import {elementInfo, typeText} from "../tools/osd-elementinfo.mjs";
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
