CLASS ltcl_answer DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.

  PRIVATE SECTION.
    METHODS types FOR TESTING RAISING cx_static_check.
    METHODS text_elements FOR TESTING RAISING cx_static_check.
    METHODS missing_param FOR TESTING RAISING cx_static_check.
    METHODS quote_is_refused FOR TESTING RAISING cx_static_check.
    METHODS line_break_is_refused FOR TESTING RAISING cx_static_check.
    METHODS namespace_is_served FOR TESTING RAISING cx_static_check.
    METHODS only_get FOR TESTING RAISING cx_static_check.
    METHODS unlisted_action FOR TESTING RAISING cx_static_check.

    METHODS ask
      IMPORTING iv_path          TYPE string
                iv_method        TYPE string DEFAULT 'GET'
                iv_name          TYPE string OPTIONAL
                iv_value         TYPE string OPTIONAL
      RETURNING VALUE(rs_answer) TYPE zcl_osd_vsp_http=>ty_answer.
ENDCLASS.


CLASS ltcl_answer IMPLEMENTATION.

  METHOD ask.
    DATA lt_fields TYPE tihttpnvp.
    DATA ls_field LIKE LINE OF lt_fields.
    IF iv_name IS NOT INITIAL.
      ls_field-name = iv_name.
      ls_field-value = iv_value.
      APPEND ls_field TO lt_fields.
    ENDIF.
    rs_answer = zcl_osd_vsp_http=>answer( iv_method = iv_method
                                          iv_path   = iv_path
                                          it_fields = lt_fields ).
  ENDMETHOD.

  METHOD types.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( '/git/getTypes' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 200 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body exp = '*"CLAS"*' ).
  ENDMETHOD.

  METHOD text_elements.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( iv_path  = '/report/getTextElements'
                     iv_name  = 'program'
                     iv_value = 'zosd_vsp_texts' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 200 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body
                                         exp = '*"P_CARR":"Airline carrier"*' ).
  ENDMETHOD.

  METHOD missing_param.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( '/report/getVariants' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 400 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body exp = '*MISSING_PARAM*' ).
  ENDMETHOD.

  METHOD quote_is_refused.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( iv_path  = '/report/getVariants'
                     iv_name  = 'report'
                     iv_value = 'ZOSD_VSP_TEXTS"X' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 400 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body exp = '*BAD_PARAM*' ).
  ENDMETHOD.

  METHOD line_break_is_refused.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( iv_path  = '/report/getTextElements'
                     iv_name  = 'program'
                     iv_value = |ZA\nB| ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 400 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body exp = '*BAD_PARAM*' ).
  ENDMETHOD.

  METHOD namespace_is_served.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( iv_path  = '/report/getVariants'
                     iv_name  = 'report'
                     iv_value = '/abc/report' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 200 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body exp = '*"/ABC/REPORT"*' ).
  ENDMETHOD.

  METHOD only_get.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
    ls_answer = ask( iv_path   = '/git/getTypes'
                     iv_method = 'POST' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 405 ).
  ENDMETHOD.

  METHOD unlisted_action.
    DATA ls_answer TYPE zcl_osd_vsp_http=>ty_answer.
*   an action the service itself knows, and that is not a READ
    ls_answer = ask( '/report/runReport' ).
    cl_abap_unit_assert=>assert_equals( act = ls_answer-status exp = 404 ).
    cl_abap_unit_assert=>assert_char_cp( act = ls_answer-body exp = '*NOT_SERVED*' ).
  ENDMETHOD.

ENDCLASS.
