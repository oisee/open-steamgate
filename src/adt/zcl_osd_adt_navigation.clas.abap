"! Go to definition, POST navigation/target?uri=<source>#start=l,c;end=l,c
"! &filter=definition|implementation with the editor's source as the body:
"! the place the name under the cursor is declared, answered as one
"! adtcore:objectReference whose uri carries #start=line,column (line from 1,
"! column from 0), the shape a system answers and vsp and abap-adt-api read.
"! Measured on A4H (2026-12-17): a method call goes to its METHODS line, with
"! filter=implementation to its METHOD line, an attribute, a constant or a
"! local variable to its declaration, a global class to its first line, an
"! opening keyword (IF, METHOD) to its closing statement, METHODS is a 400,
"! and a place with no name is a 400 NavigationFailure.
"!
"! **The words, not the grammar** (ZCL_OSD_ABAP_TOKENS), searched by scope,
"! and a refusal wherever the words do not settle it -- a wrong place
"! answered with a 200 is worse than a 400:
"! 1. the block around the cursor (METHOD, FORM, FUNCTION, MODULE): DATA,
"!    STATICS, FIELD-SYMBOLS, CONSTANTS, TYPES, inline DATA( ) / FINAL( );
"! 2. the parameters of that method, in its own METHODS statement (for
"!    METHOD intf~m, in the interface's source);
"! 3. the source outside every block: the class's attributes, constants,
"!    types and methods, a FORM, a local CLASS.
"! The components of BEGIN OF ... END OF are not declarations of the name.
"! ME->name and <own class>=>name search scope 3 only; X=>name and X~name
"! scope 3 of X's source, read through the host (SEARCH, READ); a bare name
"! declared nowhere here goes to the global object of that name, if any.
"! Refused: a component (ls_row-field), a name behind a variable
"! (lo_obj->name), a name inherited from a superclass, a FORM's USING and
"! CHANGING parameters, and a keyword that is neither an opening one nor
"! declared as a name (RESULT, NAME are keywords to the scanner and are
"! resolved when declared).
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
             keyword   TYPE abap_bool,
             object    TYPE abap_bool,
             call      TYPE abap_bool,
             found     TYPE abap_bool,
           END OF ty_target.
    CONSTANTS c_type TYPE string VALUE `application/xml`.
    "! the line and column of #start=l,c in a URI, as sent
    CLASS-METHODS position IMPORTING iv_uri TYPE string RETURNING VALUE(rs_position) TYPE ty_position.
    "! the name under the cursor, upper case, and what qualifies it: X with
    "! arrow => or -> or ~; not found on a blank or a component; keyword set
    "! when the scanner calls the word a keyword and no arrow qualifies it
    CLASS-METHODS target IMPORTING iv_source TYPE string is_position TYPE ty_position
      RETURNING VALUE(rs_target) TYPE ty_target.
    "! where iv_name is declared in iv_source (column from 0): the block
    "! around iv_line, its method's parameters, then outside every block;
    "! iv_class_only skips the first two; iv_implementation finds the METHOD
    "! statement of that exact name (intf~m included) instead
    CLASS-METHODS declaration IMPORTING iv_source TYPE string iv_name TYPE string iv_line TYPE i DEFAULT 0
      iv_implementation TYPE abap_bool DEFAULT abap_false
      iv_class_only TYPE abap_bool DEFAULT abap_false
      iv_skip_class TYPE abap_bool DEFAULT abap_false
      RETURNING VALUE(rs_position) TYPE ty_position.
    "! iv_name as a parameter of method iv_method, in its METHODS statement
    "! (of the class iv_owner, when given)
    CLASS-METHODS parameter IMPORTING iv_source TYPE string iv_method TYPE string iv_name TYPE string
      iv_owner TYPE string OPTIONAL
      RETURNING VALUE(rs_position) TYPE ty_position.
    "! the CLASS or INTERFACE section iv_line is in, upper case; initial
    "! outside every one (a program's own globals)
    CLASS-METHODS owner IMPORTING iv_source TYPE string iv_line TYPE i
      RETURNING VALUE(rv_owner) TYPE string.
    "! whether METHODS iv_method of iv_owner is a REDEFINITION
    CLASS-METHODS redefined IMPORTING iv_source TYPE string iv_owner TYPE string iv_method TYPE string
      RETURNING VALUE(rv_yes) TYPE abap_bool.
    "! the name of the METHOD (FORM, FUNCTION, MODULE) block around iv_line,
    "! upper case, intf~m as written; initial outside every block
    CLASS-METHODS enclosing IMPORTING iv_source TYPE string iv_line TYPE i
      RETURNING VALUE(rv_name) TYPE string.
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
             block TYPE i,
             owner TYPE string,
           END OF ty_word.
    TYPES tt_word TYPE STANDARD TABLE OF ty_word WITH DEFAULT KEY.
    CONSTANTS c_local TYPE string VALUE `LOCAL`.
    CONSTANTS c_global TYPE string VALUE `GLOBAL`.
    "! the words of a source; BLOCK numbers the METHOD/FORM/FUNCTION/MODULE
    "! block a word is in (its opening and closing statements included), 0
    "! outside every block
    CLASS-METHODS words IMPORTING iv_source TYPE string EXPORTING et_words TYPE tt_word et_lines TYPE string_table.
    "! iv_mode LOCAL: a declaration inside a block; GLOBAL: outside every block
    CLASS-METHODS declares IMPORTING it_words TYPE tt_word iv_at TYPE i iv_name TYPE string iv_mode TYPE string
      RETURNING VALUE(rv_yes) TYPE abap_bool.
    "! the word under the cursor (column from 0, then from 1); 0 if none
    CLASS-METHODS locate IMPORTING it_words TYPE tt_word is_position TYPE ty_position
      EXPORTING ev_at TYPE i ev_offset TYPE i.
    CLASS-METHODS closer IMPORTING iv_opener TYPE string RETURNING VALUE(rv_closer) TYPE string.
    CLASS-METHODS block_end IMPORTING iv_word TYPE string RETURNING VALUE(rv_end) TYPE string.
    CLASS-METHODS head_declares IMPORTING iv_head TYPE string RETURNING VALUE(rv_yes) TYPE abap_bool.
    CLASS-METHODS text_at IMPORTING it_words TYPE tt_word iv_at TYPE i RETURNING VALUE(rv_text) TYPE string.
    CLASS-METHODS bare IMPORTING iv_text TYPE string RETURNING VALUE(rv_text) TYPE string.
    CLASS-METHODS number IMPORTING iv_text TYPE string RETURNING VALUE(rv_value) TYPE i.
    CLASS-METHODS at_word IMPORTING is_word TYPE ty_word RETURNING VALUE(rs_position) TYPE ty_position.
    CLASS-METHODS failure IMPORTING iv_message TYPE string RETURNING VALUE(ro_error) TYPE REF TO zcx_osd_adt.
    CLASS-METHODS source_uri IMPORTING iv_type TYPE string iv_name TYPE string
      RETURNING VALUE(rv_uri) TYPE string.
    "! the place a name lives outside this source: a parameter of METHOD
    "! intf~m in the interface, a global object, X=>name / X~name in X
    CLASS-METHODS elsewhere IMPORTING is_target TYPE ty_target iv_source TYPE string iv_line TYPE i
      iv_implementation TYPE abap_bool EXPORTING ev_uri TYPE string es_at TYPE ty_position RAISING zcx_osd_adt.
    "! whether the word at iv_at stands where only a type or an object can,
    "! and whether it is called
    CLASS-METHODS classify IMPORTING it_words TYPE tt_word it_lines TYPE string_table iv_at TYPE i
      CHANGING cs_target TYPE ty_target.
    CLASS-METHODS owner_of IMPORTING it_words TYPE tt_word iv_line TYPE i RETURNING VALUE(rv_owner) TYPE string.
    CLASS-METHODS visible IMPORTING is_word TYPE ty_word iv_owner TYPE string RETURNING VALUE(rv_yes) TYPE abap_bool.
    CLASS-METHODS interface_parameter IMPORTING iv_method TYPE string iv_name TYPE string
      EXPORTING ev_uri TYPE string es_at TYPE ty_position RAISING zcx_osd_adt.
    "! a bare name: the block, its method's parameters (the interface's for
    "! METHOD intf~m; refused in a REDEFINITION), then the class
    CLASS-METHODS unqualified IMPORTING is_target TYPE ty_target iv_source TYPE string iv_line TYPE i
      iv_implementation TYPE abap_bool iv_own_uri TYPE string
      EXPORTING ev_uri TYPE string es_at TYPE ty_position RAISING zcx_osd_adt.
    CLASS-METHODS answer IMPORTING is_request TYPE zif_osd_adt_route=>ty_request iv_uri TYPE string
      is_position TYPE ty_position RETURNING VALUE(rs_response) TYPE zif_osd_adt_route=>ty_response.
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

  METHOD block_end.
    CASE iv_word.
      WHEN `METHOD` OR `FORM` OR `FUNCTION` OR `MODULE`.
        rv_end = `END` && iv_word.
    ENDCASE.
  ENDMETHOD.

  METHOD words.
    DATA lt_tokens TYPE zcl_osd_abap_tokens=>tt_token.
    DATA ls_token LIKE LINE OF lt_tokens.
    DATA ls_word TYPE ty_word.
    DATA lv_line TYPE string.
    DATA lv_stmt TYPE i VALUE 1.
    DATA lv_index TYPE i.
    DATA lv_block TYPE i.
    DATA lv_blocks TYPE i.
    DATA lv_end TYPE string.
    DATA lv_upper TYPE string.
    DATA lv_close TYPE abap_bool.
    DATA lv_owner TYPE string.
    DATA lv_after TYPE abap_bool.
    DATA lv_opens TYPE abap_bool.
    DATA lv_next TYPE i.
    DATA lv_word TYPE string.
    DATA ls_name TYPE ty_word.
    DATA ls_other TYPE ty_word.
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
*     a block opens at its first word and closes after its END statement
      IF lv_index = 1.
        lv_upper = to_upper( ls_word-text ).
        IF lv_block > 0 AND lv_upper = lv_end.
          lv_close = abap_true.
        ELSEIF block_end( lv_upper ) IS NOT INITIAL.
*         a new block; one still open was never closed (an edit under way)
          lv_blocks = lv_blocks + 1.
          lv_block = lv_blocks.
          lv_end = block_end( lv_upper ).
          lv_close = abap_false.
        ENDIF.
      ENDIF.
      ls_word-block = lv_block.
      APPEND ls_word TO et_words.
      IF ls_word-kind = `punct` AND ls_word-text = `.`.
        lv_stmt = lv_stmt + 1.
        CLEAR lv_index.
        IF lv_close = abap_true.
          CLEAR: lv_block, lv_end, lv_close.
        ENDIF.
      ENDIF.
    ENDLOOP.
*   the CLASS x DEFINITION / IMPLEMENTATION and INTERFACE x section each
*   word is in, up to its ENDCLASS / ENDINTERFACE; DEFERRED and LOAD open none
    LOOP AT et_words INTO ls_word.
      lv_index = sy-tabix.
      IF ls_word-index = 1.
        lv_upper = to_upper( ls_word-text ).
        IF lv_after = abap_true.
          CLEAR: lv_owner, lv_after.
        ENDIF.
        IF lv_upper = `CLASS` OR lv_upper = `INTERFACE`.
          lv_next = lv_index + 1.
          READ TABLE et_words INTO ls_name INDEX lv_next.
          lv_opens = boolc( sy-subrc = 0 AND ls_name-stmt = ls_word-stmt ).
          lv_next = lv_index + 2.
          WHILE lv_opens = abap_true.
            READ TABLE et_words INTO ls_other INDEX lv_next.
            IF sy-subrc <> 0 OR ls_other-stmt <> ls_word-stmt.
              EXIT.
            ENDIF.
            lv_word = to_upper( ls_other-text ).
            IF lv_word = `DEFERRED` OR lv_word = `LOAD`.
              lv_opens = abap_false.
            ENDIF.
            lv_next = lv_next + 1.
          ENDWHILE.
          IF lv_opens = abap_true.
            lv_owner = to_upper( ls_name-text ).
          ENDIF.
        ELSEIF lv_upper = `ENDCLASS` OR lv_upper = `ENDINTERFACE`.
          lv_after = abap_true.
        ENDIF.
      ENDIF.
      ls_word-owner = lv_owner.
      MODIFY et_words FROM ls_word INDEX lv_index TRANSPORTING owner.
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

  METHOD at_word.
    rs_position-line = is_word-line.
    rs_position-column = is_word-col.
    IF strlen( is_word-text ) > 1 AND is_word-text(1) = `!`.
      rs_position-column = rs_position-column + 1.
    ENDIF.
    rs_position-found = abap_true.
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

  METHOD target.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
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
    DATA lv_index TYPE i.
    DATA lv_length TYPE i.
    DATA lv_times TYPE i.
    DATA lv_size TYPE i.
    DATA lv_leading TYPE abap_bool.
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
        lv_separator = lv_char.
        lv_from = lv_index + 1.
      ENDIF.
    ENDDO.
    IF lv_from > 0 AND lv_separator = `-`.
*     a component of a structure: its type is not what this resolves
      RETURN.
    ENDIF.
    lv_leading = boolc( lv_from = 0 ).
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
    IF ls_hit-kind = `keyword` AND rs_target-arrow IS INITIAL.
      rs_target-keyword = abap_true.
    ENDIF.
    IF lv_leading = abap_true AND rs_target-qualifier IS INITIAL.
      classify( EXPORTING it_words = lt_words it_lines = lt_lines iv_at = lv_at CHANGING cs_target = rs_target ).
    ENDIF.
    IF rs_target-name IS NOT INITIAL.
      rs_target-found = abap_true.
    ENDIF.
  ENDMETHOD.

  METHOD classify.
    DATA ls_word TYPE ty_word.
    DATA lv_index TYPE i.
    DATA lv_previous TYPE string.
    DATA lv_line TYPE string.
    DATA lv_from TYPE i.
    DATA lv_gap TYPE string.
    READ TABLE it_words INTO ls_word INDEX iv_at.
*   where a name can only be a type or an object: after TYPE, REF TO,
*   INTERFACES, INHERITING FROM, NEW, CAST, CATCH, RAISING, or in front of
*   => or ~ (the cursor on X in X=>name)
      IF ls_word-index > 1.
        lv_index = iv_at - 1.
        lv_previous = text_at( it_words = it_words iv_at = lv_index ).
        CASE lv_previous.
          WHEN `TYPE` OR `TO` OR `INTERFACES` OR `FROM` OR `NEW` OR `CAST` OR `CATCH` OR `RAISING`.
            cs_target-object = abap_true.
        ENDCASE.
      ENDIF.
      IF ls_word-text CS `~`.
        cs_target-object = abap_true.
      ENDIF.
      READ TABLE it_lines INTO lv_line INDEX ls_word-line.
      lv_from = ls_word-col + strlen( ls_word-text ).
      IF lv_from < strlen( lv_line ).
        lv_gap = lv_line+lv_from.
        CONDENSE lv_gap NO-GAPS.
        IF strlen( lv_gap ) >= 2 AND lv_gap(2) = `=>`.
          cs_target-object = abap_true.
        ENDIF.
        IF lv_line+lv_from(1) = `(`.
          cs_target-call = abap_true.
        ENDIF.
      ENDIF.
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
    DATA ls_other TYPE ty_word.
    DATA lv_head TYPE string.
    DATA lv_prev TYPE string.
    DATA lv_prev2 TYPE string.
    DATA lv_text TYPE string.
    DATA lv_first TYPE i.
    DATA lv_index TYPE i.
    DATA lv_depth TYPE i.
    DATA lv_word TYPE string.
    DATA lv_last TYPE string.
    READ TABLE it_words INTO ls_word INDEX iv_at.
    IF ls_word-kind <> `name` AND ls_word-kind <> `keyword`.
      RETURN.
    ENDIF.
    lv_text = bare( ls_word-text ).
    IF lv_text <> iv_name.
      RETURN.
    ENDIF.
    lv_first = iv_at - ls_word-index + 1.
    lv_head = text_at( it_words = it_words iv_at = lv_first ).
    IF ls_word-index > 1.
      lv_index = iv_at - 1.
      lv_prev = text_at( it_words = it_words iv_at = lv_index ).
    ENDIF.
    IF ls_word-index > 2.
      lv_index = iv_at - 2.
      lv_prev2 = text_at( it_words = it_words iv_at = lv_index ).
    ENDIF.
*   inline DATA( x ) and FINAL( x ), wherever the statement starts
    IF lv_prev = `(` AND ( lv_prev2 = `DATA` OR lv_prev2 = `FINAL` ).
      rv_yes = abap_true.
      RETURN.
    ENDIF.
    IF iv_mode = c_global AND ls_word-index = 2
        AND ( lv_head = `FORM` OR lv_head = `CLASS` OR lv_head = `INTERFACE` ).
      rv_yes = abap_true.
      RETURN.
    ENDIF.
    IF head_declares( lv_head ) = abap_false.
      RETURN.
    ENDIF.
*   METHODS, EVENTS and ALIASES declare at class level only
    IF iv_mode = c_local AND ( lv_head = `METHODS` OR lv_head = `CLASS-METHODS` OR lv_head = `EVENTS`
        OR lv_head = `CLASS-EVENTS` OR lv_head = `ALIASES` OR lv_head = `CLASS-DATA` ).
      RETURN.
    ENDIF.
*   inside BEGIN OF ... END OF the names are components, not declarations
    lv_index = lv_first.
    WHILE lv_index < iv_at.
      READ TABLE it_words INTO ls_other INDEX lv_index.
      lv_word = to_upper( ls_other-text ).
      IF lv_word = `OF` AND lv_last = `BEGIN`.
        lv_depth = lv_depth + 1.
      ELSEIF lv_word = `OF` AND lv_last = `END`.
        lv_depth = lv_depth - 1.
      ENDIF.
      lv_last = lv_word.
      lv_index = lv_index + 1.
    ENDWHILE.
    IF lv_prev = `OF` AND lv_prev2 = `BEGIN`.
*     the structure's own name, counted in above as already open
      IF lv_depth = 1.
        rv_yes = abap_true.
      ENDIF.
      RETURN.
    ENDIF.
    IF lv_depth > 0.
      RETURN.
    ENDIF.
    IF ls_word-index = 2 OR lv_prev = `:` OR lv_prev = `,`.
      rv_yes = abap_true.
    ENDIF.
  ENDMETHOD.

  METHOD enclosing.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA ls_name TYPE ty_word.
    DATA lv_block TYPE i.
    DATA lv_at TYPE i.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    LOOP AT lt_words INTO ls_word WHERE line = iv_line AND block > 0.
      lv_block = ls_word-block.
      EXIT.
    ENDLOOP.
    IF lv_block = 0.
*     a line with no word on it: the block of the last word before it
      LOOP AT lt_words INTO ls_word WHERE line < iv_line.
        lv_block = ls_word-block.
      ENDLOOP.
    ENDIF.
    IF lv_block = 0.
      RETURN.
    ENDIF.
    READ TABLE lt_words INTO ls_word WITH KEY block = lv_block index = 1.
    lv_at = sy-tabix + 1.
    READ TABLE lt_words INTO ls_name INDEX lv_at.
    IF sy-subrc = 0 AND ls_name-stmt = ls_word-stmt.
      rv_name = to_upper( ls_name-text ).
    ENDIF.
  ENDMETHOD.

  METHOD owner_of.
    DATA ls_word TYPE ty_word.
    LOOP AT it_words INTO ls_word WHERE line = iv_line.
      rv_owner = ls_word-owner.
      RETURN.
    ENDLOOP.
    LOOP AT it_words INTO ls_word WHERE line < iv_line.
      rv_owner = ls_word-owner.
    ENDLOOP.
  ENDMETHOD.

  METHOD owner.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    rv_owner = owner_of( it_words = lt_words iv_line = iv_line ).
  ENDMETHOD.

  METHOD visible.
*   a class's own section, or the program around every class
    rv_yes = boolc( iv_owner IS INITIAL OR is_word-owner IS INITIAL OR is_word-owner = iv_owner ).
  ENDMETHOD.

  METHOD redefined.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA lv_head TYPE string.
    DATA lv_stmt TYPE i.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    LOOP AT lt_words INTO ls_word WHERE index = 2.
      IF ls_word-owner <> to_upper( iv_owner ) OR bare( ls_word-text ) <> to_upper( iv_method ).
        CONTINUE.
      ENDIF.
      lv_head = text_at( it_words = lt_words iv_at = sy-tabix - 1 ).
      IF lv_head = `METHODS`.
        lv_stmt = ls_word-stmt.
        EXIT.
      ENDIF.
    ENDLOOP.
    IF lv_stmt = 0.
      RETURN.
    ENDIF.
    LOOP AT lt_words INTO ls_word WHERE stmt = lv_stmt.
      IF to_upper( ls_word-text ) = `REDEFINITION`.
        rv_yes = abap_true.
        RETURN.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD interface_parameter.
    DATA lv_interface TYPE string.
    DATA lv_method TYPE string.
    DATA lv_type TYPE string.
    DATA lv_uri TYPE string.
    DATA ls_read TYPE zcl_osd_adt_host=>ty_read.
    CLEAR: ev_uri, es_at.
    SPLIT iv_method AT `~` INTO lv_interface lv_method.
    zcl_osd_adt_host=>require( `SEARCH` ).
    zcl_osd_adt_host=>require( `READ` ).
    lv_type = zcl_osd_adt_whereused=>type_of( lv_interface ).
    lv_uri = source_uri( iv_type = lv_type iv_name = lv_interface ).
    IF lv_uri NS `/source/main`.
      RETURN.
    ENDIF.
    ls_read = zcl_osd_adt_host=>read( iv_type = lv_type iv_name = lv_interface ).
    es_at = parameter( iv_source = ls_read-source iv_method = lv_method iv_name = iv_name ).
    IF es_at-found = abap_true.
      ev_uri = lv_uri.
    ENDIF.
  ENDMETHOD.

  METHOD parameter.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA lv_at TYPE i.
    DATA lv_head TYPE string.
    DATA lv_owner TYPE string.
    DATA lv_prev TYPE string.
    DATA lv_next TYPE string.
    DATA lv_next2 TYPE string.
    DATA lv_index TYPE i.
    DATA lv_method TYPE string.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    lv_method = to_upper( iv_method ).
    LOOP AT lt_words INTO ls_word.
      lv_at = sy-tabix.
      IF ls_word-index = 1.
        lv_head = to_upper( ls_word-text ).
        CLEAR lv_owner.
        CONTINUE.
      ENDIF.
      IF lv_head <> `METHODS` AND lv_head <> `CLASS-METHODS`.
        CONTINUE.
      ENDIF.
      IF iv_owner IS NOT INITIAL AND ls_word-owner <> to_upper( iv_owner ).
        CONTINUE.
      ENDIF.
      lv_index = lv_at - 1.
      lv_prev = text_at( it_words = lt_words iv_at = lv_index ).
*     the method a parameter belongs to: the name after METHODS, a colon or a comma
      IF ls_word-index = 2 AND lv_prev <> `:`.
        lv_owner = bare( ls_word-text ).
        CONTINUE.
      ENDIF.
      IF lv_prev = `:` OR lv_prev = `,`.
        lv_owner = bare( ls_word-text ).
        CONTINUE.
      ENDIF.
      IF lv_owner <> lv_method OR bare( ls_word-text ) <> to_upper( iv_name ).
        CONTINUE.
      ENDIF.
      IF ls_word-kind <> `name` AND ls_word-kind <> `keyword`.
        CONTINUE.
      ENDIF.
      lv_index = lv_at + 1.
      lv_next = text_at( it_words = lt_words iv_at = lv_index ).
      lv_index = lv_at + 2.
      lv_next2 = text_at( it_words = lt_words iv_at = lv_index ).
      IF lv_prev <> `TYPE` AND lv_prev <> `LIKE` AND lv_prev <> `TO` AND lv_prev <> `OF`
          AND ( lv_next = `TYPE` OR lv_next = `LIKE`
                OR ( lv_next = `)` AND ( lv_next2 = `TYPE` OR lv_next2 = `LIKE` ) ) ).
        rs_position = at_word( ls_word ).
        RETURN.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD declaration.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    DATA lv_name TYPE string.
    DATA lv_block TYPE i.
    DATA lv_at TYPE i.
    DATA lv_method TYPE string.
    DATA lv_head TYPE string.
    DATA lv_owner TYPE string.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    lv_name = to_upper( iv_name ).
*   several classes in one source (a test include, a program) keep their
*   own attributes, parameters and methods
    IF iv_line > 0.
      lv_owner = owner_of( it_words = lt_words iv_line = iv_line ).
    ENDIF.
*   implementation: the METHOD statement of exactly that name
    IF iv_implementation = abap_true.
      LOOP AT lt_words INTO ls_word WHERE index = 2.
        IF visible( is_word = ls_word iv_owner = lv_owner ) = abap_false.
          CONTINUE.
        ENDIF.
        lv_at = sy-tabix - 1.
        lv_head = text_at( it_words = lt_words iv_at = lv_at ).
        IF lv_head = `METHOD` AND to_upper( ls_word-text ) = lv_name.
          rs_position = at_word( ls_word ).
          RETURN.
        ENDIF.
      ENDLOOP.
      RETURN.
    ENDIF.
    IF iv_class_only = abap_false AND iv_line > 0.
      LOOP AT lt_words INTO ls_word WHERE line = iv_line AND block > 0.
        lv_block = ls_word-block.
        EXIT.
      ENDLOOP.
      IF lv_block = 0.
        LOOP AT lt_words INTO ls_word WHERE line < iv_line.
          lv_block = ls_word-block.
        ENDLOOP.
      ENDIF.
    ENDIF.
*   1: the block around the cursor
    IF lv_block > 0.
      LOOP AT lt_words INTO ls_word WHERE block = lv_block.
        lv_at = sy-tabix.
        IF declares( it_words = lt_words iv_at = lv_at iv_name = lv_name iv_mode = c_local ) = abap_true.
          rs_position = at_word( ls_word ).
          RETURN.
        ENDIF.
      ENDLOOP.
*     2: its method's parameters (METHOD intf~m: the handler asks the interface)
      lv_method = enclosing( iv_source = iv_source iv_line = iv_line ).
      IF lv_method IS NOT INITIAL AND lv_method NS `~`.
        rs_position = parameter( iv_source = iv_source iv_method = lv_method iv_name = lv_name iv_owner = lv_owner ).
        IF rs_position-found = abap_true.
          RETURN.
        ENDIF.
      ENDIF.
    ENDIF.
    IF iv_skip_class = abap_true.
      RETURN.
    ENDIF.
*   3: outside every block, and the name of a FORM (its opening statement
*   is the first of its block)
    LOOP AT lt_words INTO ls_word.
      lv_at = sy-tabix.
      IF visible( is_word = ls_word iv_owner = lv_owner ) = abap_false.
        CONTINUE.
      ENDIF.
      IF ls_word-block > 0.
        lv_head = text_at( it_words = lt_words iv_at = lv_at - ls_word-index + 1 ).
        IF ls_word-index <> 2 OR lv_head <> `FORM`.
          CONTINUE.
        ENDIF.
      ENDIF.
      IF declares( it_words = lt_words iv_at = lv_at iv_name = lv_name iv_mode = c_global ) = abap_true.
        rs_position = at_word( ls_word ).
        RETURN.
      ENDIF.
    ENDLOOP.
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
    DATA lv_block TYPE i.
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
*   never past the block it is in: an unterminated IF is no match for an
*   ENDIF of the next method
    lv_block = ls_word-block.
    lv_at = lv_at + 1.
    LOOP AT lt_words INTO ls_word FROM lv_at WHERE index = 1.
      IF ls_word-block <> lv_block.
        RETURN.
      ENDIF.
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

  METHOD first.
    DATA lt_words TYPE tt_word.
    DATA lt_lines TYPE string_table.
    DATA ls_word TYPE ty_word.
    words( EXPORTING iv_source = iv_source IMPORTING et_words = lt_words et_lines = lt_lines ).
    LOOP AT lt_words INTO ls_word WHERE kind = `name`.
      IF bare( ls_word-text ) = to_upper( iv_name ).
        rs_position = at_word( ls_word ).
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

  METHOD answer.
    rs_response = zcl_osd_adt_entity=>send( is_request = is_request
      iv_body = document( iv_uri = iv_uri is_position = is_position ) iv_type = c_type ).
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

  METHOD elsewhere.
    DATA lv_type TYPE string.
    DATA lv_target_uri TYPE string.
    DATA ls_at TYPE ty_position.
    DATA ls_read TYPE zcl_osd_adt_host=>ty_read.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    CLEAR: ev_uri, es_at.
    zcl_osd_adt_host=>require( `SEARCH` ).
    zcl_osd_adt_host=>require( `READ` ).
    IF is_target-qualifier IS INITIAL.
*     only where the name stands as a type or an object: a FORM's USING
*     parameter or an inherited attribute named like a table is not one
      IF is_target-object = abap_false.
        lx_error = failure( |{ is_target-name } is not declared here| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
*     a global object of that name: its first mention of itself
      lv_type = zcl_osd_adt_whereused=>type_of( is_target-name ).
      lv_target_uri = source_uri( iv_type = lv_type iv_name = is_target-name ).
      IF lv_target_uri IS INITIAL.
        lx_error = failure( |{ is_target-name } is not declared here and names no object| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
      CLEAR ls_at.
      IF lv_target_uri CS `/source/main`.
        ls_read = zcl_osd_adt_host=>read( iv_type = lv_type iv_name = is_target-name ).
        ls_at = first( iv_source = ls_read-source iv_name = is_target-name ).
      ENDIF.
      ev_uri = lv_target_uri.
      es_at = ls_at.
      RETURN.
    ENDIF.
*   X=>name, X~name: the declaration at class level of X's own source
    lv_type = zcl_osd_adt_whereused=>type_of( is_target-qualifier ).
    lv_target_uri = source_uri( iv_type = lv_type iv_name = is_target-qualifier ).
    IF lv_target_uri NS `/source/main`.
      lx_error = failure( |{ is_target-qualifier } names no object with a source| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    ls_read = zcl_osd_adt_host=>read( iv_type = lv_type iv_name = is_target-qualifier ).
    ls_at = declaration( iv_source = ls_read-source iv_name = is_target-name
      iv_implementation = iv_implementation iv_class_only = abap_true ).
    IF ls_at-found = abap_false.
      lx_error = failure( |{ is_target-name } is not declared in { is_target-qualifier }| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    ev_uri = lv_target_uri.
    es_at = ls_at.
  ENDMETHOD.

  METHOD unqualified.
    DATA lv_method TYPE string.
    DATA lv_owner TYPE string.
    DATA lv_target_uri TYPE string.
    DATA ls_at TYPE ty_position.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    CLEAR: ev_uri, es_at.
*   unqualified: the block and its method's own parameters, then -- for
*   METHOD intf~m -- the interface's, and only then the class
      ls_at = declaration( iv_source = iv_source iv_name = is_target-name iv_line = iv_line
        iv_implementation = iv_implementation iv_skip_class = abap_true ).
      IF ls_at-found = abap_true.
        ev_uri = iv_own_uri.
        es_at = ls_at.
        RETURN.
      ENDIF.
      IF iv_implementation = abap_false.
        lv_method = enclosing( iv_source = iv_source iv_line = iv_line ).
        IF lv_method CS `~`.
          interface_parameter( EXPORTING iv_method = lv_method iv_name = is_target-name
            IMPORTING ev_uri = lv_target_uri es_at = ls_at ).
          IF ls_at-found = abap_true.
            ev_uri = lv_target_uri.
            es_at = ls_at.
            RETURN.
          ENDIF.
        ENDIF.
        lv_owner = owner( iv_source = iv_source iv_line = iv_line ).
        IF lv_method NS `~` AND lv_method IS NOT INITIAL AND is_target-call = abap_false
            AND redefined( iv_source = iv_source iv_owner = lv_owner iv_method = lv_method ) = abap_true.
          lx_error = failure( |{ is_target-name } may be a parameter of the redefined { lv_method }, declared in a superclass| ).
          RAISE EXCEPTION lx_error.
        ENDIF.
        ls_at = declaration( iv_source = iv_source iv_name = is_target-name iv_line = iv_line
          iv_class_only = abap_true ).
        IF ls_at-found = abap_true.
          ev_uri = iv_own_uri.
          es_at = ls_at.
          RETURN.
        ENDIF.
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
    DATA lv_own TYPE abap_bool.
    DATA lv_target_uri TYPE string.
    DATA lv_name TYPE string.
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
      lx_error = failure( `No name to navigate to at this position` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
*   a keyword: an opening one goes to its closing statement; otherwise it
*   is a name only where it is declared (RESULT, NAME)
    IF ls_target-keyword = abap_true.
      ls_at = counterpart( iv_source = lv_source is_position = ls_position ).
      IF ls_at-found = abap_false.
        ls_at = declaration( iv_source = lv_source iv_name = ls_target-name iv_line = ls_position-line
          iv_implementation = lv_implementation ).
      ENDIF.
      IF ls_at-found = abap_false.
        lx_error = failure( |{ ls_target-name } is a keyword here| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
      rs_response = answer( is_request = is_request iv_uri = lv_path is_position = ls_at ).
      RETURN.
    ENDIF.
    IF ls_object-found = abap_true AND ls_target-qualifier = to_upper( ls_object-name ).
      lv_own = abap_true.
    ENDIF.
    IF ls_target-arrow = `->` AND ls_target-qualifier <> `ME`.
      lx_error = failure( |{ ls_target-name } is reached through a variable, whose type is not resolved here| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
*   ME-> / own class=>: at class level only
    IF ls_target-qualifier = `ME` OR lv_own = abap_true.
      ls_at = declaration( iv_source = lv_source iv_name = ls_target-name iv_line = ls_position-line
        iv_implementation = lv_implementation iv_class_only = abap_true ).
      IF ls_at-found = abap_true.
        rs_response = answer( is_request = is_request iv_uri = lv_path is_position = ls_at ).
        RETURN.
      ENDIF.
    ENDIF.
    IF ls_target-qualifier IS INITIAL.
      unqualified( EXPORTING is_target = ls_target iv_source = lv_source iv_line = ls_position-line
        iv_implementation = lv_implementation iv_own_uri = lv_path IMPORTING ev_uri = lv_target_uri es_at = ls_at ).
      IF ls_at-found = abap_true.
        rs_response = answer( is_request = is_request iv_uri = lv_target_uri is_position = ls_at ).
        RETURN.
      ENDIF.
    ENDIF.
*   intf~m with filter=implementation: the METHOD intf~m of this source
    IF ls_target-arrow = `~` AND lv_implementation = abap_true.
      lv_name = ls_target-qualifier && `~` && ls_target-name.
      ls_at = declaration( iv_source = lv_source iv_name = lv_name iv_implementation = abap_true ).
      IF ls_at-found = abap_true.
        rs_response = answer( is_request = is_request iv_uri = lv_path is_position = ls_at ).
        RETURN.
      ENDIF.
    ENDIF.
    IF ls_target-qualifier = `ME` OR lv_own = abap_true.
      lx_error = failure( |{ ls_target-name } is not declared in this class (an inherited one is not resolved)| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    elsewhere( EXPORTING is_target = ls_target iv_source = lv_source iv_line = ls_position-line
      iv_implementation = lv_implementation IMPORTING ev_uri = lv_target_uri es_at = ls_at ).
    rs_response = answer( is_request = is_request iv_uri = lv_target_uri is_position = ls_at ).
  ENDMETHOD.

ENDCLASS.
