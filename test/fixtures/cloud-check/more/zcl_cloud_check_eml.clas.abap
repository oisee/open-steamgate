CLASS zcl_cloud_check_eml DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_cloud_check_eml IMPLEMENTATION.
  METHOD run.
    SET LOCKS OF zi_cloud_check_demo ENTITY demo FROM VALUE #( ( key = cl_osd_demo_hidden=>key( ) ) ) FAILED DATA(failed).
  ENDMETHOD.
ENDCLASS.
