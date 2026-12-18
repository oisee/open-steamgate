"! The ADT pretty printer and its settings, as A4H answers them (measured
"! 2026-12-18, test/fixtures/adt-prettyprinter-a4h.json):
"!   POST /sap/bc/adt/abapsource/prettyprinter            the source formatted
"!   GET  /sap/bc/adt/abapsource/prettyprinter/settings   the user's settings
"!   PUT  /sap/bc/adt/abapsource/prettyprinter/settings   keep new ones
"! The formatting is the host's (store command PRETTY, tools/osd-pretty.mjs
"! over abaplint's parser and indentation); the settings are a row per user
"! in ZOSD_ADT_PPSET (the ADT session's user), and without one the A4H defaults: indentation on,
"! keywordUpper, identifiers kept. On a host without PRETTY the POST is
"! refused as not supported; the settings answer everywhere.
CLASS zcl_osd_adt_prettyprinter DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    TYPES: BEGIN OF ty_settings,
             indentation TYPE abap_bool,
             style       TYPE string,
             keep        TYPE abap_bool,
           END OF ty_settings.
    CONSTANTS c_namespace TYPE string VALUE `http://www.sap.com/adt/prettyprintersettings`.
    "! the settings of iv_user, or the defaults when there is no row
    CLASS-METHODS settings IMPORTING iv_user TYPE string RETURNING VALUE(rs_settings) TYPE ty_settings.
    "! the settings document A4H answers, byte for byte
    CLASS-METHODS document IMPORTING is_settings TYPE ty_settings RETURNING VALUE(rv_xml) TYPE string.
    "! the settings a PUT body carries; a style ADT does not name is refused
    CLASS-METHODS from_xml IMPORTING iv_body TYPE xstring iv_user TYPE string OPTIONAL RETURNING VALUE(rs_settings) TYPE ty_settings
      RAISING zcx_osd_adt.
    CLASS-METHODS valid_style IMPORTING iv_style TYPE string RETURNING VALUE(rv_ok) TYPE abap_bool.
    "! what the host's PRETTY answer says it fell back to: initial, case or none
    CLASS-METHODS fallback IMPORTING iv_json TYPE string RETURNING VALUE(rv_fallback) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
    CLASS-METHODS json IMPORTING is_settings TYPE ty_settings RETURNING VALUE(rv_json) TYPE string.
    CLASS-METHODS flag IMPORTING iv_text TYPE string iv_default TYPE abap_bool RETURNING VALUE(rv_flag) TYPE abap_bool.
    CLASS-METHODS text IMPORTING iv_flag TYPE abap_bool RETURNING VALUE(rv_text) TYPE string.
ENDCLASS.

CLASS zcl_osd_adt_prettyprinter IMPLEMENTATION.

  METHOD valid_style.
    CASE iv_style.
      WHEN `toLower` OR `toUpper` OR `keywordUpper` OR `keywordLower` OR `keywordAuto` OR `none`.
        rv_ok = abap_true.
    ENDCASE.
  ENDMETHOD.

  METHOD settings.
    DATA ls_row TYPE zosd_adt_ppset.
*   the key as the table keeps it, so a long name reads what it wrote
    DATA lv_key TYPE zosd_adt_ppset-uname.
    lv_key = iv_user.
    rs_settings-indentation = abap_true.
    rs_settings-style = `keywordUpper`.
    rs_settings-keep = abap_true.
    SELECT SINGLE * FROM zosd_adt_ppset INTO ls_row WHERE mandt = sy-mandt AND uname = lv_key.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.
    rs_settings-indentation = boolc( ls_row-indentation = abap_true ).
    rs_settings-keep = boolc( ls_row-keepident = abap_true ).
    IF valid_style( |{ ls_row-casestyle }| ) = abap_true.
      rs_settings-style = ls_row-casestyle.
    ENDIF.
  ENDMETHOD.

  METHOD text.
    rv_text = `false`.
    IF iv_flag = abap_true.
      rv_text = `true`.
    ENDIF.
  ENDMETHOD.

  METHOD flag.
    CASE to_lower( iv_text ).
      WHEN `true`.
        rv_flag = abap_true.
      WHEN `false`.
        rv_flag = abap_false.
      WHEN OTHERS.
        rv_flag = iv_default.
    ENDCASE.
  ENDMETHOD.

  METHOD document.
    rv_xml = |<?xml version="1.0" encoding="utf-8"?><abapformatter:PrettyPrinterSettings|
      && | abapformatter:indentation="{ text( is_settings-indentation ) }"|
      && | abapformatter:style="{ is_settings-style }"|
      && | abapformatter:keepIdentifier="{ text( is_settings-keep ) }"|
      && | xmlns:abapformatter="{ c_namespace }"/>|.
  ENDMETHOD.

  METHOD json.
    rv_json = |\{"indentation":{ text( is_settings-indentation ) },"style":"{ is_settings-style }",|
      && |"keepIdentifier":{ text( is_settings-keep ) }\}|.
  ENDMETHOD.

  METHOD from_xml.
    DATA lt_elements TYPE zif_osd_adt_xml=>tt_element.
    DATA ls_element TYPE zif_osd_adt_xml=>ty_element.
    DATA lv_found TYPE abap_bool.
    DATA lv_style TYPE string.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    rs_settings = settings( iv_user ).
    lt_elements = zcl_osd_adt_request_xml=>parse( iv_body ).
    LOOP AT lt_elements INTO ls_element WHERE local = `PrettyPrinterSettings` AND uri = c_namespace.
      lv_found = abap_true.
      EXIT.
    ENDLOOP.
    IF lv_found = abap_false.
      lx_error = zcx_osd_adt=>invalid_request( `the body is not a PrettyPrinterSettings document` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    rs_settings-indentation = flag( iv_text = zcl_osd_adt_request_xml=>attribute( is_element = ls_element
      iv_uri = c_namespace iv_local = `indentation` ) iv_default = rs_settings-indentation ).
    rs_settings-keep = flag( iv_text = zcl_osd_adt_request_xml=>attribute( is_element = ls_element
      iv_uri = c_namespace iv_local = `keepIdentifier` ) iv_default = rs_settings-keep ).
    lv_style = zcl_osd_adt_request_xml=>attribute( is_element = ls_element iv_uri = c_namespace iv_local = `style` ).
    IF lv_style IS NOT INITIAL.
      IF valid_style( lv_style ) = abap_false.
        lx_error = zcx_osd_adt=>invalid_request( |unknown pretty printer style { lv_style }| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
      rs_settings-style = lv_style.
    ENDIF.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA ls_settings TYPE ty_settings.
    DATA ls_row TYPE zosd_adt_ppset.
    DATA ls_answer TYPE zcl_osd_adt_host=>ty_answer.
    DATA lv_source TYPE string.
    DATA lv_user TYPE string.
    DATA lv_fallback TYPE string.
    DATA ls_header TYPE ihttpnvp.
*   the ADT session's user (Basic logon), as the other ADT routes key
*   per user; sy-uname is the runtime's one identity, the same for all
    lv_user = to_upper( is_request-session-user ).
    IF lv_user IS INITIAL.
      lv_user = sy-uname.
    ENDIF.
    rs_response-status = 200.
    IF is_request-path CS `/settings`.
      IF is_request-method = `PUT`.
        ls_settings = from_xml( iv_body = is_request-body iv_user = lv_user ).
        ls_row-mandt = sy-mandt.
        ls_row-uname = lv_user.
        ls_row-indentation = ls_settings-indentation.
        ls_row-casestyle = ls_settings-style.
        ls_row-keepident = ls_settings-keep.
        MODIFY zosd_adt_ppset FROM ls_row.
      ELSE.
        ls_settings = settings( lv_user ).
      ENDIF.
      rs_response-content_type = `application/xml; charset=utf-8`.
      rs_response-body = document( ls_settings ).
      RETURN.
    ENDIF.
    rs_response-content_type = `text/plain; charset=utf-8`.
    IF is_request-body IS INITIAL.
      RETURN.
    ENDIF.
    lv_source = cl_abap_codepage=>convert_from( is_request-body ).
    zcl_osd_adt_host=>require( `PRETTY` ).
    ls_answer = zcl_osd_adt_host=>store( iv_command = `PRETTY` iv_source = lv_source
      iv_json = json( settings( lv_user ) ) ).
    rs_response-body = ls_answer-source.
*   the host refused its own layout or even the case (the answer would have
*   said something else than the source): say so
    lv_fallback = fallback( ls_answer-json ).
    IF lv_fallback IS NOT INITIAL.
      ls_header-name = `X-OSD-Pretty`.
      ls_header-value = |fallback: { lv_fallback }|.
      APPEND ls_header TO rs_response-headers.
    ENDIF.
  ENDMETHOD.

  METHOD fallback.
    DATA lo_json TYPE REF TO zcl_ajson.
    IF iv_json IS INITIAL.
      RETURN.
    ENDIF.
    TRY.
        lo_json = zcl_ajson=>parse( iv_json ).
        rv_fallback = lo_json->get_string( `/fallback` ).
      CATCH zcx_ajson_error.
        CLEAR rv_fallback.
    ENDTRY.
  ENDMETHOD.

ENDCLASS.
