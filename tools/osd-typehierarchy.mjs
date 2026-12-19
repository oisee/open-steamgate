// ADT type hierarchy (abapsource/typehierarchy): the super- or subtypes of
// the class or interface under the cursor, or, on a method, the classes
// above or below that implement it. The names and their relations come from
// abaplint's file information (class and interface definitions, INHERITING
// FROM, INTERFACES, METHODS, the METHOD blocks); what the cursor is on comes
// from abaplint's LSP lookup, as for element info.
//
// The A4H contract, measured 2026-12-19 on a program with a local interface
// and four local classes (test/fixtures/adt-typehierarchy-a4h.json, 20
// cases):
// - one hierarchy:info with an origin (typeName, methodName "" for a type)
//   and the entries; the first entry is the origin itself, without
//   parentUri; every other names in parentUri the entry it hangs under;
// - an entry points at the name in its definition, #start=line,column with
//   the column 0-based (CLASS lcl_a is 5,6); a local class is CLAS/OCL, a
//   local interface CLAS/ON, its name "LCL_A (ZOSG_TH2)", the program in
//   brackets; package_ref names the object's package (uri lower case, $ as
//   %24); hasDefOrImpl="true";
// - superTypes walks up: the superclass chain, and each class's interfaces
//   hung under the class that implements them (LIF under LCL_A, also for
//   LCL_C);
// - subTypes walks down: subclasses, and for an interface the classes that
//   implement it with their subclasses below them. The order is that of a
//   stack: a node's neighbours are pushed in the order they are defined and
//   taken last first, so LCL_D (line 16) comes before LCL_B (line 10), and
//   LCL_B's subclass LCL_C right after LCL_B (depth first);
// - on a method (RUN in METHODS run REDEFINITION of LCL_B) the origin is the
//   class with methodName="RUN", and an entry points at the type's METHOD
//   block (25,9). A class below that does not redefine it points at its
//   class definition, without hasDefOrImpl; an interface above that does not
//   have the method points at the method's first declaration (METHODS run in
//   LCL_A, 8,12), with hasDefOrImpl;
// - a keyword, the program name, or anything not a type or a method answers
//   200 with an empty body; A4H sends no content type.
// - A4H reads the saved source, not the request's body: the same queries
//   on a source not saved answered empty everywhere. The route reads the
//   tree's stored source and takes the body only for an object the tree
//   does not hold.
//
// Not measured (guesses): global classes and interfaces (CLAS/OC, INTF/OI,
// the name without brackets, the URI of the object's own source); a class
// with a superclass and interfaces at once (pushed superclass first, so its
// interfaces come before the superclass chain); interfaces that include
// interfaces (an interface's supertypes are the interfaces it includes, its
// subtypes the interfaces including it as well as the classes implementing
// it); local classes of a global class (CLAS/OCL, "LCL (ZCL_X)", the
// include's URI); abstract and interface methods (the declaration stands in
// for the implementation); an order between local and global subtypes
// (locals in source order, then globals by name, all on the one stack).
import * as abaplint from "@abaplint/core";
import {LSPLookup} from "@abaplint/core/build/src/lsp/_lookup.js";
import {LSPUtils} from "@abaplint/core/build/src/lsp/_lsp_utils.js";
import {repair} from "./osd-elementinfo.mjs";

const {Types} = abaplint;
const HEAD = `<?xml version="1.0" encoding="utf-8"?>`;
const ADTCORE = `xmlns:adtcore="http://www.sap.com/adt/core"`;
const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const upper = (s) => String(s ?? "").toUpperCase();
const component = (s) => encodeURIComponent(String(s).toLowerCase()).replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase());

// --- the object a file belongs to ---------------------------------------------

const BASE = {clas: "oo/classes", intf: "oo/interfaces", prog: "programs/programs"};
const CLASS_INCLUDES = {"locals_def": "definitions", "locals_imp": "implementations", "macros": "macros", "testclasses": "testclasses"};

// zcl_x.clas.locals_imp.abap: {type: "CLAS", name: "ZCL_X", uri: .../includes/implementations}
export function fileObject(filename) {
  const base = String(filename).split("/").pop();
  const match = /^([^.]+)\.([a-z0-9]+)(?:\.([a-z_]+))?\.abap$/i.exec(base);
  if (match === null) return undefined;
  const [, file, type, include] = match;
  const name = upper(file.replace(/#/g, "/"));
  const collection = BASE[type.toLowerCase()];
  if (collection === undefined) return {type: upper(type), name};
  const head = `/sap/bc/adt/${collection}/${component(name)}`;
  const uri = include === undefined ? `${head}/source/main`
    : CLASS_INCLUDES[include.toLowerCase()] === undefined ? undefined : `${head}/includes/${CLASS_INCLUDES[include.toLowerCase()]}`;
  return {type: upper(type), name, uri};
}

// --- the types this request can see -----------------------------------------

// {key, name, kind: "class"|"interface", global, info, filename, owner,
//  implementation (the class's METHOD blocks)}
function typesOf(registry, object) {
  const own = new Set((object?.getABAPFiles?.() ?? []).map((f) => f.getFilename()));
  const local = [];
  const global = [];
  const add = (list, file, ownerObject) => {
    const info = file.getInfo();
    const implementations = info.listClassImplementations();
    for (const def of info.listClassDefinitions()) {
      const implementation = implementations.find((i) => upper(i.name) === upper(def.name));
      list.push({kind: "class", def, file, owner: ownerObject, implementation});
    }
    for (const def of info.listInterfaceDefinitions()) list.push({kind: "interface", def, file, owner: ownerObject});
  };
  for (const file of object?.getABAPFiles?.() ?? []) add(local, file, object);
  for (const other of registry.getObjects()) {
    if (!["CLAS", "INTF"].includes(other.getType()) || other === object) continue;
    for (const file of other.getABAPFiles?.() ?? []) {
      if (own.has(file.getFilename())) continue;
      add(global, file, other);
    }
  }
  // the object's own global class lives among its local files; the class
  // implementation of a local class may sit in another include of a class
  const implementations = local.flatMap((t) => t.file.getInfo().listClassImplementations());
  for (const t of local) {
    if (t.kind === "class" && t.implementation === undefined) {
      t.implementation = implementations.find((i) => upper(i.name) === upper(t.def.name));
    }
  }
  const at = (t) => [t.def.identifier.getStart().getRow(), t.def.identifier.getStart().getCol()];
  local.sort((a, b) => (a.file === b.file ? at(a)[0] - at(b)[0] || at(a)[1] - at(b)[1] : 0));
  const globals = global.filter((t) => t.def.isGlobal).sort((a, b) => (upper(a.def.name) < upper(b.def.name) ? -1 : 1));
  const all = [...local, ...globals];
  for (const t of all) t.global = t.def.isGlobal === true;
  return {local, globals, all};
}

// a name as seen from a type: its own object's locals first, then the globals
function resolver({local, globals}) {
  const index = (list) => {
    const map = new Map();
    for (const t of list) if (!map.has(upper(t.def.name))) map.set(upper(t.def.name), t);
    return map;
  };
  const locals = index(local);
  const global = index(globals);
  return (from, name) => (from.global ? undefined : locals.get(upper(name))) ?? global.get(upper(name)) ?? locals.get(upper(name));
}

// --- the walk -------------------------------------------------------------------

function neighbours(t, superTypes, types, resolve) {
  if (superTypes) {
    const up = [];
    if (t.kind === "class" && t.def.superClassName !== undefined) up.push(resolve(t, t.def.superClassName));
    for (const i of t.def.interfaces) up.push(resolve(t, i.name));
    return up.filter((x) => x !== undefined);
  }
  return types.all.filter((other) => {
    if (other === t) return false;
    const names = other.def.interfaces.map((i) => i.name);
    if (t.kind === "class") return other.kind === "class" && other.def.superClassName !== undefined && resolve(other, other.def.superClassName) === t;
    return names.some((n) => resolve(other, n) === t);
  });
}

// a stack: neighbours pushed in definition order, taken last first
function walk(origin, superTypes, types, resolve) {
  const out = [];
  const seen = new Set();
  const stack = [{type: origin, parent: undefined}];
  while (stack.length > 0) {
    const node = stack.pop();
    if (seen.has(node.type)) continue;
    seen.add(node.type);
    out.push(node);
    for (const next of neighbours(node.type, superTypes, types, resolve)) {
      if (!seen.has(next)) stack.push({type: next, parent: node});
    }
  }
  return out;
}

// --- methods --------------------------------------------------------------------

// the type and the method a method definition at this position belongs to
// (a use, lo->run( ): abaplint's lookup names the declaration)
function methodOwner(id, types) {
  const start = id.getStart();
  for (const t of types.all) {
    for (const m of t.def.methods) {
      if (m.identifier.getFilename() === id.getFilename() && m.identifier.getStart().equals(start)) return {type: t, method: m, declaredIn: t};
    }
  }
  return undefined;
}

// the cursor on a method's own name in METHODS (also a REDEFINITION, which
// abaplint's lookup does not resolve) or in METHOD: that class's method;
// METHOD lif~m is the interface's method, in the implementing class
function methodAt(types, resolve, filename, line, column) {
  const on = (identifier) => identifier.getFilename() === filename && identifier.getStart().getRow() === line
    && column >= identifier.getStart().getCol() - 1 && column < identifier.getEnd().getCol() - 1;
  for (const t of types.all) {
    for (const m of t.def.methods) if (on(m.identifier)) return {type: t, method: m, declaredIn: t};
    for (const identifier of t.implementation?.methods ?? []) {
      if (!on(identifier)) continue;
      const [first, second] = identifier.getName().split("~");
      const declaredIn = second === undefined ? t : resolve(t, first);
      const method = declaredIn?.def.methods.find((m) => upper(m.name) === upper(second ?? first));
      if (method === undefined) return undefined;
      return {type: t, method, declaredIn};
    }
  }
  return undefined;
}

// where the method was first declared: up the superclass chain to the
// first declaration that is not a REDEFINITION
function rootDeclaration(owner, method, resolve) {
  let declaredIn = owner;
  let declaration = method;
  if (owner.kind === "interface") return {type: owner, method};
  for (let t = owner, guard = 0; t !== undefined && guard < 100; guard++) {
    const m = t.def.methods.find((x) => upper(x.name) === upper(method.name));
    if (m !== undefined) {
      declaredIn = t;
      declaration = m;
      if (!m.isRedefinition) break;
    }
    t = t.kind === "class" && t.def.superClassName !== undefined ? resolve(t, t.def.superClassName) : undefined;
  }
  return {type: declaredIn, method: declaration};
}

// --- the XML ------------------------------------------------------------------

const startOf = (identifier) => `#start=${identifier.getStart().getRow()},${identifier.getStart().getCol() - 1}`;

function uriOf(t, identifier, request) {
  const filename = identifier.getFilename();
  const base = filename === request.filename ? request.uri : fileObject(filename)?.uri ?? request.uri;
  return base + startOf(identifier);
}

function described(t, request) {
  const owner = fileObject(t.file.getFilename());
  const objectName = upper(t.owner?.getName?.() ?? owner?.name ?? request.name);
  const objectType = t.owner?.getType?.() ?? owner?.type ?? request.type;
  if (t.global) return {code: t.kind === "class" ? "CLAS/OC" : "INTF/OI", name: upper(t.def.name), objectType, objectName};
  return {code: t.kind === "class" ? "CLAS/OCL" : "CLAS/ON", name: `${upper(t.def.name)} (${objectName})`, objectType, objectName};
}

function entryXml({uri, code, name, parentUri, hasDefOrImpl, pkg}) {
  return `<entry adtcore:uri="${escape(uri)}" adtcore:type="${code}" adtcore:name="${escape(name)}"`
    + (parentUri === undefined ? "" : ` adtcore:parentUri="${escape(parentUri)}"`)
    + (hasDefOrImpl ? ` hasDefOrImpl="true"` : "")
    + ` ${ADTCORE}><package_ref adtcore:uri="/sap/bc/adt/packages/${component(pkg)}" adtcore:type="DEVC/K" adtcore:name="${escape(pkg)}"/></entry>`;
}

function hierarchyXml(origin, methodName, entries) {
  return `${HEAD}<hierarchy:info xmlns:hierarchy="http://www.sap.com/adt/core/hierarchy">`
    + `<origin typeName="${escape(upper(origin))}" methodName="${escape(upper(methodName))}"/>`
    + `<entries>${entries.join("")}</entries></hierarchy:info>`;
}

// --- the entry ------------------------------------------------------------------

// request: {source, line, column (0-based), superTypes, filename, withFile,
// uri (the request's source URI without #start), type, name (the object),
// packageOf(type, name)}; answers the XML, "" for nothing
export async function typeHierarchy(request) {
  const original = String(request.source).replace(/\r\n?/g, "\n");
  const repaired = repair(original, request.filename, request.line, request.column);
  if (repaired === undefined) return "";
  const packageOf = request.packageOf ?? (() => "$TMP");
  return request.withFile(repaired.text, (registry, object) => {
    if (object === undefined) return "";
    const cursor = LSPUtils.findCursor(registry, {textDocument: {uri: request.filename},
      position: {line: request.line - 1, character: repaired.column}});
    if (cursor === undefined) return "";
    const id = LSPLookup.lookup(cursor, registry, object)?.definitionId;
    const types = typesOf(registry, object);
    const resolve = resolver(types);
    let origin;
    let method;
    let declaredIn;
    const at = methodAt(types, resolve, request.filename, request.line, repaired.column);
    if (at !== undefined) ({type: origin, method, declaredIn} = at);
    else if (id instanceof Types.ClassDefinition || id instanceof Types.InterfaceDefinition) {
      origin = types.all.find((t) => t.def.identifier.getFilename() === id.getFilename()
        && t.def.identifier.getStart().equals(id.getStart())) ?? resolve({global: false}, id.getName());
    } else if (id instanceof Types.MethodDefinition) {
      const owner = methodOwner(id, types);
      if (owner !== undefined) ({type: origin, method, declaredIn} = owner);
    }
    if (origin === undefined) return "";
    const root = method === undefined ? undefined : rootDeclaration(declaredIn, method, resolve);
    // METHOD lif~m in a class, METHOD m in its own class and its subclasses
    const implName = root === undefined ? undefined
      : root.type.kind === "interface" ? `${upper(root.type.def.name)}~${upper(method.name)}` : upper(method.name);
    const entries = [];
    const uris = new Map();
    for (const node of walk(origin, request.superTypes, types, resolve)) {
      const t = node.type;
      let identifier = t.def.identifier;
      let hasDefOrImpl = true;
      if (method !== undefined) {
        const own = t.kind === "interface" ? upper(method.name) : implName;
        const implementation = t.implementation?.methods.find((m) => upper(m.getName()) === own
          || (root.type === t && upper(m.getName()) === upper(method.name)));
        const declared = t.def.methods.find((m) => upper(m.name) === upper(method.name) && !m.isRedefinition);
        if (implementation !== undefined) identifier = implementation;
        else if (declared !== undefined) identifier = declared.identifier;
        else if (request.superTypes) identifier = root.method.identifier;
        else hasDefOrImpl = false;
      }
      const uri = uriOf(t, identifier, request);
      uris.set(node, uri);
      const d = described(t, request);
      entries.push(entryXml({uri, code: d.code, name: d.name, parentUri: node.parent === undefined ? undefined : uris.get(node.parent),
        hasDefOrImpl, pkg: packageOf(d.objectType, d.objectName) ?? "$TMP"}));
    }
    return hierarchyXml(origin.def.name, method?.name ?? "", entries);
  });
}
