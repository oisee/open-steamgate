@EndUserText.label: 'cloud-check fixture'
define root view entity ZC_CLOUD_CHECK_PROJ
  provider contract transactional_query
  as projection on i_osd_demo_hidden_view
{
  key Id,
  _Child : redirected to composition child i_osd_demo_hidden_child
}
