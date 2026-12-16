* Unmeasured: ABAP keyword documentation; a reference to a row that is
* deleted is no longer valid, and dereferencing it is a runtime error,
* not a read of the next row (critic round 1 on #1039).
CLASS zcl_gogen_t_looprefd DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_looprefd IMPLEMENTATION.
  METHOD run.
    DATA a TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    APPEND 1 TO a.
    APPEND 2 TO a.
    APPEND 3 TO a.
    LOOP AT a REFERENCE INTO DATA(p).
      IF p->* = 2.
        DELETE a.
        rv = |{ p->* }|.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
