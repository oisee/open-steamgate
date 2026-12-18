* Unmeasured: ABAP keyword documentation; a CONV d( ... ) operand of + or -
* into a d target is date arithmetic, as a variable of type d is (#1006).
CLASS zcl_gogen_t_convd DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_convd IMPLEMENTATION.
  METHOD run.
    DATA day TYPE d.
    DATA offset TYPE i VALUE 3.
    DATA text TYPE c LENGTH 8 VALUE '20241230'.
    day = CONV d( '20240101' ) + offset.
    rv = day.
    day = CONV d( text ) + offset.
    rv = |{ rv }/{ day }|.
    day = CONV d( '20240301' ) - 1.
    rv = |{ rv }/{ day }|.
    " the constructor on the right, and a negative number subtracted
    day = day + CONV i( text+6(2) ).
    rv = |{ rv }/{ day }|.
    day = day - -1.
    rv = |{ rv }/{ day }|.
  ENDMETHOD.
ENDCLASS.
