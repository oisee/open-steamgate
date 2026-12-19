"! ATC over ADT, as A4H answers it (measured 2026-12-18,
"! test/fixtures/adt-atc-a4h.json):
"!   GET  /sap/bc/adt/atc/customizing             the check variant and the
"!                                                exemption reasons
"!   POST /sap/bc/adt/atc/worklists?checkVariant  a new worklist, its id as
"!                                                text/plain
"!   POST /sap/bc/adt/atc/runs?worklistId         a run over the objects of
"!                                                the body: the counts
"!   GET  /sap/bc/adt/atc/worklists/:id           the worklist: every object
"!                                                of the last run and its
"!                                                findings
"! The checks are this tree's abaplint rules, run by the host (store
"! command ATC, tools/adt-atc.mjs): a finding names its rule, and its
"! priority is the rule's severity (error 1, warning 2, info 3). A worklist
"! keeps the objects of its last run (ZOSD_ADT_ATCWL); reading it asks the
"! host again, so the findings are those of the source as it is now.
CLASS zcl_osd_adt_atc DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    TYPES: BEGIN OF ty_finding,
             rule     TYPE string,
             title    TYPE string,
             priority TYPE i,
             message  TYPE string,
             location TYPE string,
           END OF ty_finding.
    TYPES tt_finding TYPE STANDARD TABLE OF ty_finding WITH DEFAULT KEY.
    TYPES: BEGIN OF ty_object,
             type     TYPE string,
             name     TYPE string,
             package  TYPE string,
             found    TYPE abap_bool,
             findings TYPE tt_finding,
           END OF ty_object.
    TYPES tt_object TYPE STANDARD TABLE OF ty_object WITH DEFAULT KEY.
    CONSTANTS c_variant TYPE string VALUE `OSD_ABAPLINT`.
    "! the customizing document: our variant, two exemption reasons
    CLASS-METHODS customizing RETURNING VALUE(rv_xml) TYPE string.
    "! the objects a run body names, as the JSON the host's ATC takes
    CLASS-METHODS objects_json IMPORTING iv_body TYPE xstring RETURNING VALUE(rv_json) TYPE string
      RAISING zcx_osd_adt.
    "! the host's answer read back
    CLASS-METHODS parse_answer IMPORTING iv_json TYPE string RETURNING VALUE(rt_objects) TYPE tt_object
      RAISING zcx_osd_adt.
    "! errors, warnings and infos, as A4H's FINDING_STATS
    CLASS-METHODS stats IMPORTING it_objects TYPE tt_object RETURNING VALUE(rv_stats) TYPE string.
    "! the object part of a source URI: only a class's includes and a
    "! function group's modules name their parent (a program include is
    "! programs/includes, an object of its own)
    CLASS-METHODS object_path IMPORTING iv_path TYPE string RETURNING VALUE(rv_path) TYPE string.
    "! an object the host does not have is not a clean one: 404
    CLASS-METHODS refuse_unknown IMPORTING it_objects TYPE tt_object RAISING zcx_osd_adt.
    "! A4H's stamp: seconds and Z
    CLASS-METHODS stamp_of IMPORTING iv_iso TYPE string RETURNING VALUE(rv_stamp) TYPE string.
    CLASS-METHODS worklist IMPORTING iv_id TYPE string iv_stamp TYPE string it_objects TYPE tt_object
      RETURNING VALUE(rv_xml) TYPE string.
    CLASS-METHODS run_document IMPORTING iv_id TYPE string iv_stamp TYPE string it_objects TYPE tt_object
      RETURNING VALUE(rv_xml) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
    CLASS-METHODS new_id RETURNING VALUE(rv_id) TYPE string.
    CLASS-METHODS stamp RETURNING VALUE(rv_stamp) TYPE string.
    CLASS-METHODS json_text IMPORTING iv_text TYPE string RETURNING VALUE(rv_text) TYPE string.
    CLASS-METHODS ask IMPORTING iv_json TYPE string RETURNING VALUE(rt_objects) TYPE tt_object RAISING zcx_osd_adt.
    CLASS-METHODS query IMPORTING is_request TYPE zif_osd_adt_route=>ty_request iv_name TYPE string
      RETURNING VALUE(rv_value) TYPE string.
ENDCLASS.

CLASS zcl_osd_adt_atc IMPLEMENTATION.

  METHOD customizing.
    rv_xml = `<?xml version="1.0" encoding="utf-8"?><atc:customizing xmlns:atc="http://www.sap.com/adt/atc"><properties>`
      && `<property name="ciCheckFlavour" value="true"/>`
      && |<property name="systemCheckVariant" value="{ c_variant }"/>|
      && `<property name="isCCSTunnelEnabled" value="false"/>`
      && `<property name="isTransportableExemptionTypeUsed" value="false"/></properties>`
      && `<exemption><reasons>`
      && `<reason id="FPOS" justificationMandatory="true" title="False positive: the finding does not apply"/>`
      && `<reason id="OTHR" justificationMandatory="true" title="Other reason: see the justification"/>`
      && `</reasons><validities><validity id="U" value="No Restrictions"/><validity id="D" value="Date"/></validities>`
      && `</exemption></atc:customizing>`.
  ENDMETHOD.

  METHOD objects_json.
    DATA lt_xml TYPE zif_osd_adt_xml=>tt_element.
    DATA ls_element TYPE zif_osd_adt_xml=>ty_element.
    DATA lv_uri TYPE string.
    DATA lv_path TYPE string.
    DATA lv_rest TYPE string.
    DATA ls_object TYPE zcl_osd_adt_types=>ty_object.
    DATA lv_sep TYPE string.
    DATA lv_key TYPE string.
    DATA lt_seen TYPE SORTED TABLE OF string WITH UNIQUE KEY table_line.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    lt_xml = zcl_osd_adt_request_xml=>parse( iv_body ).
    rv_json = `{"objects":[`.
    LOOP AT lt_xml INTO ls_element WHERE local = `objectReference`.
      lv_uri = zcl_osd_adt_request_xml=>attribute( is_element = ls_element iv_uri = `http://www.sap.com/adt/core` iv_local = `uri` ).
      IF lv_uri IS INITIAL.
        CONTINUE.
      ENDIF.
      SPLIT lv_uri AT `#` INTO lv_path lv_rest.
      SPLIT lv_path AT `?` INTO lv_path lv_rest.
      lv_path = object_path( lv_path ).
      ls_object = zcl_osd_adt_types=>object_from_uri( lv_path ).
      IF ls_object-found = abap_false.
        lx_error = zcx_osd_adt=>not_found( |ATC object { lv_uri }| ).
        RAISE EXCEPTION lx_error.
      ENDIF.
*     a class and its include are one object, checked once
      lv_key = |{ ls_object-type }/{ ls_object-name }|.
      READ TABLE lt_seen WITH KEY table_line = lv_key TRANSPORTING NO FIELDS.
      IF sy-subrc = 0.
        CONTINUE.
      ENDIF.
      INSERT lv_key INTO TABLE lt_seen.
      rv_json = rv_json && lv_sep && |\{"type":"{ json_text( ls_object-type ) }","name":"{ json_text( ls_object-name ) }"\}|.
      lv_sep = `,`.
    ENDLOOP.
    IF lv_sep IS INITIAL.
      lx_error = zcx_osd_adt=>invalid_request( `an ATC run needs at least one object this system knows` ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    rv_json = rv_json && `]}`.
  ENDMETHOD.

  METHOD parse_answer.
    DATA lo_json TYPE REF TO zcl_ajson.
    DATA lt_objects TYPE string_table.
    DATA lt_findings TYPE string_table.
    DATA lv_object TYPE string.
    DATA lv_finding TYPE string.
    DATA lv_path TYPE string.
    DATA lv_fpath TYPE string.
    DATA ls_object TYPE ty_object.
    DATA ls_finding TYPE ty_finding.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    TRY.
        lo_json = zcl_ajson=>parse( iv_json = iv_json iv_keep_item_order = abap_true ).
        lt_objects = zcl_osd_adt_json=>ordered_members( io_json = lo_json iv_path = `/` ).
        LOOP AT lt_objects INTO lv_object.
          lv_path = `/` && lv_object.
          CLEAR ls_object.
          ls_object-type = lo_json->get_string( lv_path && `/type` ).
          ls_object-name = lo_json->get_string( lv_path && `/name` ).
          ls_object-package = lo_json->get_string( lv_path && `/package` ).
          ls_object-found = lo_json->get_boolean( lv_path && `/found` ).
          lt_findings = zcl_osd_adt_json=>ordered_members( io_json = lo_json iv_path = lv_path && `/findings` ).
          LOOP AT lt_findings INTO lv_finding.
            lv_fpath = lv_path && `/findings/` && lv_finding.
            CLEAR ls_finding.
            ls_finding-rule = lo_json->get_string( lv_fpath && `/rule` ).
            ls_finding-title = lo_json->get_string( lv_fpath && `/title` ).
            ls_finding-priority = lo_json->get_integer( lv_fpath && `/priority` ).
            ls_finding-message = lo_json->get_string( lv_fpath && `/message` ).
            ls_finding-location = lo_json->get_string( lv_fpath && `/location` ).
            APPEND ls_finding TO ls_object-findings.
          ENDLOOP.
          APPEND ls_object TO rt_objects.
        ENDLOOP.
      CATCH zcx_ajson_error.
        lx_error = zcx_osd_adt=>internal( `invalid ATC answer` ).
        RAISE EXCEPTION lx_error.
    ENDTRY.
  ENDMETHOD.

  METHOD stats.
    DATA ls_object TYPE ty_object.
    DATA ls_finding TYPE ty_finding.
    DATA lv_errors TYPE i.
    DATA lv_warnings TYPE i.
    DATA lv_infos TYPE i.
    LOOP AT it_objects INTO ls_object.
      LOOP AT ls_object-findings INTO ls_finding.
        CASE ls_finding-priority.
          WHEN 1.
            lv_errors = lv_errors + 1.
          WHEN 2.
            lv_warnings = lv_warnings + 1.
          WHEN OTHERS.
            lv_infos = lv_infos + 1.
        ENDCASE.
      ENDLOOP.
    ENDLOOP.
    rv_stats = |{ lv_errors },{ lv_warnings },{ lv_infos }|.
  ENDMETHOD.

  METHOD run_document.
    rv_xml = `<?xml version="1.0" encoding="utf-8"?><atcworklist:worklistRun xmlns:atcworklist="http://www.sap.com/adt/atc/worklist">`
      && |<atcworklist:worklistId>{ zcl_osd_adt_xml=>esc( iv_id ) }</atcworklist:worklistId>|
      && |<atcworklist:worklistTimestamp>{ iv_stamp }</atcworklist:worklistTimestamp>|
      && `<atcworklist:infos><atcinfo:info xmlns:atcinfo="http://www.sap.com/adt/atc/info"><atcinfo:type>FINDING_STATS</atcinfo:type>`
      && |<atcinfo:description>{ stats( it_objects ) }</atcinfo:description></atcinfo:info></atcworklist:infos></atcworklist:worklistRun>|.
  ENDMETHOD.

  METHOD worklist.
    DATA ls_object TYPE ty_object.
    DATA ls_finding TYPE ty_finding.
    DATA lv_index TYPE i.
    rv_xml = `<?xml version="1.0" encoding="utf-8"?><atcworklist:worklist`
      && | atcworklist:id="{ zcl_osd_adt_xml=>esc( iv_id ) }" atcworklist:timestamp="{ iv_stamp }"|
      && ` atcworklist:usedObjectSet="99999999999999999999999999999999" atcworklist:objectSetIsComplete="true"`
      && ` xmlns:atcworklist="http://www.sap.com/adt/atc/worklist"><atcworklist:objectSets>`
      && `<atcworklist:objectSet atcworklist:name="00000000000000000000000000000000" atcworklist:title="All Objects" atcworklist:kind="ALL"/>`
      && `<atcworklist:objectSet atcworklist:name="99999999999999999999999999999999" atcworklist:title="Last Check Run" atcworklist:kind="LAST_RUN"/>`
      && `</atcworklist:objectSets><atcworklist:objects>`.
    LOOP AT it_objects INTO ls_object WHERE found = abap_true.
      rv_xml = rv_xml && |<atcobject:object adtcore:uri="/sap/bc/adt/atc/objects/R3TR/{ ls_object-type }/{ zcl_osd_adt_xml=>esc( ls_object-name ) }"|
        && | adtcore:type="{ ls_object-type }" adtcore:name="{ zcl_osd_adt_xml=>esc( ls_object-name ) }"|
        && | adtcore:packageName="{ zcl_osd_adt_xml=>esc( ls_object-package ) }" atcobject:author=""|
        && ` xmlns:atcobject="http://www.sap.com/adt/atc/object" xmlns:adtcore="http://www.sap.com/adt/core"><atcobject:findings>`.
      LOOP AT ls_object-findings INTO ls_finding.
        lv_index = lv_index + 1.
        rv_xml = rv_xml && |<atcfinding:finding adtcore:uri="/sap/bc/adt/atc/findings/itemid/{ iv_id }/index/{ lv_index }"|
          && | atcfinding:location="{ zcl_osd_adt_xml=>esc( ls_finding-location ) }" atcfinding:processor="" atcfinding:lastChangedBy=""|
          && | atcfinding:priority="{ ls_finding-priority }" atcfinding:checkId="{ zcl_osd_adt_xml=>esc( ls_finding-rule ) }"|
          && | atcfinding:checkTitle="{ zcl_osd_adt_xml=>esc( ls_finding-title ) }" atcfinding:messageId="{ zcl_osd_adt_xml=>esc( ls_finding-rule ) }"|
          && | atcfinding:messageTitle="{ zcl_osd_adt_xml=>esc( ls_finding-message ) }" atcfinding:exemptionApproval="" atcfinding:exemptionKind=""|
          && | atcfinding:checksum="0" atcfinding:quickfixInfo=""|
          && ` xmlns:atcfinding="http://www.sap.com/adt/atc/finding">`
          && `<atcfinding:quickfixes atcfinding:manual="false" atcfinding:automatic="false" atcfinding:pseudo="false"/></atcfinding:finding>`.
      ENDLOOP.
      rv_xml = rv_xml && `</atcobject:findings></atcobject:object>`.
    ENDLOOP.
    rv_xml = rv_xml && `</atcworklist:objects><atcworklist:infos/></atcworklist:worklist>`.
  ENDMETHOD.

  METHOD new_id.
    DATA lv_x16 TYPE x LENGTH 16.
    TRY.
        lv_x16 = cl_system_uuid=>create_uuid_x16_static( ).
      CATCH cx_uuid_error.
        CLEAR lv_x16.
    ENDTRY.
    rv_id = lv_x16.
  ENDMETHOD.

  METHOD stamp.
    rv_stamp = stamp_of( zcl_osd_adt_feeds=>now_iso( ) ).
  ENDMETHOD.

  METHOD refuse_unknown.
    DATA ls_object TYPE ty_object.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    LOOP AT it_objects INTO ls_object WHERE found = abap_false.
      lx_error = zcx_osd_adt=>not_found( |ATC object { ls_object-type } { ls_object-name }| ).
      RAISE EXCEPTION lx_error.
    ENDLOOP.
  ENDMETHOD.

  METHOD stamp_of.
    rv_stamp = iv_iso.
    IF strlen( rv_stamp ) > 19.
      rv_stamp = |{ rv_stamp(19) }Z|.
    ENDIF.
  ENDMETHOD.

  METHOD object_path.
    DATA lv_offset TYPE i.
    DATA lv_marker TYPE string.
    rv_path = iv_path.
    FIND FIRST OCCURRENCE OF `/source/main` IN rv_path MATCH OFFSET lv_offset.
    IF sy-subrc = 0.
      rv_path = rv_path(lv_offset).
    ENDIF.
    IF rv_path CS `/oo/classes/`.
      lv_marker = `/includes/`.
    ELSEIF rv_path CS `/functions/groups/`.
      lv_marker = `/fmodules/`.
      FIND FIRST OCCURRENCE OF `/includes/` IN rv_path MATCH OFFSET lv_offset.
      IF sy-subrc = 0.
        rv_path = rv_path(lv_offset).
      ENDIF.
    ELSE.
      RETURN.
    ENDIF.
    FIND FIRST OCCURRENCE OF lv_marker IN rv_path MATCH OFFSET lv_offset.
    IF sy-subrc = 0.
      rv_path = rv_path(lv_offset).
    ENDIF.
  ENDMETHOD.

  METHOD json_text.
    rv_text = iv_text.
    REPLACE ALL OCCURRENCES OF `\` IN rv_text WITH `\\`.
    REPLACE ALL OCCURRENCES OF `"` IN rv_text WITH `\"`.
  ENDMETHOD.

  METHOD ask.
    DATA ls_answer TYPE zcl_osd_adt_host=>ty_answer.
    zcl_osd_adt_host=>require( `ATC` ).
    ls_answer = zcl_osd_adt_host=>store( iv_command = `ATC` iv_json = iv_json ).
    rt_objects = parse_answer( ls_answer-json ).
  ENDMETHOD.

  METHOD query.
    zcl_osd_adt_package=>query( EXPORTING is_request = is_request iv_name = iv_name IMPORTING ev_value = rv_value ).
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA ls_row TYPE zosd_adt_atcwl.
    DATA ls_param TYPE zif_osd_adt_route=>ty_param.
    DATA lt_objects TYPE tt_object.
    DATA lv_id TYPE string.
    DATA lv_json TYPE string.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    rs_response-status = 200.
    IF is_request-path CS `/atc/customizing`.
      rs_response-content_type = `application/xml`.
      rs_response-body = customizing( ).
      RETURN.
    ENDIF.
    IF is_request-path CS `/atc/runs`.
      lv_id = query( is_request = is_request iv_name = `worklistId` ).
      IF lv_id IS INITIAL OR strlen( lv_id ) > 32.
        lx_error = zcx_osd_adt=>invalid_request( `an ATC run needs a worklistId` ).
        RAISE EXCEPTION lx_error.
      ENDIF.
*     a client that names a variant as the worklist (ABAP FS: DEFAULT) gets
*     a worklist of that name rather than a refusal
      SELECT SINGLE * FROM zosd_adt_atcwl INTO ls_row WHERE mandt = sy-mandt AND id = lv_id.
      IF sy-subrc <> 0.
        ls_row-mandt = sy-mandt.
        ls_row-id = lv_id.
        ls_row-chkvariant = c_variant.
      ENDIF.
      lv_json = objects_json( is_request-body ).
      lt_objects = ask( lv_json ).
      refuse_unknown( lt_objects ).
      ls_row-objects = lv_json.
      ls_row-stamp = stamp( ).
      MODIFY zosd_adt_atcwl FROM ls_row.
      rs_response-content_type = `application/xml`.
      rs_response-body = run_document( iv_id = lv_id iv_stamp = |{ ls_row-stamp }| it_objects = lt_objects ).
      RETURN.
    ENDIF.
    IF is_request-method = `POST`.
      ls_row-mandt = sy-mandt.
      ls_row-id = new_id( ).
      ls_row-chkvariant = query( is_request = is_request iv_name = `checkVariant` ).
      IF ls_row-chkvariant IS INITIAL.
        ls_row-chkvariant = c_variant.
      ENDIF.
      ls_row-stamp = stamp( ).
      INSERT zosd_adt_atcwl FROM ls_row.
      rs_response-content_type = `text/plain`.
      rs_response-body = ls_row-id.
      RETURN.
    ENDIF.
    READ TABLE is_request-params WITH KEY name = `id` INTO ls_param.
    lv_id = ls_param-value.
    SELECT SINGLE * FROM zosd_adt_atcwl INTO ls_row WHERE mandt = sy-mandt AND id = lv_id.
    IF sy-subrc <> 0.
      lx_error = zcx_osd_adt=>not_found( |ATC worklist { lv_id }| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    IF ls_row-objects IS NOT INITIAL.
      lt_objects = ask( ls_row-objects ).
    ENDIF.
    rs_response-content_type = `application/atc.worklist.v1+xml`.
    rs_response-body = worklist( iv_id = lv_id iv_stamp = |{ ls_row-stamp }| it_objects = lt_objects ).
  ENDMETHOD.

ENDCLASS.
