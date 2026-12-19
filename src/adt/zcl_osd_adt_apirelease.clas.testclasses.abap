*"* A4H's documents (test/fixtures/adt-apirelease-a4h.json), byte for byte
CLASS ltcl_apirelease DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS own FOR TESTING.
    METHODS missing FOR TESTING.
    METHODS uris FOR TESTING.
ENDCLASS.

CLASS ltcl_apirelease IMPLEMENTATION.

  METHOD own.
    DATA lv_exp TYPE string.
    lv_exp = `<?xml version="1.0" encoding="utf-8"?><ars:apiRelease xmlns:ars="http://www.sap.com/adt/ars"><ars:releasableObject adtcore:uri="/sap/bc/adt/oo/classes/zcl_osg_atc" adtcore:type="CLAS/OC" adtcore:name=`
      && `"ZCL_OSG_ATC" xmlns:adtcore="http://www.sap.com/adt/core"/><ars:behaviour ars:create="true" ars:commentEnabled="false"><ars:c0Release ars:create="false" ars:read="false" ars:update="false" ars:delete=`
      && `"false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="false"/><ars:`
      && `c1Release ars:create="true" ars:read="false" ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="true" ars:`
      && `useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="true"/><ars:c2Release ars:create="false" ars:read="false" ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:use`
      && `InKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="false"/><ars:c3Release ars:create="false" ars:read="false" ars:u`
      && `pdate="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:authVal`
      && `uesEnabled="false"/><ars:c4Release ars:create="true" ars:read="false" ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="true" ars:useInSAPCloudPla`
      && `tformDefault="false" ars:useInSAPCloudPlatformReadOnly="true" ars:authValuesEnabled="false"/></ars:behaviour><ars:c1Release ars:contract="C1" ars:useInKeyUserApps="false" ars:useInSAPCloudPlatform="fa`
      && `lse" ars:comment="" ars:featureToggle="" ars:createAuthValues="false" adtcore:name="sap_bc_adt_oo_classes_zcl_osg_atc_C1" xmlns:adtcore="http://www.sap.com/adt/core"><atom:link href="/sap/bc/adt/apire`
      && `leases/%2fsap%2fbc%2fadt%2foo%2fclasses%2fzcl_osg_atc/c1" rel="self" type="application/vnd.sap.adt.apirelease.v6+xml" title="API Release Contract" xmlns:atom="http://www.w3.org/2005/Atom"/><atom:link `
      && `href="/sap/bc/adt/apireleases/%2fsap%2fbc%2fadt%2foo%2fclasses%2fzcl_osg_atc/c1/validationrun" rel="validation" type="application/vnd.sap.adt.apireleasecontractvalidation+xml" title="Contract Validati`
      && `on" xmlns:atom="http://www.w3.org/2005/Atom"/><ars:status ars:state="NOT_RELEASED" ars:stateDescription="Not Released"/><ars:useConceptAsSuccessor>false</ars:useConceptAsSuccessor><ars:successors/><ar`
      && `s:successorConceptName/><ars:stateTransitions><ars:status ars:state="NOT_RELEASED" ars:stateDescription="Not Released"/><ars:status ars:state="NOT_TO_BE_RELEASED" ars:stateDescription="Not to Be Relea`
      && `sed"/><ars:status ars:state="NOT_TO_BE_RELEASED_STABLE" ars:stateDescription="Not to Be Released, Stable"/><ars:status ars:state="RELEASED" ars:stateDescription="Released"/></ars:stateTransitions><ars`
      && `:transportObject adtcore:uri="/sap/bc/adt/apireleases/apis/ZCL_OSG_ATC%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20CLAS" adtcore:type="APIS" adtcore:name="ZCL_OSG_ATC    `
      && `                     CLAS" adtcore:packageName="$TMP"/><ars:authValueObject/></ars:c1Release><ars:c4Release ars:contract="C4" ars:useInKeyUserApps="false" ars:useInSAPCloudPlatform="false" ars:comment`
      && `="" ars:featureToggle="" ars:createAuthValues="false" adtcore:name="sap_bc_adt_oo_classes_zcl_osg_atc_C4" xmlns:adtcore="http://www.sap.com/adt/core"><atom:link href="/sap/bc/adt/apireleases/%2fsap%2f`
      && `bc%2fadt%2foo%2fclasses%2fzcl_osg_atc/c4" rel="self" type="application/vnd.sap.adt.apirelease.v6+xml" title="API Release Contract" xmlns:atom="http://www.w3.org/2005/Atom"/><atom:link href="/sap/bc/ad`
      && `t/apireleases/%2fsap%2fbc%2fadt%2foo%2fclasses%2fzcl_osg_atc/c4/validationrun" rel="validation" type="application/vnd.sap.adt.apireleasecontractvalidation+xml" title="Contract Validation" xmlns:atom="`
      && `http://www.w3.org/2005/Atom"/><ars:status ars:state="NOT_RELEASED" ars:stateDescription="Not Released"/><ars:useConceptAsSuccessor>false</ars:useConceptAsSuccessor><ars:successors/><ars:successorConce`
      && `ptName/><ars:stateTransitions><ars:status ars:state="NOT_RELEASED" ars:stateDescription="Not Released"/><ars:status ars:state="NOT_TO_BE_RELEASED" ars:stateDescription="Not to Be Released"/><ars:statu`
      && `s ars:state="NOT_TO_BE_RELEASED_STABLE" ars:stateDescription="Not to Be Released, Stable"/><ars:status ars:state="RELEASED" ars:stateDescription="Released"/></ars:stateTransitions><ars:transportObject`
      && ` adtcore:uri="/sap/bc/adt/apireleases/apis/ZCL_OSG_ATC%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20%20CLAS" adtcore:type="APIS" adtcore:name="ZCL_OSG_ATC                    `
      && `     CLAS" adtcore:packageName="$TMP"/><ars:authValueObject/></ars:c4Release><ars:apiCatalogData ars:isAnyAssignmentPossible="false" ars:isAnyContractReleased="false"><ars:ApiCatalogs/></ars:apiCatalo`
      && `gData></ars:apiRelease>`.
    cl_abap_unit_assert=>assert_equals( exp = lv_exp act = zcl_osd_adt_apirelease=>document(
      iv_uri = `/sap/bc/adt/oo/classes/zcl_osg_atc` iv_type = `CLAS` iv_name = `ZCL_OSG_ATC` iv_package = `$TMP` iv_own = abap_true ) ).
  ENDMETHOD.

  METHOD missing.
    DATA lv_exp TYPE string.
    lv_exp = `<?xml version="1.0" encoding="utf-8"?><ars:apiRelease xmlns:ars="http://www.sap.com/adt/ars"><ars:releasableObject adtcore:uri="/sap/bc/adt/oo/classes/zcl_osg_nope" adtcore:type="CLAS/OC" adtcore:name`
      && `="ZCL_OSG_NOPE" xmlns:adtcore="http://www.sap.com/adt/core"/><ars:behaviour ars:create="false" ars:commentEnabled="false"><ars:c0Release ars:create="false" ars:read="false" ars:update="false" ars:dele`
      && `te="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="false"/><a`
      && `rs:c1Release ars:create="false" ars:read="false" ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false"`
      && ` ars:useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="false"/><ars:c2Release ars:create="false" ars:read="false" ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" a`
      && `rs:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="false"/><ars:c3Release ars:create="false" ars:read="false"`
      && ` ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAPCloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:a`
      && `uthValuesEnabled="false"/><ars:c4Release ars:create="false" ars:read="false" ars:update="false" ars:delete="false" ars:useInKeyUserAppsDefault="false" ars:useInKeyUserAppsReadOnly="false" ars:useInSAP`
      && `CloudPlatformDefault="false" ars:useInSAPCloudPlatformReadOnly="false" ars:authValuesEnabled="false"/></ars:behaviour><ars:apiCatalogData ars:isAnyAssignmentPossible="false" ars:isAnyContractReleased=`
      && `"false"><ars:ApiCatalogs/></ars:apiCatalogData></ars:apiRelease>`.
    cl_abap_unit_assert=>assert_equals( exp = lv_exp act = zcl_osd_adt_apirelease=>document(
      iv_uri = `/sap/bc/adt/oo/classes/zcl_osg_nope` iv_type = `CLAS` iv_name = `ZCL_OSG_NOPE` iv_package = `` iv_own = abap_false ) ).
  ENDMETHOD.

  METHOD uris.
*   escaped as A4H's links write it, already decoded by a front, and as vsp
*   sends it (url.PathEscape: %2F)
    cl_abap_unit_assert=>assert_equals( exp = `/sap/bc/adt/oo/classes/zcl_x`
      act = zcl_osd_adt_apirelease=>object_uri( `/sap/bc/adt/apireleases/%2fsap%2fbc%2fadt%2foo%2fclasses%2fzcl_x` ) ).
    cl_abap_unit_assert=>assert_equals( exp = `/sap/bc/adt/oo/classes/zcl_x`
      act = zcl_osd_adt_apirelease=>object_uri( `/sap/bc/adt/apireleases//sap/bc/adt/oo/classes/zcl_x` ) ).
    cl_abap_unit_assert=>assert_equals( exp = `/sap/bc/adt/oo/classes/zcl_x`
      act = zcl_osd_adt_apirelease=>object_uri( `/sap/bc/adt/apireleases/%2Fsap%2Fbc%2Fadt%2Foo%2Fclasses%2Fzcl_x?x=1` ) ).
    cl_abap_unit_assert=>assert_initial( zcl_osd_adt_apirelease=>object_uri( `/sap/bc/adt/apireleases/` ) ).
  ENDMETHOD.

ENDCLASS.
