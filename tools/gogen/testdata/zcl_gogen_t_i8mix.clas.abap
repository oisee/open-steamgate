* int8 in three places that were refused (#538 measured by abapiti on SAP ABAP
* Platform 7.58: ` 42 `, 8000000000, -17; #1007 and #1008 from the keyword
* documentation, unmeasured).
CLASS zcl_gogen_t_i8mix DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
    CLASS-METHODS conv IMPORTING iv TYPE string RETURNING VALUE(rv) TYPE int8.
    CLASS-METHODS give EXPORTING value TYPE simple.
    CLASS-METHODS take EXPORTING value TYPE simple.
ENDCLASS.
CLASS zcl_gogen_t_i8mix IMPLEMENTATION.
  METHOD conv.
    rv = iv.
  ENDMETHOD.
  METHOD give.
    DATA big TYPE int8 VALUE 7.
    value = big.
  ENDMETHOD.
  METHOD take.
    DATA small TYPE i VALUE 9.
    value = small.
  ENDMETHOD.
  METHOD run.
    rv = |{ conv( ` 42 ` ) }/{ conv( `8000000000` ) }/{ conv( `-17` ) }|.
    DATA i TYPE i.
    DATA f TYPE f.
    DATA p TYPE p LENGTH 8 DECIMALS 2.
    give( IMPORTING value = i ).
    give( IMPORTING value = f ).
    give( IMPORTING value = p ).
    rv = |{ rv }/{ i }/{ f }/{ p }|.
    DATA a TYPE int8 VALUE 5.
    DATA b TYPE int8 VALUE 3.
    DATA c TYPE i VALUE 4.
    rv = |{ rv }/{ nmin( val1 = a val2 = b ) }/{ nmax( val1 = a val2 = c ) }|.
    DATA big TYPE int8.
    take( IMPORTING value = big ).
    rv = |{ rv }/{ big }/{ nmax( val1 = 2 val2 = nmin( val1 = a val2 = 4 ) ) }|.
  ENDMETHOD.
ENDCLASS.
