* Unmeasured: ABAP keyword documentation, LOOP AT itab REFERENCE INTO dref:
* the row is not copied and the reference points at it (#993).
CLASS zcl_gogen_t_loopref DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             k TYPE string,
             v TYPE i,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
    " a REFERENCE INTO loop over a parameter the caller passes as a local
    CLASS-METHODS chars IMPORTING it_lines TYPE string_table RETURNING VALUE(rv) TYPE i.
ENDCLASS.
CLASS zcl_gogen_t_loopref IMPLEMENTATION.
  METHOD chars.
    LOOP AT it_lines REFERENCE INTO DATA(l).
      rv = rv + strlen( l->* ).
    ENDLOOP.
  ENDMETHOD.
  METHOD run.
    DATA numbers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA rows TYPE ty_rows.
    DATA row TYPE ty_row.
    DATA last TYPE REF TO ty_row.
    DATA n TYPE i.
    APPEND 1 TO numbers.
    APPEND 2 TO numbers.
    LOOP AT numbers REFERENCE INTO DATA(number).
      number->* = number->* * 10.
    ENDLOOP.
    LOOP AT numbers INTO n.
      rv = |{ rv }{ n },|.
    ENDLOOP.
    row-k = `a`. row-v = 1. APPEND row TO rows.
    row-k = `b`. row-v = 2. APPEND row TO rows.
    row-k = `c`. row-v = 3. APPEND row TO rows.
    LOOP AT rows REFERENCE INTO last WHERE v >= 2.
      last->v = last->v + 100.
      rv = |{ rv }{ sy-tabix }{ last->k }|.
    ENDLOOP.
    last->k = `z`.
    LOOP AT rows INTO row.
      rv = |{ rv }/{ row-k }{ row-v }|.
    ENDLOOP.
    " a row appended during the loop keeps the reference of an earlier row
    " valid, and is visited too
    DATA grow TYPE ty_rows.
    row-k = `p`. row-v = 1. APPEND row TO grow.
    row-k = `q`. row-v = 2. APPEND row TO grow.
    LOOP AT grow REFERENCE INTO DATA(g).
      IF sy-tabix = 1.
        row-k = `r`. row-v = 9. APPEND row TO grow.
      ENDIF.
      g->v = g->v * 10.
    ENDLOOP.
    rv = |{ rv }/|.
    LOOP AT grow INTO row.
      rv = |{ rv }{ row-k }{ row-v },|.
    ENDLOOP.
    " zero passes leave the reference as it was; CONTINUE skips the rest
    DATA empty TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA keep TYPE REF TO i.
    GET REFERENCE OF n INTO keep.
    LOOP AT empty REFERENCE INTO keep.
    ENDLOOP.
    keep->* = 7.
    LOOP AT numbers REFERENCE INTO DATA(c).
      IF c->* = 10.
        CONTINUE.
      ENDIF.
      c->* = c->* + 1.
    ENDLOOP.
    DATA any TYPE REF TO data.
    LOOP AT grow REFERENCE INTO any FROM 3.
    ENDLOOP.
    " REFERENCE INTO and ASSIGNING over the same table of i (critic on #1039)
    FIELD-SYMBOLS <x> TYPE i.
    LOOP AT numbers ASSIGNING <x>.
      <x> = <x> + 1000.
    ENDLOOP.
    rv = |{ rv }/{ n }/{ numbers[ 1 ] },{ numbers[ 2 ] }/{ xsdbool( any IS BOUND ) }/{ chars( VALUE #( ( `ab` ) ( `cde` ) ) ) }|.
  ENDMETHOD.
ENDCLASS.
