* Unmeasured: ABAP keyword documentation, CL_ABAP_CONV_CODEPAGE; UTF-8 out
* and back in (#990), with a character outside ASCII.
CLASS zcl_gogen_t_codepage DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_codepage IMPLEMENTATION.
  METHOD run.
    DATA out TYPE REF TO if_abap_conv_out.
    DATA in TYPE REF TO if_abap_conv_in.
    DATA bytes TYPE xstring.
    DATA text TYPE string.
    out = cl_abap_conv_codepage=>create_out( codepage = `UTF-8` ).
    bytes = out->convert( source = `PAR1` ).
    rv = |{ bytes }|.
    bytes = out->convert( source = |caf{ cl_abap_conv_in_ce=>uccp( '00E9' ) }| ).
    rv = |{ rv }/{ bytes }|.
    in = cl_abap_conv_codepage=>create_in( codepage = `UTF-8` ).
    text = in->convert( source = bytes ).
    rv = |{ rv }/{ strlen( text ) }|.
    text = in->convert( source = CONV xstring( '50415231' ) ).
    rv = |{ rv }/{ text }|.
  ENDMETHOD.
ENDCLASS.
