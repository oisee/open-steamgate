* Unmeasured: ABAP keyword documentation, dereferencing operator ->*: the
* data object a typed data reference points to, read and written in place
* (#1011, #537).
CLASS zcl_gogen_t_deref DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             id   TYPE i,
             note TYPE REF TO string,
           END OF ty_row.
    TYPES: BEGIN OF ty_pair,
             a TYPE i,
             b TYPE string,
           END OF ty_pair.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_deref IMPLEMENTATION.
  METHOD run.
    DATA text TYPE string VALUE `hi`.
    DATA count TYPE i VALUE 4.
    DATA pair TYPE ty_pair.
    DATA rtext TYPE REF TO string.
    DATA rcount TYPE REF TO i.
    DATA rpair TYPE REF TO ty_pair.
    DATA row TYPE ty_row.
    DATA copy TYPE string.
    DATA n TYPE i.
    GET REFERENCE OF text INTO rtext.
    GET REFERENCE OF count INTO rcount.
    GET REFERENCE OF pair INTO rpair.
    row-id = 1.
    row-note = rtext.
    copy = rtext->*.
    n = rcount->* * 3 + 1.
    rv = |{ copy }/{ n }/{ row-note->* }|.
    IF row-note->* = `hi`.
      rv = rv && `/eq`.
    ENDIF.
    rtext->* = `ho`.
    rcount->* = rcount->* + 1.
    rpair->*-a = 7.
    pair-b = `x`.
    rv = |{ rv }/{ text }/{ count }/{ rpair->*-a }{ rpair->*-b }|.
    DATA other TYPE ty_pair.
    other-a = 9.
    other-b = `y`.
    rpair->* = other.
    rv = |{ rv }/{ pair-a }{ pair-b }|.
  ENDMETHOD.
ENDCLASS.
