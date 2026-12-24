// ADT code completion (abapsource/codecompletion/proposal and /insertion)
// over abaplint's scopes. abaplint has no completion of its own; it has the
// spaghetti scope of every object, which knows what is declared where, and
// the types behind each name. This asks it what is visible at the cursor.
//
// The A4H contract, measured 2026-12-18 (a $TMP program, about 30 calls):
// - a proposal answers asx:abap with one SCC_COMPLETION per name, nineteen
//   fields in a fixed order; the list is cut at about fifty with an `@end`
//   row (KIND 0, GRADE 2) when signalCompleteness asks;
// - no prefix and no selector is an empty list, and so is a cursor in a
//   comment or a literal;
// - `x-` lists components, `x->` attributes then methods, `x=>` the static
//   ones; a word alone lists the variables first, then statement keywords
//   when it is the first word of a statement; after TYPE, types;
// - an insertion is text/plain: a variable in lower case, a keyword as it
//   is, a method call as a pattern (`run( iv =  ).`, mandatory parameters
//   filled in, the optional ones as comment lines).
//
// The answer is approximate by design: the kinds A4H's DDIC holds that this
// tree does not have are not offered, and keywords are those abaplint knows
// as statement starts (one word, plus the common two-word ones).
import * as abaplint from "@abaplint/core";

const FIELDS = ["KIND", "IDENTIFIER", "ICON", "SUBICON", "BOLD", "COLOR", "QUICKINFO_EVENT", "INSERT_EVENT", "IS_META",
  "PREFIXLENGTH", "ROLE", "LOCATION", "GRADE", "VISIBILITY", "IS_INHERITED", "PROP1", "PROP2", "PROP3", "SYNTCNTXT"];
export const LIMIT = 50;

// A4H's numbers for each kind of proposal (KIND, ICON, ROLE ...)
const VARIABLE = {KIND: 1, ICON: 6, ROLE: 10};
const REFERENCE = {KIND: 1, ICON: 6, ROLE: 15};
const COMPONENT = {KIND: 1, ICON: 6, ROLE: 24};
const KEYWORD = {KIND: 52, ICON: 12, ROLE: 0};
const TYPE = {KIND: 2, ICON: 10, ROLE: 52, LOCATION: 3};
const BUILTIN_TYPE = {KIND: 2, ICON: 10, ROLE: 50, LOCATION: 2};
const member = (kind, isStatic, visibility) => kind === "method"
  ? {KIND: 3, ICON: 11, SUBICON: 2, ROLE: isStatic ? 81 : 80, LOCATION: 4, VISIBILITY: visibility, PROP1: isStatic ? 1 : 2, SYNTCNTXT: 2}
  : {KIND: 1, ICON: 6, SUBICON: 2, ROLE: 10, LOCATION: 4, VISIBILITY: visibility, PROP1: isStatic ? 1 : 2};

const BUILTIN_TYPES = ["ABAP_BOOL", "C", "CHAR", "CURSOR", "D", "DECFLOAT16", "DECFLOAT34", "F", "I", "INT8", "N", "P",
  "STRING", "T", "UTCLONG", "X", "XSTRING"];
const TYPE_KINDS = ["TABL", "DTEL", "TTYP", "VIEW", "DDLS", "CLAS", "INTF"];

// statement starts abaplint knows only by their first token, spelled out
const SPELLED = {
  START: ["START-OF-SELECTION"], END: ["END-OF-SELECTION", "END-OF-PAGE"], LOAD: ["LOAD-OF-PROGRAM", "LOAD REPORT"],
  TOP: ["TOP-OF-PAGE"], BREAK: ["BREAK-POINT"], LOG: ["LOG-POINT ID"], LOCAL: [], SELECTION: ["SELECTION-SCREEN"],
  FIELD: ["FIELD-SYMBOLS"], CLASS: ["CLASS", "CLASS-DATA", "CLASS-METHODS", "CLASS-EVENTS"],
  MOVE: ["MOVE", "MOVE-CORRESPONDING"], CALL: ["CALL FUNCTION", "CALL METHOD", "CALL SCREEN", "CALL TRANSACTION",
    "CALL TRANSFORMATION"], LOOP: ["LOOP", "LOOP AT", "LOOP AT GROUP", "LOOP AT SCREEN"], READ: ["READ TABLE", "READ REPORT"], AT: ["AT", "AT LINE-SELECTION",
    "AT SELECTION-SCREEN", "AT USER-COMMAND"], DELETE: ["DELETE", "DELETE FROM"], INSERT: ["INSERT", "INSERT INTO"],
  CREATE: ["CREATE DATA", "CREATE OBJECT"], RAISE: ["RAISE", "RAISE EXCEPTION", "RAISE EVENT"],
};
let keywords;
async function statementKeywords() {
  if (keywords !== undefined) return keywords;
  const statements = await import("@abaplint/core/build/src/abap/2_statements/statements/index.js");
  const all = new Set();
  for (const Statement of Object.values(statements)) {
    let first = [];
    try { first = new Statement().getMatcher().first(); } catch { continue; }
    for (const word of first) if (/^[A-Z][A-Z-]*$/.test(word ?? "")) for (const k of SPELLED[word] ?? [word]) all.add(k);
  }
  keywords = [...all].sort();
  return keywords;
}

// --- where the cursor is ---------------------------------------------------

// the text before the cursor on its line, and what kind of place it is
export function context(source, line, column) {
  const lines = source.split("\n");
  const text = (lines[line - 1] ?? "").slice(0, column);
  if (/^\*/.test(text) || inLiteralOrComment(text)) return undefined;
  const match = /((?:[A-Za-z0-9_/<>~]+(?:->|=>|-))*)([A-Za-z0-9_/<>~]*)$/.exec(text);
  const chain = match[1];
  const prefix = match[2];
  const path = [];
  let selector = "";
  if (chain !== "") {
    const parts = chain.split(/(->|=>|-)/).filter((p) => p !== "");
    selector = parts.pop();
    for (let i = 0; i < parts.length; i += 2) path.push({name: parts[i], selector: parts[i - 1] ?? ""});
  }
  const before = text.slice(0, text.length - chain.length - prefix.length);
  return {lines, line, column, text, prefix, path, selector, before, start: text.length - chain.length - prefix.length};
}

// a cursor inside '...', `...` or the text of a |template| is in a
// literal; inside a template's { } it is in code again
function inLiteralOrComment(text) {
  let quote;
  let escaped = false;
  const templates = [];
  for (const ch of text) {
    if (quote !== undefined) {
      if (escaped) { escaped = false; continue; }
      if (quote === "|" && ch === "\\") { escaped = true; continue; }
      if (quote === "|" && ch === "{") { templates.push("|"); quote = undefined; continue; }
      if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === "}" && templates.length > 0) { quote = templates.pop(); continue; }
    if (ch === "\"") return true;
    if (ch === "'" || ch === "`" || ch === "|") quote = ch;
  }
  return quote !== undefined;
}

// a keyword fits where a statement starts: nothing but blanks and comments
// since the last period outside a literal (a colon or a comma continues a
// chain, which is the same statement)
function statementStart(ctx) {
  const text = ctx.lines.slice(0, ctx.line - 1).concat([ctx.text.slice(0, ctx.start)]).join("\n");
  let last = "";
  let quote;
  const templates = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    // a literal or a comment ends at its line's end at the latest; a
    // template's backslash escapes the next character, its { } is code
    if (quote !== undefined) {
      if (quote === "|" && ch === "\\") { i++; continue; }
      if (quote === "|" && ch === "{") { templates.push("|"); quote = undefined; continue; }
      if (ch === quote || ch === "\n") { quote = undefined; if (ch === "|") last = "|"; }
      continue;
    }
    if (ch === "}" && templates.length > 0) { quote = templates.pop(); continue; }
    if (ch === "*" && (i === 0 || text[i - 1] === "\n")) { quote = "\n"; continue; }
    if (ch === "\"") { quote = "\""; continue; }
    if (ch === "'" || ch === "`" || ch === "|") { quote = ch; continue; }
    if (!/\s/.test(ch)) last = ch;
  }
  return last === "" || last === ".";
}

// --- the source abaplint is asked about -------------------------------------

// The statement being typed is not ABAP yet, and an unfinished statement
// takes the next one with it (`lo->r` + newline + `ENDMETHOD.` is one
// statement to the parser). So it is blanked, keeping every position, and
// if what remains has no structure (an IF without its ENDIF, typed from the
// top), the text after it is dropped and the open blocks are closed.
function probes(source, ctx, filename) {
  const file = new abaplint.MemoryFile(filename, source);
  const parsed = parseFile(file);
  if (parsed === undefined) return undefined;
  const statements = parsed.getStatements();
  const at = new abaplint.Position(ctx.line, ctx.column + 1);
  let current;
  for (const statement of statements) {
    if (statement.getStart().isAfter(at)) break;
    current = statement;
  }
  const lines = ctx.lines.slice();
  if (current === undefined || current.getEnd().isBefore(new abaplint.Position(ctx.line, ctx.start + 1))) {
    return {blanked: lines, statement: undefined, statements};
  }
  const start = current.getStart();
  const unknown = current.get() instanceof abaplint.Unknown;
  const end = unknown ? new abaplint.Position(ctx.line, lines[ctx.line - 1].length + 1) : current.getEnd();
  for (let row = start.getRow(); row <= end.getRow(); row++) {
    const from = row === start.getRow() ? start.getCol() - 1 : 0;
    const to = row === end.getRow() ? end.getCol() - 1 : lines[row - 1].length;
    lines[row - 1] = lines[row - 1].slice(0, from) + " ".repeat(Math.max(0, to - from)) + lines[row - 1].slice(to);
  }
  return {blanked: lines, statement: current, statements, start};
}

// abaplint's statement names for a block's first and last statement
const OPENS = {Loop: "ENDLOOP.", LoopAtScreen: "ENDLOOP.", LoopExtract: "ENDLOOP.", If: "ENDIF.", Do: "ENDDO.",
  While: "ENDWHILE.", Case: "ENDCASE.", CaseType: "ENDCASE.", Try: "ENDTRY.", MethodImplementation: "ENDMETHOD.",
  Form: "ENDFORM.", ClassImplementation: "ENDCLASS.", ClassDefinition: "ENDCLASS.", Interface: "ENDINTERFACE.",
  FunctionModule: "ENDFUNCTION.", Module: "ENDMODULE.", At: "ENDAT.", AtFirst: "ENDAT.", AtLast: "ENDAT.",
  SelectLoop: "ENDSELECT.", With: "ENDWITH.", WithLoop: "ENDWITH.", Provide: "ENDPROVIDE.",
  CatchSystemExceptions: "ENDCATCH.", TestSeam: "END-TEST-SEAM.", TestInjection: "END-TEST-INJECTION.",
  OnChange: "ENDON.", Define: "END-OF-DEFINITION.", Enhancement: "ENDENHANCEMENT.",
  EnhancementSection: "END-ENHANCEMENT-SECTION."};
const CLOSES = new Set(["EndLoop", "EndIf", "EndDo", "EndWhile", "EndCase", "EndTry", "EndMethod", "EndForm", "EndClass",
  "EndInterface", "EndFunction", "EndModule", "EndAt", "EndSelect", "EndWith", "EndProvide", "EndCatch", "EndTestSeam",
  "EndTestInjection", "EndOn", "EndOfDefinition", "EndEnhancement", "EndEnhancementSection"]);

function closed(lines, statements, row) {
  const kept = lines.slice(0, row);
  const open = [];
  for (const statement of statements) {
    if (statement.getStart().getRow() > row) break;
    const kind = statement.get().constructor.name;
    if (OPENS[kind] !== undefined) open.push(OPENS[kind]);
    else if (CLOSES.has(kind)) open.pop();
  }
  return kept.concat(open.reverse()).join("\n");
}

function parseFile(file) {
  const registry = new abaplint.Registry();
  registry.addFile(file);
  registry.parse();
  const object = registry.getFirstObject();
  return typeof object?.getABAPFiles === "function" ? object.getABAPFiles()[0] : undefined;
}

// the scope node at the cursor, in a registry where the object's file holds
// the probe; `withFile(text, fn)` swaps it in and back (the store's own
// registry for the tree, or a registry of one file in a test)
function scopeAt(withFile, filename, ctx, source) {
  const probe = probes(source, ctx, filename);
  if (probe === undefined) return undefined;
  const {blanked, statements, start} = probe;
  const at = start ?? new abaplint.Position(ctx.line, ctx.start + 1);
  // which text has a structure is decided on a parse of the file alone, so
  // the shared registry is swapped once per completion, not twice
  const blank = blanked.join("\n");
  const text = parseFile(new abaplint.MemoryFile(filename, blank))?.getStructure() !== undefined
    ? blank : closed(blanked, statements, at.getRow());
  return withFile(text, (registry, object) => {
    const file = object?.getABAPFileByName(filename);
    if (file === undefined || file.getStructure() === undefined) return undefined;
    const result = new abaplint.SyntaxLogic(registry, object).run();
    const node = result.spaghetti.lookupPosition(at, filename);
    return node === undefined ? undefined : {node, registry};
  });
}

// --- what is visible ----------------------------------------------------------

function visibleVariables(node) {
  const seen = new Map();
  for (let n = node; n !== undefined; n = n.getParent()) {
    for (const [name, identifier] of Object.entries(n.getData().vars)) {
      if (/[%-]/.test(name) || seen.has(name)) continue;
      seen.set(name, identifier);
    }
  }
  return seen;
}

function visibleTypes(node) {
  const seen = new Set();
  for (let n = node; n !== undefined; n = n.getParent()) for (const name of Object.keys(n.getData().types)) seen.add(name);
  return seen;
}

function findClassLike(node, registry, name) {
  const upper = name.toUpperCase();
  const local = node.findClassDefinition(upper) ?? node.findInterfaceDefinition(upper);
  if (local !== undefined) return local;
  for (const type of ["CLAS", "INTF"]) {
    const object = registry.getObject(type, upper);
    const definition = object?.getDefinition?.();
    if (definition !== undefined) return definition;
  }
  return undefined;
}

function classOf(node, registry, type) {
  if (type instanceof abaplint.BasicTypes.ObjectReferenceType) {
    const identifier = type.getIdentifier();
    if (identifier instanceof abaplint.Types.ClassDefinition || identifier instanceof abaplint.Types.InterfaceDefinition) return identifier;
    return findClassLike(node, registry, type.getIdentifierName());
  }
  return undefined;
}

// the type a path names: `ls_s`, `ls_s-sub`, `lo->mv_x`, `lcl=>gv`
function resolve(node, registry, path) {
  let type;
  let definition;
  for (const [index, part] of path.entries()) {
    const name = part.name.toUpperCase();
    if (index === 0) {
      const variable = node.findVariable(name);
      if (variable !== undefined) { type = variable.getType(); definition = undefined; continue; }
      definition = findClassLike(node, registry, name);
      if (definition === undefined) return undefined;
      type = undefined;
      continue;
    }
    if (part.selector === "-") {
      const component = componentsOf(type)?.find((c) => c.name.toUpperCase() === name);
      if (component === undefined) return undefined;
      type = component.type; definition = undefined;
      continue;
    }
    const owner = definition ?? classOf(node, registry, type);
    const attribute = owner === undefined ? undefined : attributesOf(owner, registry).find((a) => a.getName().toUpperCase() === name);
    if (attribute === undefined) return undefined;
    type = attribute.getType(); definition = undefined;
  }
  return {type, definition};
}

function componentsOf(type) {
  if (type instanceof abaplint.BasicTypes.TableType && type.isWithHeader()) type = type.getRowType();
  return type instanceof abaplint.BasicTypes.StructureType ? type.getComponents() : undefined;
}

function attributesOf(definition, registry, seen = new Set()) {
  if (definition === undefined || seen.has(definition.getName())) return [];
  seen.add(definition.getName());
  const attributes = definition.getAttributes();
  const own = [...attributes.getInstance(), ...attributes.getStatic(), ...attributes.getConstants()];
  const superName = definition.getSuperClass?.();
  const parent = superName === undefined ? undefined : registry.getObject("CLAS", superName.toUpperCase())?.getDefinition?.();
  return own.concat(attributesOf(parent, registry, seen));
}

function membersOf(definition, registry, node, staticOnly, inherited = false, seen = new Set()) {
  if (definition === undefined || seen.has(definition.getName())) return [];
  seen.add(definition.getName());
  // private inside the class itself; protected also in a subclass
  const here = enclosingClass(node)?.toUpperCase();
  const inside = here === definition.getName().toUpperCase();
  const below = here !== undefined && ancestors(findClassLike(node, registry, here), node, registry).has(definition.getName().toUpperCase());
  const visible = (v) => inside || v === abaplint.Visibility.Public || (below && v === abaplint.Visibility.Protected);
  const visibility = (v) => ({[abaplint.Visibility.Public]: 1, [abaplint.Visibility.Protected]: 2, [abaplint.Visibility.Private]: 3}[v] ?? 1);
  const rows = [];
  const attributes = definition.getAttributes();
  for (const attribute of [...attributes.getStatic(), ...attributes.getConstants(), ...(staticOnly ? [] : attributes.getInstance())]) {
    if (!visible(attribute.getVisibility())) continue;
    rows.push({name: attribute.getName(), group: 0, fields: {...member("attribute", attributes.getInstance().includes(attribute) === false, visibility(attribute.getVisibility())), IS_INHERITED: inherited ? 1 : 0}});
  }
  for (const method of definition.getMethodDefinitions().getAll()) {
    if (staticOnly && !method.isStatic()) continue;
    if (!visible(method.getVisibility()) || method.getName().toUpperCase() === "CONSTRUCTOR") continue;
    rows.push({name: method.getName(), group: 1, method, fields: {...member("method", method.isStatic(), visibility(method.getVisibility())), IS_INHERITED: inherited ? 1 : 0}});
  }
  const superName = definition.getSuperClass?.();
  const parent = superName === undefined ? undefined : findClassLike(node, registry, superName);
  return rows.concat(membersOf(parent, registry, node, staticOnly, true, seen));
}

function ancestors(definition, node, registry) {
  const names = new Set();
  for (let d = definition; d !== undefined; ) {
    const superName = d.getSuperClass?.();
    if (superName === undefined || names.has(superName.toUpperCase())) break;
    names.add(superName.toUpperCase());
    d = findClassLike(node, registry, superName);
  }
  return names;
}

function enclosingClass(node) {
  for (let n = node; n !== undefined; n = n.getParent()) {
    const id = n.getIdentifier();
    if (id.stype === "class_implementation") return id.sname;
  }
  return undefined;
}

// --- proposals ----------------------------------------------------------------

// withFile(text, fn): fn(registry, object) with the object's file holding text
export async function proposals({source, line, column, filename, withFile}) {
  const ctx = context(String(source).replace(/\r\n?/g, "\n"), line, column);
  if (ctx === undefined || (ctx.prefix === "" && ctx.selector === "")) return [];
  // a selector after ] or ) (lt[ 1 ]-, get( )->, NEW x( )->): what it
  // selects from is an expression this does not evaluate; no names rather
  // than the wrong ones
  if (ctx.selector === "" && /(->|=>|-|~)$/.test(ctx.before)) return [];
  const found = scopeAt(withFile, filename, ctx, ctx.lines.join("\n"));
  const prefix = ctx.prefix.toUpperCase();
  const matches = (name) => name.toUpperCase().startsWith(prefix);
  let rows = [];
  if (ctx.selector !== "") {
    if (found === undefined) return [];
    const {node, registry} = found;
    const target = resolve(node, registry, ctx.path);
    if (target === undefined) return [];
    if (ctx.selector === "-") {
      rows = (componentsOf(target.type) ?? []).map((c) => ({name: c.name, group: 0, fields: COMPONENT}));
    } else {
      const definition = target.definition ?? classOf(node, registry, target.type);
      rows = membersOf(definition, registry, node, ctx.selector === "=>");
      if (ctx.path.length === 1 && ctx.path[0].name.toUpperCase() === "ME" && ctx.selector === "->") {
        rows = membersOf(findClassLike(node, registry, enclosingClass(node) ?? ""), registry, node, false);
      }
    }
    rows = rows.filter((r) => matches(r.name));
  } else if (rowContext(ctx.before) !== undefined) {
    // READ TABLE t ... WITH KEY, LOOP AT t ... WHERE, SORT t BY, DELETE t WHERE:
    // the components of t's row
    if (found === undefined) return [];
    const table = rowContext(ctx.before).split(/(->|=>|-)/).filter((x) => x !== "");
    const path = [];
    for (let i = 0; i < table.length; i += 2) path.push({name: table[i], selector: table[i - 1] ?? ""});
    const target = resolve(found.node, found.registry, path);
    const rowType = target?.type instanceof abaplint.BasicTypes.TableType ? target.type.getRowType() : undefined;
    rows = (componentsOf(rowType) ?? []).filter((c) => matches(c.name)).map((c) => ({name: c.name, group: 0, fields: COMPONENT}));
  } else if (/\b(TYPE|LIKE)(\s+(REF\s+TO|STANDARD\s+TABLE\s+OF|TABLE\s+OF|SORTED\s+TABLE\s+OF|HASHED\s+TABLE\s+OF|RANGE\s+OF|LINE\s+OF))?\s+$/i.test(ctx.before)) {
    const node = found?.node;
    if (node !== undefined) for (const name of visibleTypes(node)) if (matches(name)) rows.push({name, group: 0, fields: TYPE});
    // PROP1 is A4H's internal type number; only STRING's (14) was measured
    for (const name of BUILTIN_TYPES) if (matches(name)) rows.push({name, group: -1, fields: {...BUILTIN_TYPE, ...(name === "STRING" ? {PROP1: 14} : {})}});
    const registry = found?.registry;
    const names = new Set(rows.map((r) => r.name.toUpperCase()));
    if (registry !== undefined && prefix !== "") {
      for (const object of registry.getObjects()) {
        if (!TYPE_KINDS.includes(object.getType()) || !matches(object.getName()) || names.has(object.getName())) continue;
        names.add(object.getName());
        rows.push({name: object.getName(), group: 1, fields: TYPE});
      }
    }
  } else {
    if (found !== undefined) {
      for (const [name, identifier] of visibleVariables(found.node)) {
        if (!matches(name)) continue;
        const reference = identifier.getType() instanceof abaplint.BasicTypes.ObjectReferenceType;
        rows.push({name, group: 0, fields: reference ? REFERENCE : VARIABLE});
      }
    }
    if (statementStart(ctx)) {
      for (const keyword of await statementKeywords()) if (matches(keyword)) rows.push({name: keyword, group: 2, fields: KEYWORD});
    }
  }
  rows.sort((a, b) => a.group - b.group || a.name.toUpperCase().localeCompare(b.name.toUpperCase()));
  const answer = rows.map((r) => ({...r, identifier: r.name.toUpperCase(), prefixLength: ctx.prefix.length}));
  if (answer.length > LIMIT) return answer.slice(0, LIMIT).concat([{identifier: "@end", fields: {KIND: 0, GRADE: 2}, prefixLength: 0, end: true}]);
  return answer;
}

export function proposalXml(rows) {
  const row = (r) => "<SCC_COMPLETION>" + FIELDS.map((f) => {
    if (f === "IDENTIFIER") return `<IDENTIFIER>${escape(r.identifier)}</IDENTIFIER>`;
    const base = r.end ? 0 : ({BOLD: 1, QUICKINFO_EVENT: 1, INSERT_EVENT: 1}[f] ?? 0);
    const value = f === "PREFIXLENGTH" ? r.prefixLength : (r.fields[f] ?? base);
    return `<${f}>${value}</${f}>`;
  }).join("") + "</SCC_COMPLETION>";
  return `<?xml version="1.0" encoding="utf-8"?><asx:abap version="1.0" xmlns:asx="http://www.sap.com/abapxml"><asx:values><DATA>${rows.map(row).join("")}</DATA></asx:values></asx:abap>`;
}

// the table whose row components a position takes, or undefined
const NAME = "([A-Za-z0-9_/<>~]+(?:(?:->|=>|-)[A-Za-z0-9_/<>~]+)*)";
const ROW_CONTEXTS = [
  new RegExp(`\\bREAD\\s+TABLE\\s+${NAME}\\b.*\\bWITH\\s+(?:TABLE\\s+)?KEY\\s+(?:.*\\s)?$`, "i"),
  new RegExp(`\\bLOOP\\s+AT\\s+${NAME}\\b.*\\bWHERE\\s+(?:.*\\s)?$`, "i"),
  new RegExp(`\\bDELETE\\s+(?:TABLE\\s+)?${NAME}\\s+WHERE\\s+(?:.*\\s)?$`, "i"),
  new RegExp(`\\bSORT\\s+${NAME}\\s+BY\\s+(?:.*\\s)?$`, "i"),
];
function rowContext(before) {
  for (const pattern of ROW_CONTEXTS) {
    const match = pattern.exec(before);
    if (match !== null) return match[1];
  }
  return undefined;
}

const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// --- insertion ----------------------------------------------------------------

export async function insertion({source, line, column, filename, withFile, patternKey}) {
  const rows = await proposals({source, line, column, filename, withFile});
  const key = String(patternKey ?? "").toUpperCase();
  const row = rows.find((r) => r.identifier === key);
  if (row === undefined) return key.includes(" ") || /^[A-Z-]+$/.test(key) && (await statementKeywords()).includes(key) ? key : key.toLowerCase();
  if (row.fields.KIND === KEYWORD.KIND) return row.identifier;
  if (row.method === undefined) return row.name.toLowerCase();
  return callPattern(row.method);
}

// A4H's method call pattern: the mandatory parameters filled in, the rest
// as comment lines, one section per kind; a call with one mandatory
// importing parameter and nothing else on one line
export function callPattern(method) {
  const name = method.getName().toLowerCase();
  const parameters = method.getParameters();
  const optional = new Set(parameters.getOptional().map((p) => p.toUpperCase()));
  const importing = parameters.getImporting();
  const exporting = parameters.getExporting();
  const changing = parameters.getChanging();
  const returning = parameters.getReturning();
  // classic EXCEPTIONS (not RAISING): the call must name them
  const exceptions = (method.getExceptions?.() ?? []).filter((e) => typeof e === "string");
  if (importing.length + exporting.length + changing.length + exceptions.length === 0 && returning === undefined) return `${name}( ).`;
  const required = importing.filter((p) => !optional.has(p.getName().toUpperCase()));
  if (exporting.length + changing.length + exceptions.length === 0 && returning === undefined && importing.length === 1 && required.length === 1) {
    return `${name}( ${required[0].getName().toLowerCase()} =  ).`;
  }
  const lines = [`${name}(`];
  const section = (keyword, list, mandatory) => {
    if (list.length === 0) return;
    const comment = list.every((p) => !mandatory(p));
    lines.push(`${comment ? "*" : ""}  ${keyword}`);
    for (const p of list) lines.push(`${mandatory(p) ? "" : "*"}    ${p.getName().toLowerCase()} = `);
  };
  section("EXPORTING", importing, (p) => !optional.has(p.getName().toUpperCase()));
  section("IMPORTING", exporting, () => false);
  section("CHANGING", changing, (p) => !optional.has(p.getName().toUpperCase()));
  if (returning !== undefined) section("RECEIVING", [returning], () => false);
  if (exceptions.length > 0) {
    lines.push("  EXCEPTIONS");
    exceptions.forEach((e, i) => lines.push(`    ${e.toLowerCase()} = ${i + 1}`));
    lines.push(`    others = ${exceptions.length + 1}`);
  }
  lines.push(").");
  return lines.join("\r\n");
}

// the store's registry of the whole tree, with the given source standing in
// for the object's file (the include ADT names) while fn runs; a source the
// store does not hold yet is completed on its own
export async function inStore(store, type, name, include = "main") {
  const {withSource} = await import("./osd-store-registry.mjs");
  const {INCLUDES} = await import("./osd-store-types.mjs");
  const entry = store.find(type, name);
  const suffix = type === "CLAS" && include !== "main" ? INCLUDES[include] : undefined;
  const file = entry?.file === undefined ? undefined : suffix === undefined ? entry.file : entry.file.replace(/\.clas\.abap$/, suffix);
  // only an object with an ABAP file of its own is completed in the tree's
  // registry (a function group's file is its XML)
  if (file === undefined || !file.endsWith(".abap") || (type === "CLAS" && include !== "main" && suffix === undefined)) {
    const filename = `${String(name).toLowerCase().replace(/\//g, "#")}.${String(type).toLowerCase()}.abap`;
    return {filename, withFile: singleFile(filename)};
  }
  const {TYPES} = await import("./osd-store-types.mjs");
  // an include is a program to abaplint (as registryIssues knows)
  const object = (registry) => registry.getObject(TYPES[type]?.sameFileAs ?? type, String(entry.name ?? name).toUpperCase());
  // completion, hover and type hierarchy analyse this object only, so the
  // rest of the tree keeps its analysis: refreshing every reader took 1 s
  // for a class and 6 s for a program, on each request
  return {filename: "/" + file, withFile: (text, fn) => withSource(store, file, text,
    (registry) => fn(registry, object(registry)), {readers: false})};
}

// a registry of one file, for a source the store does not hold (and tests)
export function singleFile(filename) {
  return (text, fn) => {
    const registry = new abaplint.Registry();
    registry.addFile(new abaplint.MemoryFile(filename, text));
    registry.parse();
    return fn(registry, registry.getFirstObject());
  };
}
