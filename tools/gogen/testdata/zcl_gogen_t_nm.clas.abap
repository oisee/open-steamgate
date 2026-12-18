* A static method X=>M beside a class X_M (#539, from abap-wasm, where
* ZCL_WASM_F32=>ADD sits beside the class ZCL_WASM_F32_ADD): both were the
* same name in Go.
CLASS zcl_gogen_t_nm DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS add IMPORTING iv_a TYPE i iv_b TYPE i RETURNING VALUE(rv) TYPE i.
ENDCLASS.
CLASS zcl_gogen_t_nm IMPLEMENTATION.
  METHOD add.
    rv = iv_a + iv_b.
  ENDMETHOD.
ENDCLASS.
