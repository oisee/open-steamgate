CLASS ltcl_input DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.
  PRIVATE SECTION.
    METHODS position FOR TESTING.
    METHODS content_type FOR TESTING.
ENDCLASS.

CLASS ltcl_input IMPLEMENTATION.

  METHOD position.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_elementinfo=>input( iv_line = 31 iv_column = 3 )
      exp = `{"line":31,"column":3}` ).
  ENDMETHOD.

  METHOD content_type.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_elementinfo=>gc_content_type
      exp = `application/vnd.sap.adt.elementinfo+xml; charset=utf-8` ).
  ENDMETHOD.

ENDCLASS.
