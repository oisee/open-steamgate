"! <p class="shorttext synchronized">VSP Git Service: getTypes over this store</p>
"! Overlay of packs/vsp (open-steamgate). Upstream serves domain "git"
"! through the abapGit installed on the system; its getTypes asks
"! ZCL_ABAPGIT_OBJECTS=>SUPPORTED_LIST, and that pulls in the whole of
"! abapGit, which this runtime carries only a few utilities of. Here
"! getTypes answers ZCL_OSD_ADT_TYPES=>ALL( ), the fixed list ADT's object
"! types come from (17 types today), without INCL: an include is serialized
"! by abapGit as a PROG and is no object type in its list. Sorted, in
"! upstream's shape: {"count":n,"types":["CLAS",...]}. Every
"! other action of upstream answers NOT_AVAILABLE; an action upstream does
"! not know answers as upstream does (GIT_ERROR, "Unknown action").
CLASS zcl_vsp_git_service DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_vsp_service.

  PRIVATE SECTION.
    METHODS handle_get_types
      IMPORTING is_message         TYPE zif_vsp_service=>ty_message
      RETURNING VALUE(rs_response) TYPE zif_vsp_service=>ty_response.
ENDCLASS.


CLASS zcl_vsp_git_service IMPLEMENTATION.

  METHOD zif_vsp_service~get_domain.
    rv_domain = 'git'.
  ENDMETHOD.

  METHOD zif_vsp_service~handle_message.
    CASE is_message-action.
      WHEN 'getTypes' OR 'get_types'.
        rs_response = handle_get_types( is_message ).
      WHEN 'export' OR 'import_zip' OR 'import_status' OR 'delete_repo'
          OR 'package_objects' OR 'object_versions' OR 'import' OR 'validate'.
        rs_response = zcl_vsp_utils=>build_error(
          iv_id      = is_message-id
          iv_code    = 'NOT_AVAILABLE'
          iv_message = |Action '{ is_message-action }' needs abapGit, which this system (open-steamgate, packs/vsp) does not run| ).
      WHEN OTHERS.
        rs_response-id = is_message-id.
        rs_response-success = abap_false.
        rs_response-error = |\{"code":"GIT_ERROR","message":"Unknown action: { zcl_vsp_utils=>escape_json( is_message-action ) }"\}|.
    ENDCASE.
  ENDMETHOD.

  METHOD zif_vsp_service~on_disconnect.
    RETURN.
  ENDMETHOD.

  METHOD handle_get_types.
    DATA lt_all TYPE zcl_osd_adt_types=>tt_type.
    DATA ls_type TYPE zcl_osd_adt_types=>ty_type.
    DATA lt_types TYPE string_table.
    DATA lv_type TYPE string.
    DATA lv_types_json TYPE string.

    lt_all = zcl_osd_adt_types=>all( ).
    LOOP AT lt_all INTO ls_type.
*     an include is a program to abapGit, not an object type of its own
      IF ls_type-type = `INCL`.
        CONTINUE.
      ENDIF.
      APPEND ls_type-type TO lt_types.
    ENDLOOP.
    SORT lt_types.
    DELETE ADJACENT DUPLICATES FROM lt_types.

    LOOP AT lt_types INTO lv_type.
      IF lv_types_json IS NOT INITIAL.
        lv_types_json = |{ lv_types_json },|.
      ENDIF.
      lv_types_json = |{ lv_types_json }"{ lv_type }"|.
    ENDLOOP.

    rs_response-id = is_message-id.
    rs_response-success = abap_true.
    rs_response-data = |\{"count":{ lines( lt_types ) },"types":[{ lv_types_json }]\}|.
  ENDMETHOD.

ENDCLASS.
