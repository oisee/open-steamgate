CLASS ltcl_atc DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.
  PRIVATE SECTION.
    METHODS customizing FOR TESTING.
    METHODS run_body FOR TESTING RAISING zcx_osd_adt.
    METHODS answer FOR TESTING RAISING zcx_osd_adt.
    METHODS documents FOR TESTING RAISING zcx_osd_adt.
    METHODS nothing_known FOR TESTING.
    METHODS unknown_object FOR TESTING.
    METHODS paths FOR TESTING.
    METHODS stamp FOR TESTING.
ENDCLASS.

CLASS ltcl_atc IMPLEMENTATION.

  METHOD customizing.
    DATA lv_xml TYPE string.
    lv_xml = zcl_osd_adt_atc=>customizing( ).
    cl_abap_unit_assert=>assert_char_cp( act = lv_xml exp = `*<property name="systemCheckVariant" value="OSD_ABAPLINT"/>*` ).
    cl_abap_unit_assert=>assert_char_cp( act = lv_xml exp = `*<reason id="FPOS" justificationMandatory="true"*` ).
  ENDMETHOD.

  METHOD run_body.
*   vsp's run body, with an include URI and a fragment
    DATA lv_body TYPE string.
    lv_body = `<?xml version="1.0" encoding="UTF-8"?><atc:run maximumVerdicts="100" xmlns:atc="http://www.sap.com/adt/atc">`
      && `<objectSets xmlns:adtcore="http://www.sap.com/adt/core"><objectSet kind="inclusive"><adtcore:objectReferences>`
      && `<adtcore:objectReference adtcore:uri="/sap/bc/adt/oo/classes/zcl_osd_adt_atc"/>`
      && `<adtcore:objectReference adtcore:uri="/sap/bc/adt/oo/classes/zcl_osd_adt_atc/includes/testclasses#start=1,1"/>`
      && `</adtcore:objectReferences></objectSet></objectSets></atc:run>`.
    cl_abap_unit_assert=>assert_equals(
      act = zcl_osd_adt_atc=>objects_json( cl_abap_codepage=>convert_to( lv_body ) )
      exp = `{"objects":[{"type":"CLAS","name":"ZCL_OSD_ADT_ATC"}]}` ).
  ENDMETHOD.

  METHOD answer.
    DATA lt_objects TYPE zcl_osd_adt_atc=>tt_object.
    DATA ls_object TYPE zcl_osd_adt_atc=>ty_object.
    DATA ls_finding TYPE zcl_osd_adt_atc=>ty_finding.
    lt_objects = zcl_osd_adt_atc=>parse_answer( `[{"type":"CLAS","name":"ZCL_X","found":true,"package":"$TMP","findings":[`
      && `{"rule":"keyword_case","title":"Keyword case","priority":2,"message":"Keyword should be upper case",`
      && `"location":"/sap/bc/adt/oo/classes/zcl_x/source/main#start=3,5"}]}]` ).
    READ TABLE lt_objects INDEX 1 INTO ls_object.
    cl_abap_unit_assert=>assert_equals( act = ls_object-package exp = `$TMP` ).
    cl_abap_unit_assert=>assert_equals( act = ls_object-found exp = abap_true ).
    READ TABLE ls_object-findings INDEX 1 INTO ls_finding.
    cl_abap_unit_assert=>assert_equals( act = ls_finding-priority exp = 2 ).
    cl_abap_unit_assert=>assert_equals( act = ls_finding-rule exp = `keyword_case` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>stats( lt_objects ) exp = `0,1,0` ).
  ENDMETHOD.

  METHOD documents.
    DATA lt_objects TYPE zcl_osd_adt_atc=>tt_object.
    DATA lv_xml TYPE string.
    lt_objects = zcl_osd_adt_atc=>parse_answer( `[{"type":"CLAS","name":"ZCL_X","found":true,"package":"$TMP","findings":[`
      && `{"rule":"r","title":"T","priority":1,"message":"a < b","location":"/sap/bc/adt/oo/classes/zcl_x/source/main#start=3,5"}]}]` ).
    lv_xml = zcl_osd_adt_atc=>run_document( iv_id = `ID1` iv_stamp = `2026-12-18T23:24:20Z` it_objects = lt_objects ).
    cl_abap_unit_assert=>assert_char_cp( act = lv_xml exp = `*<atcinfo:description>1,0,0</atcinfo:description>*` ).
    lv_xml = zcl_osd_adt_atc=>worklist( iv_id = `ID1` iv_stamp = `2026-12-18T23:24:20Z` it_objects = lt_objects ).
    cl_abap_unit_assert=>assert_char_cp( act = lv_xml
      exp = `*<atcobject:object adtcore:uri="/sap/bc/adt/atc/objects/R3TR/CLAS/ZCL_X"*atcfinding:priority="1"*messageTitle="a &lt; b"*` ).
  ENDMETHOD.

  METHOD nothing_known.
    TRY.
        zcl_osd_adt_atc=>objects_json( cl_abap_codepage=>convert_to( `<atc:run xmlns:atc="http://www.sap.com/adt/atc"/>` ) ).
        cl_abap_unit_assert=>fail( `an empty run is refused` ).
      CATCH zcx_osd_adt.
        RETURN.
    ENDTRY.
  ENDMETHOD.

  METHOD unknown_object.
*   a known shape whose object the host does not have (found = false) is
*   refused; one it has passes
    DATA lt_objects TYPE zcl_osd_adt_atc=>tt_object.
    DATA ls_object TYPE zcl_osd_adt_atc=>ty_object.
    ls_object-type = `CLAS`.
    ls_object-name = `ZCL_THERE`.
    ls_object-found = abap_true.
    APPEND ls_object TO lt_objects.
    TRY.
        zcl_osd_adt_atc=>refuse_unknown( lt_objects ).
      CATCH zcx_osd_adt.
        cl_abap_unit_assert=>fail( `a known object is not refused` ).
    ENDTRY.
    ls_object-name = `ZCL_NOPE`.
    ls_object-found = abap_false.
    APPEND ls_object TO lt_objects.
    TRY.
        zcl_osd_adt_atc=>refuse_unknown( lt_objects ).
        cl_abap_unit_assert=>fail( `an unknown object is refused` ).
      CATCH zcx_osd_adt.
        RETURN.
    ENDTRY.
  ENDMETHOD.

  METHOD paths.
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>object_path( `/sap/bc/adt/programs/includes/zinc/source/main` )
      exp = `/sap/bc/adt/programs/includes/zinc` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>object_path( `/sap/bc/adt/oo/classes/zcl_x/includes/testclasses` )
      exp = `/sap/bc/adt/oo/classes/zcl_x` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>object_path( `/sap/bc/adt/functions/groups/zfg/fmodules/zfm/source/main` )
      exp = `/sap/bc/adt/functions/groups/zfg` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>object_path( `/sap/bc/adt/functions/groups/zfg/includes/lzfgtop` )
      exp = `/sap/bc/adt/functions/groups/zfg` ).
  ENDMETHOD.

  METHOD stamp.
*   A4H: 2026-12-18T23:24:43Z, no fraction; the table keeps 20 characters
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>stamp_of( `2026-12-18T23:24:43.123Z` ) exp = `2026-12-18T23:24:43Z` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_atc=>stamp_of( `2026-12-18T23:24:43Z` ) exp = `2026-12-18T23:24:43Z` ).
  ENDMETHOD.

ENDCLASS.
