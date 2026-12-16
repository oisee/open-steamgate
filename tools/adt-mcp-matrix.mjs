#!/usr/bin/env node
// Every READ tool of an MCP-to-ADT client, called against OSD and against a
// real system as the oracle, and the answers compared (docs/adt-mcp-matrix.md).
//
//   node tools/adt-mcp-matrix.mjs --osd http://127.0.0.1:3030 [--oracle a4h]
//        [--mcp-config <.mcp.json>] [--oracle-url <url>] [--oracle-env <file>] [--classes <readonly_classes_test.go>]
//        [--only Tool,Tool] [--out <dir>]
//        [--update-expected [--measured <text>]]
//
// The client is vsp (VSP or vsp on PATH) in expert mode. The tool classes
// (READ / MUTATE / EXECUTE) are vsp's own, from the test that fails on any
// unclassified tool; without --classes the file is fetched from vsp's main.
// Each side gets the same fixtures, created in $TMP through vsp and deleted
// at the end: a class with a unit test, a program and an interface. Only READ tools run;
// what a call wrote is never asserted, only whether each side answered.
//
// Verdicts, OSD against the oracle:
//   pass        both answered
//   gap         the oracle answered, OSD refused or failed
//   osd-only    OSD answered, the oracle refused (worth a look either way)
//   unmeasured  both refused: the fixture or the call is ours to fix
//   no-fixture  a required parameter this harness has no value for
// The report with the answers' text stays in --out (under .local/: it holds
// the oracle's replies). The verdicts alone, tool by tool, go to
// test/fixtures/adt-mcp-matrix.expected.json with --update-expected.
import {execFileSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {vspClient} from "./adt-lifecycle-vsp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const EXPECTED = join(ROOT, "test/fixtures/adt-mcp-matrix.expected.json");

// vsp's classes: `"tool Name": clsRead,` lines of readonly_classes_test.go
export function classesOf(go) {
  const out = new Map();
  for (const m of go.matchAll(/^\s*"tool ([A-Za-z0-9]+)":\s*cls(Read|Mutate|Execute)\b/gm)) out.set(m[1], m[2].toUpperCase());
  return out;
}

// The fixture objects of one run: one suffix for both sides, so a report
// line names the same object on each.
export function fixturesFor(suffix) {
  const cls = `ZCL_OSD_MX_${suffix}`, prog = `ZOSD_MX_${suffix}`, intf = `ZIF_OSD_MX_${suffix}`;
  return {
    cls, prog, intf,
    intfUrl: `/sap/bc/adt/oo/interfaces/${intf.toLowerCase()}`,
    intfSource: [`INTERFACE ${intf.toLowerCase()} PUBLIC.`, "  METHODS twice IMPORTING value TYPE i RETURNING VALUE(result) TYPE i.", "ENDINTERFACE."].join("\n"),
    clsUrl: `/sap/bc/adt/oo/classes/${cls.toLowerCase()}`,
    progUrl: `/sap/bc/adt/programs/programs/${prog.toLowerCase()}`,
    clsSource: [
      `CLASS ${cls.toLowerCase()} DEFINITION PUBLIC FINAL CREATE PUBLIC.`,
      "  PUBLIC SECTION.",
      "    METHODS twice IMPORTING value TYPE i RETURNING VALUE(result) TYPE i.",
      "ENDCLASS.",
      `CLASS ${cls.toLowerCase()} IMPLEMENTATION.`,
      "  METHOD twice.",
      "    result = value * 2.",
      "  ENDMETHOD.",
      "ENDCLASS.",
    ].join("\n"),
    testSource: [
      "CLASS ltcl_twice DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.",
      "  PRIVATE SECTION.",
      "    METHODS doubles FOR TESTING.",
      "ENDCLASS.",
      "CLASS ltcl_twice IMPLEMENTATION.",
      "  METHOD doubles.",
      `    cl_abap_unit_assert=>assert_equals( act = NEW ${cls.toLowerCase()}( )->twice( 2 ) exp = 4 ).`,
      "  ENDMETHOD.",
      "ENDCLASS.",
    ].join("\n"),
    progSource: [`REPORT ${prog.toLowerCase()}.`, "WRITE / 'osd matrix'."].join("\n"),
  };
}

// A value for each parameter name the READ tools require, from the fixtures.
// A name with no entry makes the tool "no-fixture" rather than a guess.
export function argsFor(tool, fx) {
  const by = {
    object_url: fx.clsUrl, object_uri: fx.clsUrl, source_url: `${fx.clsUrl}/source/main`,
    object_urls: [fx.clsUrl], version1_uri: `${fx.clsUrl}/source/main`,
    name: fx.cls, object_name: fx.cls, class_name: fx.cls, name1: fx.cls, name2: fx.cls,
    object_type: "CLAS", type: "CLAS", type1: "CLAS", type2: "CLAS",
    program_name: fx.prog, program: fx.prog, report: fx.prog, package_name: "$TMP", package: "$TMP", packages: ["$TMP"],
    interface_name: fx.intf, type_name: fx.cls, class_url: fx.clsUrl, include_type: "testclasses", objType: "CLAS",
    keyword: "SELECT", end_column: 10, output_dir: fx.outputDir,
    pattern: "twice", query: fx.cls, language: "EN", source_language: "EN", target_language: "DE",
    source: fx.clsSource, content: fx.clsSource, line: 6, column: 5, start_column: 5,
  };
  const schema = tool.inputSchema ?? {};
  const args = {};
  for (const p of schema.required ?? []) {
    if (!(p in by)) return {missing: p};
    args[p] = by[p];
  }
  // a tool with no required parameter that still wants an object (the call
  // graph tools take object_type plus object_name) gets the naming ones the
  // schema offers; nothing that changes what a call does (source, content)
  for (const p of ["object_uri", "object_type", "object_name", "package"]) {
    if (!(p in args) && schema.properties?.[p] && !(schema.required ?? []).length) args[p] = by[p];
  }
  return {args};
}

const text = (r) => (r?.content ?? []).map((b) => b.text ?? "").join("\n");
const firstLine = (s) => String(s).split("\n").find((l) => l.trim())?.trim().slice(0, 200) ?? "";

async function call(client, name, args, ms) {
  const started = Date.now();
  try {
    const r = await Promise.race([client.raw(name, args), new Promise((_, reject) => setTimeout(() => reject(Error(`no answer within ${ms} ms`)), ms))]);
    const t = text(r);
    return {ok: !r.isError, ms: Date.now() - started, answer: r.isError ? firstLine(t) : t.slice(0, 4000)};
  } catch (e) {
    return {ok: false, ms: Date.now() - started, answer: firstLine(e.message)};
  }
}

// vsp's words for a refused logon. One on the oracle ends the run: every
// further call would repeat the logon and count towards locking the user.
export const refusedLogon = (answer) => /authentication failed \(401\)|check username\/password/i.test(answer ?? "");

export function verdict(osd, oracle) {
  if (!oracle) return osd.ok ? "pass" : "gap";
  if (osd.ok && oracle.ok) return "pass";
  if (!osd.ok && oracle.ok) return "gap";
  if (osd.ok && !oracle.ok) return "osd-only";
  return "unmeasured";
}

async function setup(client, fx, log) {
  const steps = [
    ["WriteSource", {object_type: "CLAS", name: fx.cls, package: "$TMP", mode: "create", description: "osd matrix fixture", source: fx.clsSource, test_source: fx.testSource, timeout: 300}],
    ["WriteSource", {object_type: "PROG", name: fx.prog, package: "$TMP", mode: "create", description: "osd matrix fixture", source: fx.progSource, timeout: 300}],
    ["WriteSource", {object_type: "INTF", name: fx.intf, package: "$TMP", mode: "create", description: "osd matrix fixture", source: fx.intfSource, timeout: 300}],
  ];
  for (const [name, args] of steps) {
    const r = await call(client, name, args, 360000);
    log(`  setup ${name} ${args.object_type} ${args.name}: ${r.ok ? "ok" : r.answer}`);
    if (!r.ok) return false;
  }
  return true;
}

async function cleanup(client, fx, log) {
  for (const url of [fx.clsUrl, fx.progUrl, fx.intfUrl]) {
    const r = await call(client, "DeleteObject", {object_url: url}, 120000);
    log(`  cleanup ${url}: ${r.ok ? "deleted" : r.answer}`);
    if (!r.ok && refusedLogon(r.answer)) { log("  cleanup stopped: the logon is refused"); return; }
  }
}

function option(args, name, fallback) {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
}

// the oracle's logon: vsp's configured system, its password from the
// gitignored .mcp.json entry that names it (never printed)
// --oracle-env: KEY=value lines (the password of the oracle's user) that
// override the entry's env; read here, never printed
function envFile(file) {
  if (!file) return {};
  return Object.fromEntries(readFileSync(file, "utf8").split("\n").map((l) => /^\s*([A-Z_][A-Z0-9_]*)=(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
}

async function oracleClient(system, file = join(ROOT, ".mcp.json"), url, extraEnv = {}) {
  const config = JSON.parse(readFileSync(file, "utf8"));
  const entry = Object.values(config.mcpServers ?? {}).find((v) => (v.args ?? []).join(" ").includes(`--system ${system}`));
  if (!entry) throw Error(`.mcp.json has no vsp entry with --system ${system}`);
  const value = (flag) => { const i = entry.args.indexOf(flag); return i < 0 ? undefined : entry.args[i + 1]; };
  const env = {...(entry.env ?? {}), ...extraEnv};
  const user = env.SAP_USER ?? value("--user"), client = env.SAP_CLIENT ?? value("--client") ?? "001";
  const at = url ?? value("--url");
  // One logon, checked before vsp makes any: a wrong password repeated by a
  // whole run locks the user (it did, 2026-12-16). No --system and an empty
  // home, so nothing but these values can reach the logon.
  const r = await fetch(`${at}/sap/bc/adt/discovery?sap-client=${client}`, {headers: {Authorization: `Basic ${Buffer.from(`${user}:${env.SAP_PASSWORD ?? ""}`).toString("base64")}`}});
  if (r.status !== 200) throw Error(`the oracle refuses the logon of ${user}/${client} (HTTP ${r.status}); not starting, so as not to lock the user`);
  const args = ["--url", at, "--user", user, "--client", client];
  for (const flag of ["--language", "--insecure"]) if (entry.args.includes(flag)) args.push(...(flag === "--insecure" ? [flag] : [flag, value(flag)]));
  return vspClient(undefined, {args, env: {SAP_PASSWORD: env.SAP_PASSWORD ?? ""}, mode: "expert", ceilingMs: 420000});
}

async function main(argv) {
  const osdUrl = option(argv, "--osd");
  if (!osdUrl) { console.error("usage: node tools/adt-mcp-matrix.mjs --osd <url> [--oracle <vsp system>] [--classes <file>] [--only A,B] [--out <dir>] [--update-expected [--measured <text>]]"); return 2; }
  const oracleName = option(argv, "--oracle");
  const out = resolve(option(argv, "--out", join(ROOT, ".local/adt-mcp-matrix")));
  mkdirSync(out, {recursive: true});
  const go = argv.includes("--classes") ? readFileSync(option(argv, "--classes"), "utf8")
    : execFileSync("gh", ["api", "repos/oisee/vibing-steampunk/contents/internal/mcp/readonly_classes_test.go", "-H", "Accept: application/vnd.github.raw"], {encoding: "utf8"});
  const classes = classesOf(go);
  const only = new Set((option(argv, "--only", "") || "").split(",").filter(Boolean));
  const log = (s) => console.error(s);
  const suffix = String(process.pid % 10000).padStart(4, "0");
  const fx = {...fixturesFor(suffix), outputDir: join(out, "export")};

  const sides = {osd: await vspClient(osdUrl, {mode: "expert", ceilingMs: 420000})};
  if (oracleName) sides.oracle = await oracleClient(oracleName, option(argv, "--mcp-config"), option(argv, "--oracle-url"), envFile(option(argv, "--oracle-env")));
  const tools = (await sides.osd.list()).sort((a, b) => a.name.localeCompare(b.name));
  const read = tools.filter((t) => classes.get(t.name) === "READ" && (only.size === 0 || only.has(t.name)));
  const unclassified = tools.filter((t) => !classes.has(t.name)).map((t) => t.name);
  log(`adt-mcp-matrix: ${tools.length} tools, ${read.length} READ to run, ${unclassified.length} unclassified by vsp`);

  const ready = {};
  for (const [side, client] of Object.entries(sides)) { log(`${side}:`); ready[side] = await setup(client, fx, log); }
  // a side without its fixtures would turn every call into a refusal and
  // every verdict into a lie ("osd-only" against an oracle that is down)
  if (!Object.values(ready).every(Boolean)) {
    for (const [side, client] of Object.entries(sides)) { log(`${side}:`); await cleanup(client, fx, log); await client.close(); }
    log(`adt-mcp-matrix: fixtures failed on ${Object.entries(ready).filter(([, ok]) => !ok).map(([s]) => s).join(", ")}; nothing measured`);
    return 2;
  }
  const rows = [];
  let refused = false;
  try {
    for (const tool of read) {
      const {args, missing} = argsFor(tool, fx);
      if (missing) { rows.push({tool: tool.name, verdict: "no-fixture", note: `no value for ${missing}`}); continue; }
      const osd = await call(sides.osd, tool.name, args, 120000);
      const oracle = sides.oracle ? await call(sides.oracle, tool.name, args, 120000) : undefined;
      if (oracle && !oracle.ok && refusedLogon(oracle.answer)) { log(`adt-mcp-matrix: the oracle refused the logon at ${tool.name}; stopping, so as not to lock the user`); refused = true; break; }
      const v = verdict(osd, oracle);
      rows.push({tool: tool.name, verdict: v, osd, oracle});
      log(`  ${v.padEnd(10)} ${tool.name}${v === "gap" ? `: ${osd.answer}` : ""}`);
    }
  } finally {
    for (const [side, client] of Object.entries(sides)) {
      log(`${side}:`);
      if (side === "oracle" && refused) log("  cleanup skipped: the logon is refused; the fixtures may be left on the oracle");
      else await cleanup(client, fx, log);
      await client.close();
    }
  }
  if (refused) return 2;

  const count = {};
  for (const r of rows) count[r.verdict] = (count[r.verdict] ?? 0) + 1;
  const report = {client: "vsp", mode: "expert", oracle: oracleName ?? null, fixturesReady: ready, tools: tools.length, read: read.length, unclassified, count, rows};
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1) + "\n");
  const md = [`# vsp READ tools against OSD${oracleName ? `, ${oracleName} as the oracle` : ""}`, "",
    `${read.length} READ tools of ${tools.length}: ${Object.entries(count).map(([k, n]) => `${n} ${k}`).join(", ")}`, "",
    "| tool | verdict | OSD | oracle |", "|---|---|---|---|",
    ...rows.map((r) => `| ${r.tool} | ${r.verdict} | ${r.osd ? (r.osd.ok ? "ok" : r.osd.answer.replaceAll("|", "\\|")) : r.note} | ${r.oracle ? (r.oracle.ok ? "ok" : r.oracle.answer.replaceAll("|", "\\|")) : ""} |`)].join("\n");
  writeFileSync(join(out, "report.md"), md + "\n");
  log(`adt-mcp-matrix: ${Object.entries(count).map(([k, n]) => `${n} ${k}`).join(", ")}; report in ${out}`);

  // the verdicts only, tool by tool: no answer text, nothing of the oracle's
  const verdicts = Object.fromEntries(rows.map((r) => [r.tool, r.verdict]));
  if (argv.includes("--update-expected")) {
    if (!Object.values(ready).every(Boolean)) { log("adt-mcp-matrix: a side's fixtures failed; not writing the expectation"); return 2; }
    // --only updates those tools and keeps the rest of the expectation
    const before = existsSync(EXPECTED) ? JSON.parse(readFileSync(EXPECTED, "utf8")) : {verdicts: {}};
    const measured = option(argv, "--measured") ?? before.measured ?? "";
    const merged = only.size ? {...before.verdicts, ...verdicts} : verdicts;
    writeFileSync(EXPECTED, JSON.stringify({client: "vsp", mode: "expert", oracle: oracleName ?? null, measured, verdicts: merged}, null, 1) + "\n");
    log(`adt-mcp-matrix: wrote ${EXPECTED}`);
    return 0;
  }
  if (existsSync(EXPECTED)) {
    const expected = JSON.parse(readFileSync(EXPECTED, "utf8")).verdicts;
    // a tool that was pass and is missing from a full run is a regression too
    // (renamed or reclassified by vsp); a run with --only judges its tools only
    const worse = Object.entries(expected).filter(([t, v]) => v === "pass" && (verdicts[t] ? verdicts[t] !== "pass" : !only.size));
    const better = Object.entries(verdicts).filter(([t, v]) => v === "pass" && expected[t] && expected[t] !== "pass");
    for (const [t] of worse) log(`  regression: ${t} was pass, now ${verdicts[t] ?? "not run"}`);
    for (const [t] of better) log(`  now passes: ${t} (was ${expected[t]}); --update-expected to keep it`);
    return worse.length ? 1 : 0;
  }
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("adt-mcp-matrix.mjs")) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(`adt-mcp-matrix: ${e.stack ?? e}`); process.exit(2); });
}
