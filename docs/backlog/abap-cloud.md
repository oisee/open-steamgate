# Track K — ABAP Cloud without a trial (2026-12-14)

SAP has closed the ABAP Cloud Developer Trial and the BTP trial. In the
community, open-steamgate and open-abap are being named as what you learn on
instead. This track is about deserving that, and about doing it honestly.

**What we take from BTP: only the ABAP Environment.** That means ABAP Cloud
(the restricted language version plus released APIs), RAP, OData V4, and the
learning path a trial user walks: table, CDS view, behaviour definition,
service, Fiori preview. We do **not** take Cloud Foundry, CAP, Build Apps,
Integration Suite, AI Core or XSUAA.

**The rule is the one we keep for `/IWBEP/`.** We implement the contract
ourselves and take no SAP code. A SAP object name appears in a tracked file
only if a public SAP source shows it, and then with the link.

**Order (Alice, 2026-12-14):**
- the track opens after gogen reaches its fixed point (self-hosting
  steps 4b and 4c) and the simplification after it;
- K.1 can start now, because it needs nothing from that work.

```
K.1  A released-API check without a system                              [S]
     ├─ the question a trial user asked the system: "would this code pass
     │  in ABAP Cloud?" Answered offline: `npm run cloud:check -- <folder>`
     │  lists every violation with file and line
     ├─ two halves:
     │  ├─ the language: abaplint with `syntax.version: Cloud`, which
     │  │  `npm run segw:cloud` already runs informationally over src/segw
     │  │  (tools/segw-cloud.mjs)
     │  └─ the APIs: every SAP object the code references (abaplint's void
     │     references), looked up in SAP's public release-state list,
     │     https://github.com/SAP/abap-atc-cr-cv-s4hc (Apache-2.0):
     │     released passes, deprecated warns and names the successor,
     │     notToBeReleased or absent is a violation
     ├─ the list is fetched at a pinned commit, the way packs fetch their
     │  sources (tools/osd-fetch.mjs); it is not vendored into this
     │  repository
     ├─ spike: 1–2 days. Output: the command, a test on a small fixture,
     │  and a section in docs
     └─ abaplint does not do the API half: checked 2026-12-14 against
        @abaplint/core 2.120.121, whose `cloud_types` rule checks only
        which object types are allowed, and nothing in it knows a release
        state. The API half is ours

K.2  RAP managed BO and EML: what we already have, gaps named        [S]
     ├─ builds on B.2 (BOPF / RAP, decided 2026-09-18, gogen-osgo.md)
     │  and tools/rap/; the runtime is far along: managed, projections,
     │  actions, draft (docs/rap-runtime.md R2..R11), EML through the
     │  transpiler (docs/rap-eml.md), the public flight reference
     │  scenario as a pack (docs/rap-flight-pack.md)
     ├─ the work here is the trial user's angle: which statements of the
     │  learning path run, which are refused, and the refusal readable
     └─ our SEGW code is not ABAP Cloud by nature (cloud:check on src/segw,
        2026-12-14: built on /IWBEP/), so the Cloud route for a modelled
        service is a RAP variant of the generator here, not a fix of SEGW

K.3  OData V4                                                         [S]
     └─ see B.3 and docs/odata-v4.md (a V4 wire facade over the same
        model, /sap/opu/odata4/sap/<service>/). Not duplicated here; this
        track only lists what the learning path needs from it

K.4  The learning path, and "ABAP without SAP in 5 minutes"          [S]
     ├─ a tutorial: table → CDS → BDEF → service → Fiori preview, each
     │  step run by a test
     ├─ the README section, in three shapes: the browser preview, the
     │  osd binary, docker
     └─ **written only when the path actually goes through end to end**;
        a README that promises a path that breaks is worse than none

K.5  An honest table: what we have, against the ABAP Cloud trial      [S]
     ├─ one row per thing a trial user did, three columns: works /
     │  partial (what is missing) / not there
     └─ each "works" names the test that shows it; a row without a test
        says "not measured", not "works"
```

Not in this track: a GitHub issue. Whether to open one is Alice's decision.
