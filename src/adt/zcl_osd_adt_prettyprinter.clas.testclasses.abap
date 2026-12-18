CLASS ltcl_settings DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS defaults FOR TESTING.
    METHODS document_as_a4h FOR TESTING.
    METHODS put_body FOR TESTING RAISING zcx_osd_adt.
    METHODS unknown_style FOR TESTING.
    METHODS foreign_document FOR TESTING.
    METHODS stored_row FOR TESTING.
ENDCLASS.

CLASS ltcl_settings IMPLEMENTATION.

  METHOD defaults.
    DATA ls_settings TYPE zcl_osd_adt_prettyprinter=>ty_settings.
    ls_settings = zcl_osd_adt_prettyprinter=>settings( `NOBODY_HERE` ).
    cl_abap_unit_assert=>assert_true( ls_settings-indentation ).
    cl_abap_unit_assert=>assert_equals( act = ls_settings-style exp = `keywordUpper` ).
    cl_abap_unit_assert=>assert_true( ls_settings-keep ).
  ENDMETHOD.

  METHOD document_as_a4h.
    DATA ls_settings TYPE zcl_osd_adt_prettyprinter=>ty_settings.
    ls_settings = zcl_osd_adt_prettyprinter=>settings( `NOBODY_HERE` ).
*   the reply A4H gave on 2026-12-18, byte for byte
    cl_abap_unit_assert=>assert_equals( act = zcl_osd_adt_prettyprinter=>document( ls_settings )
      exp = `<?xml version="1.0" encoding="utf-8"?><abapformatter:PrettyPrinterSettings abapformatter:indentation="true" abapformatter:style="keywordUpper" abapformatter:keepIdentifier="true" xmlns:abapformatter="http://www.sap.com/adt/prettyprintersettings"/>` ).
  ENDMETHOD.

  METHOD put_body.
    DATA ls_settings TYPE zcl_osd_adt_prettyprinter=>ty_settings.
*   what vsp's SetPrettyPrinterSettings sends
    ls_settings = zcl_osd_adt_prettyprinter=>from_xml( cl_abap_codepage=>convert_to(
      `<?xml version="1.0" encoding="UTF-8"?><prettyprintersettings:PrettyPrinterSettings`
      && ` xmlns:prettyprintersettings="http://www.sap.com/adt/prettyprintersettings"`
      && ` prettyprintersettings:indentation="false" prettyprintersettings:style="keywordLower"/>` ) ).
    cl_abap_unit_assert=>assert_false( ls_settings-indentation ).
    cl_abap_unit_assert=>assert_equals( act = ls_settings-style exp = `keywordLower` ).
*   an attribute the body leaves out keeps its value
    cl_abap_unit_assert=>assert_true( ls_settings-keep ).
  ENDMETHOD.

  METHOD unknown_style.
    TRY.
        zcl_osd_adt_prettyprinter=>from_xml( cl_abap_codepage=>convert_to(
          `<p:PrettyPrinterSettings xmlns:p="http://www.sap.com/adt/prettyprintersettings" p:style="camel"/>` ) ).
        cl_abap_unit_assert=>fail( `an unknown style is refused` ).
      CATCH zcx_osd_adt ##NO_HANDLER.
    ENDTRY.
  ENDMETHOD.

  METHOD foreign_document.
    TRY.
        zcl_osd_adt_prettyprinter=>from_xml( cl_abap_codepage=>convert_to( `<a:PrettyPrinterSettings xmlns:a="urn:other"/>` ) ).
        cl_abap_unit_assert=>fail( `another namespace is not the settings document` ).
      CATCH zcx_osd_adt ##NO_HANDLER.
    ENDTRY.
  ENDMETHOD.

  METHOD stored_row.
    DATA ls_row TYPE zosd_adt_ppset.
    DATA ls_settings TYPE zcl_osd_adt_prettyprinter=>ty_settings.
    ls_row-mandt = sy-mandt.
    ls_row-uname = `PPTEST`.
    ls_row-indentation = abap_false.
    ls_row-casestyle = `toLower`.
    ls_row-keepident = abap_false.
    MODIFY zosd_adt_ppset FROM ls_row.
    ls_settings = zcl_osd_adt_prettyprinter=>settings( `PPTEST` ).
    DELETE FROM zosd_adt_ppset WHERE mandt = sy-mandt AND uname = `PPTEST`.
    cl_abap_unit_assert=>assert_false( ls_settings-indentation ).
    cl_abap_unit_assert=>assert_equals( act = ls_settings-style exp = `toLower` ).
    cl_abap_unit_assert=>assert_false( ls_settings-keep ).
  ENDMETHOD.

ENDCLASS.
