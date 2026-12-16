* Unmeasured: ABAP keyword documentation; a row appended to the table keeps
* a reference to an earlier row valid. The Go host holds a table of i by
* value and checks the reference as it checks ASSIGNING, so there it dumps
* (a known limit of #1039; JS gives the ABAP result).
CLASS zcl_gogen_t_looprefa DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_looprefa IMPLEMENTATION.
  METHOD run.
    DATA grow TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    APPEND 1 TO grow.
    APPEND 2 TO grow.
    LOOP AT grow REFERENCE INTO DATA(g).
      IF sy-tabix = 1.
        APPEND 9 TO grow.
      ENDIF.
      g->* = g->* * 10.
    ENDLOOP.
    LOOP AT grow INTO DATA(n).
      rv = |{ rv }{ n },|.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
