#!/usr/bin/env node
// `osd mcp`: an MCP server (stdio) for the parts of a running system that
// ADT has no route for -- which generation is serving, the short dumps, the
// requests nothing answered, a bounded SELECT, a classrun, and the texts,
// variants and object types vsp reads over its own WebSocket. Everything ABAP
// (read, write, activate, search) stays with an ADT MCP client such as vsp,
// which the VS Code extension registers beside this one; this server does not
// repeat a single ADT tool (docs/osd-mcp.md).
//
//   osd mcp [--url http://127.0.0.1:3030]       (or OSD_URL, or STG_PORT)
//
// It is a thin front: each tool is one request to an /osd/* door of the
// system (or to /sap/bc/osd/vsp/, the ABAP of packs/vsp), and the answer is passed on as JSON text. No SDK: MCP over stdio
// is newline-delimited JSON-RPC, and the four methods it needs fit here.
import {createInterface} from "node:readline";

const PROTOCOL = "2025-06-18";
// the versions this server speaks (tools only, nothing version-specific);
// a client asking for another gets the latest and decides
const PROTOCOLS = ["2024-11-05", "2025-03-26", "2025-06-18"];
const MAX_ROWS = 1000;

/** The tools, by name: their schema, and the request each one makes. */
export const TOOLS = {
  osd_status: {
    description: "Whether the local OSD system is ready, which build generation it serves, its work process (held, waiting) and the warm compiler's state. Call this first when something looks stale or slow.",
    inputSchema: {type: "object", properties: {}},
    annotations: {readOnlyHint: true},
    request: () => ({path: "/osd/serving"}),
  },
  osd_dumps: {
    description: "The short dumps (runtime errors) the system collected, newest first: the exception, where it was raised and the ABAP call stack. Look here after a request or a unit test failed with a 500.",
    inputSchema: {type: "object", properties: {limit: {type: "integer", minimum: 1, maximum: 200, description: "at most this many, newest first (default 20)"}}},
    annotations: {readOnlyHint: true},
    request: () => ({path: "/osd/dumps"}),
    // /osd/dumps answers newest first already (tools/osd-serve.mjs)
    shape: (body, args) => Array.isArray(body) ? body.slice(0, Math.max(1, Math.min(Number.isFinite(Number(args.limit ?? 20)) ? Number(args.limit ?? 20) : 20, 200))) : body,
  },
  osd_not_served: {
    description: "Requests that reached the system and found no implementation (an ADT route, an OData operation, an ICF path), with how often each came. Tells you whether a failure is your code or a part of OSD that does not exist yet.",
    inputSchema: {type: "object", properties: {}},
    annotations: {readOnlyHint: true},
    request: () => ({path: "/osd/not-served"}),
  },
  osd_sql: {
    description: "Run one SELECT (Open SQL or SQL) against the system's own database and get the rows. Read-only: anything but a single SELECT is refused by the system.",
    inputSchema: {type: "object", required: ["sql"], properties: {
      sql: {type: "string", description: "one SELECT, e.g. SELECT mandt, mtext FROM t000"},
      max: {type: "integer", minimum: 1, maximum: MAX_ROWS, description: `at most this many rows (default 100, at most ${MAX_ROWS})`},
    }},
    annotations: {readOnlyHint: true},
    request: (args) => ({path: "/osd/sql", body: {sql: String(args.sql), max: Math.min(Number(args.max ?? 100), MAX_ROWS)}}),
  },
  osd_classrun: {
    description: "Run a class that implements IF_OO_ADT_CLASSRUN (its MAIN method) in the serving system and get what it wrote to OUT. The class must be active; this runs code, and what it writes to the database stays.",
    inputSchema: {type: "object", required: ["name"], properties: {name: {type: "string", description: "the class name, e.g. ZCL_MY_RUN"}}},
    annotations: {readOnlyHint: false, destructiveHint: false},
    request: (args) => ({path: "/osd/classrun", body: {name: String(args.name).toUpperCase()}}),
  },
  // The three READ actions of vsp's own server part (packs/vsp), from the
  // same ABAP services its WebSocket calls (docs/adt-mcp-matrix.md, VSP bridge)
  osd_text_elements: {
    description: "The text elements of a report: its selection texts (by parameter name) and text symbols (by number). A selection text that takes its label from the dictionary reads \".\".",
    inputSchema: {type: "object", required: ["program"], properties: {
      program: {type: "string", maxLength: 40, description: "the program name, e.g. ZMY_REPORT"},
      language: {type: "string", maxLength: 1, description: "one-letter SAP language key, E or D and not EN or DE (default: the system's)"},
    }},
    annotations: {readOnlyHint: true},
    request: (args) => ({path: vsp("report/getTextElements", {program: args.program, language: args.language})}),
  },
  osd_variants: {
    description: "The variants of a report: their names and whether each is protected.",
    inputSchema: {type: "object", required: ["report"], properties: {report: {type: "string", maxLength: 40, description: "the report name, e.g. ZMY_REPORT"}}},
    annotations: {readOnlyHint: true},
    request: (args) => ({path: vsp("report/getVariants", {report: args.report})}),
  },
  osd_object_types: {
    description: "The object types (CLAS, INTF, PROG, ...) this system's ADT side works with, sorted. An include counts as a PROG.",
    inputSchema: {type: "object", properties: {}},
    annotations: {readOnlyHint: true},
    request: () => ({path: vsp("git/getTypes")}),
  },
};

/** A READ action of packs/vsp; a parameter nobody gave is left out, so the
 *  service itself says which one is missing. */
function vsp(action, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  return `/sap/bc/osd/vsp/${action}${query.size ? `?${query}` : ""}`;
}

export function baseUrl(argv = [], env = process.env) {
  const i = argv.indexOf("--url");
  const url = i >= 0 ? argv[i + 1] : env.OSD_URL ?? `http://127.0.0.1:${env.STG_PORT ?? "3030"}`;
  return String(url).replace(/\/+$/, "");
}

/** One tool call: the MCP result, never a throw. */
export async function callTool(url, name, args = {}, fetchImpl = fetch) {
  const tool = TOOLS[name];
  if (!tool) throw Object.assign(Error(`unknown tool: ${name}`), {rpc: -32602});
  const {path, body} = tool.request(args);
  let answer;
  try {
    answer = await fetchImpl(`${url}${path}`, body === undefined
      ? {signal: AbortSignal.timeout(60000)}
      : {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body), signal: AbortSignal.timeout(120000)});
  } catch (e) {
    return {isError: true, content: [{type: "text", text: `nothing answers at ${url} (${e.cause?.code ?? e.message}). Is the system started? In VS Code: "osd: Start"; elsewhere: osd up.`}]};
  }
  let text;
  try { text = await answer.text(); } catch (e) {
    return {isError: true, content: [{type: "text", text: `${path}: the answer broke off (${e.name === "TimeoutError" ? "timeout" : e.message})`}]};
  }
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = undefined; }
  if (!answer.ok) {
    const why = parsed?.error?.message ?? parsed?.error?.code ?? text.slice(0, 300);
    const hint = answer.status === 404 && parsed === undefined ? " (this system has no such door; an older or a different host?)" : "";
    return {isError: true, content: [{type: "text", text: `${path}: HTTP ${answer.status}: ${why}${hint}`}]};
  }
  const value = tool.shape ? tool.shape(parsed, args) : parsed ?? text;
  return {content: [{type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 1)}]};
}

/** The JSON-RPC answer to one message, or undefined for a notification. */
export async function handle(message, url, fetchImpl = fetch) {
  if (message === null || typeof message !== "object" || Array.isArray(message)) {
    return {jsonrpc: "2.0", id: null, error: {code: -32600, message: "invalid request"}};
  }
  const {id, method, params} = message;
  const reply = (result) => ({jsonrpc: "2.0", id, result});
  if (id === undefined || id === null) return undefined;
  switch (method) {
    case "initialize":
      return reply({protocolVersion: PROTOCOLS.includes(params?.protocolVersion) ? params.protocolVersion : PROTOCOL, capabilities: {tools: {}},
        serverInfo: {name: "osd", version: process.env.OSD_VERSION ?? "0"},
        instructions: "The local OSD system's own state: status, short dumps, unanswered requests, a SELECT, a classrun; a report's texts and variants. For ABAP sources (read, write, activate) use an ADT MCP server such as vsp."});
    case "ping":
      return reply({});
    case "tools/list":
      return reply({tools: Object.entries(TOOLS).map(([name, t]) => ({name, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations}))});
    case "tools/call":
      try {
        return reply(await callTool(url, params?.name, params?.arguments ?? {}, fetchImpl));
      } catch (e) {
        return {jsonrpc: "2.0", id, error: {code: e.rpc ?? -32603, message: e.message}};
      }
    default:
      return {jsonrpc: "2.0", id, error: {code: -32601, message: `method not found: ${method}`}};
  }
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.includes("--help")) {
    process.stdout.write("Usage: osd mcp [--url <system>]\nAn MCP server on stdio for the system's own state (status, dumps, not-served, SQL, classrun, text elements, variants, object types).\n");
    return 0;
  }
  const url = baseUrl(argv);
  const lines = createInterface({input: process.stdin});
  for await (const line of lines) {
    if (!line.trim()) continue;
    let message;
    try { message = JSON.parse(line); } catch {
      process.stdout.write(JSON.stringify({jsonrpc: "2.0", id: null, error: {code: -32700, message: "parse error"}}) + "\n");
      continue;
    }
    // not awaited: a ping is answered while a classrun is still running
    handle(message, url)
      .catch((e) => ({jsonrpc: "2.0", id: message?.id ?? null, error: {code: -32603, message: String(e?.message ?? e)}}))
      .then((answer) => { if (answer) process.stdout.write(JSON.stringify(answer) + "\n"); });
  }
  return 0;
}

// run as a script only by its own file name: inside the binary every
// bundled module shares one import.meta.url, and bin/osd.mjs calls main()
if (/[\\/]osd-mcp\.mjs$/.test(process.argv[1] ?? "")) {
  process.exitCode = await main();
}
