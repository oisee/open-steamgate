"! Go to definition, POST navigation/target?uri=<source>#start=l,c;end=l,c
"! &filter=definition|implementation with the editor's source as the body:
"! the place the name under the cursor is declared, answered as one
"! adtcore:objectReference whose uri carries #start=line,column (line from 1,
"! column from 0), the shape a system answers and vsp and abap-adt-api read.
"! Measured on A4H (2026-12-17): a method call goes to its METHODS line, with
"! filter=implementation to its METHOD line, an attribute, a constant or a
"! local variable to its declaration, a global class to its first line, and
"! a place with no name is a 400 NavigationFailure.
"!
"! **The words, not the grammar** (ZCL_OSD_ABAP_TOKENS): a declaration is a
"! name after DATA, TYPES, CONSTANTS, METHODS and their kin, in their chains,
"! in BEGIN OF, a parameter of a METHODS statement, an inline DATA( ), or the
"! name of a METHOD, FORM or local CLASS. The METHOD block around the cursor
"! is searched first, then the source outside every method, then the whole
"! source. X=>name and X~name are looked up in X's source through the host
"! (SEARCH, READ); ME->name in the source itself. Not served, and answered as
"! a NavigationFailure rather than a guess: a component (ls_row-field), a
"! name behind a variable (lo_obj->name), a keyword other than an opening
"! one, and a name that is neither declared here nor an object. An opening
"! keyword (METHOD, IF, LOOP, DO, WHILE, CASE, TRY, FORM, FUNCTION, MODULE)
"! at the start of a statement goes to its closing statement, nesting
"! counted, as on A4H: METHOD to its ENDMETHOD, IF to its ENDIF; METHODS
"! there is a 400.
CLASS zcl_osd_adt_navigation DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    TYPES: BEGIN OF ty_position,
             line   TYPE i,
             column TYPE i,
             found  TYPE abap_bool,
           END OF ty_position.
    TYPES: BEGIN OF ty_target,
             name      TYPE string,
             qualifier TYPE string,
             arrow     TYPE string,
             found     TYPE abap_bool,
           END OF ty_target.
    CONSTANTS c_type TYPE string VALUE `application/xml`.
    "! the line and column of #start=l,c in a URI, as sent
    CLASS-METHODS position IMPORTING iv_uri TYPE string RETURNING VALUE(rs_position) TYPE ty_position.
    "! the name under the cursor, upper case, and what qualifies it: X with
    "! arrow => or -> or ~; not found on a blank, a keyword or a component
    CLASS-METHODS target IMPORTING iv_source TYPE string is_position TYPE ty_position
      RETURNING VALUE(rs_target) TYPE ty_target.
    "! where iv_name is declared in iv_source (column from 0), the METHOD
    "! block around iv_line first; with iv_implementation its METHOD statement
    CLASS-METHODS declaration IMPORTING iv_source TYPE string iv_name TYPE string iv_line TYPE i DEFAULT 0
      iv_implementation TYPE abap_bool DEFAULT abap_false
      RETURNING VALUE(rs_position) TYPE ty_position.
    "! the closing statement of the opening keyword at is_position
    CLASS-METHODS counterpart IMPORTING iv_source TYPE string is_position TYPE ty_position
      RETURNING VALUE(rs_position) TYPE ty_position.
    "! the first place iv_name is written in iv_source (an object's own name)
    CLASS-METHODS first IMPORTING iv_source TYPE string iv_name TYPE string
      RETURNING VALUE(rs_position) TYPE ty_position.
    CLASS-METHODS document IMPORTING iv_uri TYPE string is_position TYPE ty_position
      RETURNING VALUE(rv_body) TYPE string.
  PRIVATE SECTION.
    TYPES: BEGIN OF ty_word,
             line  TYPE i,
             col   TYPE i,
             text  TYPE string,
             kind  TYPE string,
             stmt  TYPE i,
             index TYPE i,
           END OF ty_word.
    TYPES tt_word TYPE STANDARD TABLE OF ty_word WITH DEFAULT KEY.
    CLASS-METHODS words IMPORTING iv_source TYPE string EXPORTING et_words TYPE tt_word et_lines TYPE string_table.
    CLASS-METHODS declares IMPORTING it_words TYPE tt_word iv_at TYPE i iv_name TYPE string
      iv_implementation TYPE abap_bool RETURNING VALUE(rv_yes) TYPE abap_bool.
    "! the word under the cursor (column from 0, then from 1); 0 if none
    CLASS-METHODS locate IMPORTING it_words TYPE tt_word is_position TYPE ty_position
      EXPORTING ev_at TYPE i ev_offset TYPE i.
    CLASS-METHODS closer IMPORTING iv_opener TYPE string RETURNING VALUE(rv_closer) TYPE string.
    CLASS-METHODS head_declares IMPORTING iv_head TYPE string RETURNING VALUE(rv_yes) TYPE abap_bool.
    CLASS-METHODS text_at IMPORTING it_words TYPE tt_word iv_at TYPE i RETURNING VALUE(rv_text) TYPE string.
    CLASS-METHODS bare IMPORTING iv_text TYPE string RETURNING VALUE(rv_text) TYPE string.
    CLASS-METHODS number IMPORTING iv_text TYPE string RETURNING VALUE(rv_value) TYPE i.
    CLASS-METHODS failure IMPORTING iv_message TYPE string RETURNING VALUE(ro_error) TYPE REF TO zcx_osd_adt.
    CLASS-METHODS source_uri IMPORTING iv_type TYPE string iv_name TYPE string
      RETURNING VALUE(rv_uri) TYPE string.
ENDCLASS.

CLASS zcl_osd_adt_navigation IMPLEMENTATION.

  METHOD number.
    DATA lv_text TYPE string.
    lv_text = iv_text.
    CONDENSE lv_text NO-GAPS.
    IF lv_text CO '0123456789' AND lv_text IS NOT INITIAL.
      rv_value = lv_text.
    ENDIF.
  ENDMETHOD.

  METHOD position.
    DATA lv_rest TYPE string.
    DATA lv_head TYPE string.
    DATA lv_line TYPE string.
    DATA lv_column TYPE string.
    DATA lv_tail TYPE string.
    IF iv_uri NS `#start=`.
      RETURN.
    ENDIF.
    SPLIT iv_uri AT `#start=` INTO lv_head lv_rest.
    SPLIT lv_rest AT `;` INTO lv_rest lv_tail.
    SPLIT lv_rest AT `,` INTO lv_line lv_column.
    rs_position-line = number( lv_line ).
    rs_position-column = number( lv_column ).
    IF rs_position-line > 0.
      rs_position-found = abap_true.
    ENDIF.
  ENDMETHOD.

  METHOD words.
    DATA lt_tokens TYPE zcl_osd_abap_tokens=>tt_token.
    DATA ls_token LIKE LINE OF lt_tokens.
    DATA ls_word TYPE ty_word.
    DATA lv_line TYPE string.
    DATA lv_stmt TYPE i VALUE 1.
    DATA lv_index TYPE i.
    CLEAR: et_words, et_lines.
    SPLIT iv_source AT cl_abap_char_utilities=>newline INTO TABLE et_lines.
    lt_tokens = zcl_osd_abap_tokens=>scan( iv_source ).
    LOOP AT lt_tokens INTO ls_token.
      IF ls_token-kind = `comment` OR ls_token-kind = `pragma`.
        CONTINUE.
      ENDIF.
      READ TABLE et_lines INTO lv_line INDEX ls_token-line.
      IF sy-subrc <> 0 OR ls_token-col < 1 OR ls_token-col - 1 + ls_token-len > strlen( lv_line ).
        CONTINUE.
      ENDIF.
      CLEAR ls_word.
      ls_word-line = ls_token-line.
      ls_word-col = ls_token-col - 1.
      ls_word-text = lv_line+ls_word-col(ls_token-len).
      ls_word-kind = ls_token-kind.
      ls_word-stmt = lv_stmt.
      lv_index = lv_index + 1.
      ls_word-index = lv_index.
      APPEND ls_word TO et_words.
      IF ls_word-kind = `punct` AND ls_word-text = `.`.
        lv_stmt = lv_stmt + 1.
        CLEAR lv_index.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD bare.
    rv_text = to_upper( iv_text ).
    IF strlen( rv_text ) > 1 AND rv_text(1) = `!`.
      rv_text = rv_text+1.
    ENDIF.
  ENDMETHOD.

  METHOD text_at.
    DATA ls_word TYPE ty_word.
    READ TABLE it_words INTO ls_word INDEX iv_at.
    IF sy-subrc = 0.
      rv_text = to_upper( ls_word-text ).
    ENDIF.
  ENDMETHOD.

  METHOD target.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA ls_hit TYPE ty_word.
    DATA ls_before TYPE ty_word.
    DATA lv_at TYPE i.
    DATA lv_from TYPE i.
    DATA lv_offset TYPE i.
    DATA lv_line TYPE string.
    DATA lv_gap TYPE string.
    DATA lv_char TYPE c LENGTH 1.
    DATA lv_segment TYPE string.
    DATA lv_previous TYPE string.
    DATA lv_separator TYPE string.
    DATA lv_last_separator TYPE string.
    DATA lv_index TYPE i.
    DATA lv_length TYPE i.
    DATA lv_times TYPE i.
    DATA lv_size TYPE i.
    IF is_position-found = abap_false.
      RETURN.
    ENDIF.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    locate( EXPORTING it_words = lt_words is_position = is_position IMPORTING ev_at = lv_at ev_offset = lv_offset ).
    READ TABLE lt_words INTO ls_hit INDEX lv_at.
    IF lv_at = 0 OR ( ls_hit-kind <> `name` AND ls_hit-kind <> `keyword` ).
      RETURN.
    ENDIF.
*   the segment under the cursor: ls_row-field and intf~method are one word
    lv_length = strlen( ls_hit-text ).
    lv_from = 0.
    lv_times = lv_length + 1.
    DO lv_times TIMES.
      lv_index = sy-index - 1.
      IF lv_index < lv_length.
        lv_char = ls_hit-text+lv_index(1).
      ELSE.
        lv_char = space.
      ENDIF.
      IF lv_index = lv_length OR lv_char = `-` OR lv_char = `~`.
        lv_size = lv_index - lv_from.
        lv_segment = ls_hit-text+lv_from(lv_size).
        IF lv_offset >= lv_from AND lv_offset <= lv_index.
          EXIT.
        ENDIF.
        lv_previous = lv_segment.
        lv_last_separator = lv_char.
        lv_from = lv_index + 1.
      ENDIF.
    ENDDO.
    lv_separator = lv_last_separator.
    IF lv_from > 0 AND lv_separator = `-`.
*     a component of a structure: its type is not what this resolves
      RETURN.
    ENDIF.
    rs_target-name = bare( lv_segment ).
    IF lv_from > 0 AND lv_separator = `~`.
      rs_target-qualifier = to_upper( lv_previous ).
      rs_target-arrow = `~`.
    ELSEIF lv_at > 1.
      lv_index = lv_at - 1.
      READ TABLE lt_words INTO ls_before INDEX lv_index.
      IF ls_before-line = ls_hit-line AND ls_before-col + strlen( ls_before-text ) <= ls_hit-col.
        READ TABLE lt_lines INTO lv_line INDEX ls_hit-line.
        lv_from = ls_before-col + strlen( ls_before-text ).
        lv_size = ls_hit-col - lv_from.
        lv_gap = lv_line+lv_from(lv_size).
        CONDENSE lv_gap NO-GAPS.
        IF lv_gap = `=>` OR lv_gap = `->`.
          rs_target-qualifier = to_upper( ls_before-text ).
          rs_target-arrow = lv_gap.
        ENDIF.
      ENDIF.
    ENDIF.
*   a keyword is a name only behind an arrow (a method called VALUE)
    IF ls_hit-kind = `keyword` AND rs_target-arrow IS INITIAL.
      CLEAR rs_target.
      RETURN.
    ENDIF.
    IF rs_target-name IS NOT INITIAL.
      rs_target-found = abap_true.
    ENDIF.
  ENDMETHOD.

  METHOD locate.
    DATA ls_word TYPE ty_word.
    DATA lv_pass TYPE i.
    CLEAR: ev_at, ev_offset.
*   the column as a system takes it (from 0) first, then from 1, the way
*   vsp documents its own
    DO 2 TIMES.
      lv_pass = sy-index - 1.
      LOOP AT it_words INTO ls_word WHERE line = is_position-line.
        IF is_position-column - lv_pass >= ls_word-col
            AND is_position-column - lv_pass < ls_word-col + strlen( ls_word-text ).
          ev_at = sy-tabix.
          ev_offset = is_position-column - lv_pass - ls_word-col.
          RETURN.
        ENDIF.
      ENDLOOP.
    ENDDO.
  ENDMETHOD.

  METHOD closer.
    CASE iv_opener.
      WHEN `METHOD` OR `IF` OR `LOOP` OR `DO` OR `WHILE` OR `CASE` OR `TRY` OR `FORM` OR `FUNCTION` OR `MODULE`.
        rv_closer = `END` && iv_opener.
    ENDCASE.
  ENDMETHOD.

  METHOD counterpart.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA lv_at TYPE i.
    DATA lv_offset TYPE i.
    DATA lv_opener TYPE string.
    DATA lv_closer TYPE string.
    DATA lv_text TYPE string.
    DATA lv_depth TYPE i.
    IF is_position-found = abap_false.
      RETURN.
    ENDIF.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    locate( EXPORTING it_words = lt_words is_position = is_position IMPORTING ev_at = lv_at ev_offset = lv_offset ).
    READ TABLE lt_words INTO ls_word INDEX lv_at.
    IF lv_at = 0 OR ls_word-kind <> `keyword` OR ls_word-index <> 1.
      RETURN.
    ENDIF.
    lv_opener = to_upper( ls_word-text ).
    lv_closer = closer( lv_opener ).
    IF lv_closer IS INITIAL.
      RETURN.
    ENDIF.
    lv_at = lv_at + 1.
    LOOP AT lt_words INTO ls_word FROM lv_at WHERE index = 1.
      lv_text = to_upper( ls_word-text ).
      IF lv_text = lv_opener.
        lv_depth = lv_depth + 1.
      ELSEIF lv_text = lv_closer.
        IF lv_depth = 0.
          rs_position-line = ls_word-line.
          rs_position-column = ls_word-col.
          rs_position-found = abap_true.
          RETURN.
        ENDIF.
        lv_depth = lv_depth - 1.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD head_declares.
    CASE iv_head.
      WHEN `DATA` OR `CLASS-DATA` OR `CONSTANTS` OR `TYPES` OR `STATICS` OR `FIELD-SYMBOLS`
          OR `METHODS` OR `CLASS-METHODS` OR `EVENTS` OR `CLASS-EVENTS` OR `ALIASES`
          OR `PARAMETERS` OR `SELECT-OPTIONS` OR `TABLES` OR `RANGES`.
        rv_yes = abap_true.
    ENDCASE.
  ENDMETHOD.

  METHOD declares.
    DATA ls_word TYPE ty_word.
    DATA ls_first TYPE ty_word.
    DATA lv_head TYPE string.
    DATA lv_prev TYPE string.
    DATA lv_prev2 TYPE string.
    DATA lv_next TYPE string.
    DATA lv_next2 TYPE string.
    DATA lv_text TYPE string.
    DATA lv_method TYPE string.
    DATA lv_rest TYPE string.
    DATA lv_index TYPE i.
    READ TABLE it_words INTO ls_word INDEX iv_at.
    IF ls_word-kind <> `name` AND ls_word-kind <> `keyword`.
      RETURN.
    ENDIF.
    lv_text = bare( ls_word-text ).
    lv_index = iv_at - ls_word-index + 1.
    READ TABLE it_words INTO ls_first INDEX lv_index.
    lv_head = to_upper( ls_first-text ).
    IF ls_word-index > 1.
      lv_prev = text_at( it_words = it_words iv_at = iv_at - 1 ).
    ENDIF.
    IF ls_word-index > 2.
      lv_prev2 = text_at( it_words = it_words iv_at = iv_at - 2 ).
    ENDIF.
    lv_next = text_at( it_words = it_words iv_at = iv_at + 1 ).
    lv_next2 = text_at( it_words = it_words iv_at = iv_at + 2 ).
*   METHOD intf~name: the method's own name is the part after the tilde
    IF ls_word-index = 2 AND lv_head = `METHOD`.
      lv_method = lv_text.
      IF lv_method CS `~`.
        SPLIT lv_method AT `~` INTO lv_rest lv_method.
      ENDIF.
      IF iv_implementation = abap_true AND ( lv_method = iv_name OR lv_text = iv_name ).
        rv_yes = abap_true.
      ENDIF.
      RETURN.
    ENDIF.
    IF iv_implementation = abap_true OR lv_text <> iv_name.
      RETURN.
    ENDIF.
    IF ls_word-index = 2 AND ( lv_head = `FORM` OR lv_head = `CLASS` OR lv_head = `INTERFACE` ).
      rv_yes = abap_true.
      RETURN.
    ENDIF.
*   inline DATA( x ) and FINAL( x )
    IF lv_prev = `(` AND ( lv_prev2 = `DATA` OR lv_prev2 = `FINAL` ).
      rv_yes = abap_true.
      RETURN.
    ENDIF.
    IF head_declares( lv_head ) = abap_false.
      RETURN.
    ENDIF.
    IF ls_word-index = 2 OR lv_prev = `:` OR lv_prev = `,` OR ( lv_prev = `OF` AND lv_prev2 = `BEGIN` ).
      rv_yes = abap_true.
      RETURN.
    ENDIF.
*   a parameter of METHODS: IMPORTING x TYPE ..., VALUE(x) TYPE ...
    IF lv_head = `METHODS` OR lv_head = `CLASS-METHODS` OR lv_head = `EVENTS` OR lv_head = `CLASS-EVENTS`.
      IF lv_prev <> `TYPE` AND lv_prev <> `LIKE` AND lv_prev <> `TO` AND lv_prev <> `OF`
          AND ( lv_next = `TYPE` OR lv_next = `LIKE`
                OR ( lv_next = `)` AND ( lv_next2 = `TYPE` OR lv_next2 = `LIKE` ) ) ).
        rv_yes = abap_true.
      ENDIF.
    ENDIF.
  ENDMETHOD.

  METHOD declaration.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA lv_name TYPE string.
    DATA lv_from TYPE i.
    DATA lv_to TYPE i.
    DATA lv_in TYPE abap_bool.
    DATA lv_pass TYPE i.
    DATA lv_at TYPE i.
    DATA lv_text TYPE string.
    DATA lv_word TYPE string.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    lv_name = to_upper( iv_name ).
*   the METHOD ... ENDMETHOD block around iv_line, by line
    IF iv_line > 0.
      LOOP AT lt_words INTO ls_word WHERE index = 1.
        lv_word = to_upper( ls_word-text ).
        IF lv_word = `METHOD` AND ls_word-line <= iv_line.
          lv_from = ls_word-line.
          lv_to = 0.
        ELSEIF lv_word = `ENDMETHOD` AND lv_from > 0 AND lv_to = 0.
          lv_to = ls_word-line.
          IF lv_to >= iv_line.
            EXIT.
          ENDIF.
          lv_from = 0.
        ENDIF.
      ENDLOOP.
      IF lv_to < iv_line.
        lv_from = 0.
      ENDIF.
    ENDIF.
*   1: the method around the cursor; 2: outside every method; 3: anywhere
    DO 3 TIMES.
      lv_pass = sy-index.
      IF lv_pass = 1 AND ( lv_from = 0 OR iv_implementation = abap_true ).
        CONTINUE.
      ENDIF.
      lv_in = abap_false.
      LOOP AT lt_words INTO ls_word.
        lv_at = sy-tabix.
        IF ls_word-index = 1.
          lv_text = to_upper( ls_word-text ).
          IF lv_text = `METHOD`.
            lv_in = abap_true.
          ELSEIF lv_text = `ENDMETHOD`.
            lv_in = abap_false.
          ENDIF.
        ENDIF.
        CASE lv_pass.
          WHEN 1.
            IF ls_word-line < lv_from OR ls_word-line > lv_to.
              CONTINUE.
            ENDIF.
          WHEN 2.
            IF lv_in = abap_true AND NOT ( ls_word-index = 2 AND iv_implementation = abap_true ).
              CONTINUE.
            ENDIF.
        ENDCASE.
        IF declares( it_words = lt_words iv_at = lv_at iv_name = lv_name iv_implementation = iv_implementation ) = abap_true.
          rs_position-line = ls_word-line.
          rs_position-column = ls_word-col.
          IF strlen( ls_word-text ) > 1 AND ls_word-text(1) = `!`.
            rs_position-column = rs_position-column + 1.
          ENDIF.
*         METHOD intf~name points at the method's own part
          IF iv_implementation = abap_true AND ls_word-text CS `~`.
            rs_position-column = ls_word-col + sy-fdpos + 1.
          ENDIF.
          rs_position-found = abap_true.
          RETURN.
        ENDIF.
      ENDLOOP.
    ENDDO.
  ENDMETHOD.

  METHOD first.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    LOOP AT lt_words INTO ls_word WHERE kind = `name`.
      IF bare( ls_word-text ) = to_upper( iv_name ).
        rs_position-line = ls_word-line.
        rs_position-column = ls_word-col.
        rs_position-found = abap_true.
        RETURN.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD document.
    DATA lv_uri TYPE string.
    lv_uri = iv_uri.
    IF is_position-found = abap_true.
      lv_uri = |{ lv_uri }#start={ is_position-line },{ is_position-column }|.
    ENDIF.
    rv_body = |<?xml version="1.0" encoding="utf-8"?>|
      && |<adtcore:objectReference adtcore:uri="{ zcl_osd_adt_xml=>esc( lv_uri ) }" xmlns:adtcore="http://www.sap.com/adt/core"/>|.
  ENDMETHOD.

  METHOD failure.
    CREATE OBJECT ro_error
      EXPORTING
        iv_status  = 400
        iv_type    = `NavigationFailure`
        iv_message = iv_message.
  ENDMETHOD.

  METHOD source_uri.
    DATA lt_types TYPE zcl_osd_adt_types=>tt_type.
    DATA ls_type TYPE zcl_osd_adt_types=>ty_type.
    lt_types = zcl_osd_adt_types=>all( ).
    READ TABLE lt_types INTO ls_type WITH KEY type = iv_type.
    IF sy-subrc <> 0 OR ls_type-collection IS INITIAL.
      RETURN.
    ENDIF.
    rv_uri = `/sap/bc/adt/` && ls_type-collection && `/` && zcl_osd_adt_uri=>encode_component( to_lower( iv_name ) ).
    IF ls_type-source = abap_true.
      rv_uri = rv_uri && `/source/main`.
    ENDIF.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA lv_uri TYPE string.
    DATA lv_filter TYPE string.
    DATA lv_found TYPE abap_bool.
    DATA lv_base TYPE string.
    DATA lv_rest TYPE string.
    DATA lv_path TYPE string.
    DATA lv_source TYPE string.
    DATA lv_implementation TYPE abap_bool.
    DATA lv_type TYPE string.
    DATA lv_target_uri TYPE string.
    DATA ls_object TYPE zcl_osd_adt_types=>ty_object.
    DATA ls_position TYPE ty_position.
    DATA ls_target TYPE ty_target.
    DATA ls_at TYPE ty_position.
    DATA ls_read TYPE zcl_osd_adt_host=>ty_read.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `uri` IMPORTING ev_value = lv_uri ev_found = lv_found ).
    IF lv_found = abap_false OR lv_uri IS INITIAL.
      lx_error = zcx_osd_adt=>invalid_request( `navigation/target needs the uri of a source position` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = `filter` IMPORTING ev_value = lv_filter ).
    IF to_lower( lv_filter ) = `implementation`.
      lv_implementation = abap_true.
    ENDIF.
    SPLIT lv_uri AT `#` INTO lv_base lv_rest.
    SPLIT lv_base AT `?` INTO lv_path lv_rest.
    ls_object = zcl_osd_adt_types=>object_from_uri( lv_path ).
    IF is_request-body IS NOT INITIAL.
      lv_source = cl_abap_codepage=>convert_from( is_request-body ).
    ELSEIF ls_object-found = abap_true AND ls_object-ok = abap_true.
      zcl_osd_adt_host=>require( `READ` ).
      ls_read = zcl_osd_adt_host=>read( iv_type = ls_object-type iv_name = ls_object-name ).
      lv_source = ls_read-source.
    ENDIF.
    ls_position = position( lv_uri ).
    ls_target = target( iv_source = lv_source is_position = ls_position ).
    IF ls_target-found = abap_false.
      ls_at = counterpart( iv_source = lv_source is_position = ls_position ).
      IF ls_at-found = abap_true.
        rs_response = zcl_osd_adt_entity=>send( is_request = is_request iv_body = document( iv_uri = lv_path is_position = ls_at ) iv_type = c_type ).
        RETURN.
      ENDIF.
      lx_error = failure( `No name to navigate to at this position` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
*   in this source: unqualified, ME->, or the object's own name
    IF ls_target-qualifier IS INITIAL OR ls_target-qualifier = `ME`
        OR ( ls_object-found = abap_true AND ls_target-qualifier = to_upper( ls_object-name ) ).
      ls_at = declaration( iv_source = lv_source iv_name = ls_target-name iv_line = ls_position-line
        iv_implementation = lv_implementation ).
      IF ls_at-found = abap_true.
        rs_response = zcl_osd_adt_entity=>send( is_request = is_request iv_body = document( iv_uri = lv_path is_position = ls_at ) iv_type = c_type ).
        RETURN.
      ENDIF.
    ENDIF.
    IF ls_target-arrow = `->` AND ls_target-qualifier <> `ME`.
      lx_error = failure( |{ ls_target-name } is reached through a variable, whose type is not resolved here| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    zcl_osd_adt_host=>require( `SEARCH` ).
    zcl_osd_adt_host=>require( `READ` ).
    IF ls_target-qualifier IS INITIAL.
*     a global object of that name: its first mention of itself
      lv_type = zcl_osd_adt_whereused=>type_of( ls_target-name ).
      lv_target_uri = source_uri( iv_type = lv_type iv_name = ls_target-name ).
      IF lv_target_uri IS INITIAL.
        lx_error = failure( |{ ls_target-name } is not declared here and names no object| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
      IF lv_target_uri CS `/source/main`.
        ls_read = zcl_osd_adt_host=>read( iv_type = lv_type iv_name = ls_target-name ).
        ls_at = first( iv_source = ls_read-source iv_name = ls_target-name ).
      ENDIF.
    ELSEIF ls_target-qualifier <> `ME`.
*     X=>name, X~name: the declaration in X's own source
      lv_type = zcl_osd_adt_whereused=>type_of( ls_target-qualifier ).
      lv_target_uri = source_uri( iv_type = lv_type iv_name = ls_target-qualifier ).
      IF lv_target_uri NS `/source/main`.
        lx_error = failure( |{ ls_target-qualifier } names no object with a source| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
      ls_read = zcl_osd_adt_host=>read( iv_type = lv_type iv_name = ls_target-qualifier ).
      ls_at = declaration( iv_source = ls_read-source iv_name = ls_target-name iv_implementation = lv_implementation ).
      IF ls_at-found = abap_false.
        lx_error = failure( |{ ls_target-name } is not declared in { ls_target-qualifier }| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
    ELSE.
      lx_error = failure( |{ ls_target-name } is not declared here| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    rs_response = zcl_osd_adt_entity=>send( is_request = is_request iv_body = document( iv_uri = lv_target_uri is_position = ls_at ) iv_type = c_type ).
  ENDMETHOD.

ENDCLASS.
