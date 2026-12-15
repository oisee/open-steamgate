// Would this code pass in ABAP Cloud? An offline answer, with no system
// (backlog Track K, K.1; docs/cloud-check.md).
//
// Two halves:
// - the language: abaplint with the Cloud syntax version reports what the
//   language version refuses (parser_error, check_syntax) and which object
//   types it does not allow (cloud_types);
// - the APIs: every object outside the customer namespace that the code
//   reaches (abaplint's void references, plus CALL FUNCTION by name) is looked
//   up in SAP's public release-state list. Released passes, deprecated warns
//   and names its successor, anything else is a violation.
//
// The list is SAP's https://github.com/SAP/abap-atc-cr-cv-s4hc (Apache-2.0),
// fetched at the commit pinned below into .local/ and never vendored here.
//
// Usage: node tools/cloud-check.mjs <folder> [--list <release-info.json>]
//          [--deps <path>]... [--namespace /ns/]... [--json]
//        node tools/cloud-check.mjs --fetch-list
// Exit: 0 clean (warnings allowed), 1 violations, 2 the check could not run.
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from "node:fs";
import {basename, dirname, join, relative, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import * as abaplint from "@abaplint/core";
import {runsAs} from "./osd-main.mjs";

export const LIST = {
  repository: "https://github.com/SAP/abap-atc-cr-cv-s4hc",
  commit: "b59b7b986098db4d7fb385f90ad4a0fca18dfe7d",
  // the ABAP Environment on BTP, which is what the trial was
  file: "src/objectReleaseInfo_BTPLatest.json",
};

// the repository this tool belongs to: where the list is cached and where
// the default dependencies are, whatever the caller's working folder
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// The customer namespace: what is ours is not looked up. Z, Y and local
// names always; a /namespace/ only when the folder holds objects of it or it
// is named with --namespace. Any other /namespace/ (/IWBEP/, /BOBF/, ...) is
// SAP's or a partner's, and is looked up like any other API.
const CUSTOMER = ["Z", "Y", "LCL_", "LTCL_", "LIF_", "TY_"];
export function oursOf(namespaces = []) {
  const ns = [...new Set(namespaces.map((n) => n.toUpperCase()))].map((n) => n.replace(/[/\\^$.*+?()[\]{}|]/g, "\\$&"));
  return `^(${[...CUSTOMER, ...ns].join("|")})`;
}
const LANGUAGE_RULES = ["parser_error", "check_syntax", "cloud_types"];
// abapGit files: ABAP, the XML beside it, CDS and RAP sources, and the
// <name>.<type>.json files; not a package.json that happens to be there
const SOURCE = /\.(abap|xml|asddls|asbdef|acds|srvdsrv|asdcls)$|\.[a-z0-9]{4}\.json$/i;

// the /namespace/s of the objects in a folder, from their abapGit file names
export function namespacesIn(folder) {
  const found = new Set();
  for (const path of walk(folder)) {
    const m = /^#([a-z0-9_]+)#/i.exec(basename(path)) ?? /^\(([a-z0-9_]+)\)/i.exec(basename(path));
    if (m) found.add(`/${m[1].toUpperCase()}/`);
  }
  return [...found].sort();
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (SOURCE.test(name)) out.push(path);
  }
  return out;
}

// Definitions abaplint reads but does not check: without them a class that
// inherits from a SAP base class (a RAP handler, an exception) fails on every
// inherited method, and one such error hides the rest. They only let the
// code be typed; whether the code may use them is the list's answer.
const ROOTS = /^(cx_root|cx_static_check|cx_dynamic_check|cx_no_check|if_message|if_t100_message|if_t100_dyn_msg|if_serializable_object|if_oo_adt_classrun|if_oo_adt_classrun_out)\./;

export function defaultDeps(root = ROOT) {
  const deps = [];
  const config = join(root, "abap_transpile.json");
  if (existsSync(config)) {
    for (const lib of JSON.parse(readFileSync(config, "utf8")).libs ?? []) {
      if (!/open-abap-core$/.test(lib.url ?? "")) continue;
      // only the roots a class inherits from or implements, and none of
      // open-abap-core's other classes: where its signatures differ from a
      // system's, abaplint would report a correct call as wrong
      const src = join(root, lib.folder ?? "", "src");
      if (existsSync(src)) deps.push(...walk(src).filter((f) => ROOTS.test(basename(f))));
    }
  }
  // the RAP contract, ours and clean-room (src/rap, docs/rap-runtime.md):
  // the behavior handler and saver base classes and what they stand on
  const rap = join(root, "src", "rap");
  if (existsSync(rap)) for (const name of readdirSync(rap).sort()) if (/^(cl|if|cx)_/.test(name)) deps.push(join(rap, name));
  return deps;
}

export function registryOf(folder, deps = [], ours = oursOf()) {
  const config = abaplint.Config.getDefault(abaplint.Version.Cloud).get();
  config.global.files = "/**/*.*";
  config.syntax.errorNamespace = ours;
  config.rules = Object.fromEntries(LANGUAGE_RULES.map((r) => [r, true]));
  const reg = new abaplint.Registry(new abaplint.Config(JSON.stringify(config)));
  for (const path of walk(folder)) reg.addFile(new abaplint.MemoryFile(path, readFileSync(path, "utf8")));
  const files = deps.flatMap((d) => statSync(d).isDirectory() ? walk(d).filter((f) => !f.includes("/tcp/")) : [d]);
  reg.addDependencies(files.map((path) => new abaplint.MemoryFile(path, readFileSync(path, "utf8"))));
  return reg.parse();
}

// name -> {kind, state, successors}, every TADIR kind a reference may be
export function indexList(json) {
  const index = new Map();
  for (const o of json.objectReleaseInfo ?? []) {
    const key = `${o.objectType === "FUNC" ? "FUNC" : o.tadirObject} ${o.objectKey.toUpperCase()}`;
    index.set(key, {state: o.state, successors: (o.successors ?? []).map((s) => s.objectKey)});
  }
  // the object types the list knows, as TADIR names
  index.kinds = new Set((json.objectReleaseInfo ?? []).map((o) => o.tadirObject));
  return index;
}

// what each reference may be, in the order a name is looked up
const KINDS = {
  oo: ["CLAS", "INTF"],
  type: ["DTEL", "TTYP", "TABL", "DDLS", "DOMA", "CLAS", "INTF"],
  table: ["TABL", "DDLS"],
  func: ["FUNC"],
  // a dictionary name may also be a class or interface: a reference field
  // (COMPTYPE R), a data element with REFKIND R, a table function's class
  ddic: ["DTEL", "TABL", "TTYP", "DOMA", "DDLS", "CLAS", "INTF"],
};

function dependency(reg, types, name) {
  return types.some((type) => {
    const obj = reg.getObject(type, name.toUpperCase());
    return obj !== undefined && reg.isDependency(obj);
  });
}

// keywords that follow TO, TYPE or NEW in a statement abaplint could not
// parse (MAPPING TO ENTITY, TYPE TABLE FOR ...); never a class or a type
const KEYWORDS = new Set(["ENTITY", "ENTITIES", "TABLE", "STANDARD", "SORTED", "HASHED", "RANGE", "REF", "LINE", "DATA",
  "STRUCTURE", "RESPONSE", "REQUEST", "EARLY", "LATE", "CORRESPONDING", "VALUE", "ANY", "OF"]);

// the built-in and generic types, and the ABAP type pool's abap_bool:
// after TYPE they are no API (CREATE OBJECT o TYPE string FOR TESTING)
const BUILTIN = new Set(["STRING", "XSTRING", "I", "INT1", "INT2", "INT8", "C", "N", "P", "X", "D", "T", "F",
  "DECFLOAT16", "DECFLOAT34", "UTCLONG", "ABAP_BOOL", "ANY", "DATA", "SIMPLE", "CLIKE", "CSEQUENCE", "XSEQUENCE",
  "NUMERIC", "DECFLOAT", "OBJECT", "INDEX", "TABLE"]);

// What a CDS view and a dictionary object reach: the sources, joins,
// associations, projection base, redirection targets and table function
// class of a view; the data element, structure, include or append, check
// table and reference table of each table field; the domain (or the
// referenced type) of a data element; the row type of a table type.
// {refs: [[kind, name, file]...], unchecked: [[file, message]...]}
const CDS_TRIGGERS = [["PROJECTION", "ON"], ["REDIRECTED", "TO"], ["BY", "METHOD"]];
function cdsTargets(tree) {
  const out = [];
  const walk = (node) => {
    let last = [];
    let armed = false;
    for (const child of node.getChildren()) {
      if (child instanceof abaplint.Nodes.TokenNode) {
        last = [...last, child.getFirstToken().getStr().toUpperCase()].slice(-2);
        if (CDS_TRIGGERS.some(([a, b]) => last[0] === a && last[1] === b)) armed = true;
        continue;
      }
      if (armed && child.get()?.constructor?.name === "CDSName") { out.push(child.concatTokens().replace(/ /g, "")); armed = false; continue; }
      walk(child);
    }
  };
  walk(tree);
  return out;
}

function ddicReferencesOf(obj) {
  const refs = [];
  const unchecked = [];
  const add = (kind, name, file) => {
    if (typeof name !== "string" || !file) return;
    name = name.trim();
    if (name && !/^(ABAP\.|\$|\.)/i.test(name) && !BUILTIN.has(name.toUpperCase())) refs.push([kind, name, file]);
  };
  const file = obj instanceof abaplint.Objects.DataDefinition ? obj.findSourceFile() : obj.getXMLFile?.();
  try {
    if (obj instanceof abaplint.Objects.DataDefinition) {
      const data = obj.getParsedData() ?? (obj.listSources(), obj.getParsedData());
      if (obj.hasParserError() || !data?.tree) {
        unchecked.push([file, "abaplint cannot parse this CDS source; what it references is not looked up"]);
      } else {
        for (const r of [...(data.sources ?? []), ...(data.relations ?? []), ...(data.associations ?? [])]) add("table", r.name, file);
        for (const name of cdsTargets(data.tree)) add("ddic", name, file);
      }
    } else if (obj instanceof abaplint.Objects.Table) {
      const values = obj.parseRaw2()?.abapGit?.["asx:abap"]?.["asx:values"];
      const rows = values?.DD03P_TABLE?.DD03P;
      for (const f of Array.isArray(rows) ? rows : rows ? [rows] : []) {
        add("ddic", f.ROLLNAME, file);
        add("ddic", f.PRECFIELD, file);
        add("table", f.CHECKTABLE, file);
        add("table", f.REFTABLE, file);
      }
    } else if (obj instanceof abaplint.Objects.DataElement) {
      add("ddic", obj.getDomainName(), file);
    } else if (obj instanceof abaplint.Objects.TableType) {
      add("ddic", obj.getRowType(), file);
    }
  } catch (e) {
    unchecked.push([file, `abaplint cannot read this object (${e.message}); what it references is not looked up`]);
  }
  return {refs, unchecked};
}

function referencesOf(reg) {
  const found = [];
  found.unchecked = [];
  let local = new Set();
  const push = (kind, name, file, token) => {
    if (!local.has(name.toUpperCase())) found.push({kind, name: name.toUpperCase(), file, row: token.getStart().getRow(), col: token.getStart().getCol()});
  };
  // a reference from a file without tokens: the row is the first line that
  // names it, which is where a reader would look
  const pushAt = (kind, name, file) => {
    const lines = file.getRaw().split("\n");
    const at = lines.findIndex((l) => l.toUpperCase().includes(name.toUpperCase()));
    found.push({kind, name: name.toUpperCase(), file: file.getFilename(), row: at + 1, col: 1});
  };
  for (const obj of reg.getObjects()) {
    if (reg.isDependency(obj)) continue;
    if (!(obj instanceof abaplint.ABAPObject)) {
      local = new Set();
      const {refs, unchecked} = ddicReferencesOf(obj);
      for (const [kind, name, file] of refs) pushAt(kind, name, file);
      for (const [file, message] of unchecked) if (file) found.unchecked.push({file: file.getFilename(), row: 1, message});
      continue;
    }
    // a name the object declares itself (a local class named in FRIENDS
    // before its definition, a type abaplint could not derive) is not an API
    local = new Set();
    const announced = [];
    for (const file of obj.getABAPFiles()) {
      for (const s of file.getStatements()) {
        const text = s.concatTokens();
        // DEFERRED and LOAD announce a class, they do not declare one: a
        // global SAP class may be announced that way, and abaplint then
        // takes it for a local one. The announcement itself is the reference
        const announce = /^(CLASS|INTERFACE)\s+([\w\/]+)\s+(DEFINITION\s+)?(DEFERRED|LOAD)\b/i.exec(text);
        if (announce) { announced.push([announce[2], file.getFilename(), s.getTokens()[1]]); continue; }
        const m = /^(TYPES|CLASS|INTERFACE|DATA)\b\s*:?\s*(BEGIN\s+OF\s+)?([\w\/%]+)/i.exec(text);
        if (m) local.add(m[3].toUpperCase());
      }
    }
    for (const [name, file, token] of announced) push("oo", name, file, token);
    const scope = new abaplint.SyntaxLogic(reg, obj).run().spaghetti;
    const visit = (node) => {
      for (const r of node.getData().references) {
        const file = r.position.getFilename(), token = r.position.getToken();
        const T = abaplint.ReferenceType;
        // a void reference names something abaplint has no source for; a
        // resolved one may name a dependency, which is not ours either
        if (r.referenceType === T.ObjectOrientedVoidReference || r.referenceType === T.ObjectOrientedReference) {
          const name = r.extra?.ooName ?? r.resolved?.getName?.() ?? token.getStr();
          if (r.referenceType === T.ObjectOrientedVoidReference || dependency(reg, ["CLAS", "INTF"], name)) push("oo", name, file, token);
        } else if (r.referenceType === T.TableVoidReference) push("table", token.getStr(), file, token);
        else if (r.referenceType === T.TableReference && dependency(reg, ["TABL", "VIEW", "DDLS"], token.getStr())) push("table", token.getStr(), file, token);
        else if (r.referenceType === T.TypeReference && dependency(reg, ["DTEL", "TTYP", "TABL"], token.getStr().split(/[-=>]/)[0])) push("type", token.getStr().split(/[-=>]/)[0], file, token);
        else if (r.referenceType === abaplint.ReferenceType.VoidType) push("type", token.getStr().split(/[-=>]/)[0], file, token);
      }
      for (const child of node.getChildren()) visit(child);
    };
    visit(scope.getTop());
    for (const file of obj.getABAPFiles()) {
      for (const s of file.getStatements()) {
        // A statement abaplint could not parse has no references; its tokens
        // still name what it calls. A name is taken where only a class,
        // interface or type can stand: before =>, after NEW, TYPE or REF TO
        if (s.get() instanceof abaplint.Unknown) {
          const tokens = s.getTokens();
          tokens.forEach((t, i) => {
            const name = t.getStr();
            if (!/^[\w\/]+$/.test(name) || /^\d/.test(name) || KEYWORDS.has(name.toUpperCase()) || BUILTIN.has(name.toUpperCase())) return;
            const before = tokens[i - 1]?.getStr().toUpperCase(), after = tokens[i + 1]?.getStr();
            if (after === "=>" || ["NEW", "TO", "TYPE"].includes(before)) push(after === "=>" || before !== "TYPE" ? "oo" : "type", name, file.getFilename(), t);
          });
          continue;
        }
        if (!(s.get() instanceof abaplint.Statements.CallFunction)) continue;
        const name = s.findDirectExpression(abaplint.Expressions.FunctionName)?.findFirstExpression(abaplint.Expressions.Constant);
        if (name) push("func", name.concatTokens().replace(/^['`]|['`]$/g, ""), file.getFilename(), name.getFirstToken());
      }
    }
  }
  // one finding per name and place
  const seen = new Set();
  const unique = found.filter((f) => !seen.has(`${f.kind} ${f.name} ${f.file} ${f.row} ${f.col}`) && seen.add(`${f.kind} ${f.name} ${f.file} ${f.row} ${f.col}`));
  unique.unchecked = found.unchecked;
  return unique;
}


// What abaplint (2.120.121) cannot check, measured on SAP's public RAP
// reference scenario, which is written for ABAP Cloud (docs/cloud-check.md):
// valid statements its Cloud parser refuses, and the implicit parameters
// and derived types of a behavior pool it does not know. Such a finding is
// reported as unchecked, never as a violation and never as a pass.
const PARSER_GAPS = [
  /\bFOR\s+TESTING\s*\.\s*$/i,          // CREATE OBJECT x FOR TESTING, CLASS x DEFINITION DEFERRED FOR TESTING
  /\bMAPPING\s+TO\s+ENTITY\b/i,         // CORRESPONDING #( x MAPPING TO ENTITY )
  /^\s*READ\s+ENTITY\b/i,                // READ ENTITY (single), the short form of READ ENTITIES
  /\bMAPPING\s+%\w+\s*=\s*DEFAULT\b/i,    // CORRESPONDING with a % component mapped from DEFAULT
  /^\s*(GET|CALL)\s+BADI\b/i,             // BAdI calls
  /\bCORRESPONDING\s+#\(\s*\S+\s+FROM\b/i, // CORRESPONDING #( itab FROM lookup USING ... )
  /\bENTIT(Y|IES)\b[\s\S]*\bBY\s+\\\w+[\s\S]*\bLINK\b/i, // READ ENTITIES ... BY \_assoc ... LINK
  /^\s*SET\s+LOCKS\b/i,                  // SET LOCKS OF ...
  /^\s*RAISE\s+ENTITY\s+EVENT\b/i,       // RAISE ENTITY EVENT
  /%path-\//i,                           // %path of a namespaced association
  /\bENTITY\s+\/\w+\//i,                 // an entity alias in a namespace
];
// RAP typing abaplint does not derive: the implicit parameters of a
// behavior pool, the derived types (TABLE FOR READ RESULT, RESPONSE FOR ...)
// and what EML statements bind
// and what EML statements bind. Read off statements, so a comment that
// mentions an entity does not count
const RAP_TYPED = /\bFOR\s+BEHAVIOR\s+OF\b|\b(TABLE|STRUCTURE)\s+FOR\b|\bRESPONSE\s+FOR\b|^(READ|MODIFY|COMMIT|ROLLBACK)\s+ENTIT(Y|IES)\b|^GET\s+PERMISSIONS\b|^SET\s+LOCKS\b|^RAISE\s+ENTITY\s+EVENT\b|\bMAPPING\s+TO\s+ENTITY\b/i;
function rapTyped(reg) {
  const typed = new Set();
  for (const obj of reg.getObjects()) {
    if (!(obj instanceof abaplint.ABAPObject) || reg.isDependency(obj)) continue;
    for (const file of obj.getABAPFiles()) {
      if (file.getStatements().some((s) => RAP_TYPED.test(s.concatTokens()))) {
        typed.add(objectOf(file.getFilename()));
        break;
      }
    }
  }
  return typed;
}
function parserGap(issue, sourceOf) {
  const text = sourceOf(issue.getFilename());
  const line = text.split("\n").slice(issue.getStart().getRow() - 1).join("\n").split(".")[0] + ".";
  return PARSER_GAPS.some((re) => re.test(line));
}
// all source files of the object a file belongs to
const objectOf = (file) => file.replace(/\.(clas|intf|prog|fugr)\.[^/]*$/, ".$1");
function gaps(issues, sourceOf, kinds, rap) {
  const gapped = new Set(), out = new Set();
  for (const issue of issues) if (issue.getKey() === "parser_error" && parserGap(issue, sourceOf)) { out.add(issue); gapped.add(objectOf(issue.getFilename())); }
  for (const issue of issues) {
    const obj = objectOf(issue.getFilename());
    if (issue.getKey() === "check_syntax" && (gapped.has(obj) || rap.has(obj)))
      out.add(issue);
    // an object type SAP's own list carries is one ABAP Cloud has
    const type = /Object type (\w+) not supported in cloud/.exec(issue.getMessage())?.[1];
    // ENHO, the implementation of a released BAdI, is not in the list,
    // which lists definitions; the definitions (ENHS) are
    if (issue.getKey() === "cloud_types" && type && (kinds.has(type) || type === "ENHO" && kinds.has("ENHS"))) out.add(issue);
    if (issue.getKey() === "parser_error" && /^Unknown object type/.test(issue.getMessage())) {
      const t = /\.(\w+)\.[^.]+$/.exec(issue.getFilename())?.[1]?.toUpperCase();
      if (t && kinds.has(t)) out.add(issue);
    }
  }
  return out;
}

export function check(folder, list, deps = [], namespaces = []) {
  const ours = new RegExp(oursOf([...namespacesIn(folder), ...namespaces]), "i");
  const reg = registryOf(folder, deps, ours.source);
  const root = resolve(folder);
  const where = (file) => relative(root, file) || basename(file);
  const findings = [];
  const sources = new Map();
  const sourceOf = (file) => {
    if (!sources.has(file)) sources.set(file, existsSync(file) ? readFileSync(file, "utf8") : "");
    return sources.get(file);
  };
  const issues = reg.findIssues();
  const unchecked = gaps(issues, sourceOf, list.kinds ?? new Set(), rapTyped(reg));
  for (const issue of issues) {
    // In the Cloud version abaplint refuses every function module it has no
    // source for, released or not: it cannot know which. The API half
    // answers that from the list, so this message would only duplicate it,
    // or contradict it for a released module.
    if (issue.getKey() === "check_syntax" && /^Function module "[^"]+" not found\/released$/.test(issue.getMessage())) continue;
    findings.push({severity: unchecked.has(issue) ? "unchecked" : "error", half: "language", rule: issue.getKey(), file: where(issue.getFilename()),
      row: issue.getStart().getRow(), message: issue.getMessage()});
  }
  const stats = {references: 0, objects: new Set(), released: 0};
  const references = referencesOf(reg);
  for (const u of references.unchecked) findings.push({severity: "unchecked", half: "api", rule: "ddic_unread", file: where(u.file), row: u.row, message: u.message});
  for (const r of references) {
    if (ours.test(r.name) || r.name === "") continue;
    stats.references++;
    stats.objects.add(r.name);
    const hit = KINDS[r.kind].map((k) => [k, list.get(`${k} ${r.name}`)]).find(([, v]) => v);
    const at = {half: "api", file: where(r.file), row: r.row, object: r.name};
    if (!hit) findings.push({...at, severity: "error", rule: "not-released", message: `${r.name} is not in the released-API list`});
    else if (hit[1].state === "released") stats.released++;
    else if (hit[1].state === "deprecated") {
      const instead = hit[1].successors.length ? `; use ${hit[1].successors.join(", ")}` : "";
      findings.push({...at, severity: "warning", rule: "deprecated", kind: hit[0], message: `${hit[0]} ${r.name} is deprecated${instead}`});
    } else findings.push({...at, severity: "error", rule: hit[1].state, kind: hit[0], message: `${hit[0]} ${r.name} is ${hit[1].state}`});
  }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.row - b.row);
  // what was looked at, so that "no violations" can be told from "nothing checked"
  findings.stats = {objects: reg.getObjectCount().normal, references: stats.references, apis: stats.objects.size, released: stats.released,
    namespace: ours.source};
  return findings;
}

export const listCache = (root = ROOT) => join(root, ".local", "cloud-check", LIST.commit, basename(LIST.file));

export async function loadList(root = ROOT, file) {
  if (file) return indexList(JSON.parse(readFileSync(file, "utf8")));
  const cache = listCache(root);
  if (!existsSync(cache)) {
    const url = `${LIST.repository.replace("github.com", "raw.githubusercontent.com")}/${LIST.commit}/${LIST.file}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`cannot fetch the released-API list (${response.status}): ${url}`);
    // parsed before it is kept: a broken download must not become a cache
    const text = await response.text();
    const index = indexList(JSON.parse(text));
    if (index.size === 0) throw new Error(`the released-API list is empty: ${url}`);
    mkdirSync(dirname(cache), {recursive: true});
    writeFileSync(cache, text);
    return index;
  }
  return indexList(JSON.parse(readFileSync(cache, "utf8")));
}

async function main(args) {
  // --fetch-list: only make sure the pinned list is in the cache (CI does
  // this before the suites, so that the pack test runs instead of skipping)
  if (args.includes("--fetch-list")) {
    try {
      const list = await loadList(ROOT);
      console.log(`cloud-check: the released-API list at ${LIST.commit.slice(0, 8)}, ${list.size} objects, in ${relative(ROOT, listCache())}`);
      return 0;
    } catch (e) {
      console.error(`cloud-check: ${e.message}`);
      return 2;
    }
  }
  const json = args.includes("--json");
  const at = args.indexOf("--list");
  const listFile = at >= 0 ? args[at + 1] : undefined;
  const folder = args.find((a, i) => !a.startsWith("--") && !["--list", "--deps", "--namespace"].includes(args[i - 1]));
  const deps = args.flatMap((a, i) => args[i - 1] === "--deps" ? [a] : []);
  const namespaces = args.flatMap((a, i) => args[i - 1] === "--namespace" ? [a] : []);
  if (!folder || !existsSync(folder)) {
    console.error("usage: npm run cloud:check -- <folder> [--list <release-info.json>] [--deps <path>]... [--namespace /ns/]... [--json]");
    return 2;
  }
  let list;
  try {
    list = await loadList(ROOT, listFile);
  } catch (e) {
    console.error(`cloud-check: ${e.message}`);
    return 2;
  }
  const findings = check(folder, list, deps.length ? deps : defaultDeps(ROOT), namespaces);
  const errors = findings.filter((f) => f.severity === "error").length;
  const unchecked = findings.filter((f) => f.severity === "unchecked").length;
  if (json) console.log(JSON.stringify({stats: findings.stats, findings}, null, 1));
  else {
    for (const f of findings) console.log(`${f.file}:${f.row}  ${f.severity}  ${f.rule}  ${f.message}`);
    const st = findings.stats;
    console.log(`cloud-check: customer namespace ${st.namespace}`);
    console.log(`cloud-check: ${st.objects} objects, ${st.references} references to ${st.apis} objects outside the customer namespace, ${st.released} of them to released APIs`);
    console.log(`cloud-check: ${errors} violation(s), ${findings.length - errors - unchecked} warning(s), ${unchecked} unchecked (what abaplint cannot check)`);
  }
  return errors ? 1 : 0;
}

if (runsAs("cloud-check.mjs")) process.exitCode = await main(process.argv.slice(2));
