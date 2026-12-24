"! <p class="shorttext synchronized">VSP bridge over HTTP: the READ actions</p>
"! The same ZCL_VSP_*_SERVICE classes that ZADT_VSP calls, reached with one
"! GET instead of a WebSocket: /sap/bc/osd/vsp/<domain>/<action>?<param>=...
"! `osd mcp` is the client (docs/osd-mcp.md). Nothing is computed here: the
"! body is the service's own data, so the socket and this route cannot
"! disagree. Only the actions listed in SERVICE are routed. A new action of
"! a service is therefore not reachable by GET until somebody decides that
"! it only reads.
CLASS zcl_osd_vsp_http DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES if_http_extension.

    TYPES:
      BEGIN OF ty_answer,
        status TYPE i,
        reason TYPE string,
        body   TYPE string,
      END OF ty_answer.

*   without a server, so ABAP Unit needs no listener
    CLASS-METHODS answer
      IMPORTING iv_method        TYPE string
                iv_path          TYPE string
                it_fields        TYPE tihttpnvp
*               the raw query string: what the decoder cannot turn into
*               text is a 400, as on the OData fronts
                iv_query         TYPE string OPTIONAL
      RETURNING VALUE(rs_answer) TYPE ty_answer.

  PRIVATE SECTION.
*   what a name or a language is written with
    CONSTANTS c_allowed TYPE string VALUE
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789_/-$#%&=<>!.~'.

    CLASS-METHODS service
      IMPORTING iv_domain         TYPE string
                iv_action         TYPE string
      RETURNING VALUE(ri_service) TYPE REF TO zif_vsp_service.

    CLASS-METHODS refuse
      IMPORTING iv_status        TYPE i
                iv_reason        TYPE string
                iv_code          TYPE string
                iv_message       TYPE string
      RETURNING VALUE(rs_answer) TYPE ty_answer.
ENDCLASS.


CLASS zcl_osd_vsp_http IMPLEMENTATION.

  METHOD if_http_extension~handle_request.
    DATA lt_fields TYPE tihttpnvp.
    DATA ls_answer TYPE ty_answer.

    server->request->get_form_fields_cs( CHANGING fields = lt_fields ).
    ls_answer = answer(
      iv_method = server->request->get_method( )
      iv_path   = server->request->get_header_field( '~path_info' )
      it_fields = lt_fields
      iv_query  = server->request->get_header_field( '~query_string' ) ).

    server->response->set_header_field( name  = 'content-type'
                                        value = 'application/json; charset=utf-8' ).
    server->response->set_cdata( ls_answer-body ).
    server->response->set_status( code   = ls_answer-status
                                  reason = ls_answer-reason ).
  ENDMETHOD.

  METHOD answer.
    DATA lv_path TYPE string.
    DATA ls_message TYPE zif_vsp_service=>ty_message.
    DATA ls_response TYPE zif_vsp_service=>ty_response.
    DATA li_service TYPE REF TO zif_vsp_service.
    DATA lt_params TYPE string_table.
    DATA lv_name TYPE string.
    DATA lv_value TYPE string.
    DATA lx_error TYPE REF TO cx_root.
    DATA lx_query TYPE REF TO zcx_stg_error.
    FIELD-SYMBOLS <ls_field> LIKE LINE OF it_fields.

    lv_path = iv_path.
    SHIFT lv_path LEFT DELETING LEADING '/'.
    SPLIT lv_path AT '/' INTO ls_message-domain ls_message-action.

    li_service = service( iv_domain = ls_message-domain
                          iv_action = ls_message-action ).
    IF li_service IS INITIAL.
      rs_answer = refuse( iv_status  = 404
                          iv_reason  = 'Not Found'
                          iv_code    = 'NOT_SERVED'
                          iv_message = |No READ action at '{ iv_path }'| ).
      RETURN.
    ENDIF.
    IF iv_method <> 'GET'.
      rs_answer = refuse( iv_status  = 405
                          iv_reason  = 'Method Not Allowed'
                          iv_code    = 'METHOD_NOT_ALLOWED'
                          iv_message = 'Only GET is served' ).
      RETURN.
    ENDIF.

    TRY.
        zcl_stg_url=>refuse_undecodable( iv_query ).
      CATCH zcx_stg_error INTO lx_query.
        rs_answer = refuse( iv_status  = 400
                            iv_reason  = 'Bad Request'
                            iv_code    = 'BAD_QUERY'
                            iv_message = lx_query->message ).
        RETURN.
    ENDTRY.

    LOOP AT it_fields ASSIGNING <ls_field>.
      lv_name = <ls_field>-name.
      lv_value = <ls_field>-value.
*     vsp's EXTRACT_PARAM reads a value up to the next quote and does not
*     undo an escape, so a quote, a backslash or a line break would arrive
*     cut or changed and answer for another object
      IF lv_name CN c_allowed OR lv_value CN c_allowed.
        rs_answer = refuse( iv_status  = 400
                            iv_reason  = 'Bad Request'
                            iv_code    = 'BAD_PARAM'
                            iv_message = 'A parameter contains a character no name has' ).
        RETURN.
      ENDIF.
      APPEND zcl_vsp_utils=>json_str( iv_key   = lv_name
                                      iv_value = lv_value ) TO lt_params.
    ENDLOOP.

    ls_message-id = 'http'.
    ls_message-params = zcl_vsp_utils=>json_obj( zcl_vsp_utils=>json_join( lt_params ) ).

    TRY.
        ls_response = li_service->handle_message( iv_session_id = 'http'
                                                  is_message    = ls_message ).
      CATCH cx_root INTO lx_error.
        rs_answer = refuse( iv_status  = 500
                            iv_reason  = 'Internal Server Error'
                            iv_code    = 'SERVICE_EXCEPTION'
                            iv_message = lx_error->get_text( ) ).
        RETURN.
    ENDTRY.

    IF ls_response-success = abap_true.
      rs_answer-status = 200.
      rs_answer-reason = 'OK'.
      rs_answer-body = ls_response-data.
    ELSE.
      rs_answer-status = 400.
      rs_answer-reason = 'Bad Request'.
      rs_answer-body = zcl_vsp_utils=>json_obj( |"error":{ ls_response-error }| ).
    ENDIF.
  ENDMETHOD.

  METHOD service.
    CASE iv_domain.
      WHEN 'report'.
        IF iv_action = 'getTextElements' OR iv_action = 'getVariants'.
          CREATE OBJECT ri_service TYPE zcl_vsp_report_service.
        ENDIF.
      WHEN 'git'.
        IF iv_action = 'getTypes'.
          CREATE OBJECT ri_service TYPE zcl_vsp_git_service.
        ENDIF.
    ENDCASE.
  ENDMETHOD.

  METHOD refuse.
    DATA ls_error TYPE zif_vsp_service=>ty_response.
    ls_error = zcl_vsp_utils=>build_error( iv_id      = 'http'
                                           iv_code    = iv_code
                                           iv_message = iv_message ).
    rs_answer-status = iv_status.
    rs_answer-reason = iv_reason.
    rs_answer-body = zcl_vsp_utils=>json_obj( |"error":{ ls_error-error }| ).
  ENDMETHOD.

ENDCLASS.
