"! ADT code completion, as A4H answers it (measured 2026-12-18,
"! test/fixtures/adt-codecompletion-a4h.json):
"!   POST /sap/bc/adt/abapsource/codecompletion/proposal?uri=<source>#start=l,c
"!        the names that fit at the cursor, asx:abap SCC_COMPLETION rows
"!   POST /sap/bc/adt/abapsource/codecompletion/insertion?uri=...&patternKey=k
"!        the text the chosen name puts in, text/plain (a method call as a
"!        pattern with its parameters)
"! The body is the source as the editor holds it, unsaved; without a body
"! the saved source is read. The names are the host's (store command
"! COMPLETE, tools/osd-complete.mjs over abaplint's scopes, with the whole
"! tree in the registry); on a host without COMPLETE both are refused as
"! not supported.
CLASS zcl_osd_adt_codecompletion DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    "! the include a source URI names: main, or a class include
    CLASS-METHODS include_of IMPORTING iv_path TYPE string RETURNING VALUE(rv_include) TYPE string.
    "! a pattern key as it may travel inside a JSON string
    CLASS-METHODS plain IMPORTING iv_text TYPE string RETURNING VALUE(rv_text) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
ENDCLASS.

CLASS zcl_osd_adt_codecompletion IMPLEMENTATION.

  METHOD include_of.
    DATA lv_head TYPE string.
    DATA lv_rest TYPE string.
    rv_include = `main`.
    IF iv_path CS `/includes/`.
      SPLIT iv_path AT `/includes/` INTO lv_head lv_rest.
      SPLIT lv_rest AT `/` INTO rv_include lv_head.
      rv_include = to_lower( rv_include ).
    ENDIF.
  ENDMETHOD.

  METHOD plain.
    DATA lv_index TYPE i.
    DATA lv_char TYPE c LENGTH 1.
    DO strlen( iv_text ) TIMES.
      lv_index = sy-index - 1.
      lv_char = iv_text+lv_index(1).
      IF lv_char <> '"' AND lv_char <> '\'.
        rv_text = rv_text && lv_char.
      ENDIF.
    ENDDO.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA lv_uri TYPE string.
    DATA lv_found TYPE abap_bool.
    DATA lv_base TYPE string.
    DATA lv_rest TYPE string.
    DATA lv_path TYPE string.
    DATA lv_source TYPE string.
    DATA lv_key TYPE string.
    DATA lv_mode TYPE string.
    DATA lv_json TYPE string.
    DATA ls_object TYPE zcl_osd_adt_types=>ty_object.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_read TYPE zcl_osd_adt_host=>ty_read.
    DATA ls_answer TYPE zcl_osd_adt_host=>ty_answer.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `uri` IMPORTING ev_value = lv_uri ev_found = lv_found ).
    IF lv_found = abap_false OR lv_uri IS INITIAL.
      lx_error = zcx_osd_adt=>invalid_request( `code completion needs the uri of a source position` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    ls_position = zcl_osd_adt_navigation=>position( lv_uri ).
    IF ls_position-found = abap_false.
      lx_error = zcx_osd_adt=>invalid_request( `code completion needs #start=line,column in the uri` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    SPLIT lv_uri AT `#` INTO lv_base lv_rest.
    SPLIT lv_base AT `?` INTO lv_path lv_rest.
    ls_object = zcl_osd_adt_types=>object_from_uri( lv_path ).
    IF ls_object-found = abap_false.
      lx_error = zcx_osd_adt=>invalid_request( |{ lv_path } is not a source this system knows| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    IF is_request-body IS NOT INITIAL.
      lv_source = cl_abap_codepage=>convert_from( is_request-body ).
    ELSE.
      zcl_osd_adt_host=>require( `READ` ).
      ls_read = zcl_osd_adt_host=>read( iv_type = ls_object-type iv_name = ls_object-name ).
      lv_source = ls_read-source.
    ENDIF.
    lv_mode = `proposal`.
    IF is_request-path CS `/insertion`.
      lv_mode = `insertion`.
      zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `patternKey` IMPORTING ev_value = lv_key ).
    ENDIF.
    lv_json = |\{"mode":"{ lv_mode }","line":{ ls_position-line },"column":{ ls_position-column },|
      && |"patternKey":"{ plain( lv_key ) }"\}|.
    zcl_osd_adt_host=>require( `COMPLETE` ).
    ls_answer = zcl_osd_adt_host=>store( iv_command = `COMPLETE` iv_type = ls_object-type iv_name = ls_object-name
      iv_include = include_of( lv_path ) iv_source = lv_source iv_json = lv_json ).
    rs_response-status = 200.
    IF lv_mode = `insertion`.
      rs_response-content_type = `text/plain; charset=utf-8`.
    ELSE.
      rs_response-content_type = `application/vnd.sap.as+xml; charset=utf-8`.
    ENDIF.
    rs_response-body = ls_answer-source.
  ENDMETHOD.

ENDCLASS.
