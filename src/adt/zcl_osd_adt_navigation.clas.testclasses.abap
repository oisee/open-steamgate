CLASS ltcl_navigation DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    DATA mv_source TYPE string.
    METHODS setup.
    METHODS at IMPORTING iv_line TYPE i iv_word TYPE string
      RETURNING VALUE(rs_position) TYPE zcl_osd_adt_navigation=>ty_position.
    METHODS position FOR TESTING.
    METHODS attribute FOR TESTING.
    METHODS local_variable FOR TESTING.
    METHODS parameter FOR TESTING.
    METHODS method_definition FOR TESTING.
    METHODS method_implementation FOR TESTING.
    METHODS interface_method FOR TESTING.
    METHODS qualified FOR TESTING.
    METHODS inline FOR TESTING.
    METHODS chained FOR TESTING.
    METHODS nothing_here FOR TESTING.
    METHODS component FOR TESTING.
    METHODS one_based_column FOR TESTING.
    METHODS keyword_pairs FOR TESTING.
    METHODS shared_parameter FOR TESTING.
    METHODS class_only FOR TESTING.
    METHODS form_locals FOR TESTING.
    METHODS begin_of FOR TESTING.
    METHODS bounded_counterpart FOR TESTING.
    METHODS two_classes FOR TESTING.
    METHODS keyword_name FOR TESTING.
    METHODS object_position FOR TESTING.
    METHODS unterminated_method FOR TESTING.
    METHODS redefinition FOR TESTING.
    METHODS joined IMPORTING it_lines TYPE string_table RETURNING VALUE(rv_source) TYPE string.
ENDCLASS.

CLASS ltcl_navigation IMPLEMENTATION.

  METHOD joined.
    CONCATENATE LINES OF it_lines INTO rv_source SEPARATED BY cl_abap_char_utilities=>newline.
  ENDMETHOD.

  METHOD shared_parameter.
    DATA lt_lines TYPE string_table.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `CLASS c DEFINITION.` TO lt_lines.
    APPEND `  PUBLIC SECTION.` TO lt_lines.
    APPEND `    METHODS a IMPORTING iv_x TYPE i.` TO lt_lines.
    APPEND `    METHODS b IMPORTING iv_x TYPE i.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    APPEND `CLASS c IMPLEMENTATION.` TO lt_lines.
    APPEND `  METHOD a.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `  METHOD b.` TO lt_lines.
    APPEND `    WRITE iv_x.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
*   the parameter of the method around the cursor, not of the first METHODS
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = joined( lt_lines ) iv_name = `IV_X` iv_line = 10 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 24 ).
  ENDMETHOD.

  METHOD class_only.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `CLASS c DEFINITION.` TO lt_lines.
    APPEND `  PUBLIC SECTION.` TO lt_lines.
    APPEND `    DATA mv_x TYPE i.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    APPEND `CLASS c IMPLEMENTATION.` TO lt_lines.
    APPEND `  METHOD a.` TO lt_lines.
    APPEND `    DATA mv_x TYPE i.` TO lt_lines.
    APPEND `    me->mv_x = mv_x.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    lv_source = joined( lt_lines ).
*   ME->mv_x is the attribute, the bare mv_x the local that shadows it
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `MV_X` iv_line = 8 iv_class_only = abap_true ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 3 ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `MV_X` iv_line = 8 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 7 ).
  ENDMETHOD.

  METHOD form_locals.
    DATA lt_lines TYPE string_table.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `FORM a.` TO lt_lines.
    APPEND `  DATA lv_x TYPE i.` TO lt_lines.
    APPEND `ENDFORM.` TO lt_lines.
    APPEND `FORM b.` TO lt_lines.
    APPEND `  lv_x = 1.` TO lt_lines.
    APPEND `ENDFORM.` TO lt_lines.
*   a local of FORM a is not visible in FORM b: refused, not answered
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = joined( lt_lines ) iv_name = `LV_X` iv_line = 5 ).
    cl_abap_unit_assert=>assert_false( ls_at-found ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = joined( lt_lines ) iv_name = `B` iv_line = 5 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
  ENDMETHOD.

  METHOD begin_of.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `TYPES: BEGIN OF ty_s,` TO lt_lines.
    APPEND `         iv_x TYPE i,` TO lt_lines.
    APPEND `       END OF ty_s.` TO lt_lines.
    APPEND `DATA iv_x TYPE i.` TO lt_lines.
    lv_source = joined( lt_lines ).
*   a component of the structure is not a declaration of the name
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `IV_X` ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 5 ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `TY_S` ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 1 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 16 ).
  ENDMETHOD.

  METHOD two_classes.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `CLASS ltcl_a DEFINITION FOR TESTING.` TO lt_lines.
    APPEND `  PRIVATE SECTION.` TO lt_lines.
    APPEND `    DATA mo_cut TYPE i.` TO lt_lines.
    APPEND `    METHODS run IMPORTING io_x TYPE i.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    APPEND `CLASS ltcl_b DEFINITION FOR TESTING.` TO lt_lines.
    APPEND `  PRIVATE SECTION.` TO lt_lines.
    APPEND `    DATA mo_cut TYPE i.` TO lt_lines.
    APPEND `    METHODS run IMPORTING io_x TYPE i.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    APPEND `CLASS ltcl_a IMPLEMENTATION.` TO lt_lines.
    APPEND `  METHOD run.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    APPEND `CLASS ltcl_b IMPLEMENTATION.` TO lt_lines.
    APPEND `  METHOD run.` TO lt_lines.
    APPEND `    mo_cut = io_x.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    lv_source = joined( lt_lines ).
*   each class keeps its attributes, its parameters and its methods
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `MO_CUT` iv_line = 17 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 8 ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `IO_X` iv_line = 17 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 9 ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = `RUN` iv_line = 17 iv_implementation = abap_true ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 16 ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_navigation=>owner( iv_source = lv_source iv_line = 17 ) exp = `LTCL_B` ).
  ENDMETHOD.

  METHOD keyword_name.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `FORM f.` TO lt_lines.
    APPEND `  DATA result TYPE i.` TO lt_lines.
    APPEND `  result = 1.` TO lt_lines.
    APPEND `ENDFORM.` TO lt_lines.
    lv_source = joined( lt_lines ).
    ls_position-line = 3.
    ls_position-column = 2.
    ls_position-found = abap_true.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = lv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `RESULT` ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = lv_source iv_name = ls_target-name iv_line = 3 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 2 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 7 ).
  ENDMETHOD.

  METHOD object_position.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    APPEND `FORM f USING bkpf TYPE bkpf.` TO lt_lines.
    APPEND `  WRITE bkpf-belnr.` TO lt_lines.
    APPEND `  zcl_x=>run( ).` TO lt_lines.
    APPEND `ENDFORM.` TO lt_lines.
    lv_source = joined( lt_lines ).
    ls_position-found = abap_true.
*   a USING parameter is not the table of the same name
    ls_position-line = 2.
    ls_position-column = 8.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = lv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `BKPF` ).
    cl_abap_unit_assert=>assert_false( ls_target-object ).
*   after TYPE it is
    ls_position-line = 1.
    ls_position-column = 24.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = lv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_true( ls_target-object ).
*   and so is X in X=>name
    ls_position-line = 3.
    ls_position-column = 3.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = lv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `ZCL_X` ).
    cl_abap_unit_assert=>assert_true( ls_target-object ).
  ENDMETHOD.

  METHOD unterminated_method.
    DATA lt_lines TYPE string_table.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `METHOD a.` TO lt_lines.
    APPEND `  DATA lv_x TYPE i.` TO lt_lines.
    APPEND `METHOD b.` TO lt_lines.
    APPEND `  lv_x = 1.` TO lt_lines.
    APPEND `ENDMETHOD.` TO lt_lines.
*   METHOD b opens a block of its own though a was never closed
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = joined( lt_lines ) iv_name = `LV_X` iv_line = 4 ).
    cl_abap_unit_assert=>assert_false( ls_at-found ).
  ENDMETHOD.

  METHOD redefinition.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    APPEND `CLASS c DEFINITION INHERITING FROM b.` TO lt_lines.
    APPEND `  PUBLIC SECTION.` TO lt_lines.
    APPEND `    METHODS run REDEFINITION.` TO lt_lines.
    APPEND `    METHODS go.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    lv_source = joined( lt_lines ).
    cl_abap_unit_assert=>assert_true( zcl_osd_adt_navigation=>redefined( iv_source = lv_source iv_owner = `C` iv_method = `RUN` ) ).
    cl_abap_unit_assert=>assert_false( zcl_osd_adt_navigation=>redefined( iv_source = lv_source iv_owner = `C` iv_method = `GO` ) ).
  ENDMETHOD.

  METHOD bounded_counterpart.
    DATA lt_lines TYPE string_table.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    APPEND `METHOD a.` TO lt_lines.
    APPEND `  IF x = 1.` TO lt_lines.
    APPEND `ENDMETHOD.` TO lt_lines.
    APPEND `METHOD b.` TO lt_lines.
    APPEND `  ENDIF.` TO lt_lines.
    APPEND `ENDMETHOD.` TO lt_lines.
    ls_position-line = 2.
    ls_position-column = 2.
    ls_position-found = abap_true.
*   an unterminated IF does not take the ENDIF of the next method
    ls_at = zcl_osd_adt_navigation=>counterpart( iv_source = joined( lt_lines ) is_position = ls_position ).
    cl_abap_unit_assert=>assert_false( ls_at-found ).
  ENDMETHOD.

  METHOD keyword_pairs.
    DATA lt_lines TYPE string_table.
    DATA lv_source TYPE string.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
*   METHOD in the class above goes to its ENDMETHOD (A4H: #start=<line>,<column of ENDMETHOD>)
    ls_at = zcl_osd_adt_navigation=>counterpart( iv_source = mv_source is_position = at( iv_line = 10 iv_word = `METHOD` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 17 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 2 ).
*   nesting is counted
    APPEND `IF a = 1.` TO lt_lines.
    APPEND `  IF b = 2.` TO lt_lines.
    APPEND `  ENDIF.` TO lt_lines.
    APPEND `ENDIF.` TO lt_lines.
    CONCATENATE LINES OF lt_lines INTO lv_source SEPARATED BY cl_abap_char_utilities=>newline.
    ls_position-line = 1.
    ls_position-found = abap_true.
    ls_at = zcl_osd_adt_navigation=>counterpart( iv_source = lv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 0 ).
*   METHODS opens nothing (A4H: 400)
    ls_at = zcl_osd_adt_navigation=>counterpart( iv_source = mv_source is_position = at( iv_line = 4 iv_word = `METHODS` ) ).
    cl_abap_unit_assert=>assert_false( ls_at-found ).
  ENDMETHOD.

  METHOD setup.
    DATA lt_lines TYPE string_table.
    APPEND `CLASS zcl_x DEFINITION PUBLIC.` TO lt_lines.
    APPEND `  PUBLIC SECTION.` TO lt_lines.
    APPEND `    INTERFACES zif_y.` TO lt_lines.
    APPEND `    METHODS run IMPORTING iv_name TYPE string RETURNING VALUE(rv_text) TYPE string.` TO lt_lines.
    APPEND `  PRIVATE SECTION.` TO lt_lines.
    APPEND `    DATA mv_count TYPE i.` TO lt_lines.
    APPEND `    DATA: mv_a TYPE i, mv_b TYPE i.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    APPEND `CLASS zcl_x IMPLEMENTATION.` TO lt_lines.
    APPEND `  METHOD run.` TO lt_lines.
    APPEND `    DATA lv_name TYPE string.` TO lt_lines.
    APPEND `    lv_name = iv_name.` TO lt_lines.
    APPEND `    mv_count = mv_count + mv_b.` TO lt_lines.
    APPEND `    rv_text = me->run( lv_name ) && zif_y=>co_text.` TO lt_lines.
    APPEND `    DATA(lv_inline) = ls_row-field.` TO lt_lines.
    APPEND `    rv_text = lv_inline.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `  METHOD zif_y~greet.` TO lt_lines.
    APPEND `    DATA lv_name TYPE string.` TO lt_lines.
    APPEND `    lv_name = zif_y~co_text.` TO lt_lines.
    APPEND `  ENDMETHOD.` TO lt_lines.
    APPEND `ENDCLASS.` TO lt_lines.
    CONCATENATE LINES OF lt_lines INTO mv_source SEPARATED BY cl_abap_char_utilities=>newline.
  ENDMETHOD.

  METHOD at.
    DATA lt_lines TYPE string_table.
    DATA lv_line TYPE string.
    SPLIT mv_source AT cl_abap_char_utilities=>newline INTO TABLE lt_lines.
    READ TABLE lt_lines INTO lv_line INDEX iv_line.
    FIND iv_word IN lv_line MATCH OFFSET rs_position-column.
    cl_abap_unit_assert=>assert_subrc( msg = iv_word ).
    rs_position-line = iv_line.
    rs_position-found = abap_true.
  ENDMETHOD.

  METHOD position.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    ls_position = zcl_osd_adt_navigation=>position( `/sap/bc/adt/oo/classes/zcl_x/source/main#start=12,9;end=12,15` ).
    cl_abap_unit_assert=>assert_equals( act = ls_position-line exp = 12 ).
    cl_abap_unit_assert=>assert_equals( act = ls_position-column exp = 9 ).
    ls_position = zcl_osd_adt_navigation=>position( `/sap/bc/adt/oo/classes/zcl_x/source/main` ).
    cl_abap_unit_assert=>assert_false( ls_position-found ).
  ENDMETHOD.

  METHOD attribute.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = at( iv_line = 13 iv_word = `mv_count` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `MV_COUNT` ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = ls_target-name iv_line = 13 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 6 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 9 ).
  ENDMETHOD.

  METHOD local_variable.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
*   the method around the line wins over the same name in another method
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `LV_NAME` iv_line = 12 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 11 ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `LV_NAME` iv_line = 20 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 19 ).
  ENDMETHOD.

  METHOD parameter.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `IV_NAME` iv_line = 12 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 26 ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `RV_TEXT` iv_line = 14 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
  ENDMETHOD.

  METHOD method_definition.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = at( iv_line = 14 iv_word = `run` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `RUN` ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-qualifier exp = `ME` ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-arrow exp = `->` ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `RUN` iv_line = 14 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 4 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 12 ).
  ENDMETHOD.

  METHOD method_implementation.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `RUN` iv_line = 14 iv_implementation = abap_true ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 10 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 9 ).
  ENDMETHOD.

  METHOD interface_method.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
*   the exact name: a bare GREET is not METHOD zif_y~greet
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `GREET` iv_implementation = abap_true ).
    cl_abap_unit_assert=>assert_false( ls_at-found ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `ZIF_Y~GREET` iv_implementation = abap_true ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 18 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 9 ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_navigation=>enclosing( iv_source = mv_source iv_line = 20 ) exp = `ZIF_Y~GREET` ).
  ENDMETHOD.

  METHOD qualified.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = at( iv_line = 14 iv_word = `co_text` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `CO_TEXT` ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-qualifier exp = `ZIF_Y` ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-arrow exp = `=>` ).
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = at( iv_line = 20 iv_word = `co_text` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-qualifier exp = `ZIF_Y` ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-arrow exp = `~` ).
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = at( iv_line = 20 iv_word = `zif_y` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `ZIF_Y` ).
    cl_abap_unit_assert=>assert_initial( ls_target-qualifier ).
  ENDMETHOD.

  METHOD inline.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `LV_INLINE` iv_line = 16 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 15 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 9 ).
  ENDMETHOD.

  METHOD chained.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `MV_B` iv_line = 13 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-line exp = 7 ).
    cl_abap_unit_assert=>assert_equals( act = ls_at-column exp = 23 ).
  ENDMETHOD.

  METHOD nothing_here.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_at TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    ls_position-line = 13.
    ls_position-column = 0.
    ls_position-found = abap_true.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_false( ls_target-found ).
*   a keyword is flagged, and it is declared nowhere
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = at( iv_line = 11 iv_word = `DATA` ) ).
    cl_abap_unit_assert=>assert_true( ls_target-keyword ).
    ls_at = zcl_osd_adt_navigation=>declaration( iv_source = mv_source iv_name = `DATA` iv_line = 11 ).
    cl_abap_unit_assert=>assert_false( ls_at-found ).
  ENDMETHOD.

  METHOD component.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
    ls_position = at( iv_line = 15 iv_word = `field` ).
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_false( ls_target-found ).
    ls_position = at( iv_line = 15 iv_word = `ls_row` ).
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `LS_ROW` ).
  ENDMETHOD.

  METHOD one_based_column.
    DATA ls_position TYPE zcl_osd_adt_navigation=>ty_position.
    DATA ls_target TYPE zcl_osd_adt_navigation=>ty_target.
*   one past the end of mv_count read from 0 is still the word read from 1
    ls_position = at( iv_line = 13 iv_word = `mv_count` ).
    ls_position-column = ls_position-column + 8.
    ls_target = zcl_osd_adt_navigation=>target( iv_source = mv_source is_position = ls_position ).
    cl_abap_unit_assert=>assert_equals( act = ls_target-name exp = `MV_COUNT` ).
  ENDMETHOD.

ENDCLASS.
