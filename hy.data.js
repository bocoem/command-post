/* BEACON — Hydrants: the one schema (Dec 2, 2026).
   Used by the crew side (hy.js, inside the Preplan Builder and the Preplans app), the approver side (Hydrants tab in
   Preplan Review, hyr.js) and the EM Ops step that builds the ArcGIS side (ops/hydrants.js). Change it here only.
   Data: BOCO_Hydrants (one point layer, photos as attachments) and three views:
   - BOCO_Hydrants_Intake  public, add-only: crews send reports with no sign-in
   - BOCO_Hydrants_Review  BOCO Role – Preplans (Review): the same approvers as preplans review, approve, send back
   - BOCO_Hydrants_Status  public, read-only: approved reports plus out-of-service reports not yet confirmed
   The county Hydrants layer (owned by county GIS, webgis_botetourt) is never edited: reports point at its Location_ID. */
(function () {
  var B = 'https://services6.arcgis.com/6h5xc2eGkGuRiFia/arcgis/rest/services/';
  var D = {
    report_type: ['Inspection', 'Flow test', 'Problem', 'New hydrant', 'Correction'],
    hyd_kind: ['Municipal', 'Private', 'Dry hydrant', 'Draft site', 'Cistern / tank'],
    in_service: ['In service', 'Limited use', 'Out of service'],
    yn: ['Yes', 'No'],
    cap_color: ['Light blue (AA)', 'Green (A)', 'Orange (B)', 'Red (C)', 'Not painted / other'],
    nfpa_class: ['AA', 'A', 'B', 'C'],
    status: ['Submitted', 'In Review', 'Needs Changes', 'Approved', 'Rejected', 'Superseded', 'Retired']
  };
  // [name, type (S text, I whole number, D number, T date), label, length or null, pick list]
  var F = [
    ['report_id', 'S', 'Report ID', 20],
    ['report_type', 'S', 'Report type', 20, 'report_type'],
    ['hyd_key', 'S', 'Hydrant key', 30],
    ['county_id', 'I', 'County hydrant (Location_ID)'],
    ['county_name', 'S', 'County name / number', 80],
    ['hyd_kind', 'S', 'Kind of water source', 20, 'hyd_kind'],
    ['water_system', 'S', 'Water system / owner', 60],
    ['location_desc', 'S', 'Where it is', 200],
    ['in_service', 'S', 'Found it', 20, 'in_service'],
    ['problems', 'S', 'Problems found', 300],
    ['opened_ok', 'S', 'Opened and flowed', 3, 'yn'],
    ['drains_ok', 'S', 'Drained after closing', 3, 'yn'],
    ['caps_ok', 'S', 'Caps and threads good', 3, 'yn'],
    ['clear_ok', 'S', '3 ft clear all round', 3, 'yn'],
    ['outlets', 'S', 'Outlets', 80],
    ['steamer', 'S', 'Steamer (4½ in or larger) outlet', 3, 'yn'],
    ['cap_color', 'S', 'Bonnet / cap color', 24, 'cap_color'],
    ['static_psi', 'D', 'Static pressure (psi)'],
    ['residual_psi', 'D', 'Residual pressure (psi)'],
    ['pitot_psi', 'D', 'Pitot pressure (psi)'],
    ['outlet_in', 'D', 'Flowing outlet size (in)'],
    ['outlet_coef', 'D', 'Outlet coefficient'],
    ['flow_gpm', 'I', 'Flow during test (gpm)'],
    ['avail_20_gpm', 'I', 'Available at 20 psi (gpm)'],
    ['nfpa_class', 'S', 'NFPA 291 class', 2, 'nfpa_class'],
    ['flow_hyd', 'S', 'Flowing hydrant (if not this one)', 60],
    ['capacity_gal', 'I', 'Water available (gallons)'],
    ['lift_ft', 'D', 'Draft lift (ft)'],
    ['supply_notes', 'S', 'Draft / tank notes', 300],
    ['fix_what', 'S', 'What is wrong on the county map', 120],
    ['fix_detail', 'S', 'What it should be', 300],
    ['notes', 'S', 'Notes', 500],
    ['found_date', 'T', 'Date checked'],
    ['crew_name', 'S', 'Checked by', 80],
    ['crew_unit', 'S', 'Unit / station', 40],
    ['status', 'S', 'Status', 20, 'status'],
    ['reviewer', 'S', 'Reviewed by', 80],
    ['reviewed_date', 'T', 'Reviewed / approved'],
    ['review_notes', 'S', 'Reviewer notes', 500],
    ['last_flow_date', 'T', 'Last flow test'],
    ['county_sent', 'S', 'Sent to county GIS / water system', 3, 'yn']
  ];
  var REVIEW = ['status', 'reviewer', 'reviewed_date', 'review_notes', 'last_flow_date', 'county_sent'];
  window.HY_SCHEMA = {
    base: B,
    names: { service: 'BOCO_Hydrants', intake: 'BOCO_Hydrants_Intake', review: 'BOCO_Hydrants_Review', status: 'BOCO_Hydrants_Status' },
    county: B + 'Hydrants/FeatureServer/0',
    countyFields: 'OBJECTID,Location_ID,Location_Name,Location,Authority,Operational_Status,Static_Pressure,Hydrant_Type,Icon_Color,JurisdictionOwner,Manufacturer,CastDate,Comments',
    domains: D, fields: F, review: REVIEW,
    intakeHide: REVIEW,
    statusHide: ['crew_name', 'review_notes', 'county_sent'],
    statusWhere: "status = 'Approved' OR (status IN ('Submitted', 'In Review') AND in_service = 'Out of service')",
    groups: { review: '13941a93179a46f79a17e80a1258d3e2', protected: '2f9104b725d344aeae24479c64a7a9b9' },
    problems: ['Damaged / hit', 'Leaking', 'Hard to open', 'Will not open', 'Will not drain', 'Caps seized / missing', 'Threads damaged', 'Blocked (brush, snow, fence, parking)', 'Hard to find / no marker', 'Low pressure', 'Needs paint'],
    // NFPA 291: available flow at 20 psi from one test; flow from pitot: Q = 29.84 c d² √p
    flowFromPitot: function (pitot, d, c) { return pitot > 0 && d > 0 ? Math.round(29.84 * (c || 0.9) * d * d * Math.sqrt(pitot)) : null; },
    at20: function (stat, resid, q) { if (!(stat > 20 && resid > 0 && resid < stat && q > 0)) return null; return Math.round(q * Math.pow((stat - 20) / (stat - resid), 0.54)); },
    classOf: function (gpm) { return gpm == null ? null : gpm >= 1500 ? 'AA' : gpm >= 1000 ? 'A' : gpm >= 500 ? 'B' : 'C'; },
    colorOf: function (cls) { return { AA: 'Light blue (AA)', A: 'Green (A)', B: 'Orange (B)', C: 'Red (C)' }[cls] || null; },
    keyOfCounty: function (id, oid) { return id != null ? 'C' + id : 'CO' + oid; }
  };
})();
