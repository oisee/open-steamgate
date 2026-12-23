"! <p class="shorttext synchronized">VSP Report Service: texts and variants</p>
"! Overlay of packs/vsp (open-steamgate) over upstream ZCL_VSP_REPORT_SERVICE
"! at the pinned commit. Kept from upstream, as written there:
"! getTextElements and getVariants, with two changes -- the text pool is
"! read through ZCL_OSD_TEXTPOOL instead of READ TEXTPOOL (a transpiler
"! todo that throws a JavaScript error no CATCH takes, which would close
"! the socket; a selection text gets back the 8 characters of flags
"! abapGit drops, unless its XML kept them), and PROGNAME is written as
"! its CHAR 40. VARID is the
"! pack's own stand-in table (src/ddic). Not served: runReport,
"! getJobStatus, getSpoolOutput (background jobs through the XBP BAPIs,
"! the spool, INDX) and setTextElements (INSERT TEXTPOOL, also a todo):
"! they answer NOT_AVAILABLE. The wire format is upstream's.
CLASS zcl_vsp_report_service DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_vsp_service.

  PRIVATE SECTION.
    METHODS handle_get_text_elements
      IMPORTING is_message         TYPE zif_vsp_service=>ty_message
      RETURNING VALUE(rs_response) TYPE zif_vsp_service=>ty_response.

    METHODS handle_get_variants
      IMPORTING is_message         TYPE zif_vsp_service=>ty_message
      RETURNING VALUE(rs_response) TYPE zif_vsp_service=>ty_response.

ENDCLASS.


CLASS zcl_vsp_report_service IMPLEMENTATION.

  METHOD zif_vsp_service~get_domain.
    rv_domain = 'report'.
  ENDMETHOD.

  METHOD zif_vsp_service~handle_message.
    CASE is_message-action.
      WHEN 'getTextElements'.
        rs_response = handle_get_text_elements( is_message ).
      WHEN 'getVariants'.
        rs_response = handle_get_variants( is_message ).
      WHEN 'runReport' OR 'getJobStatus' OR 'getSpoolOutput' OR 'setTextElements'.
        rs_response = zcl_vsp_utils=>build_error(
          iv_id      = is_message-id
          iv_code    = 'NOT_AVAILABLE'
          iv_message = |Action '{ is_message-action }' is not served by this system (open-steamgate, packs/vsp)| ).
      WHEN OTHERS.
        rs_response = zcl_vsp_utils=>build_error(
          iv_id      = is_message-id
          iv_code    = 'UNKNOWN_ACTION'
          iv_message = |Action '{ is_message-action }' not supported|
        ).
    ENDCASE.
  ENDMETHOD.

  METHOD zif_vsp_service~on_disconnect.
  ENDMETHOD.

  METHOD handle_get_text_elements.
    DATA: lt_textpool TYPE TABLE OF textpool,
          lv_program  TYPE c LENGTH 40.

    DATA(lv_prog_str) = zcl_vsp_utils=>extract_param( iv_params = is_message-params iv_name = 'program' ).
    DATA(lv_language) = zcl_vsp_utils=>extract_param( iv_params = is_message-params iv_name = 'language' ).

    IF lv_prog_str IS INITIAL.
      rs_response = zcl_vsp_utils=>build_error( iv_id = is_message-id iv_code = 'MISSING_PARAM' iv_message = 'Parameter program is required' ).
      RETURN.
    ENDIF.

    TRANSLATE lv_prog_str TO UPPER CASE.
    lv_program = lv_prog_str.

    DATA lv_lang TYPE sy-langu.
    IF lv_language IS NOT INITIAL.
      lv_lang = lv_language(1).
    ELSE.
      lv_lang = sy-langu.
    ENDIF.

*   READ TEXTPOOL is a transpiler todo (ANORMALIES.md); this system's
*   pools are the registry ZCL_OSD_TEXTPOOL reads, built from <TPOOL>.
    DATA lt_osd_pool TYPE zcl_osd_textpool=>ty_pool.
    DATA ls_osd_text LIKE LINE OF lt_osd_pool.
    DATA ls_textpool LIKE LINE OF lt_textpool.
    DATA lv_flagged TYPE abap_bool.
    lt_osd_pool = zcl_osd_textpool=>read( iv_program = lv_program iv_langu = lv_lang ).
    LOOP AT lt_osd_pool INTO ls_osd_text.
      CLEAR ls_textpool.
      ls_textpool-id = ls_osd_text-id.
      ls_textpool-key = ls_osd_text-key.
      ls_textpool-entry = ls_osd_text-entry.
*     READ TEXTPOOL returns a selection text behind 8 characters of
*     flags, and the strip below takes them off. abapGit writes most
*     selection texts without them (its SPLIT), and those get 8 blanks
*     back; one that references the dictionary keeps them in the XML
*     ("D       ." -- flag, 7 blanks, the placeholder), and is left as a
*     system's pool has it
      IF ls_osd_text-id = 'S'.
        lv_flagged = abap_false.
        IF strlen( ls_osd_text-entry ) > 8.
          IF ls_osd_text-entry+1(7) CO ` `.
            lv_flagged = abap_true.
          ENDIF.
        ENDIF.
        IF lv_flagged = abap_false.
          ls_textpool-entry = |        { ls_osd_text-entry }|.
        ENDIF.
      ENDIF.
      ls_textpool-length = strlen( ls_osd_text-entry ).
      APPEND ls_textpool TO lt_textpool.
    ENDLOOP.

    " Build selection_texts object
    DATA lt_sel_texts TYPE string_table.
    DATA lv_entry_str TYPE string.
    DATA lv_key TYPE string.
    LOOP AT lt_textpool INTO DATA(ls_text) WHERE id = 'S'.
      lv_key = ls_text-key.
      CONDENSE lv_key.
      " Selection text entry has 8-char key prefix - strip it
      lv_entry_str = ls_text-entry.
      IF strlen( lv_entry_str ) > 8.
        lv_entry_str = lv_entry_str+8.
      ENDIF.
      APPEND zcl_vsp_utils=>json_str( iv_key = lv_key iv_value = lv_entry_str ) TO lt_sel_texts.
    ENDLOOP.

    " Build text_symbols object
    DATA lt_sym_texts TYPE string_table.
    LOOP AT lt_textpool INTO ls_text WHERE id = 'I'.
      lv_key = ls_text-key.
      CONDENSE lv_key.
      APPEND zcl_vsp_utils=>json_str( iv_key = lv_key iv_value = CONV #( ls_text-entry ) ) TO lt_sym_texts.
    ENDLOOP.

    DATA(lv_data) = zcl_vsp_utils=>json_obj( zcl_vsp_utils=>json_join( VALUE #(
      ( zcl_vsp_utils=>json_str( iv_key = 'program' iv_value = CONV #( lv_program ) ) )
      ( zcl_vsp_utils=>json_str( iv_key = 'language' iv_value = CONV #( lv_lang ) ) )
      ( |"selection_texts":{ zcl_vsp_utils=>json_obj( zcl_vsp_utils=>json_join( lt_sel_texts ) ) }| )
      ( |"text_symbols":{ zcl_vsp_utils=>json_obj( zcl_vsp_utils=>json_join( lt_sym_texts ) ) }| )
      ( |"heading_texts":{ zcl_vsp_utils=>json_obj( '' ) }| )
    ) ) ).

    rs_response = zcl_vsp_utils=>build_success( iv_id = is_message-id iv_data = lv_data ).
  ENDMETHOD.

  METHOD handle_get_variants.
    DATA: lt_varid   TYPE TABLE OF varid,
          lv_report  TYPE c LENGTH 40.

    DATA(lv_report_str) = zcl_vsp_utils=>extract_param( iv_params = is_message-params iv_name = 'report' ).

    IF lv_report_str IS INITIAL.
      rs_response = zcl_vsp_utils=>build_error( iv_id = is_message-id iv_code = 'MISSING_PARAM' iv_message = 'Parameter report is required' ).
      RETURN.
    ENDIF.

    TRANSLATE lv_report_str TO UPPER CASE.
    lv_report = lv_report_str.

    SELECT * FROM varid INTO TABLE lt_varid
      WHERE report = lv_report
      ORDER BY variant.

    " Build variants array
    DATA lt_variants TYPE string_table.
    LOOP AT lt_varid INTO DATA(ls_var).
      APPEND zcl_vsp_utils=>json_obj( zcl_vsp_utils=>json_join( VALUE #(
        ( zcl_vsp_utils=>json_str( iv_key = 'name' iv_value = CONV #( ls_var-variant ) ) )
        ( zcl_vsp_utils=>json_bool( iv_key = 'protected' iv_value = ls_var-protected ) )
      ) ) ) TO lt_variants.
    ENDLOOP.

    DATA(lv_data) = zcl_vsp_utils=>json_obj( zcl_vsp_utils=>json_join( VALUE #(
      ( zcl_vsp_utils=>json_str( iv_key = 'report' iv_value = CONV #( lv_report ) ) )
      ( |"variants":{ zcl_vsp_utils=>json_arr( zcl_vsp_utils=>json_join( lt_variants ) ) }| )
    ) ) ).

    rs_response = zcl_vsp_utils=>build_success( iv_id = is_message-id iv_data = lv_data ).
  ENDMETHOD.

ENDCLASS.
