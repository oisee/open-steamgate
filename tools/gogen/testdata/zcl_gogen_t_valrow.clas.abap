* Unmeasured: ABAP keyword documentation, VALUE for internal tables; a row
* given as ( dobj ) is inserted as a whole (#1010).
CLASS zcl_gogen_t_valrow DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             id   TYPE i,
             name TYPE string,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_valrow IMPLEMENTATION.
  METHOD run.
    DATA(rows) = VALUE ty_rows( ( id = 1 name = `a` ) ( id = 2 name = `b` ) ).
    DATA one TYPE ty_row.
    one-id = 9. one-name = `z`.
    DATA(copy) = VALUE ty_rows( ( rows[ 2 ] ) ( one ) ( id = 3 name = `c` ) ( rows[ id = 1 ] ) ).
    " the rows are copies: changing the sources leaves copy as it was
    rows[ 2 ]-name = `changed`.
    rows[ id = 1 ]-name = `keyed`.
    one-name = `y`.
    rv = |{ lines( copy ) }|.
    LOOP AT copy INTO DATA(r).
      rv = |{ rv }/{ r-id }{ r-name }|.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
