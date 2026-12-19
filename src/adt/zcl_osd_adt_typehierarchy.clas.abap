"! ADT type hierarchy, as A4H answers it (measured 2026-12-19,
"! test/fixtures/adt-typehierarchy-a4h.json):
"!   POST /sap/bc/adt/abapsource/typehierarchy?uri=<source>#start=l,c&type=superTypes|subTypes
"!        the super- or subtypes of the class or interface at the cursor
"!        (on a method: the classes above or below and their
"!        implementations), one hierarchy:info; an empty body when the
"!        cursor is on no type and no method
"! A4H reads the saved source and not the body (an unsaved source answered
"! empty everywhere), so this reads the tree's stored source; the body is
"! taken only for an object the tree does not hold. The answer is the
"! host's (store command TYPEHIER, tools/osd-typehierarchy.mjs over
"! abaplint); on a host without TYPEHIER it is refused as not supported.
"! A4H sends no content type, and neither does this. Without a type
"! parameter A4H answers subTypes with the origin last; the type goes to the
"! host as given ("" when absent), and any other value is subTypes.
"! Differences, stated: for an object the tree does not hold the body is
"! answered from, where A4H answered an unsaved object empty; and a saved
"! object with an edited buffer is answered from the stored text with the
"! buffer's coordinates (an extrapolation, not measured).
CLASS zcl_osd_adt_typehierarchy DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    "! the JSON the store command takes: the position, the type parameter
    "! as given and the source URI the local entries point at
    CLASS-METHODS input IMPORTING iv_line TYPE i iv_column TYPE i iv_type TYPE string iv_uri TYPE string
      RETURNING VALUE(rv_json) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
ENDCLASS.

CLASS zcl_osd_adt_typehierarchy IMPLEMENTATION.

  METHOD input.
    rv_json = |\{"line":{ iv_line },"column":{ iv_column },"type":| && zcl_osd_adt_json=>quote( iv_type )
      && `,"uri":` && zcl_osd_adt_json=>quote( iv_uri ) && `}`.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA lv_uri TYPE string.
    DATA lv_type TYPE string.
    DATA lv_found TYPE abap_bool.
    DATA lv_base TYPE string.
    DATA lv_rest TYPE string.
    DATA lv_path TYPE string.
    DATA lv_include TYPE string.
    DATA lv_source TYPE string.
    DATA ls_object TYPE zcl_osd_adt_types=>ty_object.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_read TYPE zcl_osd_adt_host=>ty_read.
    DATA ls_answer TYPE zcl_osd_adt_host=>ty_answer.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `uri` IMPORTING ev_value = lv_uri ev_found = lv_found ).
    IF lv_found = abap_false OR lv_uri IS INITIAL.
      lx_error = zcx_osd_adt=>invalid_request( `the type hierarchy needs the uri of a source position` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `type` IMPORTING ev_value = lv_type ).
    ls_position = zcl_osd_adt_navigation=>position( lv_uri ).
    IF ls_position-found = abap_false.
      lx_error = zcx_osd_adt=>invalid_request( `the type hierarchy needs #start=line,column in the uri` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    SPLIT lv_uri AT `#` INTO lv_base lv_rest.
    SPLIT lv_base AT `?` INTO lv_path lv_rest.
    ls_object = zcl_osd_adt_types=>object_from_uri( zcl_osd_adt_codecompletion=>object_path( lv_path ) ).
    IF ls_object-found = abap_false.
      lx_error = zcx_osd_adt=>invalid_request( |{ lv_path } is not a source this system knows| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    lv_include = zcl_osd_adt_codecompletion=>include_of( lv_path ).
*   the saved source, as A4H; the body only for an object not in the tree
    TRY.
        ls_read = zcl_osd_adt_host=>read( iv_type = ls_object-type iv_name = ls_object-name iv_include = lv_include ).
        lv_source = ls_read-source.
      CATCH zcx_osd_adt.
        CLEAR lv_source.
    ENDTRY.
    IF lv_source IS INITIAL AND is_request-body IS NOT INITIAL.
      lv_source = cl_abap_codepage=>convert_from( is_request-body ).
    ENDIF.
    zcl_osd_adt_host=>require( `TYPEHIER` ).
    ls_answer = zcl_osd_adt_host=>store( iv_command = `TYPEHIER` iv_type = ls_object-type iv_name = ls_object-name
      iv_include = lv_include iv_source = lv_source
      iv_json = input( iv_line = ls_position-line iv_column = ls_position-column iv_type = lv_type iv_uri = lv_path ) ).
    rs_response-status = 200.
    rs_response-body = ls_answer-source.
  ENDMETHOD.

ENDCLASS.
