@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'cloud-check fixture'
define view entity ZI_CLOUD_CHECK_VIEW
  as select from osd_demo_table
  association [0..1] to i_osd_demo_released as _Released on $projection.Id = _Released.Id
{
  key id as Id,
  _Released
}
