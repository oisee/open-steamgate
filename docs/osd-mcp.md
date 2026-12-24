# `osd mcp`: the system's own state over MCP

The system answers ADT, so an ADT MCP client such as
[vsp](https://github.com/oisee/vibing-steampunk) reads, writes and activates
its ABAP (`docs/adt-mcp-matrix.md` measures how much of vsp works). ADT has
no route for the questions an agent asks about OSD itself: is it up, what
generation does it serve, why did that request end in a 500, does a route
exist at all. `osd mcp` answers those, and three READ questions vsp asks
over its own WebSocket and not over ADT. It does not repeat a single ADT
tool.

```sh
osd mcp [--url http://127.0.0.1:3030]          # the binary
node tools/osd-mcp.mjs [--url ...]               # a checkout
claude mcp add osd-state -- osd mcp --url http://127.0.0.1:3030
```

The VS Code extension registers it by itself as **OSD (system state)**,
beside vsp (`editors/vscode/mcp-provider.js`), run by the editor's own
runtime from the system's home, once that home exists (the first start
makes it; the list is offered again after every start). VS Code asks
before it starts an MCP server, and the script that runs is the home's
own `tools/osd-mcp.mjs`: a home is trusted code, as it is for a start.

Without `--url` it uses `OSD_URL`, then `http://127.0.0.1:$STG_PORT`, then
port 3030.

| tool | door | answers |
|---|---|---|
| `osd_status` | `GET /osd/serving` | ready or not, the serving generation, the work process, the warm compiler |
| `osd_dumps` | `GET /osd/dumps` | the short dumps, newest first (`limit`, default 20) |
| `osd_not_served` | `GET /osd/not-served` | requests nothing implemented, with counts: is it my code or a missing part of OSD |
| `osd_sql` | `POST /osd/sql` | one SELECT against the system's database, at most 1000 rows; anything else is refused by the system |
| `osd_classrun` | `POST /osd/classrun` | `IF_OO_ADT_CLASSRUN~MAIN` of an active class, and what it wrote to `OUT`. It runs code, and the only tool not marked read-only |
| `osd_text_elements` | `GET /sap/bc/osd/vsp/report/getTextElements` | a report's selection texts and text symbols (`program`, `language`) |
| `osd_variants` | `GET /sap/bc/osd/vsp/report/getVariants` | a report's variants, and which are protected (`report`) |
| `osd_object_types` | `GET /sap/bc/osd/vsp/git/getTypes` | the object types the system knows |

The last three doors are ABAP, `ZCL_OSD_VSP_HTTP` in `packs/vsp`. It calls the
same service classes as the `ZADT_VSP` socket (`docs/adt-mcp-matrix.md`, "VSP
bridge") and passes their data on, so an agent without vsp gets the answer
vsp gets. `test/vsp-bridge.mjs` compares the two. Only these three actions are
routed. A system without the pack answers 404.

Each tool is one request to the door. The answer is passed on as JSON
text. A refusal from the system becomes a tool error with the system's own
message, and a system that is not started is reported as such.

No SDK: MCP over stdio is newline-delimited JSON-RPC, and the server needs
four methods (`initialize`, `ping`, `tools/list`, `tools/call`).

## Not yet

- `osd_inactive` / `osd_promote`. Those doors exist only on the Go host
  (OSGo) so far.
- A transport other than stdio.
