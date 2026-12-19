// ADT element info (abapsource/codecompletion/elementinfo): what the editor
// shows when the cursor rests on a name. abaplint's LSP lookup says what a
// name at a position is (a variable, a method, a class, a form ...); this
// renders it the way A4H does.
//
// The A4H contract, measured 2026-12-19 on a program (test/fixtures/
// adt-elementinfo-a4h.json, 20 cases):
// - one abapsource:elementInfo with adtcore:type (PROG/PD data, PROG/PY
//   type, PROG/PL class, PROG/PLM method, PROG/PLA attribute, PROG/PU form,
//   PROG/PUP form parameter) and adtcore:name in upper case; a component, a
//   method parameter and a built-in type have a name and no type;
// - properties as abapsource:entry key/value in a fixed order per kind;
//   ABAP Doc as abapsource:documentation rel="abapdoc" type="text/html";
// - a method lists its parameters, a class its public methods and then its
//   attributes, each sorted by name, a form its parameters, a structured
//   type its components, as child elementInfos;
// - a keyword is an elementInfo with empty properties and no adtcore
//   namespace; a built-in function, an operator or blank is an empty body.
//
// Not measured (guesses, used only for a source of a global class or
// interface): the global class itself is CLAS/OC, a global interface
// INTF/OI, their methods CLAS/OM, attributes CLAS/OA, types CLAS/OT, and the
// visibility of a global class is "public". A local interface is PROG/PN.
// Everything else keeps the program's codes, whatever the source.
//
// Type text (abapType) beyond what was measured -- no A4H case has a table,
// a range or a generic type, so these spellings are guesses too: a table names its kind,
// its row and the primary key as declared (`SORTED TABLE OF I WITH UNIQUE
// KEY TABLE_LINE`, no key for a standard table declared without one, no
// secondary keys), `RANGE OF x`, generic types as written (ANY, DATA,
// CLIKE, CSEQUENCE, SIMPLE, NUMERIC, XSEQUENCE, C, N, P, X, REF TO
// OBJECT), an untyped TABLES parameter STANDARD TABLE. Empty, as A4H's own
// structured type is: a structure without a name of its own (BEGIN OF,
// structured constants) and a type abaplint cannot resolve.
//
// Limits: a function module's source is answered empty. The URI names the
// group, and its module is not a file of its own in the store's registry
// (as for completion), so the lookup has nothing to look in. A source that
// does not parse is repaired first (repair(), below): unknown statements
// and ones that swallowed a closing statement are blanked, blocks left open
// are closed before the closer that ends their parent (or before the next
// class, interface, form or method) or at the end of the file, closers
// without an opener are blanked. Gaps: a block left open inside a block of
// its own kind (an IF in an IF) is closed late, at its parent's closer, not
// where it was meant to end; a closer spanning lines is not blanked; ELSE,
// WHEN and CATCH are not checked against their block.
import * as abaplint from "@abaplint/core";
import {LSPLookup} from "@abaplint/core/build/src/lsp/_lookup.js";
import {LSPUtils} from "@abaplint/core/build/src/lsp/_lsp_utils.js";

const {Types, BasicTypes, Nodes} = abaplint;
const NS = ` xmlns:abapsource="http://www.sap.com/adt/abapsource" xmlns:adtcore="http://www.sap.com/adt/core"`;
const HEAD = `<?xml version="1.0" encoding="utf-8"?>`;
const BUILTIN_TYPES = new Set(["C", "CURSOR", "D", "DECFLOAT16", "DECFLOAT34", "F", "I", "INT8", "N", "P", "STRING", "T",
  "UTCLONG", "X", "XSTRING", "INT1", "INT2", "B", "S"]);
const PARAM_KINDS = ["importing", "exporting", "changing", "returning"];

const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// --- the XML ------------------------------------------------------------------

// {type, name, entries: [[key, value]], docs: [[rel, mime, text]], children}
function render(info, root) {
  const attributes = (info.type === undefined ? "" : ` adtcore:type="${escape(info.type)}"`)
    + (info.name === undefined ? "" : ` adtcore:name="${escape(info.name)}"`);
  const entries = info.entries.map(([key, value]) => value === ""
    ? `<abapsource:entry abapsource:key="${key}"/>`
    : `<abapsource:entry abapsource:key="${key}">${escape(value)}</abapsource:entry>`).join("");
  const properties = entries === "" ? "<abapsource:properties/>" : `<abapsource:properties>${entries}</abapsource:properties>`;
  const docs = (info.docs ?? []).map(([rel, mime, text]) =>
    `<abapsource:documentation abapsource:rel="${rel}" abapsource:type="${mime}">${escape(text)}</abapsource:documentation>`).join("");
  const children = (info.children ?? []).map((c) => render(c, false)).join("");
  return `<abapsource:elementInfo${attributes}${root ? NS : ""}>${properties}${docs}${children}</abapsource:elementInfo>`;
}

const KEYWORD = `${HEAD}<abapsource:elementInfo xmlns:abapsource="http://www.sap.com/adt/abapsource"><abapsource:properties/></abapsource:elementInfo>`;

// --- type text ------------------------------------------------------------------

// "TYPE I", "TYPE C LENGTH 3", "TYPE TY_S", "TYPE REF TO LCL"; own is the
// name of the type being described, which does not name itself
export function typeText(type, own) {
  const body = typeBody(type, own);
  return body === "" ? "" : "TYPE " + body;
}

function typeBody(type, own) {
  if (type === undefined) return "";
  if (type instanceof BasicTypes.ObjectReferenceType) return "REF TO " + type.getIdentifierName().toUpperCase();
  if (type instanceof BasicTypes.DataReference) {
    const inner = typeBody(type.getType());
    return inner === "" ? "REF TO DATA" : "REF TO " + inner;
  }
  // a named type; a component's own name (ty_s-carrid) is not one, the
  // type is spelled out as A4H does; a type does not name itself, also not
  // as LCL=>TY (abaplint's FORM:UNTYPED is a voided name, below)
  const qualified = type.getQualifiedName?.();
  const self = (q) => [q, q.split("=>").pop()].includes(String(own ?? "").toUpperCase());
  if (qualified && !qualified.includes("-") && !self(qualified.toUpperCase())) return qualified.toUpperCase();
  const length = (code) => `${code} LENGTH ${type.getLength()}`;
  if (type instanceof BasicTypes.CharacterType) return length("C");
  if (type instanceof BasicTypes.NumericType) return length("N");
  if (type instanceof BasicTypes.HexType) return length("X");
  if (type instanceof BasicTypes.PackedType) return `P LENGTH ${type.getLength()} DECIMALS ${type.getDecimals()}`;
  const plain = [[BasicTypes.Integer8Type, "INT8"], [BasicTypes.IntegerType, "I"], [BasicTypes.StringType, "STRING"],
    [BasicTypes.XStringType, "XSTRING"], [BasicTypes.DateType, "D"], [BasicTypes.TimeType, "T"], [BasicTypes.FloatType, "F"],
    [BasicTypes.DecFloat16Type, "DECFLOAT16"], [BasicTypes.DecFloat34Type, "DECFLOAT34"], [BasicTypes.UTCLongType, "UTCLONG"],
    // the generic types, as they are written
    [BasicTypes.AnyType, "ANY"], [BasicTypes.DataType, "DATA"], [BasicTypes.CLikeType, "CLIKE"], [BasicTypes.CSequenceType, "CSEQUENCE"],
    [BasicTypes.SimpleType, "SIMPLE"], [BasicTypes.NumericGenericType, "NUMERIC"], [BasicTypes.XSequenceType, "XSEQUENCE"],
    [BasicTypes.CGenericType, "C"], [BasicTypes.NGenericType, "N"], [BasicTypes.PGenericType, "P"], [BasicTypes.XGenericType, "X"],
    [BasicTypes.DecFloatType, "DECFLOAT"], [BasicTypes.GenericObjectReferenceType, "REF TO OBJECT"]];
  for (const [Kind, code] of plain) if (Kind !== undefined && type instanceof Kind) return code;
  // a voided name is a DDIC object this tree lacks; FORM:UNTYPED is abaplint's own
  if (type instanceof BasicTypes.VoidType) return /:/.test(type.getVoided?.() ?? "") ? "" : String(type.getVoided?.() ?? "").toUpperCase();
  if (type instanceof BasicTypes.TableType) return tableBody(type);
  return "";
}

// SORTED TABLE OF I WITH UNIQUE KEY TABLE_LINE, RANGE OF I, ANY TABLE: the
// kind, the row and the primary key as declared (a standard table declared
// without a key says nothing about it; secondary keys are left out)
function tableBody(type) {
  const options = type.getOptions();
  const access = options.primaryKey?.type ?? "STANDARD";
  const row = type.getRowType();
  const components = row instanceof BasicTypes.StructureType ? row.getComponents().map((c) => c.name.toUpperCase()) : [];
  if (components.join() === "SIGN,OPTION,LOW,HIGH" && row.getQualifiedName?.() === undefined) {
    const low = typeBody(row.getComponents()[2].type);
    return low === "" ? "" : "RANGE OF " + low;
  }
  const rowText = row instanceof BasicTypes.AnyType ? "" : typeBody(row);
  const kind = `${access} TABLE`;
  if (rowText === "") return row instanceof BasicTypes.AnyType || access === "ANY" || access === "INDEX" ? kind : "";
  let key = "";
  if (options.keyType === "EMPTY") key = " WITH EMPTY KEY";
  else if (options.keyType === "DEFAULT") key = " WITH DEFAULT KEY";
  else if ((options.primaryKey?.keyFields ?? []).length > 0) {
    key = ` WITH ${options.primaryKey.isUnique ? "UNIQUE" : "NON-UNIQUE"} KEY ${options.primaryKey.keyFields.join(" ").toUpperCase()}`;
  }
  return `${kind} OF ${rowText}${key}`;
}

// --- ABAP Doc -------------------------------------------------------------------

// the "! lines right above the statement that declares an identifier: the
// text, and the @parameter texts. Only when the declaration is the first
// statement on its line (`METHODS a. METHODS b.`: b has no doc of its own)
function abapDoc(lines, identifier) {
  const row = identifier.getStart().getRow();
  const before = (lines[row - 1] ?? "").slice(0, identifier.getStart().getCol() - 1);
  const own = [];
  if (!/[.,]/.test(before.replace(/'[^']*'|`[^`]*`/g, ""))) {
    for (let r = row - 2; r >= 0; r--) {
      const match = /^\s*"!\s?(.*)$/.exec(lines[r] ?? "");
      if (match === null) break;
      own.unshift(match[1].trim());
    }
  }
  const text = [];
  const parameters = {};
  let current;
  for (const line of own) {
    const parameter = /^@parameter\s+(\S+)\s*\|\s*(.*)$/i.exec(line);
    if (parameter !== null) { current = parameter[1].toUpperCase(); parameters[current] = parameter[2]; continue; }
    if (line.startsWith("@")) { current = "@"; continue; }
    if (current === undefined) text.push(line);
    else if (current !== "@") parameters[current] = (parameters[current] + " " + line).trim();
  }
  return {text: text.filter((t) => t !== "").join(" "), parameters};
}

const docOf = (doc) => doc === undefined || doc === "" ? [] : [["abapdoc", "text/html", doc]];

// --- scopes ---------------------------------------------------------------------

function topOf(scope) {
  let top = scope;
  while (top.getParent() !== undefined) top = top.getParent();
  return top;
}

function* allScopes(node) {
  yield node;
  for (const child of node.getChildren()) yield* allScopes(child);
}

function classDefinitions(scope, registry) {
  const found = [];
  for (const node of allScopes(topOf(scope))) found.push(...node.listClassDefinitions(), ...node.listInterfaceDefinitions());
  for (const object of registry.getObjects()) {
    if (object.getType() !== "CLAS" && object.getType() !== "INTF") continue;
    const definition = object.getDefinition?.();
    if (definition !== undefined && !found.includes(definition)) found.push(definition);
  }
  return found;
}

const sameStart = (a, b) => a.getFilename() === b.getFilename() && a.getStart().equals(b.getStart());

// the attribute an identifier declares, if it declares one
function attributeDeclaredAt(identifier, scope, registry) {
  for (const definition of classDefinitions(scope, registry)) {
    const attributes = definition.getAttributes();
    for (const attribute of [...attributes.getInstance(), ...attributes.getStatic(), ...attributes.getConstants()]) {
      if (sameStart(attribute, identifier)) return attribute;
    }
  }
  return undefined;
}

// the method a parameter identifier belongs to
function methodOfParameter(identifier, scope, registry) {
  for (const definition of classDefinitions(scope, registry)) {
    for (const method of [...(definition.getMethodDefinitions()?.getAll() ?? [])]) {
      if (method.getParameters().getAll().some((p) => sameStart(p, identifier))) return method;
    }
  }
  return undefined;
}

function isGlobalFile(identifier) {
  return /\.(clas|intf)\.abap$/i.test(identifier.getFilename());
}

// --- per kind -------------------------------------------------------------------

function parameterKind(identifier) {
  return PARAM_KINDS.find((k) => identifier.getMeta().includes(k));
}

function parameterFacts(parameter, method) {
  const kind = parameterKind(parameter);
  const name = parameter.getName().toUpperCase();
  const optional = kind === "returning" || kind === "exporting" || method.getParameters().getOptional().includes(name);
  const byValue = kind === "returning" || parameter.getMeta().includes("pass_by_value");
  const preferred = String(method.getParameters().preferred ?? "").toUpperCase() === name;
  return {kind, name, optional, byValue, preferred};
}

// a parameter as the method lists it
function parameterChild(parameter, method, docs) {
  const facts = parameterFacts(parameter, method);
  return {name: facts.name, entries: [["paramType", facts.kind], ["optional", String(facts.optional)],
    ["byValue", String(facts.byValue)], ["preferred", String(facts.preferred)], ["abapType", typeText(parameter.getType())]],
  docs: docOf(docs[facts.name])};
}

// a parameter on its own: inside the method, or named at a call
function parameterAlone(parameter, method) {
  const facts = parameterFacts(parameter, method);
  return {name: facts.name, entries: [["visibility", "local"], ["abapType", typeText(parameter.getType())],
    ["paramType", facts.kind], ["byValue", String(facts.byValue)], ["optional", String(facts.optional)]]};
}

const visibilityText = (v) => ({[abaplint.Visibility.Public]: "public", [abaplint.Visibility.Protected]: "protected",
  [abaplint.Visibility.Private]: "private"}[v] ?? "public");

function methodInfo(method, lines, withParameters) {
  const doc = abapDoc(lines, method);
  const info = {type: isGlobalFile(method) ? "CLAS/OM" : "PROG/PLM", name: method.getName().toUpperCase(),
    entries: [["level", method.isStatic() ? "static" : "instance"], ["visibility", visibilityText(method.getVisibility())]],
    docs: docOf(doc.text)};
  if (withParameters) {
    const p = method.getParameters();
    const ordered = [...p.getImporting(), ...p.getExporting(), ...p.getChanging(), ...(p.getReturning() ? [p.getReturning()] : [])];
    info.children = ordered.map((x) => parameterChild(x, method, doc.parameters));
  }
  return info;
}

function attributeInfo(attribute, lines) {
  const constant = attribute instanceof Types.ClassConstant;
  const entries = [["visibility", visibilityText(attribute.getVisibility())],
    ["level", constant || attribute.getMeta().includes("static") ? "static" : "instance"]];
  if (constant) entries.push(["constant", "true"]);
  entries.push(["abapType", typeText(attribute.getType())]);
  if (constant && typeof attribute.getValue() === "string") entries.push(["paramDefaultValue", attribute.getValue()]);
  return {type: isGlobalFile(attribute) ? "CLAS/OA" : "PROG/PLA", name: attribute.getName().toUpperCase(), entries,
    docs: docOf(abapDoc(lines, attribute).text)};
}

function classInfo(definition, lines, scope) {
  const isInterface = definition instanceof Types.InterfaceDefinition;
  const global = definition.isGlobal?.() === true;
  const type = isInterface ? (global ? "INTF/OI" : "PROG/PN") : (global ? "CLAS/OC" : "PROG/PL");
  const entries = [["visibility", global ? "public" : "local"]];
  if (!isInterface) entries.push(["instantiation", visibilityText(definition.getCreateVisibility())]);
  // what is visible where the cursor is: everything inside the class itself
  const inside = enclosingClass(scope) === definition.getName().toUpperCase();
  const visible = (v) => inside || isInterface || v === abaplint.Visibility.Public;
  const byName = (a, b) => a.getName().toUpperCase().localeCompare(b.getName().toUpperCase());
  const methods = [...(definition.getMethodDefinitions()?.getAll() ?? [])].filter((m) => visible(m.getVisibility())).sort(byName);
  const attributes = definition.getAttributes();
  const members = [...attributes.getInstance(), ...attributes.getStatic(), ...attributes.getConstants()]
    .filter((a) => visible(a.getVisibility())).sort(byName);
  return {type, name: definition.getName().toUpperCase(), entries, docs: docOf(abapDoc(lines, definition).text),
    children: [...methods.map((m) => methodInfo(m, lines, false)), ...members.map((a) => attributeInfo(a, lines))]};
}

function enclosingClass(scope) {
  for (let n = scope; n !== undefined; n = n.getParent()) {
    const id = n.getIdentifier();
    if (id.stype === "class_implementation" || id.stype === "class_definition") return id.sname.toUpperCase();
  }
  return undefined;
}

function formInfo(form) {
  const parameter = (kind) => (p) => ({type: "PROG/PUP", name: p.getName().toUpperCase(), entries: [["paramType", kind],
    ["optional", "false"], ["byValue", String(p.getMeta().includes("pass_by_value"))], ["preferred", "false"],
    ["abapType", typeText(p.getType()) || (kind === "tables" ? "TYPE STANDARD TABLE" : "")]]});
  return {type: "PROG/PU", name: form.getName().toUpperCase(), entries: [], children: [
    ...form.getTablesParameters().map(parameter("tables")), ...form.getUsingParameters().map(parameter("using")),
    ...form.getChangingParameters().map(parameter("changing"))]};
}

function typeInfo(identifier) {
  const type = identifier.getType();
  const name = identifier.getName().toUpperCase();
  const info = {type: isGlobalFile(identifier) ? "CLAS/OT" : "PROG/PY", name,
    entries: [["visibility", "local"], ["kind", "value"], ["abapType", typeText(type, name)]]};
  if (type instanceof BasicTypes.StructureType) {
    info.children = type.getComponents().map((c) => ({name: c.name.toUpperCase(), entries: [["abapType", typeText(c.type)]]}));
  }
  return info;
}

function dataInfo(identifier) {
  const constant = identifier.getMeta().includes("read_only") && identifier.getMeta().includes("static")
    && !identifier.getMeta().includes("inline");
  const entries = [["visibility", "local"]];
  if (constant) entries.push(["constant", "true"]);
  entries.push(["abapType", typeText(identifier.getType())]);
  if (constant && typeof identifier.getValue() === "string") entries.push(["paramDefaultValue", identifier.getValue()]);
  return {type: "PROG/PD", name: identifier.getName().toUpperCase(), entries};
}

function isTypeIdentifier(identifier, scope) {
  for (let n = scope; n !== undefined; n = n.getParent()) {
    const found = n.findType(identifier.getName());
    if (found !== undefined && sameStart(found, identifier)) return true;
  }
  return false;
}

// --- what is under the cursor that the lookup does not resolve -----------------

// ls_s-carrid, lo->ms-x: a component of what the chain before it names
function componentAt(cursor, scope, lines) {
  const token = cursor.token;
  const text = (lines[token.getRow() - 1] ?? "").slice(0, token.getCol() - 1 + token.getStr().length);
  const match = /((?:[A-Za-z0-9_/<>~]+(?:->|=>|-))+)([A-Za-z0-9_/]+)$/.exec(text);
  if (match === null || !match[1].endsWith("-")) return undefined;
  const parts = match[1].split(/(->|=>|-)/).filter((p) => p !== "");
  let type = scope.findVariable(parts[0])?.getType();
  for (let i = 2; i < parts.length && type !== undefined; i += 2) {
    if (parts[i - 1] === "-") type = componentType(type, parts[i]);
    else if (type instanceof BasicTypes.ObjectReferenceType && type.getIdentifier() instanceof Types.ClassDefinition) {
      const attributes = type.getIdentifier().getAttributes();
      type = [...attributes.getInstance(), ...attributes.getStatic()].find((a) => a.getName().toUpperCase() === parts[i].toUpperCase())?.getType();
    } else type = undefined;
  }
  const component = componentType(type, match[2]);
  if (component === undefined) return undefined;
  return {name: match[2].toUpperCase(), entries: [["visibility", "local"], ["structureComponent", "true"], ["abapType", typeText(component)]]};
}

function componentType(type, name) {
  if (type instanceof BasicTypes.TableType && type.isWithHeader()) type = type.getRowType();
  if (!(type instanceof BasicTypes.StructureType)) return undefined;
  return type.getComponents().find((c) => c.name.toUpperCase() === name.toUpperCase())?.type;
}

// iv in run( iv = 1 ): the method called before it in the same statement
function callParameterAt(cursor, scope) {
  const token = cursor.token;
  const start = cursor.snode.getStart();
  const methods = [];
  for (let n = scope; n !== undefined; n = n.getParent()) {
    for (const reference of n.getData().references) {
      const at = reference.position;
      if (at.getFilename() !== cursor.identifier.getFilename() || !(reference.resolved instanceof Types.MethodDefinition)) continue;
      if (at.getStart().isBefore(start) || !at.getStart().isBefore(token.getStart())) continue;
      methods.push(reference);
    }
  }
  methods.sort((a, b) => (a.position.getStart().isBefore(b.position.getStart()) ? -1 : 1));
  for (const reference of methods.reverse()) {
    const method = reference.resolved;
    const parameter = method.getParameters().getAll().find((p) => p.getName().toUpperCase() === token.getStr().toUpperCase());
    if (parameter !== undefined) return parameterAlone(parameter, method);
  }
  return undefined;
}

// string in TYPE string
function builtinTypeAt(cursor) {
  const name = cursor.token.getStr().toUpperCase();
  if (!BUILTIN_TYPES.has(name)) return undefined;
  const tokens = cursor.snode.getTokens();
  const index = tokens.findIndex((t) => t.getStart().equals(cursor.token.getStart()));
  const before = tokens.slice(Math.max(0, index - 3), index).map((t) => t.getStr().toUpperCase()).join(" ");
  if (!/(^|\s)(TYPE|OF|TO)$/.test(before)) return undefined;
  return {name, entries: [["visibility", "local"], ["kind", "value"], ["abapType", "TYPE " + name]],
    docs: [["shorttext", "text/plain", `Predefined type ${name}`]]};
}

function isKeyword(cursor) {
  // a statement abaplint does not know (`WRIT a.`, `foo bar.`) has no keywords
  if (cursor.snode.get() instanceof abaplint.Unknown) return false;
  if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(cursor.token.getStr())) return false;
  const search = (node) => {
    for (const child of node.getChildren()) {
      if (child instanceof Nodes.TokenNode) {
        if (child.getFirstToken().getStart().equals(cursor.token.getStart())) return !(child instanceof Nodes.TokenNodeRegex);
      } else {
        const found = search(child);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  };
  return search(cursor.snode) === true;
}

// --- the entry ------------------------------------------------------------------

// withFile(text, fn): fn(registry, object) with the object's file holding text
export async function elementInfo({source, line, column, filename, withFile}) {
  const original = String(source).replace(/\r\n?/g, "\n");
  const repaired = repair(original, filename, line, column);
  if (repaired === undefined) return "";
  const {text} = repaired;
  column = repaired.column;
  const lines = original.split("\n");
  const info = withFile(text, (registry, object) => {
    if (object === undefined) return undefined;
    const cursor = LSPUtils.findCursor(registry, {textDocument: {uri: filename}, position: {line: line - 1, character: column}});
    if (cursor === undefined) return undefined;
    const found = LSPLookup.lookup(cursor, registry, object);
    const id = found?.definitionId;
    const scope = found?.scope ?? new abaplint.SyntaxLogic(registry, object).run().spaghetti
      .lookupPosition(cursor.identifier.getStart(), cursor.identifier.getFilename());
    if (id instanceof Types.MethodDefinition) return methodInfo(id, linesOf(registry, id, lines, filename), true);
    if (id instanceof Types.ClassDefinition || id instanceof Types.InterfaceDefinition) {
      return classInfo(id, linesOf(registry, id, lines, filename), scope);
    }
    if (id instanceof Types.FormDefinition) return formInfo(id);
    if (id instanceof Types.ClassAttribute || id instanceof Types.ClassConstant) return attributeInfo(id, linesOf(registry, id, lines, filename));
    if (id instanceof abaplint.TypedIdentifier) {
      // an attribute at its declaration is the attribute, as at its use
      const attribute = attributeDeclaredAt(id, scope, registry);
      if (attribute !== undefined) return attributeInfo(attribute, linesOf(registry, attribute, lines, filename));
      if (parameterKind(id) !== undefined) {
        const method = methodOfParameter(id, scope, registry);
        if (method !== undefined) return parameterAlone(id, method);
      }
      if (isTypeIdentifier(id, scope)) return typeInfo(id);
      return dataInfo(id);
    }
    if (id !== undefined) return "";
    if (scope !== undefined) {
      const other = componentAt(cursor, scope, lines) ?? callParameterAt(cursor, scope);
      if (other !== undefined) return other;
    }
    const builtin = builtinTypeAt(cursor);
    if (builtin !== undefined) return builtin;
    return isKeyword(cursor) ? KEYWORD : "";
  });
  if (info === undefined || info === "") return "";
  if (typeof info === "string") return info;
  return HEAD + render(info, true);
}

// --- a source that does not parse ---------------------------------------------

// abaplint answers nothing for a file without structure, and one unfinished
// statement anywhere takes the structure with it. So, keeping every
// position: a statement abaplint does not know is blanked (one that runs
// over several lines keeps its last line, which is usually the ENDMETHOD.
// it swallowed), again until none is left; a block opened and not closed
// gets its closing statement right after it, and a closing statement
// without its opening one is blanked. The cursor's own unknown statement
// keeps the name under the cursor as `WRITE name.` (WRITE in the blanked
// span before the name, or inserted before it with the cursor moved). Undefined: the cursor is on nothing that would survive.
export function repair(text, filename, line, column) {
  const first = statementsOf(text, filename);
  if (first?.structure !== undefined && !first.statements.some((st) => st.get() instanceof abaplint.Unknown)) return {text, column};
  let lines = text.split("\n");
  let own;
  for (let round = 0; round < 8; round++) {
    const parsed = statementsOf(lines.join("\n"), filename);
    // unknown, or one that took a closing statement in as a name
    // (`mv = mv +` then `ENDMETHOD.` is mv = mv + ENDMETHOD to the parser)
    const swallowed = (st) => st.getEnd().getRow() > st.getStart().getRow()
      && CLOSERS.has((/^(END[A-Z-]*)\s*\.$/i.exec(lines[st.getEnd().getRow() - 1].trim())?.[1] ?? "").toUpperCase().replace(/-/g, ""));
    const unknown = (parsed?.statements ?? []).filter((st) => st.get() instanceof abaplint.Unknown || swallowed(st));
    if (unknown.length === 0) break;
    for (const st of unknown) {
      const start = st.getStart();
      const end = st.getEnd();
      const at = new abaplint.Position(line, column + 1);
      const mine = !at.isBefore(start) && !end.isBefore(at);
      if (mine && own === undefined) {
        own = cursorChain(lines[line - 1], column);
        if (own !== null) own.start = start;
      }
      const lastRow = end.getRow() > start.getRow() && !(mine && end.getRow() === line) ? end.getRow() - 1 : end.getRow();
      for (let row = start.getRow(); row <= lastRow; row++) {
        const from = row === start.getRow() ? start.getCol() - 1 : 0;
        const to = row === end.getRow() ? end.getCol() - 1 : lines[row - 1].length;
        lines[row - 1] = lines[row - 1].slice(0, from) + " ".repeat(Math.max(0, to - from)) + lines[row - 1].slice(to);
      }
    }
  }
  if (own !== undefined) {
    if (own === null) return undefined;
    const row = lines[line - 1];
    lines[line - 1] = row.slice(0, own.from) + own.chain + "." + row.slice(own.from + own.chain.length + 1);
    // WRITE inside the statement's own blanked span when there is room
    // before the name (no column moves); else WRITE goes in right before
    // the name and the cursor moves along. Never on another line, so a
    // comment or an earlier statement on any line does not matter
    const spanStart = own.start.getRow() === line ? own.start.getCol() - 1 : 0;
    const current = lines[line - 1];
    if (own.from - spanStart >= 6) lines[line - 1] = current.slice(0, own.from - 6) + "WRITE " + current.slice(own.from);
    else { lines[line - 1] = current.slice(0, own.from) + "WRITE " + current.slice(own.from); column += 6; }
  }
  const closed = closeBlocks(lines, filename, line, column);
  return {text: closed.lines.join("\n"), column: closed.column};
}

// the name under the cursor with what it hangs off (ls_s-carrid, lo->mv)
function cursorChain(row, column) {
  const word = /[A-Za-z0-9_/<>~]|->|=>|-/;
  let from = column;
  let to = column;
  if (!/[A-Za-z0-9_]/.test(row[column] ?? "")) return null;
  while (from > 0 && word.test(row[from - 1])) from--;
  while (to < row.length && /[A-Za-z0-9_]/.test(row[to])) to++;
  const chain = row.slice(from, to).replace(/^[-=>]+/, "");
  return {from: to - chain.length, chain};
}

const OPENS = {Loop: "ENDLOOP", If: "ENDIF", Do: "ENDDO", While: "ENDWHILE", Case: "ENDCASE", CaseType: "ENDCASE",
  Try: "ENDTRY", MethodImplementation: "ENDMETHOD", Form: "ENDFORM", ClassImplementation: "ENDCLASS",
  ClassDefinition: "ENDCLASS", Interface: "ENDINTERFACE", FunctionModule: "ENDFUNCTION", Module: "ENDMODULE",
  At: "ENDAT", AtFirst: "ENDAT", AtLast: "ENDAT", SelectLoop: "ENDSELECT", With: "ENDWITH", Provide: "ENDPROVIDE",
  CatchSystemExceptions: "ENDCATCH", Define: "END-OF-DEFINITION"};
const TOP = new Set(["ClassDefinition", "ClassImplementation", "Interface", "Form", "FunctionModule", "Module", "Define"]);
const closerOf = (kind) => kind.toUpperCase();
const CLOSERS = new Map(Object.values(OPENS).map((text) => [text.replace(/-/g, ""), text]));

// a stack walk: a closer whose opener is not on top closes the blocks
// above it just before it, at the end of the statement that precedes it
// (after its period); blocks still open at the end are closed on a line of
// their own after the last. A closer with no opener at all is blanked.
function closeBlocks(lines, filename, line, column) {
  const parsed = statementsOf(lines.join("\n"), filename);
  if (parsed === undefined || parsed.structure !== undefined) return {lines, column};
  const open = [];
  const inserts = [];
  const blanks = [];
  let previous;
  for (const st of parsed.statements) {
    const kind = st.get().constructor.name;
    if (kind === "Comment" || kind === "Empty") continue;
    const closes = CLOSERS.get(closerOf(kind));
    // a block that does not nest closes what is still open where it starts:
    // a class, an interface, a form ... everything; a method everything
    // inside the class implementation it belongs to
    const keep = TOP.has(kind) ? 0 : kind === "MethodImplementation" ? open.lastIndexOf("ENDCLASS") + 1 : open.length;
    if (keep < open.length) {
      inserts.push({at: previous?.getEnd() ?? st.getStart(), text: open.splice(keep).reverse().map((c) => ` ${c}.`).join("")});
    }
    if (OPENS[kind] !== undefined) open.push(OPENS[kind]);
    else if (closes !== undefined) {
      const index = open.lastIndexOf(closes);
      if (index < 0) blanks.push(st);
      else {
        const above = open.splice(index).slice(1).reverse();
        if (above.length > 0) inserts.push({at: previous?.getEnd() ?? st.getStart(), text: above.map((c) => ` ${c}.`).join("")});
      }
    }
    previous = st;
  }
  const out = lines.slice();
  for (const st of blanks) {
    const start = st.getStart();
    const end = st.getEnd();
    if (start.getRow() !== end.getRow()) continue;
    const row = out[start.getRow() - 1];
    out[start.getRow() - 1] = row.slice(0, start.getCol() - 1) + " ".repeat(end.getCol() - start.getCol()) + row.slice(end.getCol() - 1);
  }
  // bottom up, so the positions still to come stay where they were
  inserts.sort((a, b) => (a.at.isBefore(b.at) ? 1 : -1));
  for (const {at, text} of inserts) {
    const row = out[at.getRow() - 1];
    out[at.getRow() - 1] = row.slice(0, at.getCol() - 1) + text + row.slice(at.getCol() - 1);
    if (at.getRow() === line && column >= at.getCol() - 1) column += text.length;
  }
  if (open.length > 0) out.push(open.reverse().map((c) => `${c}.`).join(" "));
  return {lines: out, column};
}

function statementsOf(text, filename) {
  const registry = new abaplint.Registry();
  registry.addFile(new abaplint.MemoryFile(filename, text));
  registry.parse();
  const file = registry.getFirstObject()?.getABAPFiles?.()?.[0];
  return file === undefined ? undefined : {statements: file.getStatements(), structure: file.getStructure()};
}

// the lines of the file a definition is in (its ABAP Doc is there)
function linesOf(registry, identifier, lines, filename) {
  if (identifier.getFilename() === filename) return lines;
  const file = registry.getFileByName(identifier.getFilename());
  return file === undefined ? [] : file.getRaw().replace(/\r\n?/g, "\n").split("\n");
}
