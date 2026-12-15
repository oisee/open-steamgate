@EndUserText.label: 'cloud-check fixture'
define table function ZI_CLOUD_CHECK_TF
returns {
  key id : abap.char(10);
}
implemented by method cl_osd_demo_tf=>read;
