* Unmeasured: ABAP keyword documentation, RTTI; a table whose line has typed
* data reference components is described, each reference by a
* CL_ABAP_REFDESCR over its target (#1009).
CLASS zcl_gogen_t_rttiref DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             rf TYPE REF TO f,
             rd TYPE REF TO d,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS zcl_gogen_t_rttiref IMPLEMENTATION.
  METHOD run.
    DATA rows TYPE ty_rows.
    DATA row TYPE ty_row.
    DATA(td) = cl_abap_typedescr=>describe_by_data( rows ).
    rv = td->kind.
    DATA tab TYPE REF TO cl_abap_tabledescr.
    tab ?= td.
    DATA line TYPE REF TO cl_abap_typedescr.
    line = tab->get_table_line_type( ).
    DATA sd TYPE REF TO cl_abap_structdescr.
    sd ?= line.
    LOOP AT sd->components INTO DATA(comp).
      rv = |{ rv }/{ comp-name }:{ comp-type_kind }|.
    ENDLOOP.
    DATA rd TYPE REF TO cl_abap_refdescr.
    DATA target TYPE REF TO cl_abap_typedescr.
    rd ?= cl_abap_typedescr=>describe_by_data( row-rf ).
    target = rd->get_referenced_type( ).
    rv = |{ rv }/{ rd->kind }:{ target->type_kind }|.
    rd ?= cl_abap_typedescr=>describe_by_data( row-rd ).
    target = rd->get_referenced_type( ).
    rv = |{ rv }/{ target->type_kind }|.
  ENDMETHOD.
ENDCLASS.
