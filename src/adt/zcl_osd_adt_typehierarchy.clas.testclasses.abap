CLASS ltcl_input DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.
  PRIVATE SECTION.
    METHODS super_types FOR TESTING.
    METHODS no_type FOR TESTING.
ENDCLASS.

CLASS ltcl_input IMPLEMENTATION.

  METHOD super_types.
    cl_abap_unit_assert=>assert_equals(
      act = zcl_osd_adt_typehierarchy=>input( iv_line = 5 iv_column = 7 iv_type = `superTypes`
        iv_uri = `/sap/bc/adt/programs/programs/zosg_th2/source/main` )
      exp = `{"line":5,"column":7,"type":"superTypes","uri":"/sap/bc/adt/programs/programs/zosg_th2/source/main"}` ).
  ENDMETHOD.

  METHOD no_type.
    cl_abap_unit_assert=>assert_equals(
      act = zcl_osd_adt_typehierarchy=>input( iv_line = 1 iv_column = 0 iv_type = `` iv_uri = `/a"b` )
      exp = `{"line":1,"column":0,"type":"","uri":"/a\"b"}` ).
  ENDMETHOD.

ENDCLASS.
