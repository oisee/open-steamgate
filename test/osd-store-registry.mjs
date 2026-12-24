import {expect} from "chai";
import * as abaplint from "@abaplint/core";
import {updateRegistryFiles, withSource} from "../tools/osd-store-registry.mjs";

// The temporary swap of one source in the shared registry. A check refreshes
// every transitive reader; an editor query (readers: false) must not, and
// must still leave no trace of the swapped text behind.
const FILES = {
  "/src/zcl_base.clas.abap": "CLASS zcl_base DEFINITION PUBLIC. PUBLIC SECTION. METHODS run IMPORTING iv_old TYPE i. ENDCLASS.\nCLASS zcl_base IMPLEMENTATION. METHOD run. ENDMETHOD. ENDCLASS.\n",
  "/src/zcl_caller.clas.abap": "CLASS zcl_caller DEFINITION PUBLIC. PUBLIC SECTION. CLASS-METHODS call. ENDCLASS.\nCLASS zcl_caller IMPLEMENTATION. METHOD call. DATA lo TYPE REF TO zcl_base. CREATE OBJECT lo. lo->run( iv_old = 1 ). ENDMETHOD. ENDCLASS.\n",
  "/src/zmain.prog.abap": "REPORT zmain.\nINCLUDE zmid.\nWRITE gv_x.\n",
  "/src/zmid.prog.abap": "INCLUDE zinc.\n",
  "/src/zinc.prog.abap": "DATA gv_x TYPE i.\n",
  "/src/zchain.prog.abap": "REPORT zchain.\nINCLUDE: zinc, zinc2.\nWRITE gv_x.\n",
  "/src/zinc2.prog.abap": "DATA gv_z TYPE i.\n",
  "/src/zcl_incl.clas.abap": "CLASS zcl_incl DEFINITION PUBLIC. PUBLIC SECTION. METHODS run. ENDCLASS.\nCLASS zcl_incl IMPLEMENTATION. METHOD run.\nINCLUDE zinc.\nCLEAR gv_x.\nENDMETHOD. ENDCLASS.\n",
  // saved without its ENDINTERFACE, so neither interface has a definition
  "/src/zif_open.intf.abap": "INTERFACE zif_open PUBLIC.\n  METHODS m.\n",
  "/src/zif_uses.intf.abap": "INTERFACE zif_uses PUBLIC.\n  INTERFACES zif_open.\n  METHODS own.\nENDINTERFACE.\n",
  "/src/zcl_user.clas.abap": "CLASS zcl_user DEFINITION PUBLIC. PUBLIC SECTION. METHODS run IMPORTING io TYPE REF TO zif_uses. ENDCLASS.\nCLASS zcl_user IMPLEMENTATION. METHOD run. io->own( ). ENDMETHOD. ENDCLASS.\n",
  "/src/zother.prog.abap": "REPORT zother.\n* ZINC is only named here\nWRITE 'x'.\n",
};
for (const name of ["zmid", "zinc", "zinc2"]) {
  FILES[`/src/${name}.prog.xml`] = `<?xml version="1.0" encoding="utf-8"?><abapGit version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values><PROGDIR><NAME>${name.toUpperCase()}</NAME><SUBC>I</SUBC></PROGDIR></asx:values></asx:abap></abapGit>`;
}

describe("tools/osd-store-registry: the swap of one source", () => {
  let registry, store;
  const object = (type, name) => registry.getObject(type, name);
  const analysed = (type, name) => new abaplint.SyntaxLogic(registry, object(type, name)).run();
  const issues = (type, name) => registry.findIssuesObject(object(type, name)).map((i) => i.getMessage());
  // the names a parse had to refresh
  const refreshed = (work) => {
    const names = new Set();
    const parse = registry.parse;
    registry.parse = function () {
      for (const o of this.getObjects()) if (o.isDirty()) names.add(o.getName());
      return parse.call(this);
    };
    try { work(); } finally { delete registry.parse; }
    return [...names].sort();
  };

  beforeEach(() => {
    registry = new abaplint.Registry(new abaplint.Config(JSON.stringify({
      global: {files: "/**/*.*"}, syntax: {version: "v702"}, rules: {check_syntax: true}})));
    for (const [name, raw] of Object.entries(FILES)) registry.addFile(new abaplint.MemoryFile(name, raw));
    registry.parse();
    store = {registry: () => registry};
  });

  it("an editor query refreshes the object alone, and a check its readers too", () => {
    const text = FILES["/src/zcl_base.clas.abap"] + "* edited\n";
    const swap = (options) => refreshed(() => withSource(store, "src/zcl_base.clas.abap", text, () => 0, options));
    expect(swap({readers: false})).to.deep.equal(["ZCL_BASE"]);
    expect(swap()).to.deep.equal(["ZCL_BASE", "ZCL_CALLER"]);
  });

  it("a reader keeps its analysis, and it is still right after the text is back", () => {
    const before = analysed("CLAS", "ZCL_CALLER");
    const broken = FILES["/src/zcl_base.clas.abap"].replace("iv_old", "iv_new");
    withSource(store, "src/zcl_base.clas.abap", broken, (r) => {
      expect(r.getFileByName("/src/zcl_base.clas.abap").getRaw()).to.equal(broken);
      analysed("CLAS", "ZCL_BASE");
    }, {readers: false});
    expect(analysed("CLAS", "ZCL_CALLER")).to.equal(before);
    expect(registry.getFileByName("/src/zcl_base.clas.abap").getRaw()).to.equal(FILES["/src/zcl_base.clas.abap"]);
    expect(issues("CLAS", "ZCL_CALLER")).to.deep.equal([]);
    // a saved change goes through the closure and is seen
    updateRegistryFiles(registry, [["/src/zcl_base.clas.abap", broken]]);
    expect(issues("CLAS", "ZCL_CALLER").join()).to.match(/iv_old/i);
  });

  it("an include's main program is analysed with the swapped text and again without it", () => {
    expect(issues("PROG", "ZMAIN")).to.deep.equal([]);
    // a program, a member of a chained INCLUDE, and a class
    const mains = [["PROG", "ZMAIN"], ["PROG", "ZCHAIN"], ["CLAS", "ZCL_INCL"]];
    const names = refreshed(() => withSource(store, "src/zinc.prog.abap", "DATA gv_y TYPE i.\n", () => {
      for (const [type, name] of mains) expect(issues(type, name).join(), name).to.match(/gv_x/i);
    }, {readers: false}));
    expect(names, "ZOTHER only names the include").to.deep.equal(["ZCHAIN", "ZCL_INCL", "ZINC", "ZMAIN", "ZMID"]);
    for (const [type, name] of mains) expect(issues(type, name), name).to.deep.equal([]);
  });

  it("a definition the swapped text completed does not outlive it", () => {
    const fresh = () => issues("CLAS", "ZCL_USER").join();
    const saved = fresh();
    expect(saved).to.not.equal("");
    updateRegistryFiles(registry, [["/src/zcl_user.clas.abap", FILES["/src/zcl_user.clas.abap"] + "* again\n"]]);
    withSource(store, "src/zif_open.intf.abap", FILES["/src/zif_open.intf.abap"] + "ENDINTERFACE.\n", (r) => {
      expect(r.getObject("INTF", "ZIF_OPEN").getDefinition()).to.not.equal(undefined);
    }, {readers: false});
    expect(fresh()).to.equal(saved);
  });
});
