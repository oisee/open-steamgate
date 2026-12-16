* Unmeasured: ABAP keyword documentation, dereferencing operator ->* as the
* target of statements other than a move (#537).
CLASS zcl_gogen_t_derefw DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_derefw IMPLEMENTATION.
  METHOD run.
    DATA text TYPE string VALUE `hi`.
    DATA n TYPE i VALUE 5.
    DATA lines TYPE string_table.
    DATA rtext TYPE REF TO string.
    DATA rn TYPE REF TO i.
    DATA rlines TYPE REF TO string_table.
    DATA line TYPE string.
    GET REFERENCE OF text INTO rtext.
    GET REFERENCE OF n INTO rn.
    GET REFERENCE OF lines INTO rlines.
    CLEAR rtext->*.
    ADD 2 TO rn->*.
    APPEND `a` TO rlines->*.
    APPEND `b` TO rlines->*.
    LOOP AT rlines->* INTO line.
      rv = rv && line.
    ENDLOOP.
    rv = |{ rv }/{ lines( rlines->* ) }/[{ text }]/{ n }|.
  ENDMETHOD.
ENDCLASS.
