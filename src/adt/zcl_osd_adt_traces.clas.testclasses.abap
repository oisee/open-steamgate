*"* A4H's documents (test/fixtures/adt-traces-a4h.json), byte for byte, with
*"* the host, the SID and the time stamps given as the fixture carries them
CLASS ltcl_traces DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS state FOR TESTING.
    METHODS state_sql_on FOR TESTING.
    METHODS directory FOR TESTING.
    METHODS traces FOR TESTING.
    METHODS requests FOR TESTING.
    METHODS iso FOR TESTING.
ENDCLASS.

CLASS ltcl_traces IMPLEMENTATION.

  METHOD state.
    DATA lv_exp TYPE string.
    lv_exp = `<?xml version="1.0" encoding="utf-8"?><ts:traceStateInstanceTable xmlns:ts="http://www.sap.com/adt/tools/performance/tracestate"><ts:traceStateInstance><ts:instance>vhost_A4H_00</t`
      && `s:instance><ts:host>vhost</ts:host><ts:isLocal>true</ts:isLocal><ts:isSelected>false</ts:isSelected><ts:modificationUser/><ts:modificationDateTime>2000-01-01T00:00:00Z</ts:modifica`
      && `tionDateTime><ts:traceTypes><ts:sqlOn>false</ts:sqlOn><ts:bufOn>false</ts:bufOn><ts:enqOn>false</ts:enqOn><ts:rfcOn>false</ts:rfcOn><ts:httpOn>false</ts:httpOn><ts:apcOn>false</ts:`
      && `apcOn><ts:amcOn>false</ts:amcOn><ts:authOn>false</ts:authOn></ts:traceTypes><ts:traceProperties><ts:includeMissingTableNameOn>false</ts:includeMissingTableNameOn><ts:authErrorsOnly`
      && `>false</ts:authErrorsOnly><ts:stackTraceOn>false</ts:stackTraceOn><ts:includedTables/><ts:excludedTables/></ts:traceProperties><ts:traceFilter><ts:traceUser/><ts:transactionCode/><`
      && `ts:program/><ts:rfcFunction/><ts:url/><ts:wpId/></ts:traceFilter></ts:traceStateInstance></ts:traceStateInstanceTable>`.
    cl_abap_unit_assert=>assert_equals( exp = lv_exp act = zcl_osd_adt_traces=>state_document(
      iv_host = `vhost` iv_sid = `A4H` iv_sql_on = abap_false iv_changed = `2000-01-01T00:00:00Z` ) ).
  ENDMETHOD.

  METHOD state_sql_on.
    DATA lv_act TYPE string.
    lv_act = zcl_osd_adt_traces=>state_document( iv_host = `localhost` iv_sid = `OSD` iv_sql_on = abap_true
      iv_changed = zcl_osd_adt_traces=>c_not_recorded ).
    cl_abap_unit_assert=>assert_char_cp( act = lv_act
      exp = `*<ts:instance>localhost_OSD_00</ts:instance><ts:host>localhost</ts:host>*` ).
    cl_abap_unit_assert=>assert_char_cp( act = lv_act
      exp = `*<ts:modificationDateTime>1970-01-01T00:00:00Z</ts:modificationDateTime><ts:traceTypes><ts:sqlOn>true</ts:sqlOn><ts:bufOn>false</ts:bufOn>*` ).
  ENDMETHOD.

  METHOD directory.
    DATA lv_exp TYPE string.
    lv_exp = `<?xml version="1.0" encoding="utf-8"?><td:traceDirectory xmlns:td="http://www.sap.com/adt/tools/performance/tracedirectory"><td:uri>http://vhost:50000/sap/bc/stmc/ui5/?sap-client=0`
      && `01&amp;sap-language=EN#domain_id=AS_ABAP&amp;navigation_id=SQL_TRACE_ANALYSIS</td:uri></td:traceDirectory>`.
    cl_abap_unit_assert=>assert_equals( exp = lv_exp act = zcl_osd_adt_traces=>directory_document(
      `http://vhost:50000/sap/bc/stmc/ui5/?sap-client=001&sap-language=EN#domain_id=AS_ABAP&navigation_id=SQL_TRACE_ANALYSIS` ) ).
  ENDMETHOD.

  METHOD traces.
    DATA lv_exp TYPE string.
    lv_exp = `<?xml version="1.0" encoding="utf-8"?><atom:feed xmlns:atom="http://www.w3.org/2005/Atom"><atom:author><atom:name>SAP AG</atom:name></atom:author><atom:contributor><atom:name>A4H</`
      && `atom:name></atom:contributor><atom:title>ABAP Traces in A4H</atom:title><atom:updated>2000-01-01T00:00:00Z</atom:updated></atom:feed>`.
    cl_abap_unit_assert=>assert_equals( exp = lv_exp
      act = zcl_osd_adt_traces=>traces_feed( iv_sid = `A4H` iv_updated = `2000-01-01T00:00:00Z` ) ).
  ENDMETHOD.

  METHOD requests.
    DATA lv_exp TYPE string.
    lv_exp = `<?xml version="1.0" encoding="utf-8"?><atom:feed xmlns:atom="http://www.w3.org/2005/Atom"><atom:contributor trc:role="orgination" xmlns:trc="http://www.sap.com/adt/runtime/traces/a`
      && `baptraces"><atom:name>A4H</atom:name></atom:contributor><atom:title>ABAP Trace Requests A4H</atom:title><atom:updated>2000-01-01T00:00:00Z</atom:updated></atom:feed>`.
    cl_abap_unit_assert=>assert_equals( exp = lv_exp
      act = zcl_osd_adt_traces=>requests_feed( iv_sid = `A4H` iv_updated = `2000-01-01T00:00:00Z` ) ).
  ENDMETHOD.

  METHOD iso.
    DATA lv_stamp TYPE timestamp.
    lv_stamp = '20261219035757'.
    cl_abap_unit_assert=>assert_equals( exp = `2026-12-19T03:57:57Z` act = zcl_osd_adt_traces=>iso( lv_stamp ) ).
  ENDMETHOD.

ENDCLASS.
