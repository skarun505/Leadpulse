// server/services/columnMap.js
// LeadSquared export columns → our DB columns
// FIXED mapping based on actual export format — no Gemini needed for column mapping

export const COLUMN_MAP = {
  "Prospect Id":                                        "prospect_id",
  "Lead Name":                                          "lead_name",
  "Email Address":                                      "email",
  "Email":                                              "alternate_email",
  "Phone Number":                                       "phone",
  "Alternate Phone Number":                             "alternate_phone",
  "Gender":                                             "gender",
  "Opportunity Id":                                     "opportunity_id",
  "Opportunity Name":                                   "program_name",
  "Opportunity Event Name":                             "bank_name",
  "Opportunity Event":                                  "opportunity_event_id",
  "Batch No":                                           "batch_no",
  "New Batch No":                                       "new_batch_no",
  "Application Number":                                 "application_number",
  "Lead Number":                                        "lead_number",
  "Owner (User Name)":                                  "owner_name",
  "Owner (User Email)":                                 "owner_email",
  "Owner (User ID)":                                    "owner_id",
  "Status":                                             "status",
  "Stage":                                              "stage",
  "Sub stage":                                          "sub_stage",
  "Comment":                                            "comment",
  "Notes":                                              "notes",
  "Source - Name":                                      "source_name",
  "Source - Campaign":                                  "source_campaign",
  "Source - Medium":                                    "source_medium",
  "Source - Term":                                      "source_term",
  "Source - Content / Referrer Name":                   "source_content",
  "Nurturing set - Source Name":                        "nurturing_source_name",
  "Nurturing set - Source Medium":                      "nurturing_source_medium",
  "Secondary Source - Secondary Name":                  "secondary_source_name",
  "Secondary Source - Secondary Medium":                "secondary_source_medium",
  "Inbound Landing Number":                             "inbound_landing_number",
  "Form status - Application form status":              "application_form_status",
  "Form status - Payment status":                       "payment_status",
  "Payment Date":                                       "payment_date",
  "Payment Receipt - Invoice Number":                   "invoice_number",
  "Payment Receipt - Invoice Date":                     "invoice_date",
  "Payment Receipt - File URL":                         "invoice_url",
  "Form status - Interview Date":                       "interview_date",
  "Form status - Assessment L1 Status":                 "assessment_l1_status",
  "Form status - Interview L2 Status":                  "interview_l2_status",
  "Form status - Faculty Status":                       "faculty_status",
  "Form status - Interview L3 Status":                  "interview_l3_status",
  "Form status - Ticket Status":                        "ticket_status",
  "Form status - CD Status":                            "cd_status",
  "CD Payment - CD Payment Date":                       "cd_payment_date",
  "CD Payment - CD Payment Status":                     "cd_payment_status",
  "Status Update Tracking - L1 Status Update Date":     "l1_status_update_date",
  "Status Update Tracking - L2 Status Update Date":     "l2_status_update_date",
  "Status Update Tracking - L3 Status Update Date":     "l3_status_update_date",
  "Status Update Tracking - Faculty Status Update Date":"faculty_status_update_date",
  "Last Activity - No of Outbound Attempt":             "outbound_attempts",
  "Last Activity - No of Outbound missed Attempt":      "outbound_missed",
  "Last Activity - Total Outbound Attempts":            "total_outbound_attempts",
  "Last Activity - First Call":                         "first_call_at",
  "Last Activity - Call Back Date and Time":            "callback_scheduled_at",
  "RNR Count":                                          "rnr_count",
  "App Form Fields - Date of Birth":                    "date_of_birth",
  "App Form Fields - State":                            "state",
  "App Form Fields - City":                             "city",
  "App Form Fields - Current State":                    "current_state",
  "App Form Fields - UG Stream":                        "ug_stream",
  "App Form Fields - UG Percentage/CGPA":              "ug_percentage",
  "App Form Fields - UG University":                    "ug_university",
  "App Form Fields - PG Stream":                        "pg_stream",
  "App Form Fields - PG Percentage/CGPA":              "pg_percentage",
  "App Form Fields - PG University":                    "pg_university",
  "App Form Fields - Cibil Score":                      "cibil_score",
  "App Form Fields - Cibil Report":                     "cibil_report",
  "App Form Fields - Pan Number":                       "pan_number",
  "App Form Fields - Photo":                            "photo_url",
  "Funding status - Funding status":                    "funding_status",
  "Funding status - Funding Options":                   "funding_options",
  "Funding status - Have you visited RAC?":             "rac_visited",
  "Funding status - Name of the RAC":                   "rac_name",
  "ABYB Welcome Email sent":                            "welcome_email_sent",
  "Video Verification - Video Verification":            "video_verification",
  "Created On":                                         "created_on",
  "Modified On":                                        "modified_on",
  "Lead Created On":                                    "lead_created_on",
};

/**
 * Coerce a raw cell value to the right JS type for the DB column.
 * Returns null for empty strings / undefined.
 */
export function coerceValue(dbCol, val) {
  if (val === null || val === undefined || val === '') return null;

  const numericCols = new Set([
    'lead_number', 'opportunity_event_id', 'outbound_attempts',
    'outbound_missed', 'total_outbound_attempts', 'rnr_count',
    'ug_percentage', 'pg_percentage', 'cibil_score',
  ]);
  const boolCols = new Set(['rac_visited', 'welcome_email_sent']);
  const dateCols = new Set([
    'payment_date', 'invoice_date', 'interview_date', 'cd_payment_date',
    'l1_status_update_date', 'l2_status_update_date', 'l3_status_update_date',
    'faculty_status_update_date', 'date_of_birth',
    'created_on', 'modified_on', 'lead_created_on',
  ]);
  const tsCols = new Set(['first_call_at', 'callback_scheduled_at']);

  if (numericCols.has(dbCol)) {
    const n = Number(val);
    return isNaN(n) ? null : n;
  }
  if (boolCols.has(dbCol)) {
    if (typeof val === 'boolean') return val;
    return String(val).toLowerCase() === 'yes' || String(val).toLowerCase() === 'true';
  }
  if (dateCols.has(dbCol) || tsCols.has(dbCol)) {
    if (val instanceof Date) return val.toISOString();
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return String(val);
}
