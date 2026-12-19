"! ADT trace reads, as A4H answers them (measured 2026-12-19,
"! test/fixtures/adt-traces-a4h.json):
"!   GET /sap/bc/adt/st05/trace/state        the performance trace switches
"!   GET /sap/bc/adt/st05/trace/directory    where the SQL traces are read
"!   GET /sap/bc/adt/runtime/traces/abaptraces           the ABAP traces
"!   GET /sap/bc/adt/runtime/traces/abaptraces/requests  the trace requests
"!   GET /sap/bc/adt/runtime/traces/abaptraces/parameters  405, as on A4H
"! The state is one instance, this server, and of the eight trace types only
"! SQL can be on: it is the host's trace ring (tools/osd-sql-trace-buffer.mjs)
"! reached through DESTINATION 'SQLTRACE', the one the ST05 page
"! (ZCL_OSD_ST05) uses. The ring does not record when it was switched, so
"! modificationDateTime is the epoch, which says "not recorded" rather than
"! a time that did not happen. The directory is a link, as on A4H (7.58
"! lists no traces there): to this system's own ST05 page, relative, because
"! the scheme a client reached us by is not in the request a route gets.
"! The ABAP trace lists are A4H's empty feeds: this system records no ABAP
"! runtime trace.
CLASS zcl_osd_adt_traces DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    CONSTANTS c_state_type TYPE string VALUE `application/vnd.sap.adt.perf.trace.state.v1+xml; charset=utf-8`.
    CONSTANTS c_directory_type TYPE string VALUE `application/vnd.sap.adt.perf.trace.directory.v1+xml; charset=utf-8`.
    CONSTANTS c_feed_type TYPE string VALUE `application/atom+xml;type=feed`.
    CONSTANTS c_st05_page TYPE string VALUE `/sap/bc/osd/st05/`.
    CONSTANTS c_not_recorded TYPE string VALUE `1970-01-01T00:00:00Z`.
    "! A4H's trace state table with one instance, <host>_<SID>_00
    CLASS-METHODS state_document IMPORTING iv_host TYPE string iv_sid TYPE string iv_sql_on TYPE abap_bool
      iv_changed TYPE string RETURNING VALUE(rv_xml) TYPE string.
    CLASS-METHODS directory_document IMPORTING iv_uri TYPE string RETURNING VALUE(rv_xml) TYPE string.
    CLASS-METHODS traces_feed IMPORTING iv_sid TYPE string iv_updated TYPE string RETURNING VALUE(rv_xml) TYPE string.
    CLASS-METHODS requests_feed IMPORTING iv_sid TYPE string iv_updated TYPE string RETURNING VALUE(rv_xml) TYPE string.
    "! a time stamp as A4H's feeds write it: UTC, whole seconds
    CLASS-METHODS iso IMPORTING iv_stamp TYPE timestamp RETURNING VALUE(rv_iso) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
    CLASS-METHODS flag IMPORTING iv_value TYPE abap_bool RETURNING VALUE(rv_text) TYPE string.
    CLASS-METHODS sql_on RETURNING VALUE(rv_on) TYPE abap_bool.
    CLASS-METHODS server_host RETURNING VALUE(rv_host) TYPE string.
    CLASS-METHODS now RETURNING VALUE(rv_iso) TYPE string.
ENDCLASS.

CLASS zcl_osd_adt_traces IMPLEMENTATION.

  METHOD flag.
    rv_text = `false`.
    IF iv_value = abap_true.
      rv_text = `true`.
    ENDIF.
  ENDMETHOD.

  METHOD iso.
    DATA lv_date TYPE d.
    DATA lv_time TYPE t.
    CONVERT TIME STAMP iv_stamp TIME ZONE 'UTC' INTO DATE lv_date TIME lv_time.
    rv_iso = lv_date(4) && `-` && lv_date+4(2) && `-` && lv_date+6(2)
      && `T` && lv_time(2) && `:` && lv_time+2(2) && `:` && lv_time+4(2) && `Z`.
  ENDMETHOD.

  METHOD now.
    DATA lv_stamp TYPE timestamp.
    GET TIME STAMP FIELD lv_stamp.
    rv_iso = iso( lv_stamp ).
  ENDMETHOD.

  METHOD state_document.
    DATA lv_host TYPE string.
    lv_host = zcl_osd_adt_xml=>esc( iv_host ).
    rv_xml = `<?xml version="1.0" encoding="utf-8"?>`
      && `<ts:traceStateInstanceTable xmlns:ts="http://www.sap.com/adt/tools/performance/tracestate">`
      && `<ts:traceStateInstance>`
      && |<ts:instance>{ lv_host }_{ zcl_osd_adt_xml=>esc( iv_sid ) }_00</ts:instance>|
      && |<ts:host>{ lv_host }</ts:host>|
      && `<ts:isLocal>true</ts:isLocal><ts:isSelected>false</ts:isSelected><ts:modificationUser/>`
      && |<ts:modificationDateTime>{ zcl_osd_adt_xml=>esc( iv_changed ) }</ts:modificationDateTime>|
      && |<ts:traceTypes><ts:sqlOn>{ flag( iv_sql_on ) }</ts:sqlOn><ts:bufOn>false</ts:bufOn>|
      && `<ts:enqOn>false</ts:enqOn><ts:rfcOn>false</ts:rfcOn><ts:httpOn>false</ts:httpOn>`
      && `<ts:apcOn>false</ts:apcOn><ts:amcOn>false</ts:amcOn><ts:authOn>false</ts:authOn></ts:traceTypes>`
      && `<ts:traceProperties><ts:includeMissingTableNameOn>false</ts:includeMissingTableNameOn>`
      && `<ts:authErrorsOnly>false</ts:authErrorsOnly><ts:stackTraceOn>false</ts:stackTraceOn>`
      && `<ts:includedTables/><ts:excludedTables/></ts:traceProperties>`
      && `<ts:traceFilter><ts:traceUser/><ts:transactionCode/><ts:program/><ts:rfcFunction/><ts:url/><ts:wpId/>`
      && `</ts:traceFilter></ts:traceStateInstance></ts:traceStateInstanceTable>`.
  ENDMETHOD.

  METHOD directory_document.
    rv_xml = `<?xml version="1.0" encoding="utf-8"?>`
      && `<td:traceDirectory xmlns:td="http://www.sap.com/adt/tools/performance/tracedirectory">`
      && |<td:uri>{ zcl_osd_adt_xml=>esc( iv_uri ) }</td:uri></td:traceDirectory>|.
  ENDMETHOD.

  METHOD traces_feed.
    DATA lv_sid TYPE string.
    lv_sid = zcl_osd_adt_xml=>esc( iv_sid ).
    rv_xml = `<?xml version="1.0" encoding="utf-8"?><atom:feed xmlns:atom="http://www.w3.org/2005/Atom">`
      && `<atom:author><atom:name>SAP AG</atom:name></atom:author>`
      && |<atom:contributor><atom:name>{ lv_sid }</atom:name></atom:contributor>|
      && |<atom:title>ABAP Traces in { lv_sid }</atom:title>|
      && |<atom:updated>{ iv_updated }</atom:updated></atom:feed>|.
  ENDMETHOD.

  METHOD requests_feed.
    DATA lv_sid TYPE string.
    lv_sid = zcl_osd_adt_xml=>esc( iv_sid ).
*   "orgination" is A4H's spelling, kept: a reader matches it as written
    rv_xml = `<?xml version="1.0" encoding="utf-8"?><atom:feed xmlns:atom="http://www.w3.org/2005/Atom">`
      && `<atom:contributor trc:role="orgination" xmlns:trc="http://www.sap.com/adt/runtime/traces/abaptraces">`
      && |<atom:name>{ lv_sid }</atom:name></atom:contributor>|
      && |<atom:title>ABAP Trace Requests { lv_sid }</atom:title>|
      && |<atom:updated>{ iv_updated }</atom:updated></atom:feed>|.
  ENDMETHOD.

  METHOD sql_on.
*   A method of its own, so only the state route depends on the call.
*   Without the destination (a system, or a host that has no ring) the
*   state is "off", not a failure: nothing is recording, which is what the
*   answer says. The Go host does not compile the call: it replaces the
*   whole TRY block with a stub that raises, so there the route dumps.
    DATA lv_on TYPE string.
    DATA lv_error TYPE string.
    DATA lv_msg TYPE c LENGTH 255.
    DATA lt_statement TYPE STANDARD TABLE OF zosd_sqltrace_s WITH DEFAULT KEY.
    TRY.
        CALL FUNCTION 'ZOSD_SQL_TRACE' DESTINATION 'SQLTRACE'
          EXPORTING iv_command   = `LIST`
                    iv_limit     = `1`
          IMPORTING ev_on        = lv_on
                    ev_error     = lv_error
          TABLES    et_statement = lt_statement
          EXCEPTIONS system_failure = 1 MESSAGE lv_msg
                     communication_failure = 2 MESSAGE lv_msg
                     OTHERS = 3.
        IF sy-subrc = 0 AND lv_error IS INITIAL AND lv_on = `X`.
          rv_on = abap_true.
        ENDIF.
      CATCH cx_root.
        rv_on = abap_false.
    ENDTRY.
  ENDMETHOD.

  METHOD server_host.
*   the application server, as A4H names its instance; a method of its own
*   for the same reason as SQL_ON
    rv_host = sy-host.
    CONDENSE rv_host.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA ls_identity TYPE zcl_osd_adt_host=>ty_identity.
    DATA lt_properties TYPE tihttpnvp.
    DATA ls_property TYPE ihttpnvp.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    rs_response-status = 200.
    CASE is_request-pattern.
      WHEN `/sap/bc/adt/st05/trace/state`.
        ls_identity = zcl_osd_adt_host=>identity( ).
        rs_response-content_type = c_state_type.
        rs_response-body = state_document( iv_host = server_host( ) iv_sid = ls_identity-system_id
          iv_sql_on = sql_on( ) iv_changed = c_not_recorded ).
      WHEN `/sap/bc/adt/st05/trace/directory`.
        rs_response-content_type = c_directory_type.
        rs_response-body = directory_document( c_st05_page ).
      WHEN `/sap/bc/adt/runtime/traces/abaptraces`.
        ls_identity = zcl_osd_adt_host=>identity( ).
        rs_response-content_type = c_feed_type.
        rs_response-body = traces_feed( iv_sid = ls_identity-system_id iv_updated = now( ) ).
      WHEN `/sap/bc/adt/runtime/traces/abaptraces/requests`.
        ls_identity = zcl_osd_adt_host=>identity( ).
        rs_response-content_type = c_feed_type.
        rs_response-body = requests_feed( iv_sid = ls_identity-system_id iv_updated = now( ) ).
      WHEN OTHERS.
*       the parameters resource takes no GET on A4H either: its refusal
        ls_property-name = `T100KEY-ID`.
        ls_property-value = `SADT_RESOURCE`.
        APPEND ls_property TO lt_properties.
        ls_property-name = `T100KEY-NO`.
        ls_property-value = `010`.
        APPEND ls_property TO lt_properties.
        ls_property-name = `T100KEY-V1`.
        ls_property-value = is_request-method.
        APPEND ls_property TO lt_properties.
        CREATE OBJECT lx_error
          EXPORTING iv_status     = 405
                    iv_type       = `ExceptionMethodNotSupported`
                    iv_message    = |Resource controller does not support method { is_request-method }|
                    it_properties = lt_properties.
        RAISE EXCEPTION lx_error.
    ENDCASE.
  ENDMETHOD.

ENDCLASS.
