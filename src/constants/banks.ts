// src/constants/banks.ts
// Single source of truth for all LeadSquared enum values
// Used in UI dropdowns, DB filters, and server-side validation

export const BANKS = [
  "Aditya Birla Capital",
  "AXIS Bank",
  "Bandhan Bank",
  "Cross Sell",
  "DCB",
  "Equitas Small Finance",
  "Federal Bank",
  "HDFC Bank",
  "Himalaya",
  "ICICI Bank",
  "IDFC First",
  "Indusind",
  "Jana Bank",
  "Kotak Bank",
  "Mahindra Finance",
  "Niva Bupa",
  "SBI General",
  "Short Term Program",
  "Sompo General Insurance",
  "Sundaram Finance",
  "TATA AIG",
  "Test",
  "TMB",
  "Ujjivan Bank",
  "WILP",
] as const;

export type BankName = (typeof BANKS)[number];

export const STAGES = [
  "Prospect",
  "Attempting to Contact",
  "Warm (Needs More Time)",
  "Cold (Heard Everything one Sided)",
  "Hot (Interested)",
  "Rejected (Not Eligible)",
  "Dropped (Not Interested)",
  "Closed Lost (Invalid Lead)",
  "L1 Schedule",
  "L1 Absent",
  "L1 Select",
  "L2 Schedule",
  "L2 Absent",
  "L2 Select",
  "Follow Up",
] as const;

export type StageName = (typeof STAGES)[number];

export const SUB_STAGES = [
  "RNR",
  "Switch Off / Not Reachable",
  "Disconnected the Call",
  "No Response",
  "Asked to Call Back",
  "Not Interested in Paid Program/ After pitching",
  "Language Barrier/ Poor Communication",
  "Currently Pursuing Degree",
  "Bureau Discrepancy",
  "CIBIL Issues /Invalid Documents",
  "Already in Job",
  "Did Not enquire",
  "State or Gender Issue",
  "Percentage Issues",
] as const;

export type SubStageName = (typeof SUB_STAGES)[number];

/** Stages where sub_stage is meaningful */
export const STAGES_WITH_SUBSTAGE: StageName[] = [
  "Attempting to Contact",
  "Warm (Needs More Time)",
  "Cold (Heard Everything one Sided)",
  "Rejected (Not Eligible)",
  "Dropped (Not Interested)",
  "Closed Lost (Invalid Lead)",
];

/** Color mapping for stage badges */
export const STAGE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  "Prospect":                         { bg: "rgba(99,102,241,0.15)",  text: "#818cf8", border: "rgba(99,102,241,0.3)"  },
  "Attempting to Contact":            { bg: "rgba(245,158,11,0.15)",  text: "#fbbf24", border: "rgba(245,158,11,0.3)"  },
  "Warm (Needs More Time)":           { bg: "rgba(251,146,60,0.15)",  text: "#fb923c", border: "rgba(251,146,60,0.3)"  },
  "Cold (Heard Everything one Sided)":{ bg: "rgba(100,116,139,0.15)", text: "#94a3b8", border: "rgba(100,116,139,0.3)" },
  "Hot (Interested)":                 { bg: "rgba(16,185,129,0.15)",  text: "#34d399", border: "rgba(16,185,129,0.3)"  },
  "Rejected (Not Eligible)":          { bg: "rgba(239,68,68,0.15)",   text: "#f87171", border: "rgba(239,68,68,0.3)"   },
  "Dropped (Not Interested)":         { bg: "rgba(239,68,68,0.15)",   text: "#f87171", border: "rgba(239,68,68,0.3)"   },
  "Closed Lost (Invalid Lead)":       { bg: "rgba(239,68,68,0.15)",   text: "#f87171", border: "rgba(239,68,68,0.3)"   },
  "L1 Schedule":                      { bg: "rgba(59,130,246,0.15)",  text: "#60a5fa", border: "rgba(59,130,246,0.3)"  },
  "L1 Absent":                        { bg: "rgba(100,116,139,0.15)", text: "#94a3b8", border: "rgba(100,116,139,0.3)" },
  "L1 Select":                        { bg: "rgba(16,185,129,0.15)",  text: "#34d399", border: "rgba(16,185,129,0.3)"  },
  "L2 Schedule":                      { bg: "rgba(139,92,246,0.15)",  text: "#a78bfa", border: "rgba(139,92,246,0.3)"  },
  "L2 Absent":                        { bg: "rgba(100,116,139,0.15)", text: "#94a3b8", border: "rgba(100,116,139,0.3)" },
  "L2 Select":                        { bg: "rgba(16,185,129,0.15)",  text: "#34d399", border: "rgba(16,185,129,0.3)"  },
  "Follow Up":                        { bg: "rgba(245,158,11,0.15)",  text: "#fbbf24", border: "rgba(245,158,11,0.3)"  },
};
