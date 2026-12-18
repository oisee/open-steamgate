// The families an ABAP-FS user missed (docs/abapfs-conformance.md): function
// groups and their parts, message classes, the main programs of an include,
// the program and include creation preflights, where-used, and the core
// discovery form a client parses. Fixtures are the $ZOSD_TEST package
// (src/zosd_test/src: ZOSD_TEST_FG with three modules, ZOSD_TEST_MSG with
// two messages, ZOSD_TEST_DEMO_INC reached by ZOSD_TEST_DEMO_PROG, and
// ZCL_ZOSD_TEST_DEMO implementing ZIF_ZOSD_TEST_GREETER). The cross-reference
// cases read D010INC and WBCROSSGT, which every host seeds from the tree
// (tools/osd-xref-seed.mjs; osgo at build time).
const NS = {
  group: 'http://www.sap.com/adt/functions/groups', fmodule: 'http://www.sap.com/adt/functions/fmodules',
  mc: 'http://www.sap.com/adt/MessageClass', usageReferences: 'http://www.sap.com/adt/ris/usageReferences',
  asx: 'http://www.sap.com/abapxml'};
const fugr = '/functions/groups/zosd_test_fg';
const text = /text\/plain/;
// every collection of discovery sits in a workspace of its own in the core
// form (ZCL_OSD_ADT_DISCOVERY=>DOCUMENT iv_core): as many workspaces as
// collections, so a reader that takes app:collection as one element per
// workspace (abap-adt-api adtCoreDiscovery) parses it. The count is the
// collections table of ZCL_OSD_ADT_DISCOVERY; a new collection moves it.
const collections = 28;
const validation = (path, query) => ({method: 'POST', path, query});
const demo = '/sap/bc/adt/oo/classes/zcl_zosd_test_demo';
const buffer = [
  'CLASS zcl_zosd_test_demo DEFINITION PUBLIC CREATE PUBLIC.',
  '  PUBLIC SECTION.',
  '    METHODS a IMPORTING iv_x TYPE i.',
  '    METHODS b IMPORTING iv_x TYPE i.',
  '    DATA mv_x TYPE i.',
  'ENDCLASS.',
  'CLASS zcl_zosd_test_demo IMPLEMENTATION.',
  '  METHOD a.',
  '  ENDMETHOD.',
  '  METHOD b.',
  '    lo_obj->run( iv_x ).',
  '    me->mv_x = iv_x.',
  '    DATA mv_x TYPE i.',
  '    DATA result TYPE i.',
  '    result = mv_x.',
  '  ENDMETHOD.',
  'ENDCLASS.'].join('\n');
const navigation = (line, column, filter) => ({method: 'POST', path: '/navigation/target',
  query: {uri: `${demo}/source/main#start=${line},${column};end=${line},${column}`, filter},
  headers: {'content-type': 'text/plain', accept: 'application/*'}, body: ''});
const pretty = {method: 'POST', path: '/abapsource/prettyprinter',
  headers: {'content-type': 'text/plain', accept: 'text/plain'}};
export default [
  {id: 'F1-fugr-document', point: 'F1', title: 'Function group document with its parts linked', request: {path: fugr},
    expect: {status: 200, contentType: /application\/vnd\.sap\.adt\.functions\.groups\.v2\+xml/, namespaces: NS,
      xml: [{xpath: '/group:abapFunctionGroup/@adtcore:name', value: 'ZOSD_TEST_FG'}, {xpath: '/group:abapFunctionGroup/@adtcore:type', value: 'FUGR/F'},
        {xpath: '/group:abapFunctionGroup/@abapsource:sourceUri', value: 'source/main'}],
      body: /href="fmodules\/z_osd_test_status_text"[\s\S]*href="fmodules\/z_osd_test_item_list"[\s\S]*href="fmodules\/z_osd_test_local_only"/}},
  {id: 'F2-fugr-source', point: 'F2', title: 'Function group source is its main program', request: {path: fugr + '/source/main'},
    expect: {status: 200, contentType: text, body: /INCLUDE lzosd_test_fgtop\./}},
  {id: 'F3-fmodule-document', point: 'F3', title: 'Function module document with its processing type', request: {path: fugr + '/fmodules/z_osd_test_status_text'},
    expect: {status: 200, contentType: /application\/vnd\.sap\.adt\.functions\.fmodules\.v3\+xml/, namespaces: NS,
      xml: [{xpath: '/fmodule:abapFunctionModule/@adtcore:name', value: 'Z_OSD_TEST_STATUS_TEXT'}, {xpath: '/fmodule:abapFunctionModule/@adtcore:type', value: 'FUGR/FF'},
        {xpath: '/fmodule:abapFunctionModule/@fmodule:processingType', value: 'rfc'},
        {xpath: '/fmodule:abapFunctionModule/adtcore:containerRef/@adtcore:name', value: 'ZOSD_TEST_FG'}]}},
  {id: 'F4-fmodule-source', point: 'F4', title: 'Function module source', request: {path: fugr + '/fmodules/z_osd_test_status_text/source/main'},
    expect: {status: 200, contentType: text, body: /^FUNCTION z_osd_test_status_text\./}},
  {id: 'F5-fugr-include-source', point: 'F5', title: 'Function group include source', request: {path: fugr + '/includes/lzosd_test_fgtop/source/main'},
    expect: {status: 200, contentType: text, body: /FUNCTION-POOL zosd_test_fg\./}},
  {id: 'F6-fmodule-missing', point: 'F6', title: 'A module the group does not have is a 404', request: {path: fugr + '/fmodules/z_osd_test_nope'},
    expect: {status: 404, body: /FUGR\/FF Z_OSD_TEST_NOPE does not exist/}},
  {id: 'F7-fugr-tree', point: 'F7', title: 'The tree lists a function group\'s modules and includes',
    request: {method: 'POST', path: '/repository/nodestructure', query: {parent_name: 'ZOSD_TEST_FG', parent_type: 'FUGR/F', withShortDescriptions: 'true'}},
    expect: {status: 200, namespaces: NS, xml: [{xpath: '/asx:abap/asx:values/DATA/TREE_CONTENT', regexp: /^[\s\S]*$/}],
      body: /<OBJECT_TYPE>FUGR\/FF<\/OBJECT_TYPE><OBJECT_NAME>Z_OSD_TEST_STATUS_TEXT<\/OBJECT_NAME>[\s\S]*<OBJECT_TYPE>FUGR\/I<\/OBJECT_TYPE><OBJECT_NAME>LZOSD_TEST_FGTOP<\/OBJECT_NAME>/}},
  {id: 'M1-messageclass-document', point: 'M1', title: 'Message class document with its messages', request: {path: '/messageclass/zosd_test_msg'},
    expect: {status: 200, contentType: /application\/vnd\.sap\.adt\.mc\.messageclass\+xml/, namespaces: NS,
      xml: [{xpath: '/mc:messageClass/@adtcore:name', value: 'ZOSD_TEST_MSG'}, {xpath: '/mc:messageClass/@adtcore:type', value: 'MSAG/N'},
        {xpath: '/mc:messageClass/mc:messages/@mc:msgno', value: ['001', '002']},
        {xpath: '/mc:messageClass/mc:messages[@mc:msgno="001"]/@mc:msgtext', value: 'Demo item &1 was not found'}]}},
  {id: 'M2-messageclass-text', point: 'M2', title: 'Message class as text, one message per line', request: {path: '/messageclass/zosd_test_msg/source/main'},
    expect: {status: 200, contentType: text, body: /^001 Demo item &1 was not found\n002 Demo item &1 has status &2\n$/}},
  {id: 'I1-include-mainprograms', point: 'I1', title: 'The main program of an include, out of D010INC', request: {path: '/programs/includes/zosd_test_demo_inc/mainprograms'},
    expect: {status: 200, contentType: /application\/vnd\.sap\.adt\.programs\.includes\.mainprograms\+xml/,
      xml: [{xpath: '/adtcore:objectReferences/adtcore:objectReference/@adtcore:name', value: 'ZOSD_TEST_DEMO_PROG'},
        {xpath: '/adtcore:objectReferences/adtcore:objectReference/@adtcore:type', value: 'PROG/P'},
        {xpath: '/adtcore:objectReferences/adtcore:objectReference/@adtcore:uri', value: '/sap/bc/adt/programs/programs/zosd_test_demo_prog'},
        {xpath: '/adtcore:objectReferences/adtcore:objectReference/@adtcore:packageName', value: '$ZOSD_TEST_SRC'}]}},
  {id: 'N1-program-validation', point: 'N1', title: 'A new program name passes the wizard preflight',
    request: validation('/programs/validation', {objtype: 'PROG/P', objname: 'ZOSD_KIT_NEW_PROG', packagename: '$TMP'}),
    expect: {status: 200, contentType: /application\/vnd\.sap\.as\+xml/, body: /<CHECK_RESULT>X<\/CHECK_RESULT><SEVERITY>SUCCESS<\/SEVERITY>/}},
  {id: 'N2-program-validation-exists', point: 'N2', title: 'An existing program name is refused with the reason',
    request: validation('/programs/validation', {objtype: 'PROG/P', objname: 'ZOSD_TEST_DEMO_PROG', packagename: '$TMP'}),
    expect: {status: 200, body: /<SEVERITY>ERROR<\/SEVERITY><SHORT_TEXT>PROG ZOSD_TEST_DEMO_PROG already exists<\/SHORT_TEXT>/}},
  {id: 'N3-include-validation-resource', point: 'N3', title: 'The include preflight refuses a program type',
    request: validation('/includes/validation', {objtype: 'PROG/P', objname: 'ZOSD_KIT_NEW_INC', packagename: '$TMP'}),
    expect: {status: 200, body: /<SEVERITY>ERROR<\/SEVERITY><SHORT_TEXT>Object type does not match the validation resource<\/SHORT_TEXT>/}},
  {id: 'U1-whereused-interface', point: 'U1', title: 'Where-used names the class implementing the interface',
    request: {method: 'POST', path: '/repository/informationsystem/usageReferences', query: {uri: '/sap/bc/adt/oo/interfaces/zif_zosd_test_greeter'},
      headers: {'content-type': 'application/*'},
      body: '<?xml version="1.0" encoding="ASCII"?><usagereferences:usageReferenceRequest xmlns:usagereferences="http://www.sap.com/adt/ris/usageReferences"><usagereferences:affectedObjects/></usagereferences:usageReferenceRequest>'},
    expect: {status: 200, contentType: /application\/vnd\.sap\.adt\.repository\.usagereferences\.result\.v1\+xml/, namespaces: NS,
      xml: [{xpath: '/usageReferences:usageReferenceResult/usageReferences:referencedObjects/usageReferences:referencedObject/@isResult', value: 'true'},
        {xpath: '/usageReferences:usageReferenceResult/usageReferences:referencedObjects/usageReferences:referencedObject/usageReferences:adtObject/@adtcore:name', regexp: /^[A-Z0-9_\/]+$/}],
      // the fixture class implements the interface: its object, type and package
      body: /<usageReferences:adtObject adtcore:uri="\/sap\/bc\/adt\/oo\/classes\/zcl_zosd_test_demo" adtcore:type="CLAS\/OC" adtcore:name="ZCL_ZOSD_TEST_DEMO"[^>]*>\s*<adtcore:packageRef adtcore:name="\$ZOSD_TEST_SRC"/}},
  {id: 'U2-whereused-missing', point: 'U2', title: 'Where-used of an object that is not there is a 404',
    request: {method: 'POST', path: '/repository/informationsystem/usageReferences', query: {uri: '/sap/bc/adt/oo/classes/zcl_zosd_kit_nobody'}, headers: {'content-type': 'application/*'}, body: ''},
    expect: {status: 404, body: /CLAS ZCL_ZOSD_KIT_NOBODY does not exist/}},
  // go to definition (ZCL_OSD_ADT_NAVIGATION); the shape and the column
  // base (from 0) are those A4H answers, measured 2026-12-17. No body: the
  // handler reads the object's own source, as it does when an editor sends none.
  {id: 'J1-navigation-attribute', point: 'J1', title: 'Go to definition of an attribute lands on its DATA line',
    request: navigation(24, 4, 'definition'),
    expect: {status: 200, body: new RegExp(`adtcore:uri="${demo}/source/main#start=17,9"`)}},
  {id: 'J2-navigation-implementation', point: 'J2', title: 'Go to implementation of a static method lands on its METHOD line',
    request: navigation(10, 18, 'implementation'),
    expect: {status: 200, body: new RegExp(`adtcore:uri="${demo}/source/main#start=36,9"`)}},
  {id: 'J3-navigation-qualified', point: 'J3', title: 'Go to definition of intf=>constant opens the interface at its CONSTANTS line',
    request: navigation(31, 40, 'definition'),
    expect: {status: 200, body: /adtcore:uri="\/sap\/bc\/adt\/oo\/interfaces\/zif_zosd_test_greeter\/source\/main#start=3,12"/}},
  {id: 'J4-navigation-object', point: 'J4', title: 'Go to definition of an interface name opens the interface',
    request: navigation(4, 15, 'definition'),
    expect: {status: 200, body: /adtcore:uri="\/sap\/bc\/adt\/oo\/interfaces\/zif_zosd_test_greeter\/source\/main#start=1,10"/}},
  {id: 'J6-navigation-keyword', point: 'J6', title: 'Go to definition on METHOD goes to its ENDMETHOD, as on A4H',
    request: navigation(23, 3, 'definition'),
    expect: {status: 200, body: new RegExp(`adtcore:uri="${demo}/source/main#start=25,2"`)}},
  // the editor's own buffer as the body: scopes, not the first name that matches
  {id: 'J7-navigation-parameter-scope', point: 'J7', title: 'A parameter resolves in its own method, not the first METHODS with that name',
    request: {...navigation(11, 17, 'definition'), body: buffer},
    expect: {status: 200, body: new RegExp(`adtcore:uri="${demo}/source/main#start=4,24"`)}},
  {id: 'J8-navigation-variable', point: 'J8', title: 'A name reached through a variable is a NavigationFailure, not a guess',
    request: {...navigation(11, 12, 'definition'), body: buffer},
    expect: {status: 400, body: /NavigationFailure/}},
  {id: 'J9-navigation-me', point: 'J9', title: 'ME->attribute is the attribute, not the local that shadows it',
    request: {...navigation(12, 8, 'definition'), body: buffer},
    expect: {status: 200, body: new RegExp(`adtcore:uri="${demo}/source/main#start=5,9"`)}},
  {id: 'J10-navigation-keyword-name', point: 'J10', title: 'A local named like a keyword (RESULT) resolves where it is declared',
    request: {...navigation(15, 4, 'definition'), body: buffer},
    expect: {status: 200, body: new RegExp(`adtcore:uri="${demo}/source/main#start=14,9"`)}},
  {id: 'K1-prettyprinter-settings', point: 'K1', title: 'Pretty printer settings as A4H answers them (defaults: indentation, keywordUpper, identifiers kept)',
    request: {path: '/abapsource/prettyprinter/settings', headers: {accept: 'application/*'}},
    expect: {status: 200, body: /^<\?xml version="1\.0" encoding="utf-8"\?><abapformatter:PrettyPrinterSettings abapformatter:indentation="true" abapformatter:style="keywordUpper" abapformatter:keepIdentifier="true" xmlns:abapformatter="http:\/\/www\.sap\.com\/adt\/prettyprintersettings"\/>$/}},
  {id: 'K2-prettyprinter-format', point: 'K2', title: 'Pretty print: keywords upper, names kept, blocks indented, CRLF as A4H',
    request: {...pretty, body: 'report z.\nif Lv_X = 1.\nwrite Lv_X.\nendif.'},
    expect: {status: 200, body: /^REPORT z\.\r\nIF Lv_X = 1\.\r\n  WRITE Lv_X\.\r\nENDIF\.$/}},
  {id: 'K3-prettyprinter-bad-style', point: 'K3', title: 'Settings with a style ADT does not name are refused',
    request: {method: 'PUT', path: '/abapsource/prettyprinter/settings', headers: {'content-type': 'application/*'},
      body: '<p:PrettyPrinterSettings xmlns:p="http://www.sap.com/adt/prettyprintersettings" p:style="camel"/>'},
    expect: {status: 400}},
  {id: 'J5-navigation-nothing', point: 'J5', title: 'Go to definition on a blank line is a NavigationFailure',
    request: navigation(2, 0, 'definition'),
    expect: {status: 400, body: /NavigationFailure/}},
  {id: 'G1-core-discovery-form', point: 'G1', title: 'Core discovery holds one collection per workspace', request: {path: '/core/discovery'},
    expect: {status: 200, xml: [{xpath: '/app:service/app:workspace', count: collections}, {xpath: '/app:service/app:workspace/app:collection', count: collections}]}},
  {id: 'G2-discovery-grouped', point: 'G2', title: 'Discovery keeps every collection, grouped by workspace', request: {path: '/discovery'},
    expect: {status: 200, xml: [{xpath: '/app:service/app:workspace/app:collection', count: collections}]}},
];
