CLASS zcl_cloud_check_ns DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_cloud_check_ns IMPLEMENTATION.
  METHOD run.
    " the ENTITY of the order: a comment, not EML
    DATA partner TYPE REF TO /xns/cl_partner.
    DATA key TYPE /xns/t_key.
    DATA deferred TYPE REF TO cl_osd_demo_deferred.
    CALL FUNCTION '/XNS/PARTNER_FUNC'.
    key = undefined_var.
  ENDMETHOD.
ENDCLASS.
