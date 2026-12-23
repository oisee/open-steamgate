"! <p class="shorttext synchronized">VSP debug service: not served here</p>
"! Overlay of packs/vsp (open-steamgate). The upstream class needs what
"! this runtime does not have, and ZCL_VSP_APC_HANDLER creates it
"! statically, so the domain stays and every action answers NOT_AVAILABLE
"! in the handler's own error shape. The wire format is upstream's.
CLASS zcl_vsp_debug_service DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_vsp_service.
ENDCLASS.


CLASS zcl_vsp_debug_service IMPLEMENTATION.

  METHOD zif_vsp_service~get_domain.
    rv_domain = 'debug'.
  ENDMETHOD.

  METHOD zif_vsp_service~handle_message.
    rs_response = zcl_vsp_utils=>build_error(
      iv_id      = is_message-id
      iv_code    = 'NOT_AVAILABLE'
      iv_message = |Domain 'debug' is not served by this system (open-steamgate, packs/vsp)| ).
  ENDMETHOD.

  METHOD zif_vsp_service~on_disconnect.
    RETURN.
  ENDMETHOD.

ENDCLASS.
