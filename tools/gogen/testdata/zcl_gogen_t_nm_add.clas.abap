* The class whose name the static method ZCL_GOGEN_T_NM=>ADD used to take
* in Go (#539).
CLASS zcl_gogen_t_nm_add DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
    METHODS twice IMPORTING iv TYPE i RETURNING VALUE(rv) TYPE i.
ENDCLASS.
CLASS zcl_gogen_t_nm_add IMPLEMENTATION.
  METHOD run.
    DATA(o) = NEW zcl_gogen_t_nm_add( ).
    rv = |{ zcl_gogen_t_nm=>add( iv_a = 2 iv_b = 3 ) }/{ o->twice( zcl_gogen_t_nm=>add( iv_a = 1 iv_b = 1 ) ) }|.
  ENDMETHOD.
  METHOD twice.
    rv = iv * 2.
  ENDMETHOD.
ENDCLASS.
