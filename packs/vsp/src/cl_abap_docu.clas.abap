"! Stand-in of packs/vsp (open-steamgate): this system carries no ABAP
"! keyword documentation, so every conversion raises the exception a
"! system raises for a name it has no document for, and ZADT_VSP's
"! system.get_abap_help answers found = false. Only the one method
"! ZCL_VSP_APC_HANDLER calls.
CLASS cl_abap_docu DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS convert_itf_to_html
      IMPORTING
        area  TYPE string
        name  TYPE string
        langu TYPE sy-langu DEFAULT sy-langu
      EXPORTING
        html  TYPE abapdocu_html_tab
      RAISING
        cx_abap_docu_conversion.
ENDCLASS.

CLASS cl_abap_docu IMPLEMENTATION.
  METHOD convert_itf_to_html.
    CLEAR html.
    RAISE EXCEPTION TYPE cx_abap_docu_conversion.
  ENDMETHOD.
ENDCLASS.
