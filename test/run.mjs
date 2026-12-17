// The way a server is started: the workbench shape by default (test/start.mjs
// explains the two), unless STG_SERVE says otherwise. A suite that wants the
// old inline shape calls startServer() itself and never comes through here.
process.env.STG_SERVE ??= "child";
// and the rows in a real file, so they survive a recycle and a crash: the
// file client of tools/sqlite-file-client.mjs, at .local/db/osd.sqlite
// unless STG_DB_PATH says where. STG_DB=sqlite asks for the in-memory one.
process.env.STG_DB ??= "file";
// and the ADT front in the serving child, beside the system's own tables
// (option B, docs/adt-abap-port/port-plan.md B5; Alice 2026-10-03: a 2-3 s
// ADT stall during a recycle is acceptable). Without it the parent runs a
// reduced kernel that has no cross-reference, so where-used and the include's
// main programs were not even routed: vsp's FindReferences and call graphs
// answered 404 against a release, while CI's ADT lifecycle, which sets this,
// was green. OSD_ADT_ONE_RUNTIME=0 is the way back. Child mode only: inline
// there is no child, and the switch would claim a generation and a STORE
// bridge that do not exist.
if (process.env.STG_SERVE === "child") process.env.OSD_ADT_ONE_RUNTIME ??= "1";
const {startServer} = await import("./start.mjs");
startServer();
