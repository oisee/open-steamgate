* A table whose rows are held only because a reference to one of its rows
* is taken in an expression, passed to a typed parameter (critic round 2 on
* #1040): caller and callee must agree on how the rows are held.
CLASS zcl_gogen_t_refctorp DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             k TYPE string,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
    CLASS-METHODS count IMPORTING it TYPE ty_rows RETURNING VALUE(rv) TYPE i.
ENDCLASS.
CLASS zcl_gogen_t_refctorp IMPLEMENTATION.
  METHOD count.
    rv = lines( it ).
  ENDMETHOD.
  METHOD run.
    DATA(rows) = VALUE ty_rows( ( k = `a` ) ( k = `b` ) ).
    DATA(r) = REF #( rows[ 2 ] ).
    r->k = `z`.
    rv = |{ rows[ 2 ]-k }/{ count( rows ) }|.
  ENDMETHOD.
ENDCLASS.
