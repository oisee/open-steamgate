"! ADT element info (the editor's hover), as A4H answers it (measured
"! 2026-12-19, test/fixtures/adt-elementinfo-a4h.json):
"!   POST /sap/bc/adt/abapsource/codecompletion/elementinfo?uri=<source>#start=l,c
"!        what the name at the cursor is: one abapsource:elementInfo with
"!        its kind, properties, ABAP Doc and members; an empty body when
"!        there is nothing to tell (a built-in function, an operator, blank)
"! The body is the source as the editor holds it, unsaved; without a body
"! the saved source is read. The answer is the host's (store command
"! ELEMENTINFO, tools/osd-elementinfo.mjs over abaplint's lookup); on a host
"! without ELEMENTINFO it is refused as not supported. The handler is the
"! twin of zcl_osd_adt_codecompletion~handle (same uri, position, source).
CLASS zcl_osd_adt_elementinfo DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    CONSTANTS gc_content_type TYPE string VALUE `application/vnd.sap.adt.elementinfo+xml; charset=utf-8`.
    "! the JSON the store command takes: the position
    CLASS-METHODS input IMPORTING iv_line TYPE i iv_column TYPE i RETURNING VALUE(rv_json) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
ENDCLASS.

CLASS zcl_osd_adt_elementinfo IMPLEMENTATION.

  METHOD input.
    rv_json = |\{"line":{ iv_line },"column":{ iv_column }\}|.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA lv_uri TYPE string.
    DATA lv_found TYPE abap_bool.
    DATA lv_base TYPE string.
    DATA lv_rest TYPE string.
    DATA lv_path TYPE string.
    DATA lv_source TYPE string.
    DATA ls_object TYPE zcl_osd_adt_types=>ty_object.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_read TYPE zcl_osd_adt_host=>ty_read.
    DATA ls_answer TYPE zcl_osd_adt_host=>ty_answer.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `uri` IMPORTING ev_value = lv_uri ev_found = lv_found ).
    IF lv_found = abap_false OR lv_uri IS INITIAL.
      lx_error = zcx_osd_adt=>invalid_request( `element info needs the uri of a source position` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    ls_position = zcl_osd_adt_navigation=>position( lv_uri ).
    IF ls_position-found = abap_false.
      lx_error = zcx_osd_adt=>invalid_request( `element info needs #start=line,column in the uri` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    SPLIT lv_uri AT `#` INTO lv_base lv_rest.
    SPLIT lv_base AT `?` INTO lv_path lv_rest.
    ls_object = zcl_osd_adt_types=>object_from_uri( zcl_osd_adt_codecompletion=>object_path( lv_path ) ).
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
    zcl_osd_adt_host=>require( `ELEMENTINFO` ).
    ls_answer = zcl_osd_adt_host=>store( iv_command = `ELEMENTINFO` iv_type = ls_object-type iv_name = ls_object-name
      iv_include = zcl_osd_adt_codecompletion=>include_of( lv_path ) iv_source = lv_source
      iv_json = input( iv_line = ls_position-line iv_column = ls_position-column ) ).
    rs_response-status = 200.
*   A4H answers nothing at all when there is nothing to tell
    IF ls_answer-source IS NOT INITIAL.
      rs_response-content_type = gc_content_type.
    ENDIF.
    rs_response-body = ls_answer-source.
  ENDMETHOD.

ENDCLASS.
