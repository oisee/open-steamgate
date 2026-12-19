"! ADT API release state (Clean Core), as A4H answers it (measured
"! 2026-12-18, test/fixtures/adt-apirelease-a4h.json):
"!   GET /sap/bc/adt/apireleases/<object uri, escaped (vsp: %2F) or not>
"! A4H answers 200 for any object: its behaviour (which contracts can be
"! created) and, for an object it has, the C1 and C4 contracts with their
"! state. Here an object of this tree that the tree may change is like
"! A4H's own $TMP class: both contracts, not released. An object the tree
"! does not have, or one it only carries from a library (SAP's names), gets
"! A4H's answer for an object it does not know: no contracts, nothing can
"! be created. This system holds no release contracts of SAP's, so it does
"! not claim one.
CLASS zcl_osd_adt_apirelease DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_osd_adt_route.
    "! the object URI in the path after apireleases/: escaped (%2fsap... as
    "! A4H's links write it, %2Fsap... as vsp sends it) or already decoded
    "! by a front, a fragment or query dropped
    CLASS-METHODS object_uri IMPORTING iv_path TYPE string RETURNING VALUE(rv_uri) TYPE string.
    "! A4H's document; iv_own: the contracts of an object of this system
    CLASS-METHODS document IMPORTING iv_uri TYPE string iv_type TYPE string iv_name TYPE string
      iv_package TYPE string iv_own TYPE abap_bool RETURNING VALUE(rv_xml) TYPE string.
  PROTECTED SECTION.
  PRIVATE SECTION.
    CONSTANTS c_prefix TYPE string VALUE `/sap/bc/adt/apireleases/`.
    CLASS-METHODS release IMPORTING iv_tag TYPE string iv_create TYPE abap_bool iv_read TYPE abap_bool
      iv_key_user_ro TYPE abap_bool iv_cloud_default TYPE abap_bool iv_cloud_ro TYPE abap_bool
      iv_auth TYPE abap_bool RETURNING VALUE(rv_xml) TYPE string.
    CLASS-METHODS contract IMPORTING iv_contract TYPE string iv_uri TYPE string iv_name TYPE string
      iv_type TYPE string iv_package TYPE string RETURNING VALUE(rv_xml) TYPE string.
    CLASS-METHODS flag IMPORTING iv_value TYPE abap_bool RETURNING VALUE(rv_text) TYPE string.
ENDCLASS.

CLASS zcl_osd_adt_apirelease IMPLEMENTATION.

  METHOD object_uri.
    DATA lv_tail TYPE string.
    DATA lv_rest TYPE string.
    DATA lv_ok TYPE abap_bool.
    DATA lv_len TYPE i.
    lv_len = strlen( c_prefix ).
    IF strlen( iv_path ) <= lv_len OR iv_path(lv_len) <> c_prefix.
      RETURN.
    ENDIF.
    lv_tail = substring( val = iv_path off = lv_len ).
    SPLIT lv_tail AT `?` INTO lv_tail lv_rest.
    zcl_osd_adt_uri=>decode_component( EXPORTING iv_text = lv_tail IMPORTING ev_text = rv_uri ev_ok = lv_ok ).
    IF lv_ok = abap_false.
      CLEAR rv_uri.
      RETURN.
    ENDIF.
    SPLIT rv_uri AT `#` INTO rv_uri lv_rest.
  ENDMETHOD.

  METHOD flag.
    rv_text = `false`.
    IF iv_value = abap_true.
      rv_text = `true`.
    ENDIF.
  ENDMETHOD.

  METHOD release.
    rv_xml = |<ars:{ iv_tag } ars:create="{ flag( iv_create ) }" ars:read="{ flag( iv_read ) }" ars:update="false"|
      && | ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="{ flag( iv_key_user_ro ) }"|
      && | ars:useInSAPCloudPlatformDefault="{ flag( iv_cloud_default ) }"|
      && | ars:useInSAPCloudPlatformReadOnly="{ flag( iv_cloud_ro ) }" ars:authValuesEnabled="{ flag( iv_auth ) }"/>|.
  ENDMETHOD.

  METHOD contract.
    DATA lv_self TYPE string.
    DATA lv_key TYPE string.
    DATA lv_lower TYPE string.
    DATA lv_tag TYPE string.
    DATA lv_link TYPE string.
    DATA lv_name TYPE string.
    lv_lower = to_lower( iv_contract ).
    lv_tag = |{ lv_lower }Release|.
    lv_self = |{ c_prefix }{ to_lower( zcl_osd_adt_uri=>encode_component( iv_uri ) ) }/{ lv_lower }|.
*   A4H's name of a contract: the URI without its first slash, slashes as
*   underscores, then the contract
    lv_name = replace( val = substring( val = iv_uri off = 1 ) sub = `/` with = `_` occ = 0 ).
    lv_link = |xmlns:atom="http://www.w3.org/2005/Atom"|.
*   the transport key: the name in 36 characters, then the type
    lv_key = iv_name.
    WHILE strlen( lv_key ) < 36.
      lv_key = lv_key && ` `.
    ENDWHILE.
    lv_key = lv_key && iv_type.
    rv_xml = |<ars:{ lv_tag } ars:contract="{ iv_contract }" ars:useInKeyUserApps="false" ars:useInSAPCloudPlatform="false"|
      && | ars:comment="" ars:featureToggle="" ars:createAuthValues="false"|
      && | adtcore:name="{ zcl_osd_adt_xml=>esc( lv_name ) }_{ iv_contract }"|
      && | xmlns:adtcore="http://www.sap.com/adt/core">|
      && |<atom:link href="{ zcl_osd_adt_xml=>esc( lv_self ) }" rel="self" type="application/vnd.sap.adt.apirelease.v6+xml"|
      && | title="API Release Contract" { lv_link }/>|
      && |<atom:link href="{ zcl_osd_adt_xml=>esc( lv_self ) }/validationrun" rel="validation"|
      && | type="application/vnd.sap.adt.apireleasecontractvalidation+xml" title="Contract Validation" { lv_link }/>|
      && |<ars:status ars:state="NOT_RELEASED" ars:stateDescription="Not Released"/>|
      && |<ars:useConceptAsSuccessor>false</ars:useConceptAsSuccessor><ars:successors/><ars:successorConceptName/>|
      && |<ars:stateTransitions><ars:status ars:state="NOT_RELEASED" ars:stateDescription="Not Released"/>|
      && |<ars:status ars:state="NOT_TO_BE_RELEASED" ars:stateDescription="Not to Be Released"/>|
      && |<ars:status ars:state="NOT_TO_BE_RELEASED_STABLE" ars:stateDescription="Not to Be Released, Stable"/>|
      && |<ars:status ars:state="RELEASED" ars:stateDescription="Released"/></ars:stateTransitions>|
      && |<ars:transportObject adtcore:uri="{ c_prefix }apis/{ zcl_osd_adt_xml=>esc( zcl_osd_adt_uri=>encode_component( lv_key ) ) }"|
      && | adtcore:type="APIS" adtcore:name="{ zcl_osd_adt_xml=>esc( lv_key ) }" adtcore:packageName="{ zcl_osd_adt_xml=>esc( iv_package ) }"/>|
      && |<ars:authValueObject/></ars:{ lv_tag }>|.
  ENDMETHOD.

  METHOD document.
    DATA lv_c1 TYPE string.
    DATA lv_c4 TYPE string.
    DATA lv_type TYPE string.
    lv_type = iv_type.
*   the transport key names the TADIR type: a structure is a TABL
    IF lv_type = `STRU`.
      lv_type = `TABL`.
    ENDIF.
    IF strlen( lv_type ) > 4.
      lv_type = lv_type(4).
    ENDIF.
    rv_xml = |<?xml version="1.0" encoding="utf-8"?><ars:apiRelease xmlns:ars="http://www.sap.com/adt/ars">|
      && |<ars:releasableObject adtcore:uri="{ zcl_osd_adt_xml=>esc( iv_uri ) }" adtcore:type="{ zcl_osd_adt_xml=>esc( zcl_osd_adt_types=>adt_type( iv_type ) ) }"|
      && | adtcore:name="{ zcl_osd_adt_xml=>esc( iv_name ) }" xmlns:adtcore="http://www.sap.com/adt/core"/>|
      && |<ars:behaviour ars:create="{ flag( iv_own ) }" ars:commentEnabled="false">|
      && release( iv_tag = `c0Release` iv_create = abap_false iv_read = abap_false iv_key_user_ro = abap_false
                  iv_cloud_default = abap_false iv_cloud_ro = abap_false iv_auth = abap_false )
      && release( iv_tag = `c1Release` iv_create = iv_own iv_read = abap_false iv_key_user_ro = abap_false
                  iv_cloud_default = iv_own iv_cloud_ro = abap_false iv_auth = iv_own )
      && release( iv_tag = `c2Release` iv_create = abap_false iv_read = abap_false iv_key_user_ro = abap_false
                  iv_cloud_default = abap_false iv_cloud_ro = abap_false iv_auth = abap_false )
      && release( iv_tag = `c3Release` iv_create = abap_false iv_read = abap_false iv_key_user_ro = abap_false
                  iv_cloud_default = abap_false iv_cloud_ro = abap_false iv_auth = abap_false )
      && release( iv_tag = `c4Release` iv_create = iv_own iv_read = abap_false iv_key_user_ro = iv_own
                  iv_cloud_default = abap_false iv_cloud_ro = iv_own iv_auth = abap_false )
      && |</ars:behaviour>|.
    IF iv_own = abap_true.
      lv_c1 = contract( iv_contract = `C1` iv_uri = iv_uri iv_name = iv_name iv_type = lv_type iv_package = iv_package ).
      lv_c4 = contract( iv_contract = `C4` iv_uri = iv_uri iv_name = iv_name iv_type = lv_type iv_package = iv_package ).
    ENDIF.
    rv_xml = rv_xml && lv_c1 && lv_c4
      && |<ars:apiCatalogData ars:isAnyAssignmentPossible="false" ars:isAnyContractReleased="false"><ars:ApiCatalogs/></ars:apiCatalogData>|
      && |</ars:apiRelease>|.
  ENDMETHOD.

  METHOD zif_osd_adt_route~handle.
    DATA lv_uri TYPE string.
    DATA ls_ref TYPE zcl_osd_adt_types=>ty_object.
    DATA ls_object TYPE zcl_osd_adt_host=>ty_object.
    DATA lv_own TYPE abap_bool.
    DATA lx_error TYPE REF TO zcx_osd_adt.
    DATA lv_name TYPE string.
    DATA lv_offset TYPE i.
    lv_uri = object_uri( is_request-path ).
    ls_ref = zcl_osd_adt_types=>object_from_uri( lv_uri ).
    IF lv_uri IS INITIAL OR ls_ref-found = abap_false OR ls_ref-ok = abap_false.
      lx_error = zcx_osd_adt=>not_found( |API release state of { lv_uri }| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
*   a contract's own URI (<object>/c1, .../validationrun) is not served: a
*   slash in a name past its namespace (/NS/NAME has two)
    lv_name = ls_ref-name.
    IF lv_name(1) = `/`.
      FIND FIRST OCCURRENCE OF `/` IN substring( val = lv_name off = 1 ) MATCH OFFSET lv_offset.
      IF sy-subrc = 0.
        lv_name = substring( val = lv_name off = lv_offset + 2 ).
      ENDIF.
    ENDIF.
    IF lv_name CA `/`.
      lx_error = zcx_osd_adt=>not_found( |API release state of { lv_uri }| ).
      RAISE EXCEPTION lx_error.
    ENDIF.
    zcl_osd_adt_host=>require( `OBJECT` ).
    ls_object = zcl_osd_adt_host=>object( iv_type = ls_ref-type iv_name = ls_ref-name ).
    IF ls_object-found = abap_true AND ls_object-writable = abap_true.
      lv_own = abap_true.
    ENDIF.
    rs_response-status = 200.
    rs_response-content_type = `application/vnd.sap.adt.apirelease.v10+xml`.
    rs_response-body = document( iv_uri = to_lower( lv_uri ) iv_type = ls_ref-type
      iv_name = ls_ref-name iv_package = ls_object-package iv_own = lv_own ).
  ENDMETHOD.

ENDCLASS.
