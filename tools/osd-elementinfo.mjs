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
  // a named type; a component's own name (ty_s-carrid) is not one, its
  // type is spelled out as A4H does
  const qualified = type.getQualifiedName?.();
  if (qualified && !qualified.includes("-") && qualified.toUpperCase() !== String(own ?? "").toUpperCase()) return qualified.toUpperCase();
  const length = (code) => `${code} LENGTH ${type.getLength()}`;
  if (type instanceof BasicTypes.CharacterType) return length("C");
  if (type instanceof BasicTypes.NumericType) return length("N");
  if (type instanceof BasicTypes.HexType) return length("X");
  if (type instanceof BasicTypes.PackedType) return `P LENGTH ${type.getLength()} DECIMALS ${type.getDecimals()}`;
  const plain = [[BasicTypes.Integer8Type, "INT8"], [BasicTypes.IntegerType, "I"], [BasicTypes.StringType, "STRING"],
    [BasicTypes.XStringType, "XSTRING"], [BasicTypes.DateType, "D"], [BasicTypes.TimeType, "T"], [BasicTypes.FloatType, "F"],
    [BasicTypes.DecFloat16Type, "DECFLOAT16"], [BasicTypes.DecFloat34Type, "DECFLOAT34"], [BasicTypes.UTCLongType, "UTCLONG"]];
  for (const [Kind, code] of plain) if (type instanceof Kind) return code;
  if (type instanceof BasicTypes.VoidType) return String(type.getVoided?.() ?? "").toUpperCase();
  if (type instanceof BasicTypes.TableType) {
    const row = typeBody(type.getRowType());
    return row === "" ? "" : "STANDARD TABLE OF " + row;
  }
  return "";
}

// --- ABAP Doc -------------------------------------------------------------------

// the "! lines right above a row: the text, and the @parameter texts
function abapDoc(lines, row) {
  const own = [];
  for (let r = row - 2; r >= 0; r--) {
    const match = /^\s*"!\s?(.*)$/.exec(lines[r] ?? "");
    if (match === null) break;
    own.unshift(match[1].trim());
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
  const doc = abapDoc(lines, method.getStart().getRow());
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
    docs: docOf(abapDoc(lines, attribute.getStart().getRow()).text)};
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
  return {type, name: definition.getName().toUpperCase(), entries, docs: docOf(abapDoc(lines, definition.getStart().getRow()).text),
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
    ["abapType", typeText(p.getType())]]});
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
  const text = String(source).replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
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

// the lines of the file a definition is in (its ABAP Doc is there)
function linesOf(registry, identifier, lines, filename) {
  if (identifier.getFilename() === filename) return lines;
  const file = registry.getFileByName(identifier.getFilename());
  return file === undefined ? [] : file.getRaw().replace(/\r\n?/g, "\n").split("\n");
}
