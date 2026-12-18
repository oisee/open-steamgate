// The ABAP pretty printer the ADT route POST /sap/bc/adt/abapsource/prettyprinter
// answers with (store command PRETTY, tools/osd-store-destination.mjs).
//
// The grammar is abaplint's, not ours: @abaplint/core parses the source into
// statements, tells a keyword from a name (TokenNode vs TokenNodeRegex), and
// its Indent class computes each statement's indentation. What is written here
// is what A4H does and abaplint does not, measured on 2026-12-18 against the
// ADT pretty printer (test/fixtures/adt-prettyprinter-a4h.json):
//   - the case styles of ADT's settings, with keepIdentifier: a name keeps
//     its case (abaplint's FixCase lowers it);
//   - a statement's continuation lines move with its first line;
//   - a DATA:/TYPES:/CONSTANTS:/STATICS:/CLASS-DATA: chain aligns each
//     element at the colon + 2, two more per BEGIN OF;
//   - a line comment (") goes to the indentation of the next statement;
//   - a "#EC pseudo comment after code starts in column 57;
//   - an event (START-OF-SELECTION, ...) gets a blank line above it;
//   - lines end in CRLF, without trailing blanks, and the answer ends in a
//     newline only when the source did.
//   - a line that starts with a tab keeps its place;
//   - the name in REPORT / PROGRAM is lower case.
// Known difference: a macro's body (DEFINE) is left as it is, where A4H
// indents it and fixes its case.
import * as abaplint from "@abaplint/core";
import {Indent} from "@abaplint/core/build/src/pretty_printer/indent.js";

export const STYLES = ["toLower", "toUpper", "keywordUpper", "keywordLower", "keywordAuto", "none"];
export const DEFAULTS = Object.freeze({indentation: true, style: "keywordUpper", keepIdentifier: true});

const DECLARATIONS = new Set(["DATA", "TYPES", "CONSTANTS", "STATICS", "CLASS-DATA"]);
const EVENTS = new Set(["StartOfSelection", "EndOfSelection", "AtSelectionScreen", "AtLineSelection",
  "AtUserCommand", "AtPF", "Initialization", "TopOfPage", "EndOfPage", "LoadOfProgram", "Get"]);
const EC_COLUMN = 56; // 0-based: the comment's quote is in column 57

const skipped = statement => statement.get() instanceof abaplint.Unknown
  || statement.get() instanceof abaplint.NativeSQL
  || statement.get() instanceof abaplint.MacroContent
  || statement.get() instanceof abaplint.MacroCall
  || statement.get() instanceof abaplint.Comment
  || statement.getFirstToken().getStart() instanceof abaplint.VirtualPosition;

function parse(source) {
  const registry = new abaplint.Registry();
  registry.addFile(new abaplint.MemoryFile("zosd_pretty.prog.abap", source));
  registry.parse();
  return registry.getFirstObject().getABAPFiles()[0];
}

function caseOf(text, keyword, settings) {
  switch (settings.style) {
    case "toUpper": return text.toUpperCase();
    case "toLower": return text.toLowerCase();
    case "none": return text;
    case "keywordLower": return keyword ? text.toLowerCase() : (settings.keepIdentifier ? text : text.toUpperCase());
    default: return keyword ? text.toUpperCase() : (settings.keepIdentifier ? text : text.toLowerCase());
  }
}

function fixCase(lines, statement, settings) {
  const walk = node => {
    for (const child of node.getChildren()) {
      if (child instanceof abaplint.Nodes.ExpressionNode) { walk(child); continue; }
      const token = child.get();
      if (token instanceof abaplint.Tokens.StringToken || token instanceof abaplint.Tokens.StringTemplate
          || token instanceof abaplint.Tokens.StringTemplateBegin || token instanceof abaplint.Tokens.StringTemplateMiddle
          || token instanceof abaplint.Tokens.StringTemplateEnd || token instanceof abaplint.Tokens.Pragma
          || token instanceof abaplint.Tokens.Comment) continue;
      const keyword = child instanceof abaplint.Nodes.TokenNode && !(child instanceof abaplint.Nodes.TokenNodeRegex)
        && token instanceof abaplint.Tokens.Identifier;
      const str = token.getStr();
      const next = caseOf(str, keyword, settings);
      if (next === str) continue;
      const row = token.getStart().getRow() - 1;
      const col = token.getStart().getCol() - 1;
      const line = lines[row];
      if (line.substr(col, str.length) !== str) continue; // a position we cannot trust: leave it
      lines[row] = line.slice(0, col) + next + line.slice(col + str.length);
    }
  };
  walk(statement);
}

const leading = line => line.length - line.trimStart().length;
const spaces = n => " ".repeat(Math.max(0, n));

function shift(line, delta) {
  if (delta > 0) return spaces(delta) + line;
  if (delta < 0) {
    const moved = line.slice(Math.min(-delta, leading(line)));
    // a continuation line in column 1 that starts with * is a comment: never
    // move one there (`lv = 1` / `  * 2.` would lose its multiplication)
    return moved.startsWith("*") && leading(line) > 0 ? " " + moved : moved;
  }
  return line;
}

// what a source says, whatever its layout: the kind of every statement and
// its tokens, a literal as it is and every other token in upper case
export function meaning(source) {
  const lines = source.split("\n");
  return parse(source).getStatements().map(statement => statement.get().constructor.name + "\u0001"
    // native SQL is compared as text, blanks and all: the database reads it
    + (statement.get() instanceof abaplint.NativeSQL ? raw(lines, statement) : statement.getTokens().map(token => token instanceof abaplint.Tokens.StringToken
      || token instanceof abaplint.Tokens.Comment || token instanceof abaplint.Tokens.StringTemplate
      || token instanceof abaplint.Tokens.StringTemplateBegin || token instanceof abaplint.Tokens.StringTemplateMiddle
      || token instanceof abaplint.Tokens.StringTemplateEnd
      ? token.getStr() : token.getStr().toUpperCase()).join("\u0002"))).join("\u0003");
}

function raw(lines, statement) {
  const start = statement.getFirstToken().getStart(), end = statement.getLastToken().getEnd();
  const rows = lines.slice(start.getRow() - 1, end.getRow());
  rows[rows.length - 1] = rows[rows.length - 1].slice(0, end.getCol() - 1);
  rows[0] = rows[0].slice(start.getCol() - 1);
  return rows.join("\n");
}

const nativeRows = statements => {
  const rows = new Set();
  for (const s of statements) if (s.get() instanceof abaplint.NativeSQL)
    for (let r = s.getFirstToken().getStart().getRow() - 1; r <= s.getLastToken().getEnd().getRow() - 1; r++) rows.add(r);
  return rows;
};

// the first candidate that says what the source says, or the source itself
export function choose(source, candidates) {
  const want = meaning(source);
  for (const [index, candidate] of candidates.entries()) {
    if (meaning(candidate.replace(/\r\n/g, "\n")) === want) return {source: candidate, fallback: ["", "case"][index] ?? "case"};
  }
  return {source: source.split("\n").join("\r\n"), fallback: "none"};
}

// A formatter must not change what the code says. The answer is parsed again
// and compared with the source; if anything but layout and case moved, the
// answer is the case alone, and if even that differs, the source unchanged.
// The report says which answer it is: "" the formatted one, "case" the
// case change alone, "none" the source unchanged.
export function prettyPrintReport(input, given = {}) {
  const settings = {...DEFAULTS, ...given};
  if (!STYLES.includes(settings.style)) throw new Error(`unknown pretty printer style ${settings.style}`);
  // compared against the source as given: a lone CR inside a literal is not a
  // line end there, so making it one is caught and refused
  const given_ = String(input ?? "").replace(/\r\n/g, "\n");
  if (given_ === "") return {source: "", fallback: ""};
  const source = given_.replace(/\r/g, "\n");
  return choose(given_, [format(source, settings), format(source, {...settings, indentation: false})]);
}

export function prettyPrint(input, given = {}) {
  return prettyPrintReport(input, given).source;
}

function format(source, settings) {
  const endsInNewline = source.endsWith("\n");
  const file = parse(source);
  const statements = file.getStatements();
  const lines = source.split("\n");

  for (const statement of statements) if (!skipped(statement)) fixCase(lines, statement, settings);
  if (settings.style !== "none") programNames(lines, statements);

  const events = new Set();
  const native = nativeRows(statements);
  if (settings.indentation) {
    const original = lines.slice();
    const expected = new Indent({}).getExpectedIndents(file);
    const firstOnRow = new Map();
    const startRows = new Set();
    let index = 0;
    for (const statement of statements) {
      if (statement.getFirstToken().getStart() instanceof abaplint.VirtualPosition) continue;
      const exp = expected[index++];
      const row = statement.getFirstToken().getStart().getRow() - 1;
      startRows.add(row);
      if (statement.get() instanceof abaplint.Comment) continue;
      if (!firstOnRow.has(row) && exp !== undefined && exp >= 1) firstOnRow.set(row, {statement, indent: exp - 1});
      else if (firstOnRow.has(row) && exp !== undefined && exp >= 1) firstOnRow.get(row).last = exp - 1;
      if (EVENTS.has(statement.get().constructor.name)) events.add(row);
    }
    // abaplint indents a line by its last statement (Indent.execute); A4H
    // too: `IF x. WRITE y. ENDIF.` stays where IF is
    for (const [row, entry] of firstOnRow) {
      // A4H leaves a line that starts with a tab where it is; native SQL
      // (EXEC SQL, an AMDP body) is the database's text, not ours to move
      if (original[row].startsWith("\t") || entry.statement.get() instanceof abaplint.NativeSQL) continue;
      const indent = entry.last ?? entry.indent;
      const delta = indent - leading(original[row]);
      lines[row] = spaces(indent) + original[row].trimStart();
      const endRow = entry.statement.getLastToken().getEnd().getRow() - 1;
      for (let r = row + 1; r <= endRow; r++) {
        if (startRows.has(r) || original[r].trim() === "" || native.has(r)) continue;
        lines[r] = shift(original[r], delta);
      }
    }
    alignChains(lines, original, statements);
    commentLines(lines, statements, nativeRows(statements));
  }
  pseudoComments(lines, statements);
  const out = [];
  lines.forEach((line, row) => {
    if (events.has(row) && out.length > 0 && out[out.length - 1].trim() !== "") out.push("");
    out.push(native.has(row) ? line : line.replace(/[ \t]+$/, ""));
  });
  if (endsInNewline && out[out.length - 1] === "") out.pop();
  return out.join("\r\n") + (endsInNewline ? "\r\n" : "");
}

// a chained declaration: every element that starts a line sits at the
// colon's column + 2, two more for each BEGIN OF it is inside
function alignChains(lines, original, statements) {
  let chain;
  for (const statement of statements) {
    const colon = statement.getColon();
    if (!colon || skipped(statement)) { chain = undefined; continue; }
    const colonRow = colon.getStart().getRow() - 1;
    if (!chain || chain.colon !== colon) {
      const head = statement.getTokens()[0];
      chain = undefined;
      if (head.getStart().getRow() - 1 !== colonRow) continue;
      if (!DECLARATIONS.has(head.getStr().toUpperCase())) continue;
      // the colon token's own column, moved as its line moved
      const column = colon.getStart().getCol() - 1 + leading(lines[colonRow]) - leading(original[colonRow]);
      if (lines[colonRow][column] !== ":") continue;
      chain = {colon, base: column + 2, depth: 0};
    }
    // the element's own words, after the chained head (DATA:)
    const tokens = statement.getTokens();
    const own = tokens.find(t => t.getStart().getRow() - 1 > colonRow || t.getStart().getCol() > colon.getStart().getCol());
    if (!own) continue;
    const ownWords = tokens.slice(tokens.indexOf(own)).map(t => t.getStr().toUpperCase());
    const begins = ownWords[0] === "BEGIN" && ownWords[1] === "OF";
    const ends = ownWords[0] === "END" && ownWords[1] === "OF";
    if (ends) chain.depth = Math.max(0, chain.depth - 1);
    const row = own.getStart().getRow() - 1;
    const startsLine = lines[row].trimStart().toUpperCase().startsWith(own.getStr().toUpperCase())
      && leading(lines[row]) === lines[row].length - lines[row].trimStart().length
      && row !== colonRow;
    if (startsLine) lines[row] = spaces(chain.base + 2 * chain.depth) + lines[row].trimStart();
    if (begins) chain.depth++;
  }
}

// a line that is only a " comment goes where the next statement starts
function commentLines(lines, statements, native) {
  const code = statements.filter(s => !(s.get() instanceof abaplint.Comment));
  const codeRows = new Set(code.map(s => s.getFirstToken().getStart().getRow() - 1));
  // a comment line inside a statement that spans lines moves with it, not here
  const inside = new Set();
  for (const s of code) for (let r = s.getFirstToken().getStart().getRow(); r < s.getLastToken().getEnd().getRow() - 1; r++) inside.add(r);
  for (let row = lines.length - 1, next = 0; row >= 0; row--) {
    const text = lines[row].trimStart();
    if (codeRows.has(row)) { next = leading(lines[row]); continue; }
    if (text.startsWith("\"") && !inside.has(row) && !native.has(row)) lines[row] = spaces(next) + text;
  }
}

function programNames(lines, statements) {
  for (const statement of statements) {
    const kind = statement.get().constructor.name;
    if (kind !== "Report" && kind !== "Program") continue;
    const name = statement.getTokens()[1];
    if (!name) continue;
    const row = name.getStart().getRow() - 1, col = name.getStart().getCol() - 1, str = name.getStr();
    if (lines[row].substr(col, str.length) === str) lines[row] = lines[row].slice(0, col) + str.toLowerCase() + lines[row].slice(col + str.length);
  }
}

function pseudoComments(lines, statements) {
  for (const statement of statements) {
    if (!(statement.get() instanceof abaplint.Comment)) continue;
    const token = statement.getFirstToken();
    if (!token.getStr().startsWith("\"#EC")) continue;
    const row = token.getStart().getRow() - 1;
    const line = lines[row];
    const at = line.lastIndexOf(token.getStr());
    if (at <= 0) continue;
    const code = line.slice(0, at).replace(/\s+$/, "");
    if (code.trim() === "") continue;
    lines[row] = (code.length < EC_COLUMN ? code + spaces(EC_COLUMN - code.length) : code + " ") + line.slice(at);
  }
}
