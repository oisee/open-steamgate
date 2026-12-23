# vsp: vsp's ZADT_VSP server part as a pack

`osd-pack.json` fetches `src/` of
[oisee/vibing-steampunk](https://github.com/oisee/vibing-steampunk) (MIT)
at a pinned commit into `upstream/` (`node tools/osd-fetch.mjs vsp`). The
push channel `ZADT_VSP` then answers at `/sap/bc/apc/sap/zadt_vsp`, where
vsp's WebSocket tools look for it. `src/` is the overlay, and every file in
it says what it changes and why. The handler, its utilities and the service
interface run unchanged.

What is served, what is not, and the reasons are in
[docs/adt-mcp-matrix.md](../../docs/adt-mcp-matrix.md), section "VSP bridge".
The test is `test/vsp-bridge.mjs`.

To move the pin, change `ref` in the manifest and fetch again. Then diff
`upstream/zcl_vsp_report_service.clas.abap` against the overlay's copies of
`handle_get_text_elements` and `handle_get_variants`: they are upstream's
apart from the text-pool read and the `PROGNAME` type.
