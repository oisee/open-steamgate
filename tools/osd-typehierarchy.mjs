// ADT type hierarchy (abapsource/typehierarchy): the super- or subtypes of
// the class or interface under the cursor, or, on a method, the classes
// above or below that implement it. The names and their relations come from
// abaplint's file information (class and interface definitions, INHERITING
// FROM, INTERFACES, METHODS, the METHOD blocks); what the cursor is on comes
// from abaplint's LSP lookup, as for element info.
//
// The A4H contract, measured 2026-12-19 on two programs
// (test/fixtures/adt-typehierarchy-a4h.json: ZOSG_TH2, 20 cases, and
// ZOSG_TH3, 13 cases):
// - one hierarchy:info with an origin (typeName, methodName "" for a type)
//   and the entries; the first entry is the origin itself, without
//   parentUri; every other names in parentUri the URI of the entry it hangs
//   under, and has none when that entry has no URI;
// - an entry points at the name in its definition, #start=line,column with
//   the column 0-based (CLASS lcl_a is 5,6); a local class is CLAS/OCL, a
//   local interface CLAS/ON, its name "LCL_A (ZOSG_TH2)", the program in
//   brackets; package_ref names the object's package (uri lower case, $ as
//   %24); hasDefOrImpl="true";
// - superTypes walks up: a class's superclass and its interfaces, an
//   interface's included interfaces; subTypes walks down: subclasses, and
//   for an interface the interfaces including it and the classes
//   implementing it;
// - the walk is breadth first, a node's neighbours taken last-defined
//   first: subTypes of LCL_A is LCL_B, LCL_Z (defined before LCL_B), then
//   LCL_C under LCL_B, LCL_E under LCL_Z; superTypes of LCL_B (INHERITING
//   FROM lcl_a, INTERFACES lif2) is LIF2 before LCL_A, then LIF1 under LIF2;
// - on a method the origin is the class with methodName, and an entry
//   points at the type's METHOD block (METHOD lif1~m for an interface's
//   method). On a call (lo->run( )) the class is the static type of lo,
//   not the one declaring RUN. On METHOD lif1~m the origin is LIF1 itself.
//   A type without the method: a class below points at its definition
//   without hasDefOrImpl; an interface below has no URI and no
//   hasDefOrImpl; an interface above points at the method as the class it
//   hangs under sees it (its first declaration, METHODS run in LCL_A), and
//   has no URI when it hangs under an interface; above, hasDefOrImpl is
//   always there;
// - without a type parameter the answer is subTypes with the origin last;
// - a keyword, the program name, or anything not a type or a method answers
//   200 with an empty body; A4H sends no content type.
// - A4H reads the saved source, not the request's body: the same queries
//   on a source not saved answered empty everywhere. The route reads the
//   tree's stored source and takes the body only for an object the tree
//   does not hold -- where A4H would answer empty for an unsaved object.
//   A saved object with an edited buffer is answered from the stored text
//   with the buffer's coordinates (an extrapolation).
//
// Not measured (guesses): global classes and interfaces (CLAS/OC, INTF/OI,
// the name without brackets, the URI of the object's own source); a class
// above without the method (its definition, hasDefOrImpl); local classes of
// a global class (CLAS/OCL, "LCL (ZCL_X)", the include's URI) and of a
// program's INCLUDE (named after the program, the include's URI, the
// include's package); abstract methods (the declaration stands in for the
// implementation); a type parameter other than the two (subTypes, origin
// first); the order between local and global neighbours: one list, locals
// in source order then globals by name A to Z, taken from the end, so
// globals come first by name Z to A, then locals last-defined first; the
// type parameter compared without case; local types in a program's
// INCLUDE, also one reached from inside a sibling include (walked from the
// main program, the first by name, and named after it).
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

// {kind: "class"|"interface", def, file, owner (the object of the file),
//  order, global, implementation (the class's METHOD blocks)}; bases maps a
//  file of the request's object (and its includes) to its source URI
function typesOf(registry, object, request) {
  const local = [];
  const global = [];
  const bases = new Map();
  let order = 0;
  const add = (list, file, ownerObject) => {
    const info = file.getInfo();
    const implementations = info.listClassImplementations();
    const index = order++;
    for (const def of info.listClassDefinitions()) {
      const implementation = implementations.find((i) => upper(i.name) === upper(def.name));
      list.push({kind: "class", def, file, owner: ownerObject, implementation, order: index});
    }
    for (const def of info.listInterfaceDefinitions()) list.push({kind: "interface", def, file, owner: ownerObject, order: index});
  };
  // the object's files, and for a program the includes it names, followed
  // into their own includes (the tree holds them as programs of their own);
  // an include is walked from its main program, so its siblings are seen
  const main = mainProgramOf(registry, object);
  const files = [];
  const visit = (obj, guard) => {
    for (const file of obj?.getABAPFiles?.() ?? []) {
      if (bases.has(file.getFilename())) continue;
      bases.set(file.getFilename(), obj === object
        ? (file.getFilename() === request.filename ? request.uri : fileObject(file.getFilename())?.uri ?? request.uri)
        : obj === main ? `/sap/bc/adt/programs/programs/${component(obj.getName())}/source/main`
          : `/sap/bc/adt/programs/includes/${component(obj.getName())}/source/main`);
      files.push([file, obj]);
      if (obj.getType() !== "PROG" || guard > 50) continue;
      for (const name of includesOf(file)) {
        const include = name === "" ? undefined : registry.getObject("PROG", name);
        if (include !== undefined) visit(include, guard + 1);
      }
    }
  };
  visit(main, 0);
  visit(object, 0);
  for (const [file, obj] of files) add(local, file, obj);
  for (const other of registry.getObjects()) {
    if (!["CLAS", "INTF"].includes(other.getType()) || other === object) continue;
    for (const file of other.getABAPFiles?.() ?? []) {
      if (bases.has(file.getFilename())) continue;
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
  // a total order: file, then position in it
  const position = (t) => [t.order, t.def.identifier.getStart().getRow(), t.def.identifier.getStart().getCol()];
  const compare = (a, b) => {
    const [x, y] = [position(a), position(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  };
  local.sort(compare);
  const globals = global.filter((t) => t.def.isGlobal)
    .sort((a, b) => (upper(a.def.name) < upper(b.def.name) ? -1 : upper(a.def.name) > upper(b.def.name) ? 1 : compare(a, b)));
  const all = [...local, ...globals];
  for (const t of all) t.global = t.def.isGlobal === true;
  return {local, globals, all, bases, context: upper((main ?? object)?.getName?.() ?? request.name)};
}

const includesOf = (file) => file.getStatements().filter((st) => st.get() instanceof abaplint.Statements.Include)
  .map((st) => upper(/^INCLUDE\s+([^\s.]+)/i.exec(st.concatTokens())?.[1] ?? ""));

// the main program an include belongs to: the programs that name it in an
// INCLUDE, up through includes of includes, the first by name that is not an
// include itself; the object itself when it is none or nothing names it
function mainProgramOf(registry, object) {
  if (object?.getType?.() !== "PROG" || object.isInclude?.() !== true) return object;
  const includers = new Map();
  for (const other of registry.getObjects()) {
    if (other.getType() !== "PROG" || other === object) continue;
    for (const file of other.getABAPFiles?.() ?? []) for (const name of includesOf(file)) {
      if (!includers.has(name)) includers.set(name, []);
      includers.get(name).push(other);
    }
  }
  const mains = [];
  const seen = new Set([object]);
  const up = [object];
  while (up.length > 0) {
    for (const by of includers.get(upper(up.shift().getName())) ?? []) {
      if (seen.has(by)) continue;
      seen.add(by);
      if (by.isInclude?.() === true) up.push(by);
      else mains.push(by);
    }
  }
  mains.sort((a, b) => (a.getName() < b.getName() ? -1 : 1));
  return mains[0] ?? object;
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

// breadth first: a level after the other, and a node's neighbours taken
// last-defined first (A4H: LCL_B before LCL_Z, LIF2 before the superclass)
function walk(origin, superTypes, types, resolve) {
  const out = [];
  const seen = new Set([origin]);
  const queue = [{type: origin, parent: undefined}];
  while (queue.length > 0) {
    const node = queue.shift();
    out.push(node);
    for (const next of neighbours(node.type, superTypes, types, resolve).reverse()) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push({type: next, parent: node});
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

// lo->run( ), lcl=>run( ): the origin is the static type before the arrow
// (A4H: LCL_B for lo TYPE REF TO lcl_b, not LCL_A, which declares RUN), and
// the method that type has, its own REDEFINITION or the inherited one
function receiverOf(cursor, registry, object, types, resolve, found) {
  const tokens = cursor.snode.getTokens();
  const index = tokens.findIndex((t) => t.getStart().equals(cursor.token.getStart()));
  if (index < 2 || !["->", "=>"].includes(tokens[index - 1].getStr())) return found;
  const before = tokens[index - 2];
  const at = LSPUtils.findCursor(registry, {textDocument: {uri: cursor.identifier.getFilename()},
    position: {line: before.getStart().getRow() - 1, character: before.getStart().getCol() - 1}});
  const id = at === undefined ? undefined : LSPLookup.lookup(at, registry, object)?.definitionId;
  let name;
  if (id instanceof Types.ClassDefinition || id instanceof Types.InterfaceDefinition) name = id.getName();
  else if (id?.getType?.() instanceof abaplint.BasicTypes.ObjectReferenceType) name = id.getType().getIdentifierName();
  const type = name === undefined ? undefined : resolve({global: false}, name);
  if (type === undefined) return found;
  for (let t = type, guard = 0; t !== undefined && guard < 100; guard++) {
    const m = t.def.methods.find((x) => upper(x.name) === upper(found.method.name));
    if (m !== undefined) return {type, method: m, declaredIn: t};
    t = t.kind === "class" && t.def.superClassName !== undefined ? resolve(t, t.def.superClassName) : undefined;
  }
  return {...found, type};
}

const definedAt = (types, id) => types.all.find((t) => t.def.identifier.getFilename() === id.getFilename()
  && t.def.identifier.getStart().equals(id.getStart()));

// the cursor on a type's own name in its definition (also in an include,
// where abaplint's lookup has no program around it)
function typeAt(types, filename, line, column) {
  return types.all.find((t) => {
    const identifier = t.def.identifier;
    return identifier.getFilename() === filename && identifier.getStart().getRow() === line
      && column >= identifier.getStart().getCol() - 1 && column <= identifier.getEnd().getCol() - 1;
  });
}

// the cursor on a method's own name in METHODS (also a REDEFINITION, which
// abaplint's lookup does not resolve) or in METHOD: that class's method;
// METHOD lif~m is the interface's method, and the interface is the origin
// (A4H: origin LIF1, methodName M)
function methodAt(types, resolve, filename, line, column) {
  const on = (identifier) => identifier.getFilename() === filename && identifier.getStart().getRow() === line
    && column >= identifier.getStart().getCol() - 1 && column <= identifier.getEnd().getCol() - 1;
  for (const t of types.all) {
    for (const m of t.def.methods) if (on(m.identifier)) return {type: t, method: m, declaredIn: t};
    for (const identifier of t.implementation?.methods ?? []) {
      if (!on(identifier)) continue;
      const [first, second] = identifier.getName().split("~");
      const declaredIn = second === undefined ? t : resolve(t, first);
      const method = declaredIn?.def.methods.find((m) => upper(m.name) === upper(second ?? first));
      if (method === undefined) return undefined;
      return {type: declaredIn, method, declaredIn};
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

function uriOf(identifier, request, bases) {
  const filename = identifier.getFilename();
  const base = bases.get(filename) ?? fileObject(filename)?.uri ?? request.uri;
  return base + startOf(identifier);
}

// a local type is named after the request's object, also when it sits in
// an include (a guess: no include was measured); its package is that of the
// object whose file holds it
function described(t, request, context) {
  const owner = fileObject(t.file.getFilename());
  const objectName = upper(t.owner?.getName?.() ?? owner?.name ?? request.name);
  const objectType = t.owner?.getType?.() ?? owner?.type ?? request.type;
  if (t.global) return {code: t.kind === "class" ? "CLAS/OC" : "INTF/OI", name: upper(t.def.name), objectType, objectName};
  return {code: t.kind === "class" ? "CLAS/OCL" : "CLAS/ON", name: `${upper(t.def.name)} (${context})`, objectType, objectName};
}

function entryXml({uri, code, name, parentUri, hasDefOrImpl, pkg}) {
  return `<entry${uri === undefined ? "" : ` adtcore:uri="${escape(uri)}"`} adtcore:type="${code}" adtcore:name="${escape(name)}"`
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

// request: {source, line, column (0-based), direction ("superTypes",
// "subTypes", "" when the request named none), filename, withFile, uri (the
// request's source URI without #start), type, name (the object),
// packageOf(type, name)}; answers the XML, "" for nothing
export async function typeHierarchy(request) {
  // compared without case (nothing measured either way); "" (also an
  // explicit empty type=) is the request without a type
  const direction = String(request.direction ?? "").toLowerCase();
  const superTypes = direction === "supertypes";
  const repaired = repair(String(request.source), request.filename, request.line, request.column);
  if (repaired === undefined) return "";
  const packageOf = request.packageOf ?? (() => "$TMP");
  return request.withFile(repaired.text, (registry, object) => {
    if (object === undefined) return "";
    const cursor = LSPUtils.findCursor(registry, {textDocument: {uri: request.filename},
      position: {line: request.line - 1, character: repaired.column}});
    if (cursor === undefined) return "";
    const id = LSPLookup.lookup(cursor, registry, object)?.definitionId;
    const types = typesOf(registry, object, request);
    const resolve = resolver(types);
    let origin;
    let method;
    let declaredIn;
    const at = methodAt(types, resolve, request.filename, request.line, repaired.column);
    if (at !== undefined) ({type: origin, method, declaredIn} = at);
    else if (typeAt(types, request.filename, request.line, repaired.column) !== undefined) {
      origin = typeAt(types, request.filename, request.line, repaired.column);
    } else if (id instanceof Types.ClassDefinition || id instanceof Types.InterfaceDefinition
      || (id !== undefined && !(id instanceof Types.MethodDefinition) && definedAt(types, id) !== undefined)) {
      // a global class or interface at TYPE REF TO is a plain Identifier at
      // its definition in the object's file
      origin = definedAt(types, id) ?? resolve({global: false}, id.getName());
    } else if (id instanceof Types.MethodDefinition) {
      const owner = methodOwner(id, types);
      if (owner !== undefined) ({type: origin, method, declaredIn} = receiverOf(cursor, registry, object, types, resolve, owner));
    }
    if (origin === undefined) return "";
    const root = method === undefined ? undefined : rootDeclaration(declaredIn, method, resolve);
    // METHOD lif~m in a class, METHOD m in its own class and its subclasses
    const implName = root === undefined ? undefined
      : root.type.kind === "interface" ? `${upper(root.type.def.name)}~${upper(method.name)}` : upper(method.name);
    const entries = [];
    const uris = new Map();
    for (const node of walk(origin, superTypes, types, resolve)) {
      const t = node.type;
      let uri = uriOf(t.def.identifier, request, types.bases);
      let hasDefOrImpl = true;
      if (method !== undefined) {
        const implementation = t.kind === "interface" ? undefined
          : t.implementation?.methods.find((m) => upper(m.getName()) === implName);
        const declared = t.def.methods.find((m) => upper(m.name) === upper(method.name) && !m.isRedefinition);
        const parent = node.parent?.type;
        if (implementation !== undefined) uri = uriOf(implementation, request, types.bases);
        else if (declared !== undefined) uri = uriOf(declared.identifier, request, types.bases);
        else if (t.kind === "interface") {
          // an interface without the method: above, the method as the class
          // it hangs under sees it (LIF2 under LCL_B: METHODS run in LCL_A),
          // and no URI under an interface; below, no URI and no flag
          uri = superTypes && parent?.kind === "class"
            ? uriOf(rootDeclaration(parent, method, resolve).method.identifier, request, types.bases) : undefined;
          hasDefOrImpl = superTypes;
        } else hasDefOrImpl = superTypes;
      }
      uris.set(node, uri);
      const d = described(t, request, types.context);
      entries.push(entryXml({uri, code: d.code, name: d.name, parentUri: node.parent === undefined ? undefined : uris.get(node.parent),
        hasDefOrImpl, pkg: packageOf(d.objectType, d.objectName) ?? "$TMP"}));
    }
    // a request without a type is answered as subTypes, the origin last
    if (direction === "") entries.push(entries.shift());
    return hierarchyXml(origin.def.name, method?.name ?? "", entries);
  });
}
