* Unmeasured: ABAP value semantics through ->* (critic round 1 on #1038):
* a move out of ref->* copies, a reference to ref->* and a generic CHANGING
* actual reach the slot, a whole write through a reference to a table row
* writes the row.
CLASS zcl_gogen_t_derefc DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_pair,
             a TYPE i,
             b TYPE string,
           END OF ty_pair.
    TYPES ty_pairs TYPE STANDARD TABLE OF ty_pair WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
  PRIVATE SECTION.
    CLASS-METHODS bump CHANGING c TYPE any.
ENDCLASS.
CLASS zcl_gogen_t_derefc IMPLEMENTATION.
  METHOD bump.
    c = c + 1.
  ENDMETHOD.
  METHOD run.
    DATA lines TYPE string_table.
    DATA copy TYPE string_table.
    DATA rlines TYPE REF TO string_table.
    DATA pair TYPE ty_pair.
    DATA cp TYPE ty_pair.
    DATA rpair TYPE REF TO ty_pair.
    DATA n TYPE i VALUE 1.
    DATA rn TYPE REF TO i.
    DATA rn2 TYPE REF TO i.
    DATA pairs TYPE ty_pairs.
    DATA dr TYPE REF TO ty_pair.
    GET REFERENCE OF lines INTO rlines.
    APPEND `a` TO lines.
    copy = rlines->*.
    APPEND `b` TO copy.
    GET REFERENCE OF pair INTO rpair.
    pair-a = 1.
    cp = rpair->*.
    cp-a = 5.
    rv = |{ lines( lines ) }/{ pair-a }|.
    GET REFERENCE OF n INTO rn.
    GET REFERENCE OF rn->* INTO rn2.
    rn2->* = 7.
    bump( CHANGING c = rn->* ).
    rv = |{ rv }/{ n }|.
    pair-a = 1. pair-b = `x`. APPEND pair TO pairs.
    pair-a = 2. pair-b = `y`. APPEND pair TO pairs.
    READ TABLE pairs WITH KEY a = 2 REFERENCE INTO dr.
    cp-a = 9. cp-b = `z`.
    dr->* = cp.
    READ TABLE pairs WITH KEY a = 1 REFERENCE INTO dr.
    CLEAR dr->*.
    LOOP AT pairs INTO pair.
      rv = |{ rv }/{ pair-a }{ pair-b }|.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
