# Column Dictionary: LeadSquared CRM Export (Bank Lead Programs)

**Source system:** LeadSquared CRM
**Applies to:** All bank/program exports ingested by LeadPulse (HDFC Life, ABYB, Axis Retail, IDFC First, Kotak, Tata AIG, Himalaya, etc.)
**Purpose:** Defines which columns LeadPulse maps on import, their type, and their role — independent of any single file's data. Stage names, sub-stage reasons, source names, and batch numbers vary per program/file and are NOT fixed here; LeadPulse should read those as dynamic values, not hardcode them.

---

## Ingest Notes

- File is comma-delimited CSV, UTF-8 with BOM, all fields quoted.
- Strip BOM from first header cell on read.
- `Email Address` may appear twice in the header (duplicate column) — map only the first occurrence.
- Primary dedupe key: `Prospect Id`. Secondary check: `Phone Number`.
- `Phone Number` carries a leading `'+91-` artifact from LeadSquared export — strip and normalize to E.164.
- Dates are formatted `YYYY-MM-DD HH:MM:SS AM/PM`.

---

## Tier 1 — Core Fields (always map, required)

| Column | Type | Role |
|---|---|---|
| `Prospect Id` | string (UUID) | Unique person identifier. Primary dedup key. |
| `Opportunity Id` | string (UUID) | Unique per program application. |
| `Opportunity Name` | string | **Critical classifier** — exact program name. A bank can run multiple programs at once; this field tells LeadPulse which exact process a lead belongs to. Group/filter by this before anything else. |
| `Original Batch No` | string | **Critical classifier** — cohort/intake batch. Second-level grouping under `Opportunity Name`, used for batch-wise funnel and conversion tracking. |
| `Lead Number` | integer | Human-readable sequential ID for UI/reports. |
| `Application Number` | string | Program-specific application reference. |
| `Lead Name` | string | Full name. |
| `Email Address` | string | Contact email. |
| `Phone Number` | string | Contact number — normalize on ingest. |
| `Gender` | string | Demographic field. |
| `Created On` | datetime | Lead creation timestamp. Use for lead age, volume trends. |
| `Lead Created On` | datetime | Usually mirrors `Created On` — validate match. |
| `Modified On` | datetime | Last touch timestamp. Use for staleness/inactivity reports. |
| `Status` | string | Top-level lead health (e.g. Open/Lost — values vary by program). |
| `Stage` | string | Funnel stage. Values are program-specific; treat as dynamic enum, not fixed list. |
| `Sub stage` | string | Granular reason within a Stage. Program-specific, dynamic. |
| `Owner (User Name)` | string | Assigned rep/counselor. Used for rep performance pivots. |
| `Owner (User Email)` | string | Stable join key for Owner (names can collide, emails don't). |
| `Source - Name` | string | Top-level channel attribution. Program-specific, dynamic — primary CPL dimension. |
| `Source - Campaign` | string | Campaign-level attribution, free text. |
| `Source - Medium` | string | Medium-level attribution, free text. |

---

## Tier 2 — Supporting Fields (map if present in the file)

| Column | Type | Role |
|---|---|---|
| `App Form Fields - Date of Birth` | date | Demographic. |
| `App Form Fields - State` | string | Geo dimension. |
| `App Form Fields - City` | string | Geo dimension. |
| `App Form Fields - UG Stream` | string | Application completeness signal. |
| `App Form Fields - UG University` | string | Application completeness signal. |
| `App Form Fields - UG Percentage/CGPA` | float | Mixed scale (% vs CGPA) — do not aggregate without normalization rule. |
| `RNR Count` | integer | Ring-No-Response counter. Key input for contact-rate funnel. |
| `Last Activity - Total Outbound Attempts` | integer | Rep effort metric. |
| `Last Activity - No of Outbound Attempt` | integer | Rep effort metric. |
| `Last Activity - No of Outbound missed Attempt` | integer | Rep effort metric. |
| `Last Activity - Last modified OA` | datetime | Last outbound attempt timestamp. |
| `Last Activity - Call Back Date and Time` | datetime | Scheduled follow-up. |
| `Notes` | text | Free text — record-level drill-down only, not for charts. |
| `Opportunity Age` | integer | Lead age in days — verify it populates correctly before trusting; some exports show this as constant/broken. |
| `Form status - Application form status` | string | Indicates how far the applicant progressed in the form. |
| `Form status - Payment status` | string | Payment stage indicator. |
| `Form status - Interview L2 Status` | string | Interview stage indicator. |
| `Created By (User Name)` | string | Usually system/integration value — exclude from rep performance views. |

---

## Columns to Ignore on Ingest

These are part of the LeadSquared export template but are typically empty or irrelevant for analytics across bank programs. Skip mapping by default; can be re-enabled per program if a specific file populates them meaningfully.

- `Assessment and merit date - *` (all sub-fields)
- `CD Payment - *`
- `Nurturing set - *`
- `Payment Receipt - *`
- `Actual Closure Date`, `Actual Deal Size`, `Expected Closure Date`
- `Partner Notes`
- `Status Update Tracking - *`
- `Inbound Landing Number`, `Payment Date`, `Off Letter Campus Arrival date`
- `Funding status - *`
- `Secondary Source - *`
- `Ticket Confirmation - *`
- `Welcome Email sent`
- `App Form Fields - PG University`, `PG Stream`, `PG Percentage/CGPA`, `Current State`, `Status`
- `Role`
- `Form status - First Installment`, `Faculty Status`, `Interview Dedupe Status`, `POL Status`
- `Email` (separate from `Email Address`)
- `New Batch no`, `Joiner Mailer`, `Alternate Phone number`
- `Video Verification - Enter the Link`, `Video Verification - Enter the Link 1`
- All `HDFC Marketing Emails - * to *` cross-partner email trigger flags
- `Email - Interview Panel`, `Email - Orientation Session`, `Email - HDFC FB to Himalaya`
- `Modified By (User ID/Name/Email)`, `Created By (User ID/Email)`, `Owner (User ID)` — audit metadata, keep only if an audit trail view is needed

---

## Automated Quality Checks (run on every import, any program)

1. **Duplicate `Prospect Id`** — should be 0; any count > 0 is a hard error.
2. **Duplicate `Phone Number`** — flag for manual review.
3. **Unassigned leads** — `Owner (User Name)` = integration/system value while `Status` is still active.
4. **Stuck-in-no-contact leads** — `Sub stage` indicating no-response while `Status` remains open (exact sub-stage label is program-specific — match dynamically, don't hardcode "RNR").
5. **`Opportunity Age` sanity check** — if constant or 0 across all rows, treat as unreliable and compute age from `Created On` instead.
6. **Incomplete application forms** — application-stage fields blank while `Status` is still active.
7. **Multi-program check** — if a file expected to be single-program shows more than one distinct `Opportunity Name`, treat as a schema/export change and re-validate before trusting downstream reports.
8. **Batch tail anomaly** — a `Original Batch No` value with a very small count relative to the dominant batch likely indicates late-arriving/carry-over leads; flag rather than auto-merge.