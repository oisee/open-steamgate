CLASS ltcl_uri DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.
  PRIVATE SECTION.
    METHODS main FOR TESTING.
    METHODS class_include FOR TESTING.
    METHODS key FOR TESTING.
    METHODS object_of_include FOR TESTING.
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

  METHOD object_of_include.
    DATA ls_object TYPE zcl_osd_adt_types=>ty_object.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>object_path( `/sap/bc/adt/oo/classes/zcl_x/includes/testclasses` )
      exp = `/sap/bc/adt/oo/classes/zcl_x` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>object_path( `/sap/bc/adt/functions/groups/zfg/fmodules/zfm/source/main` )
      exp = `/sap/bc/adt/functions/groups/zfg` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>object_path( `/sap/bc/adt/programs/includes/zinc/source/main` )
      exp = `/sap/bc/adt/programs/includes/zinc/source/main` ).
    ls_object = zcl_osd_adt_types=>object_from_uri( zcl_osd_adt_codecompletion=>object_path( `/sap/bc/adt/oo/classes/zcl_x/includes/testclasses` ) ).
    cl_abap_unit_assert=>assert_equals( act = ls_object-name exp = `ZCL_X` ).
  ENDMETHOD.

  METHOD key.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_codecompletion=>plain( `LOOP AT"\` ) exp = `LOOP AT` ).
  ENDMETHOD.

ENDCLASS.
