* Unmeasured: ABAP keyword documentation; a reference to a table row that is
* deleted is no longer valid, and dereferencing it is a runtime error, not a
* read of the next row (critic on #1040).
CLASS zcl_gogen_t_refctord DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             k TYPE string,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_refctord IMPLEMENTATION.
  METHOD run.
    DATA rows TYPE ty_rows.
    DATA row TYPE ty_row.
    row-k = `a`. APPEND row TO rows.
    row-k = `b`. APPEND row TO rows.
    DATA(r) = REF #( rows[ 1 ] ).
    DELETE rows INDEX 1.
    rv = r->k.
  ENDMETHOD.
ENDCLASS.
