# Would this code pass in ABAP Cloud? (K.1)

Before the trial closed, you asked the system. Now there is no system to ask,
so `npm run cloud:check` answers offline (backlog Track K, K.1,
[`docs/backlog/abap-cloud.md`](backlog/abap-cloud.md)):

```
npm run cloud:check -- <folder>              # an abapGit folder
npm run cloud:check -- <folder> --json       # the findings as JSON
npm run cloud:check -- <folder> --list <release-info.json> --deps <path>... --namespace /ns/...
```

Exit 0 means no violations (warnings allowed), 1 means violations, 2 means
the check could not run. Every run prints how much it looked at:

```
cloud-check: customer namespace ^(Z|Y|LCL_|LTCL_|LIF_|TY_|\/DMO\/)
cloud-check: 255 objects, 790 references to 43 objects outside the customer namespace, 790 of them to released APIs
cloud-check: 0 violation(s), 0 warning(s), 8 unchecked (what abaplint cannot check)
```

## Two halves

**The language.** abaplint runs with `syntax.version: Cloud` and three
rules:
- `parser_error`: a statement the language version does not have;
- `check_syntax`: the code does not type;
- `cloud_types`: an object type ABAP Cloud does not allow.

The informational `npm run segw:cloud` does the same over `src/segw`.

**The APIs.** The check collects every object outside the customer
namespace that the code reaches:
- abaplint's void references to classes, interfaces, tables and types;
- the resolved references into the dependencies below;
- `CALL FUNCTION` by literal name;
- a CDS view's sources, joins and association targets, a projection's
  base, every `redirected to` target and the class a table function is
  implemented by; a view abaplint cannot parse is reported unchecked;
- for each table field its data element, structure or referenced class
  (`COMPTYPE R`), an `.INCLUDE`/`.APPEND` structure, its check table and
  its reference table; the domain of a data element, or the type a
  reference data element (`REFKIND R`) points to; the row type of a table
  type; all from their XML. A dictionary object abaplint cannot read is
  reported unchecked;
- a class announced with `CLASS … DEFINITION DEFERRED` or `LOAD` (abaplint
  takes it for a local class);
- in a statement abaplint could not parse, a name before `=>` or after
  `NEW`, `REF TO` or `TYPE`: such a statement has no references of its own.

**The customer namespace** is `Z`, `Y` and local names, plus each
`/namespace/` the folder holds objects of (read off the abapGit file
names, `#ns#…`), plus each one named with `--namespace`. Any other
`/namespace/` (`/IWBEP/`, `/BOBF/`, a partner's) is looked up like any
other API. The run prints the namespace it used. So, by design, a single
`#ns#…` file in the folder makes that `/ns/` ours: check a folder of your
own code, not one with SAP's objects copied into it.

Each one is looked up in SAP's public release-state list:
- `released` passes;
- `deprecated` is a warning that names the successor;
- `notToBeReleased` or no entry is a violation.

abaplint does not do this half itself. Checked against
`@abaplint/core` 2.120.121: the `cloud_types` rule knows which object types
are allowed, and nothing in abaplint knows a release state.

## The list

**Source:** [SAP/abap-atc-cr-cv-s4hc](https://github.com/SAP/abap-atc-cr-cv-s4hc),
Apache-2.0, file `src/objectReleaseInfo_BTPLatest.json`. This is the ABAP
Environment on BTP, which is what the trial was. At commit `b59b7b98` it
holds 7067 objects:
- 6664 released;
- 238 deprecated;
- 165 notToBeReleased.

**Pinning:** the commit is pinned in `tools/cloud-check.mjs` (`LIST`). The
first run fetches the file into `.local/cloud-check/<commit>/` of this
repository, whatever the working folder, and keeps it only if it parses.
It is not vendored into this repository. `--list` reads another file of the same
shape, for example the S/4HANA Cloud Private Edition files in the same
repository.

## Dependencies: just enough to type

**Why:** without definitions of SAP's base classes, abaplint fails a RAP
handler on every method it inherits, and one such error hides the rest.

**What is loaded by default** (read, not checked):
- the exception roots and `IF_OO_ADT_CLASSRUN` from open-abap-core;
- our clean-room RAP contract from `src/rap` (`cl_*`, `if_*`).

**Why not the rest of open-abap-core:** its other classes do not always
have a system's signatures, and abaplint then reports a correct call as
wrong. Everything else stays void: abaplint does not type it, and the list
judges it. `--deps` replaces the default.

## Unchecked: what abaplint cannot check

Some findings are reported as **unchecked**: abaplint refuses valid ABAP
Cloud, and the check cannot tell. Such a finding is neither a violation nor
a pass. It is counted, so a clean result with many of them reads as what it
is.

**How the categories were found.** By running the check on SAP's public RAP
reference scenario,
[abap-platform-refscen-flight](https://github.com/SAP-samples/abap-platform-refscen-flight)
at `5353cbeb` (the commit `packs/rap-flight` pins). It is written for ABAP
Cloud, so every language finding there is abaplint's, not the code's.

**The categories:**
- **statements the Cloud parser does not have:**
  - `CREATE OBJECT … FOR TESTING`;
  - `CLASS … DEFINITION DEFERRED FOR TESTING`;
  - `READ ENTITY`;
  - `READ ENTITIES … BY \_assoc … LINK`;
  - `SET LOCKS`;
  - `RAISE ENTITY EVENT`;
  - `CORRESPONDING #( … MAPPING TO ENTITY )`;
  - `CORRESPONDING #( … FROM … USING … )`;
  - a `%` component mapped from `DEFAULT`;
  - `GET BADI` and `CALL BADI`;
  - `%path-/ns/…`;
  - an entity alias in a namespace.

  The patterns are `PARSER_GAPS` in the tool.
- **RAP typing:** abaplint does not derive
  - the implicit `FAILED` / `MAPPED` / `REPORTED` / `RESULT` of a behavior
    pool;
  - the derived types (`TABLE FOR …`, `RESPONSE FOR …`);
  - what EML statements bind.

  Every `check_syntax` finding in an object that uses them is unchecked, and
  so is one in an object that has a parser gap. "Uses them" is read off
  the object's statements, never its comments. Both are broad on purpose:
  a typing error after a statement abaplint could not read says nothing.
- **object types the list itself carries** (`ENHS`, `NONT`, `RONT`, …), and
  `ENHO`, the implementation of a released BAdI, whose definition (`ENHS`)
  is listed. abaplint's `cloud_types` refuses them.

**The measurement, reproduced by the test**, on the scenario as
`packs/rap-flight` fetches it (the managed scenario and what it reads):

| | |
|---|---|
| objects | 255 |
| API references checked | 790, to 43 objects, all released |
| violations | 0 |
| unchecked | 8: 4 `parser_error`, 2 `check_syntax`, 2 `cloud_types` |

`test/cloud-check.mjs` asserts these counts, and skips, saying why, when
the pack or the list has not been fetched.

**The whole scenario, measured once** (all its folders, including draft,
unmanaged and hierarchy, 115 ABAP files in 447 objects; not in a test,
because no pack fetches all of it):

| | first version | now |
|---|---|---|
| violations | 1165 | 0 |
| unchecked | — | 574 |
| API references checked | — | 6538, to 89 objects, all released |

**Negative control.** Four references were planted into one class of the
same sample:
- a class the list marks `notToBeReleased`;
- a deprecated class that has a successor;
- a classic table and a classic RFC function module, neither of them in
  the list.

All four were reported: three violations and one warning naming the
successor. Nothing else changed.

## What it does not see

- **References made at run time:** a dynamic class or method name, or a
  dynamic `CALL FUNCTION`.
- **References in other sources:** behavior definitions, service
  definitions, metadata extensions and access controls are not read; a
  CDS view's elements are not typed (a `cast` to a data element is not
  looked up), and neither are its parameters' types or the targets of its
  annotations (a value help named in `@Consumption.valueHelpDefinition`).
- **What is hidden by an unchecked finding:** a real typing error in a
  behavior pool, or in any object with a statement abaplint could not
  parse, is reported as unchecked, together with abaplint's. In such a
  statement only the names described above are looked up: an API reached
  some other way inside it (a method of a released class on a variable,
  say) is not seen.
- **The language half is three rules,** not the ATC checks of a system.

## Test

`test/cloud-check.mjs` runs on `test/fixtures/cloud-check`: one class and
a release list of the same shape, with made-up names. It covers:
- a released class, data element and function module passing;
- a deprecated class warned with its successor;
- a missing class, a missing table and a `notToBeReleased` module refused;
- a statement outside the language refused;
- a valid statement abaplint cannot parse reported as unchecked;
- the reference counts, so that a clean result can be told from one that
  looked at nothing;
- a `/namespace/` the folder does not own looked up (type, class and
  function module), and not looked up once named with `--namespace`;
- a class announced with `DEFINITION DEFERRED` looked up;
- a typing error kept an error when only a comment mentions an entity;
- a class called inside an unparsed statement found;
- a `package.json` in the folder not read;
- a download that does not parse not kept in the cache;
- a view's source and association target, a projection's base and
  redirection target, a table function's class, and a table field's data
  element, include and check table, looked up;
- a released class behind a reference field or data element passed;
- a view abaplint cannot parse reported unchecked.
