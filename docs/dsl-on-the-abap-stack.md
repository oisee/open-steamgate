# The generation DSL: where it stands, and taking it onto the ABAP stack

Status: 2026-12-18. This document takes stock of the DSL (L0–L3, `docs/dsl-l1.md`, `docs/dsl-l2.md`,
`docs/dsl-l3.md`). It records what a real system offers for code templates, which was measured on the
sandbox, and gives the plan for one target scenario: a capture‑and‑apply backend with a Fiori
inspector, generated from the DSL and running inside an ABAP system.

## 1. What exists

| Layer | What it is | Where | Key PRs |
| --- | --- | --- | --- |
| **L0** template engine | `ZCL_OSD_TPL`: a deterministic Mustache subset written in ABAP. Each output line carries a trace back to its template line and its data path. | `src/tpl/`, `docs/abap-templates.md` | [#279](https://github.com/oisee/open-steamgate/pull/279) |
| **L1** typed model | A typed generation model, language profiles (ASCII, 255 columns, trailing blanks), filters that know the model's types, a trace sidecar, generated regions (`check`/`write`/`--trace`) and recipes as build units. | `docs/dsl-l1.md` | [#281](https://github.com/oisee/open-steamgate/pull/281), [#289](https://github.com/oisee/open-steamgate/pull/289), [#293](https://github.com/oisee/open-steamgate/pull/293), [#297](https://github.com/oisee/open-steamgate/pull/297), [#306](https://github.com/oisee/open-steamgate/pull/306), [#308](https://github.com/oisee/open-steamgate/pull/308) |
| L1 consumers | Whole `_MPC` and `_DPC` classes, the DPC's RFC and search-help bodies, SAMC/SAPC files and a report selection screen. All are byte-identical with the hand-written or abapGit-serialised originals. | `docs/dsl-l1.md`, `docs/dsl-l1-rfc-proof.md` | [#388](https://github.com/oisee/open-steamgate/pull/388), [#445](https://github.com/oisee/open-steamgate/pull/445), [#446](https://github.com/oisee/open-steamgate/pull/446), [#322](https://github.com/oisee/open-steamgate/pull/322), [#325](https://github.com/oisee/open-steamgate/pull/325), [#327](https://github.com/oisee/open-steamgate/pull/327) |
| **L2** domain rules | A rule in `*.l2.yaml` becomes a check class, an ABAP Unit proof built from the rule's own examples, and a trace sidecar. The rule language covers joins, `or`/`not`/`exists`/`require`, count, sum, min and max thresholds, typed parameters, date windows, range parameters (`field in $x`), `keys:` and forbid-row rules. | `docs/dsl-l2.md` | [#309](https://github.com/oisee/open-steamgate/pull/309), [#317](https://github.com/oisee/open-steamgate/pull/317), [#321](https://github.com/oisee/open-steamgate/pull/321), [#332](https://github.com/oisee/open-steamgate/pull/332), [#334](https://github.com/oisee/open-steamgate/pull/334), [#344](https://github.com/oisee/open-steamgate/pull/344), [#356](https://github.com/oisee/open-steamgate/pull/356), [#531](https://github.com/oisee/open-steamgate/pull/531) |
| **L3** rule sets | A set of rules in `*.l3.yaml` runs as one unit. See the feature list below. | `docs/dsl-l3.md` | see below |
| Trace format | `osd-trace/1`: a stable trace plus a metadata companion. | `docs/trace-format.md` | [#560](https://github.com/oisee/open-steamgate/pull/560) |
| Packing | `dsl:pack` puts a set and its derived deploy closure into a deterministic abapGit zip. | `docs/dsl-l3.md` "Packing a set" | [#1016](https://github.com/oisee/open-steamgate/pull/1016) |
| Generated proof | `proof: generated` writes one ABAP Unit method per rule and example date. It skips safely when foreign rows are present and deletes only by full key. | `docs/dsl-l3.md` "Generated proof" | [#1017](https://github.com/oisee/open-steamgate/pull/1017) |

L3 features, each proven on the sandbox system with real background jobs:

| L3 feature | PR |
| --- | --- |
| Runner, alert log and trace (slice 1) | [#352](https://github.com/oisee/open-steamgate/pull/352) |
| Mode S (one dialog step) and mode P (one background job per rule), proven on a real system | [#352](https://github.com/oisee/open-steamgate/pull/352) and the following PR |
| Ports and adapters: typed interfaces whose variant is chosen by a binding that is data | [#401](https://github.com/oisee/open-steamgate/pull/401) |
| Set parameters and a pile planner: one run per set and date | [#426](https://github.com/oisee/open-steamgate/pull/426) |
| Stages, filter stages that fill a worklist, a stage gate and a schedule | [#431](https://github.com/oisee/open-steamgate/pull/431) |
| Resilience: the doctor, retries, fuses, a dry run and retention | [#439](https://github.com/oisee/open-steamgate/pull/439) |
| Limits as settings, tunable without a transport | [#447](https://github.com/oisee/open-steamgate/pull/447) |
| Governor: a manual-handling budget per run | [#461](https://github.com/oisee/open-steamgate/pull/461) |
| Simulated twin of a set | [#470](https://github.com/oisee/open-steamgate/pull/470) |
| Chaos profiles for the twin | [#519](https://github.com/oisee/open-steamgate/pull/519) |
| Replay of a night under alternative settings | [#493](https://github.com/oisee/open-steamgate/pull/493) |
| Graph of a set (Mermaid or JSON) | [#494](https://github.com/oisee/open-steamgate/pull/494) |
| Run cockpit: one generated Fiori app per set | [#489](https://github.com/oisee/open-steamgate/pull/489), [#522](https://github.com/oisee/open-steamgate/pull/522) |
| The doctor comes by itself: a daemon, an end-of-job event and a timer | [#524](https://github.com/oisee/open-steamgate/pull/524) |
| Input snapshots: the identity of the data a run saw | [#530](https://github.com/oisee/open-steamgate/pull/530) |
| Bounded concurrency by event release: lanes from `TH_WPINFO`, claim‑commit‑raise, full-key locks | [#533](https://github.com/oisee/open-steamgate/pull/533) |
| An RFC seam for remote alert sinks | [#534](https://github.com/oisee/open-steamgate/pull/534), [#535](https://github.com/oisee/open-steamgate/pull/535) |

The runtime tables are the 18 `ZOSD_L3_*` tables in `src/dsl/`, covering runs, piles, work, stages,
events, alerts, the doctor, budgets, snapshots, settings, run statistics and watches.

### In flight: a lean engine (branch `feat/dsl-lean-engine`)

The renderers no longer boot the whole transpiled system. Instead they load the derived closure of
`ZCL_OSD_TPL`, `ZCL_AJSON` and `ZCL_OSD_DSL_PROFILE`, which comes to **259 objects**:

| Kind | Count |
| --- | ---: |
| CLAS | 127 |
| INTF | 58 |
| DTEL | 35 |
| TABL | 16 |
| TTYP | 16 |
| DOMA | 6 |
| TYPE | 1 |

The closure is transpiled once into a content-addressed cache and runs with no database and no packs.
The result was checked against the full engine: 436 generated files and four pack zips are
byte-identical. The same closure is the natural **DSL kernel package** for a real system (section 3).

## 2. What an ABAP system offers for code templates

The sandbox (release 758) was measured on 2026-09-30.

**Code Composer** (`CL_CMP_COMPOSER`, object type `CMPT`, check transaction `CMP_CHECK`):
- **The language.** It is line-oriented: `$path$` substitutions, `@if … @notinitial|@initial|<literal>`,
  `@else`, `@elseif`, `@table … @line`, `@slot … @end` (a default body wrapped in marker comments), and
  `\` to glue a line to the previous one.
- **Semantics.** Names are case-insensitive, and truthiness follows ABAP INITIAL.
- **Errors.** It reports errors as `CX_CMP_FAILURE`, naming the variable, the template and the line.
- **Where templates live.** They are stored as CMPT objects (abapGit serialises them) or, in practice,
  as ordinary INCLUDEs.
- **Usage.** The full keyword list has 51 `@` keywords. All public templates together use about 10 of
  them, and we measured those 10.

| | Code Composer | ZCL_OSD_TPL |
| --- | --- | --- |
| Runs off-system | no | yes (transpiled, three hosts) |
| Trace per output line | template and line | template, line **and data path** |
| Determinism | not stated | stated and tested |
| Slots filled by the caller, `\` gluing, else/case, compare | yes | no (else via `{{^x}}`) |
| Speed of the same render on the kernel | n/a | 270 ms on the kernel vs ~1.2 s transpiled (≈4.5×) |

`ZCL_OSD_TPL` itself was run **on the kernel**: a copy over abapGit's ajson rendered 10,000 lines in
270 ms. The DSL is therefore not slow by design; it is the transpiled runtime that costs about 4×.

**Writing objects into the system.** The proven route is an abapGit zip: `dsl:pack`, then an offline
import. vsp's `git_import_zip` gained an explicit per-table `acceptDataLoss` for widened `ZOSD_L3_*`
tables (vsp #355 → PR #448). The XCO generation API (`XCO_CP_GENERATION`, public in SAP's XCO
documentation) would let the DSL create DDLS, classes and tables with a transport, from inside the
system. It has **not yet been measured on the sandbox**, so that is step S2 below.

**Decision.** `ZCL_OSD_TPL` stays the one engine, because only it has the data-path trace and the
determinism guarantee. The Code Composer is a source we can **import from**: a converter for the
10-construct subset plus three small engine features (`\` gluing, comparison with a literal, slots as
regions). It is not a second engine. The marker comments of `@slot` are a good model for our
generated regions.

## 3. Taking the DSL onto the stack

| Step | What | Depends on |
| --- | --- | --- |
| S1 | **DSL kernel package**: the 259-object closure of the lean engine as its own package, installed with abapGit. ABAP Unit runs the same golden renders on the system and on OSD. | lean engine merged |
| S2 | **Object writer**: measure XCO generation on the sandbox (create DDLS, CLAS, TABL; transport; activation errors). If it works, `ZCL_OSD_DSL_WRITER` writes rendered sources. Otherwise it writes through abapGit's object layer. | S1 |
| S3 | **Model in ABAP**: the kernel accepts the compiled model as JSON first, so YAML stays outside. A later step moves the L2/L3 compilers into ABAP, in the same gated way (byte-identical with the JS compiler). | S1 |
| S4 | **Trace in tables**: `osd-trace/1` rows in a table, keyed by generated object and line, so that the Fiori app can navigate from output to rule. | S1 |

## 4. Target scenario: capture, inspect, release, apply

This is the shape of a backend that has to be generated from the DSL. The table says what already
exists and what is new.

| Need | Today | New work |
| --- | --- | --- |
| **CDS views** over the business data and over the store and statistics below | CDS runtime, SADL and analytics cubes in OSD (`src/cds`, `docs/cds-*.md`); the DSL does not render DDLS yet | **L1 consumer for DDLS**: a typed model for a view (fields, associations, annotations), a DDLS profile, byte-identity against hand-written views. The `stg-compile` annotation model is reused. |
| **Statistics points**: counters and timings per stage and pile | `ZOSD_L3_RUNSTAT`, run profiles, replay (#493) | `stats:` in the manifest: named measuring points per stage (rows read, flagged, captured, applied, duration). The rows are generated into a stats table, with a cube CDS over it. |
| **Draft store**: captured data held until it is applied | worklists (`ZOSD_L3_WORK`), the dry run, the governor budget, input snapshots | **Capture stage kind**: a generated store table per set, keyed by run, stage and key. Status moves `CAPTURED → RELEASED / REJECTED → APPLIED`, and each row keeps a before image. The **apply stage** runs only on released rows, idempotently and under full-key locks. Retention comes from the existing settings. |
| **Parallel, managed background jobs with event chains and a doctor** | mode P, piles, lanes by event release (#533), end-of-job events, the doctor daemon (#524), fuses, retries, the governor | Wire capture and apply into the stage graph: the apply stage follows release events. The doctor learns two states, a capture without a release past a deadline and an apply that is half done. |
| **Fiori app**: inspect, release, watch | run cockpit per set (#489, #522) | **Inspector**: captured rows by run, stage and status, with the before and after values and the rule and trace that put each row there. Actions: release, reject and apply, in bulk or by selection. A **statistics page**: an analytical list page over the stats cube. |

**Fiori route.** On a real system a RAP business object with draft would give the release workflow
almost for free, but OSD has no managed RAP runtime: EML parses, and nothing runs it. The default is
therefore the route that runs in both places: CDS plus SADL reads, function imports for
release/reject/apply, and Fiori Elements V2, like the cockpit. A RAP variant can be an alternative
renderer of the same model later.

### Slices, in order

1. **Lean engine**: critic, then merge. (`feat/dsl-lean-engine`, done locally.)
2. **L1 DDLS consumer**: CDS views from a typed model, with a profile and a trace.
3. **Capture and apply stage kinds** in L3: the generated store table, the status machine, the release
   gate, apply and the doctor states. The proof runs on OSD and on the sandbox.
4. **Statistics points**: `stats:`, the stats table, the cube CDS.
5. **Inspector app**: the generated Fiori app over (2)–(4), extending the cockpit.
6. **On-stack**: steps S1–S4 above.

Each slice keeps the house rules:
- byte identity, or a deliberate and documented change of output;
- a trace sidecar for everything generated;
- a proof that runs on OSD and on the sandbox;
- `dsl:pack` as the delivery route.
