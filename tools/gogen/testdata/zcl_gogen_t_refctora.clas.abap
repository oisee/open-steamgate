* Unmeasured: ABAP keyword documentation; a row appended to the table keeps
* a reference to an earlier row valid. The Go host holds a table of i by
* value and checks the reference as it checks ASSIGNING, so there it dumps
* (a known limit, as ZCL_GOGEN_T_LOOPREFA; JS gives the ABAP result).
CLASS zcl_gogen_t_refctora DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_refctora IMPLEMENTATION.
  METHOD run.
    DATA numbers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    APPEND 1 TO numbers.
    DATA(r) = REF #( numbers[ 1 ] ).
    APPEND 2 TO numbers.
    r->* = 42.
    rv = |{ numbers[ 1 ] },{ numbers[ 2 ] }|.
  ENDMETHOD.
ENDCLASS.
