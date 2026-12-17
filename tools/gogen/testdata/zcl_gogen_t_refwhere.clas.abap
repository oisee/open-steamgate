* Unmeasured: ABAP keyword documentation, comparing references; an object
* reference in WHERE and WITH KEY compares by identity (#1029, #831).
CLASS zcl_gogen_t_refwhere DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_entry,
             k TYPE REF TO object,
             v TYPE string,
           END OF ty_entry.
    TYPES ty_entries TYPE STANDARD TABLE OF ty_entry WITH EMPTY KEY.
    TYPES ty_refs TYPE STANDARD TABLE OF REF TO object WITH EMPTY KEY.
    TYPES: BEGIN OF ty_step,
             i TYPE REF TO zif_gogen_t_chunk,
             v TYPE string,
           END OF ty_step.
    TYPES ty_steps TYPE STANDARD TABLE OF ty_step WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_refwhere IMPLEMENTATION.
  METHOD run.
    DATA entries TYPE ty_entries.
    DATA entry TYPE ty_entry.
    DATA refs TYPE ty_refs.
    DATA p0 TYPE REF TO object.
    DATA p1 TYPE REF TO object.
    DATA none TYPE REF TO object.
    p0 = NEW zcl_gogen_t_refwhere( ).
    p1 = NEW zcl_gogen_t_refwhere( ).
    entry-k = p0. entry-v = `a`. APPEND entry TO entries.
    entry-k = p1. entry-v = `b`. APPEND entry TO entries.
    entry-k = p0. entry-v = `c`. APPEND entry TO entries.
    entry-k = none. entry-v = `d`. APPEND entry TO entries.
    LOOP AT entries INTO entry WHERE k = p0.
      rv = |{ rv }{ entry-v }|.
    ENDLOOP.
    rv = |{ rv }/|.
    LOOP AT entries INTO entry WHERE k <> p0.
      rv = |{ rv }{ entry-v }|.
    ENDLOOP.
    rv = |{ rv }/|.
    LOOP AT entries INTO entry WHERE k = none.
      rv = |{ rv }{ entry-v }|.
    ENDLOOP.
    READ TABLE entries INTO entry WITH KEY k = p1.
    rv = |{ rv }/{ sy-subrc }{ entry-v }|.
    DELETE entries WHERE k = p0.
    rv = |{ rv }/{ lines( entries ) }|.
    APPEND p0 TO refs.
    APPEND p1 TO refs.
    READ TABLE refs WITH KEY table_line = p1 TRANSPORTING NO FIELDS.
    rv = |{ rv }/{ sy-subrc }{ sy-tabix }|.
    DELETE refs WHERE table_line = p0.
    rv = |{ rv }/{ lines( refs ) }|.
    " an initial reference of a final class held as REF TO object is initial
    " (a typed nil in Go, critic round 1 on #1050)
    DATA leaf TYPE REF TO zcl_gogen_t_refwhere.
    CLEAR entries.
    entry-k = leaf. entry-v = `n`. APPEND entry TO entries.
    entry-k = p1. entry-v = `m`. APPEND entry TO entries.
    rv = |{ rv }/|.
    LOOP AT entries INTO entry WHERE k = none.
      rv = |{ rv }{ entry-v }|.
    ENDLOOP.
    " an interface component against a class reference
    DATA steps TYPE ty_steps.
    DATA step TYPE ty_step.
    DATA a TYPE REF TO zcl_gogen_t_chunk_a.
    DATA b TYPE REF TO zcl_gogen_t_chunk_b.
    a = NEW #( ).
    b = NEW #( ).
    step-i = a. step-v = `A`. APPEND step TO steps.
    step-i = b. step-v = `B`. APPEND step TO steps.
    rv = |{ rv }/|.
    LOOP AT steps INTO step WHERE i = b.
      rv = |{ rv }{ step-v }|.
    ENDLOOP.
    DELETE steps WHERE i <> a.
    rv = |{ rv }{ lines( steps ) }|.
  ENDMETHOD.
ENDCLASS.
