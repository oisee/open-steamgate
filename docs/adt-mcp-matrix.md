# MCP-to-ADT clients against OSD: the matrix

How much of an MCP client for ADT works against OSD, tool by tool, measured
against a real system as the oracle. The first client is
[vsp](https://github.com/oisee/vibing-steampunk), the one CI already drives
(`docs/adt-lifecycle.md`). That job covers 5 of vsp's tools; this matrix covers
every tool vsp classes as READ.

## Run it

```sh
node tools/adt-mcp-matrix.mjs --osd http://127.0.0.1:3030                 # OSD alone
node tools/adt-mcp-matrix.mjs --osd http://127.0.0.1:3030 --oracle a4h \
  --oracle-url <url> --oracle-env .local/<user>.env                       # against an oracle
node tools/adt-mcp-matrix.mjs ... --only GetSource,SearchObject            # some tools
node tools/adt-mcp-matrix.mjs ... --update-expected --measured "<when, what>"  # accept the result
```

- **The client** is vsp in expert mode (151 tools; `VSP` names the binary).
- **The tool classes** (READ / MUTATE / EXECUTE) are vsp's own. They are read
  from `internal/mcp/readonly_classes_test.go`, a test that fails on any
  unclassified tool. Without `--classes` the file is fetched from vsp's `main`.
- **The fixtures** are created on each side in `$TMP` through vsp and deleted
  at the end: a class with a unit test, a program and an interface, under one
  suffix (`ZCL_OSD_MX_nnnn`). If a side's fixtures fail, nothing is measured
  and the run exits 2. A run against a side whose fixtures failed would turn
  every refusal into a verdict.
- **The oracle's logon** is the vsp entry of `.mcp.json` (or of
  `--mcp-config <file>`) that names the system. `--oracle-url` replaces its address and `--oracle-env` its password.
  One request checks the logon before vsp starts. A run that repeats a wrong
  password locks the user: it did on 2026-12-16, and the user had to be
  unlocked by hand. A refused logon later in the run (vsp's "authentication
  failed (401)") stops it at once, cleanup included.
- **The report** with the answers' text stays in `--out`
  (`.local/adt-mcp-matrix/`), because it holds the oracle's replies. Only the
  verdicts are tracked, in `test/fixtures/adt-mcp-matrix.expected.json`.

## Verdicts

| verdict | meaning |
|---|---|
| pass | both sides answered |
| gap | the oracle answered and OSD did not: OSD's to fix |
| osd-only | OSD answered and the oracle did not: worth a look |
| unmeasured | both refused: the tool needs state the run does not set up (a debug session, a transport), or vsp's own safety settings block it |
| no-fixture | a required parameter this harness has no value for yet |

A run with an expectation present exits 1 when a tool that was `pass` is not
`pass` any more, and names any tool that newly passes.

"Answered" means vsp did not return an error. Whether the answer is the
same as the oracle's is not compared yet.

## Measured, 2026-12-16

(The release, before the work of 2026-12-17 below.) The system was `osd` from release `vscode-stable-v0.7.3140`, against an A4H
2023 container as the oracle. 96 of vsp's 151 tools are READ.

| | tools |
|---|---|
| pass | 37 |
| gap | 19 |
| unmeasured | 13 |
| osd-only | 1 (`DebuggerListen`: the oracle's RFC transport was not set up) |
| no-fixture | 26 |

The 19 gaps of that run were 404s, by ADT area (each later section says which have closed):

| area | vsp tools |
|---|---|
| code intelligence | `CodeCompletion`, `FindDefinition`, `FindReferences` |
| call graph, built on where-used | `AnalyzeCallGraph`, `GetCallGraph`, `GetCalleesOf`, `GetCallersOf` |
| ATC | `GetATCCustomizing`, `RunATCCheck` |
| API release state | `GetAPIReleaseState` |
| pretty printer | `PrettyPrint`, `GetPrettyPrinterSettings` |
| traces, SQL trace | `ListTraces`, `ListSQLTraces`, `GetSQLTraceState` |
| UI5 repository | `UI5ListApps` |
| vsp's WebSocket bridge (ZADT_VSP) | `GetTextElements`, `GetVariants`, `GitTypes` |

The last row is vsp's own server part on the system (`ZADT_VSP`), not an
ADT route. The three tools have passed since 2026-12-23, when it began to
run here as `packs/vsp` (see "VSP bridge" below).

## Measured, 2026-12-17

Gaps closed since the release: 6 of the 19. There was no oracle in this run,
which was OSD alone on the branch of go to definition, on top of `main`.

| gap closed | how |
|---|---|
| `FindReferences`, `GetCallersOf`, `GetCallGraph` | Where-used is served on a release. ADT runs in the serving child by default, so the router has the cross-reference tables (#1052). |
| `AnalyzeCallGraph`, `GetCalleesOf` | The cross-reference tables have the `DIRECT` and `PROG` columns that vsp selects (#1051). |
| `FindDefinition` | `POST navigation/target` is served by `ZCL_OSD_ADT_NAVIGATION`. Its answer shape and the column base (from 0) were measured on A4H first. |

What go to definition resolves, and what it refuses:

- **Searched by scope, in this order:**
  1. the block around the cursor (METHOD, FORM, FUNCTION, MODULE);
  2. the parameters of that method, in its own METHODS statement;
  3. for `METHOD intf~m`, the parameters in the interface's source;
  4. the class the cursor is in, and the program around every class.

  Several classes in one source (a test include, a program with local classes) each keep their own attributes, parameters and methods. `ME->name` and `<own class>=>name` search only step 4. `X=>name` and `X~name` are looked up in X's source. A bare name declared nowhere goes to the global object of that name only where a type or an object stands: after `TYPE`, `REF TO`, `INTERFACES`, `FROM`, `NEW`, `CAST`, `CATCH` or `RAISING`, or in front of `=>` or `~`.
- **Keywords.** An opening keyword (`METHOD`, `IF`, `LOOP`, …) goes to its closing statement within its block, as on A4H. A word the scanner calls a keyword (`RESULT`, `NAME`) resolves where it is declared.
- **Refused with a 400 `NavigationFailure`:**
  - a structure component (`ls_row-field`);
  - a name reached through a variable (`lo_obj->name`);
  - a name inherited from a superclass, and inside a `REDEFINITION` a name the method itself does not declare (its parameters are the superclass's);
  - a FORM's USING and CHANGING parameters and a function module's parameters (they are declared in comments), even when a table has the same name;
  - a keyword that opens nothing and is declared nowhere.

  The resolver reads words (`ZCL_OSD_ABAP_TOKENS`), not the grammar. A wrong place answered with a 200 is worse than a refusal, so where the words do not settle it, it refuses.

The pass count is 43 in `test/fixtures/adt-mcp-matrix.expected.json`, where the oracle's classes are kept. A run without an oracle counts 44, because there `DebuggerListen` counts as a pass and not as osd-only.

## Measured, 2026-12-18

The pretty printer and its settings now answer: vsp `PrettyPrint` and `GetPrettyPrinterSettings` pass. The expected file counts 45 passes; a run without an oracle counts 46, for the `DebuggerListen` reason above.

- `GET /sap/bc/adt/abapsource/prettyprinter/settings` answers A4H's document byte for byte. `PUT` keeps the settings per ADT logon user (`ZOSD_ADT_PPSET`); a style ADT does not name is a 400.
- The answer is parsed again and compared with the source: the kind of every statement and its tokens, with case ignored outside literals. If anything else moved, the answer is the case change alone, and if even that differs, the source comes back unchanged. On the 523 sources of this tree the full answer passed every time.
- Native SQL (`EXEC SQL`, an AMDP body) is left exactly as it is, trailing blanks included, and the guard compares it as text.
- A fallback is not silent: the response carries `X-OSD-Pretty: fallback: case` or `fallback: none`.
- `POST /sap/bc/adt/abapsource/prettyprinter` formats with the host's `PRETTY` command (`tools/osd-pretty.mjs`). That command uses abaplint's parser and indentation, plus what A4H does on top of them:
  - names keep their case under `keepIdentifier`;
  - continuation lines move with their statement;
  - `DATA:` / `TYPES:` chains align at the colon;
  - a `"` comment line goes to the next statement's indentation;
  - `"#EC` sits in column 57;
  - an event gets a blank line above it;
  - lines end in CRLF.
- On the 25 sources measured on A4H (`test/fixtures/adt-prettyprinter-a4h.json`) the answer is byte-equal 24 times. The exception is a macro body (`DEFINE`): A4H indents it and fixes its case, and here it is left alone.
- On osgo the settings answer, but the formatting is refused as not supported, because the Go store has no `PRETTY`.

### Code completion

vsp `CodeCompletion` now passes, so the expected file counts 46 passes, and a run without an oracle counts 47.

- `POST /sap/bc/adt/abapsource/codecompletion/proposal?uri=<source>#start=l,c` answers A4H's `asx:abap` list, one `SCC_COMPLETION` row per name, with nineteen fields in A4H's order. `POST …/insertion?patternKey=k` answers the text the name puts in, as `text/plain`.
- The names come from the host's `COMPLETE` command (`tools/osd-complete.mjs`). abaplint has no completion of its own, but it has the scope of every object. The command asks those scopes what is visible at the cursor, with the editor's unsaved source standing in for the file in the registry of the whole tree.
- The statement being typed is not ABAP yet, so it is blanked first, keeping every position. If what remains has no structure (an `IF` typed from the top, without its `ENDIF`), the text after it is dropped and the open blocks are closed.
- What it offers:
  - `x-`: the components of x;
  - `x->`: attributes, then methods; private ones only from inside the class;
  - `x=>`: the static members;
  - a word alone: the variables, then statement keywords when it is the statement's first word;
  - after `TYPE`: the types in scope, the built-in types, and the tree's DDIC and classes;
  - after `WITH KEY`, `WHERE` and `SORT … BY`: the row's components;
  - more than 50 names: the list is cut with A4H's `@end` row.
- An insertion is:
  - a variable in lower case;
  - a keyword as it is;
  - a method call as A4H's pattern: `run( iv =  ).`, or one section per kind of parameter with the optional ones as comment lines.
- Measured against A4H on 24 cursor positions and 6 insertions (`test/fixtures/adt-codecompletion-a4h.json`): 23 lists and all 6 insertions are equal. The 24th is a `TYPE` position, where A4H also lists 51 DDIC types of its own system.
- Keywords are offered only where a statement starts, so not after the colon or a comma of a chain. Inside a string template's `{ }` it is code again.
- After `]` or `)` (`lt[ 1 ]-`, `get( )->`, `NEW x( )->`) nothing is offered: the expression is not evaluated, and no names is better than the wrong ones.
- Which text has a structure is decided on a parse of the file alone, so a completion swaps the shared registry's file once, as a CHECK with a source does. The cost is the same: the readers of that object are parsed again.
- Not yet served:
  - names through an interface (`intf~m`);
  - the class's own methods as bare words.
  - inside a function module: the group's file is its XML, so the module is completed on its own, without the group's globals, and with no names yet;
  - hyphenated keywords (`MOVE-CORRESPONDING`, `CLASS-DATA`) typed past their hyphen.
- On osgo completion is a known gap, for the same reason as the formatting: the Go store has no `COMPLETE`.

### Element info (hover)

ABAP FS's `editor.elementinfo` now passes.

- `POST /sap/bc/adt/abapsource/codecompletion/elementinfo?uri=<source>#start=l,c`, with the unsaved source as the body, answers one `abapsource:elementInfo` (`application/vnd.sap.adt.elementinfo+xml`): the name's kind (`PROG/PD` data, `PROG/PY` type, `PROG/PL` class, `PROG/PLM` method, `PROG/PLA` attribute, `PROG/PU` form), its properties in A4H's order, its ABAP Doc, and its members as child entries (a method's parameters with their `@parameter` text, a class's visible methods and then attributes, each sorted by name, a form's parameters, a structured type's components).
- What the name is comes from the host's `ELEMENTINFO` command (`tools/osd-elementinfo.mjs`), over abaplint's LSP lookup in the registry of the whole tree. A structure component, a parameter named at a call and a built-in type after `TYPE` are found by this module.
- A keyword answers empty properties; a built-in function, an operator, blank or a statement abaplint does not know answers 200 with an empty body, as A4H does for the first three.
- A4H sent the answer without a content type. This sends `application/vnd.sap.adt.elementinfo+xml; charset=utf-8`, the type A4H names when it refuses an `Accept` (406).
- A source that does not parse (an unfinished statement, an `IF` without its `ENDIF`, a `METHOD` without its `ENDMETHOD`, anywhere in the file) is repaired first, keeping every position before the cursor: unknown statements and ones that swallowed a closing statement are blanked; a block left open is closed right before the closer of its parent, before the next class, interface, form or method, or at the end of the file; a closer without an opener is blanked; the cursor's own unfinished statement keeps the name under the cursor as `WRITE name.`. Not repaired: an `IF` left open inside another `IF` is closed at the outer one's `ENDIF`, and `ELSE`/`WHEN`/`CATCH` are not checked against their block.
- The type texts of tables (kind, row and primary key), ranges and generic types are not measured: the A4H cases have none of them, so their spelling is a guess, like the class source kinds below.
- A function module's source answers empty: the URI names the group, and the module is not a file of its own in the registry (the same limit as completion).
- Measured against A4H on 20 cursor positions in a program (`test/fixtures/adt-elementinfo-a4h.json`): all 20 are byte-equal.
- Not measured: the kinds in a class or interface source. `CLAS/OC`, `INTF/OI`, `CLAS/OM`, `CLAS/OA` and `CLAS/OT` (and `PROG/PN` for a local interface) are guesses, listed in the module.
- On osgo element info is a known gap: the Go store has no `ELEMENTINFO`.

### Type hierarchy

ABAP FS's `editor.typehierarchy` now passes.

- `POST /sap/bc/adt/abapsource/typehierarchy?uri=<source>#start=l,c&type=superTypes|subTypes` answers one `hierarchy:info`: an `origin` (the type, and `methodName` on a method) and the entries, the origin first and every other with the `parentUri` of the entry it hangs under. An entry points at the name in its definition, `#start=line,column` with the column 0-based; a local class is `CLAS/OCL`, a local interface `CLAS/ON`, named `LCL_A (PROGRAM)`; `package_ref` is the object's package from the tree.
- `superTypes` walks up (a class's superclass and interfaces, an interface's included interfaces), `subTypes` down (subclasses; for an interface the interfaces including it and the classes implementing it). The walk is breadth first, and a node's neighbours are taken last-defined first: of two subclasses the later one comes first, the next level after; a class's interface comes before its superclass.
- On a method the entries point at each class's `METHOD` block (`METHOD lif1~m` for an interface's method). On a call (`lo->run( )`) the origin is the static type of `lo`, not the class declaring the method; on `METHOD lif1~m` the origin is the interface. A class below without the method points at its definition without `hasDefOrImpl`; an interface below without it has no URI; an interface above points at the method as the class it hangs under sees it, or has no URI under another interface. An entry under one without a URI has no `parentUri`.
- Without a `type` parameter the answer is subTypes with the origin last, as A4H; an explicit empty `type=` is taken as none. The value is compared without case and any other value is subTypes (neither measured).
- A keyword, the program name, or anything not a type or a method is 200 with an empty body. A4H sends no content type, and neither does this.
- A4H reads the saved source, not the body: the same queries on a source that was not saved answered empty every time. So the route reads the tree's stored source. Two differences, stated: for an object the tree does not hold the body is answered from, where A4H answers an unsaved object empty; and a saved object whose buffer was edited is answered from the stored text at the buffer's coordinates (an extrapolation).
- Local classes in a program's `INCLUDE`s are followed (the include's URI). A cursor inside an include walks from its main program (the first by name that includes it), so a sibling include's classes are seen, and local names carry the main program. Both are guesses.
- Neighbours that mix local and global types (not measured): one list, locals in source order then globals by name, taken from the end, so the globals come first by name Z to A, then the locals last-defined first.
- A global class or interface named at `TYPE REF TO` is an origin like a local one.
- The names and relations come from the host's `TYPEHIER` command (`tools/osd-typehierarchy.mjs`) over abaplint's file information of the whole tree (definitions, `INHERITING FROM`, `INTERFACES`, `METHODS`, the `METHOD` blocks); what the cursor is on comes from abaplint's lookup, and a method's own name in `METHODS` (also a `REDEFINITION`) or `METHOD` is found by the module.
- Measured against A4H on two programs (`test/fixtures/adt-typehierarchy-a4h.json`): 20 cases on a local interface and four local classes, 13 more on two interfaces (one including the other), siblings defined out of order, a class with a superclass and an interface, a call through a reference, `METHOD lif1~m` and a request without `type`. All 33 are byte-equal.
- Not measured, so guesses listed in the module: global classes and interfaces (`CLAS/OC`, `INTF/OI`, the name without brackets, the object's own source URI), a class above without the method, local classes of a global class or of an include, abstract methods, and the order between local and global subtypes.
- On osgo the type hierarchy is a known gap: the Go store has no `TYPEHIER`.

## Measured, 2026-12-18: ATC

vsp `GetATCCustomizing` and `RunATCCheck` now pass (`ZCL_OSD_ADT_ATC`): two more passes in the expected file.

- The checks are this tree's own abaplint rules (`abaplint.jsonc`), not A4H's SLIN or code inspector. The host's `ATC` command (`tools/adt-atc.mjs`) reads the same registry a CHECK uses, one issue per finding, with:
  - the rule's key as check id and message id;
  - the rule's title as check title;
  - the rule's severity as priority: error 1, warning 2, info 3, as A4H numbers them.
- `GET /sap/bc/adt/atc/customizing` names the variant (`OSD_ABAPLINT`) and two exemption reasons. `POST …/worklists` answers a new id as `text/plain`.
- `POST …/runs?worklistId=` answers `FINDING_STATS` as errors,warnings,infos. A worklist id a client makes up (ABAP FS sends `DEFAULT`) becomes a worklist of that name.
- `GET …/worklists/<id>` lists the objects of the last run and their findings, in A4H's elements and attributes (`test/fixtures/adt-atc-a4h.json`, `test/adt-atc.mjs`). The worklist keeps its objects (`ZOSD_ADT_ATCWL`). Reading it asks the host again, so the findings are those of the source as it is now.
- A finding's location is the source and the line (`…/source/main#start=7`, or the class include). A4H gives the line alone too.
- Not served: exemptions, quick fixes, and a finding's documentation.
- An object the run names and this system does not know is a 404, not a clean result. A class and its include are one object, checked once.
- One rules run covers all the objects of a request.
- On osgo the customizing and a new worklist answer. A run, and reading a worklist that has objects, are known gaps, because the Go store has no `ATC`.
- vsp reads a location as `#start=line,column`, so it shows line 0 for ours, as it does for A4H's `#start=7`.

## Measured, 2026-12-18: API release state

vsp `GetAPIReleaseState` now passes (`ZCL_OSD_ADT_APIRELEASE`): one more pass in the expected file.

- `GET /sap/bc/adt/apireleases/<object uri>` answers A4H's `ars:apiRelease`. The URI may be escaped (`%2fsap%2f…` as A4H's own links write it, `%2F` as vsp's `url.PathEscape` does) or already decoded by a front.
- A4H answers 200 for any object, so this does too (`test/fixtures/adt-apirelease-a4h.json`, ABAP Unit `ltcl_apirelease`, byte for byte):
  - an object this tree may change gets A4H's answer for its own `$TMP` class: the C1 and C4 contracts, not released, and what can be created;
  - an object the tree does not have, or one it carries from a library, gets A4H's answer for an object it does not know: no contracts, nothing can be created.
- The tree holds no release contracts of SAP's, so it claims none for SAP's names.
- Not served: a contract's own URI (`…/c1`, `…/validationrun`), and creating or changing a contract.
- Only a class is measured. Every other type gets a class's behaviour and contracts, which is a guess: A4H very likely answers a program or a CDS view differently.
- A URI whose collection this system does not know is a 404. A4H answers 200 for anything.

## Measured, 2026-12-19: traces

vsp `GetSQLTraceState`, `ListSQLTraces` and `ListTraces` now pass (`ZCL_OSD_ADT_TRACES`): three more passes in the expected file.

- The answers have A4H's shapes and content types (`test/fixtures/adt-traces-a4h.json` with the host, the times and the STMC system id replaced; ABAP Unit `ltcl_traces`; conformance Y1-Y5).
- `GET st05/trace/state` is one instance, `<sy-host>_<SID>_00`. Only the SQL type can be on. It is the host's trace ring (`DESTINATION 'SQLTRACE'`), the one the ST05 page switches. The other seven types are always off. The ring does not record when it was switched, so `modificationDateTime` is `1970-01-01T00:00:00Z` and `modificationUser` is empty. Without the destination (a system, or a host without the ring) the SQL trace reads as off. The Go host does not compile the call: it replaces the method's TRY block with a stub that raises, so the state route dumps there and Y1 is a known gap.
- `GET st05/trace/directory` is a link, as on A4H, where 7.58 lists no traces there. It points at this system's ST05 page, `/sap/bc/osd/st05/`, and the link is relative because a route does not see the scheme the client used. `user` and `$top` change nothing, as on A4H. A PUT or POST that would switch the trace is not served (404 from the host), since vsp only reads.
- `GET runtime/traces/abaptraces` and `.../requests` are A4H's empty feeds, with this system's SID and the current UTC time. The list is always empty because this system records no ABAP runtime trace. `GetTrace` therefore has nothing to read.
- `GET .../abaptraces/parameters` is a 405, as on A4H. The collections are not in discovery yet.

## VSP bridge

vsp's `GetTextElements`, `GetVariants` and `GitTypes` do not go through ADT.
vsp opens a WebSocket to its own server part on the system, the APC
application `ZADT_VSP`, at
`ws(s)://<host>/sap/bc/apc/sap/zadt_vsp?sap-client=NNN`, waits up to 5 s
for a `welcome` frame, and then sends JSON text frames
`{id, domain, action, params, timeout}`. The answers are
`{id, success, data | error: {code, message}}`.

This system runs that server part as vsp ships it, in `packs/vsp`. The
pack does not reimplement it. The manifest fetches `src/` of
[oisee/vibing-steampunk](https://github.com/oisee/vibing-steampunk) at
commit `ef90a076` (MIT) into `packs/vsp/upstream/`. Run
`node tools/osd-fetch.mjs vsp` (CI fetches every pack). A second source fetches only vsp's `LICENSE` into `packs/vsp/upstream-root/`, for the licence notices. The SAPC object
mounts the handler at the same path as on a system (`tools/osd-icf.mjs`,
`tools/osd-apc.mjs`), with `cl_apc_wsp_ext_stateful_base` from
open-abap-apc. The upgrade checks no credentials. vsp's basic
authentication or session cookie is accepted and ignored, as on every
route of this system.

Taken as is: the handler `ZCL_VSP_APC_HANDLER` (welcome, framing, routing,
`system.ping`), `ZCL_VSP_UTILS` and `ZIF_VSP_SERVICE`. The overlay in
`packs/vsp/src` is the diff. Every change keeps vsp's wire format.

| object | why |
|---|---|
| `ZCL_VSP_REPORT_SERVICE` | It keeps upstream's `getTextElements` and `getVariants` with two changes. The text pool is read through `ZCL_OSD_TEXTPOOL`, because `READ TEXTPOOL` is a transpiler todo that throws a JavaScript error no `CATCH` takes, and that would close the socket. A selection text gets back the 8 flag characters that abapGit drops, so upstream's strip still works. A selection text that references the dictionary comes back as its placeholder `.`: vsp does not resolve the field label, and neither does a system's `READ TEXTPOOL` (not measured on A4H). `runReport`, `getJobStatus` and `getSpoolOutput` need XBP jobs, the spool and `INDX`, and `setTextElements` needs `INSERT TEXTPOOL`. These four answer `NOT_AVAILABLE`. |
| `ZCL_VSP_GIT_SERVICE` | Upstream asks `ZCL_ABAPGIT_OBJECTS=>SUPPORTED_LIST`, which needs all of abapGit. `getTypes` answers `ZCL_OSD_ADT_TYPES=>all( )`, the fixed list ADT's object types come from (17 types). `INCL` is left out, because abapGit serializes an include as a `PROG` and has no type of its own for it. The list is sorted and answered as `{count, types}`. The other git actions answer `NOT_AVAILABLE`. |
| `ZCL_VSP_RFC_SERVICE`, `_DEBUG_`, `_AMDP_` | The handler creates these statically, so stubs keep their domains, and every action answers `NOT_AVAILABLE`. |
| `VARID` (table), `CL_ABAP_DOCU`, `CX_ABAP_DOCU_CONVERSION`, `ABAPDOCU_HTML_TAB` | These are stand-ins. `VARID` has the four columns `getVariants` reads. The keyword documentation is not here, so `system.get_abap_help` answers `found: false`. |
| `ZOSD_VSP_TEXTS` + `data/varid.tabu.json` | A report with a text pool and two variants, for the test. |

Excluded from the fetch: the transport service (optional upstream, so the
handler answers `UNKNOWN_DOMAIN`), the AMDP test class, `ZCL_VSP_TADIR_MOVE`,
and the job and test programs.

One runtime change was needed. On a system, `bind_amc_message_consumer` to an
AMC application that does not exist raises `CX_APC_ERROR`. The handler
catches that for `ZVSP_TRANSPORT` and `ZVSP_GIT` and announces
`push: false`. open-abap-apc remembered the binding unchecked, and the
host's subscribe then failed after `on_start`, so the upgrade answered 503.
`tools/osd-amc.mjs` now refuses the binding when it is made.

Test: `test/vsp-bridge.mjs` opens the socket the way vsp does and checks the
welcome, the three actions in vsp's Go shapes, and an action or domain that
is not served. Measured 2026-12-23 on i10 (osg-builder): vsp v2.62.1, run by the
harness against a build with the pack, answers all three tools over the
socket. The run, with the oracle, counted 56 pass, 14 gap and 26
no-fixture. The expected file counts differently, because it records
verdicts carried over from the earlier runs: it now has the three as `pass`,
55 pass and 1 gap against 52 and 4 on `main` (26 no-fixture, 13 unmeasured
and 1 osd-only on both).

## Next

- Values for the 26 no-fixture tools: a table, a CDS view, a function group,
  a message class.
- The MUTATE and EXECUTE tools, in `$TMP`, with the deletion checked by 404.
- The same matrix for other MCP clients for ADT. The route log on the server
  side is the measure there, independent of the client.
- A nightly, non-blocking CI job once an oracle is reachable from CI.
