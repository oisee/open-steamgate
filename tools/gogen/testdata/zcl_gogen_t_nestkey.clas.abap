* Unmeasured: ABAP keyword documentation, table expressions; a free key may
* name a component of a substructure with - (#1005).
CLASS zcl_gogen_t_nestkey DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_deep,
             tag TYPE string,
           END OF ty_deep.
    TYPES: BEGIN OF ty_inner,
             name TYPE string,
             deep TYPE ty_deep,
           END OF ty_inner.
    TYPES: BEGIN OF ty_row,
             id    TYPE i,
             inner TYPE ty_inner,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_nestkey IMPLEMENTATION.
  METHOD run.
    DATA rows TYPE ty_rows.
    DATA row TYPE ty_row.
    row-id = 1. row-inner-name = `a`. row-inner-deep-tag = `x`. APPEND row TO rows.
    row-id = 2. row-inner-name = `b`. row-inner-deep-tag = `y`. APPEND row TO rows.
    row-id = 3. row-inner-name = `b`. row-inner-deep-tag = `z`. APPEND row TO rows.
    rv = |{ rows[ inner-name = `b` ]-id }|.
    rv = |{ rv }/{ rows[ inner-name = `b` inner-deep-tag = `z` ]-id }|.
    rv = |{ rv }/{ rows[ id = 1 inner-deep-tag = `x` ]-inner-name }|.
    rows[ inner-deep-tag = `y` ]-id = 20.
    rv = |{ rv }/{ rows[ 2 ]-id }/{ xsdbool( line_exists( rows[ inner-name = `q` ] ) ) }{ xsdbool( line_exists( rows[ inner-deep-tag = `z` ] ) ) }|.
    " a reference to a row found by a nested key (with #992)
    DATA(r) = REF #( rows[ inner-deep-tag = `z` ] ).
    r->id = 30.
    rv = |{ rv }/{ rows[ 3 ]-id }|.
    TRY.
        rv = |{ rv }/{ rows[ inner-name = `q` ]-id }|.
      CATCH cx_sy_itab_line_not_found.
        rv = |{ rv }/none|.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.
