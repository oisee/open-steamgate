CLASS ltcl_uri DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.
  PRIVATE SECTION.
    METHODS main FOR TESTING.
    METHODS class_include FOR TESTING.
    METHODS key FOR TESTING.
ENDCLASS.

CLASS ltcl_uri IMPLEMENTATION.

  METHOD main.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>include_of( `/sap/bc/adt/programs/programs/zx/source/main` )
      exp = `main` ).
  ENDMETHOD.

  METHOD class_include.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>include_of( `/sap/bc/adt/oo/classes/zcl_x/includes/testclasses` )
      exp = `testclasses` ).
  ENDMETHOD.

  METHOD key.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>plain( `LOOP AT"\` ) exp = `LOOP AT` ).
  ENDMETHOD.

ENDCLASS.
