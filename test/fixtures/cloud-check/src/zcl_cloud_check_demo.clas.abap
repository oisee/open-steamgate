CLASS zcl_cloud_check_demo DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_cloud_check_demo IMPLEMENTATION.
  METHOD run.
    DATA released TYPE REF TO cl_osd_demo_released.
    DATA old TYPE REF TO cl_osd_demo_old.
    DATA internal TYPE REF TO cl_osd_demo_internal.
    DATA amount TYPE osd_demo_dtel.
    DATA ours TYPE REF TO zcl_cloud_check_demo.
    SELECT SINGLE * FROM osd_demo_table INTO @DATA(row).
    CALL FUNCTION 'OSD_DEMO_FUNC'.
    CALL FUNCTION 'OSD_DEMO_RELEASED_FUNC'.
    WRITE 'not in ABAP Cloud'.
  ENDMETHOD.
ENDCLASS.
