* Unmeasured: ABAP keyword documentation, REF constructor operator: a data
* reference to the operand itself, for a table expression to the line (#992).
CLASS zcl_gogen_t_refctor DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_inner,
             n TYPE i,
           END OF ty_inner.
    TYPES: BEGIN OF ty_outer,
             name  TYPE string,
             inner TYPE ty_inner,
           END OF ty_outer.
    TYPES ty_stack TYPE STANDARD TABLE OF ty_outer WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_refctor IMPLEMENTATION.
  METHOD run.
    DATA text TYPE string VALUE `a`.
    DATA outer TYPE ty_outer.
    DATA stack TYPE ty_stack.
    DATA numbers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA generic TYPE REF TO data.
    DATA(rtext) = REF #( text ).
    rtext->* = `b`.
    DATA(rinner) = REF #( outer-inner ).
    rinner->n = 5.
    outer-name = `x`. APPEND outer TO stack.
    outer-name = `y`. APPEND outer TO stack.
    DATA(top) = REF #( stack[ lines( stack ) ] ).
    top->name = `top`.
    APPEND 1 TO numbers.
    DATA(rn) = REF #( numbers[ 1 ] ).
    rn->* = 42.
    generic = REF #( text ).
    rv = |{ text }/{ outer-inner-n }/{ stack[ 1 ]-name }{ stack[ 2 ]-name }/{ numbers[ 1 ] }/{ xsdbool( generic IS BOUND ) }|.
    " a reference to a row of structures follows its row through rows added
    " before and after it (critic on #1040)
    DATA(first) = REF #( stack[ 1 ] ).
    outer-name = `w`. APPEND outer TO stack.
    outer-name = `v`. INSERT outer INTO stack INDEX 1.
    first->name = `moved`.
    " a keyed table expression and GET REFERENCE OF a row
    DATA(rk) = REF #( numbers[ table_line = 42 ] ).
    rk->* = 43.
    DATA gr TYPE REF TO i.
    GET REFERENCE OF numbers[ 1 ] INTO gr.
    gr->* = gr->* + 1.
    rv = |{ rv }/{ stack[ 1 ]-name },{ stack[ 2 ]-name },{ stack[ 4 ]-name }/{ numbers[ 1 ] }|.
  ENDMETHOD.
ENDCLASS.
