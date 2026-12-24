# vsp: vsp's ZADT_VSP server part as a pack

`osd-pack.json` fetches `src/` of
[oisee/vibing-steampunk](https://github.com/oisee/vibing-steampunk) (MIT)
at a pinned commit into `upstream/` (`node tools/osd-fetch.mjs vsp`). The
push channel `ZADT_VSP` then answers at `/sap/bc/apc/sap/zadt_vsp`, where
vsp's WebSocket tools look for it. `src/` is the overlay, and every file in
it says what it changes and why. The handler, its utilities and the service
interface run unchanged.

`ZCL_OSD_VSP_HTTP` (node `ZOSD_VSP`, `/sap/bc/osd/vsp/`) is ours and not
vsp's: the three READ actions with a plain GET, for `osd mcp`
([docs/osd-mcp.md](../../docs/osd-mcp.md)).

What is served, what is not, and the reasons are in
[docs/adt-mcp-matrix.md](../../docs/adt-mcp-matrix.md), section "VSP bridge".
The test is `test/vsp-bridge.mjs`.

To move the pin, change `ref` in the manifest and fetch again. Then diff
`upstream/zcl_vsp_report_service.clas.abap` against the overlay's copies of
`handle_get_text_elements` and `handle_get_variants`: they are upstream's
apart from the text-pool read and the `PROGNAME` type.

The manifest's second source fetches only vsp's `LICENSE`, at the same
commit, into `upstream-root/`. The licence notices
(`scripts/third-party-notices.mjs`) read it from there.

`CL_ABAP_DOCU`, `CX_ABAP_DOCU_CONVERSION`, `ABAPDOCU_HTML_TAB` (in `src/`) and
`VARID` (in `src/ddic/`) are stand-ins for SAP-named objects, written for
the pack. A pack wins a name it shares with a library, so a future
definition of any of them in open-abap-core would be shadowed by the pack.
Delete the stand-in when that happens.
