import type { CallOutcome } from "@/lib/providers/types";

/** All UI words live here so Tamil, Telugu and Hindi can be added before the pilot. */
export const OUTCOME_LABELS: Record<CallOutcome, string> = {
  interested: "Interested",
  partially_interested: "Partially interested",
  not_available: "Not available",
  available_later: "Available later",
  rate_mismatch: "Rate mismatch",
  transport_issue: "Transport issue",
  accommodation_issue: "Accommodation issue",
  advance_required: "Advance required",
  wrong_number: "Wrong number",
  no_answer: "No answer",
  callback_requested: "Callback requested",
  not_interested: "Not interested",
  do_not_call: "Do not call",
};

export const STAGE_LABELS: Record<string, string> = {
  identified: "Identified",
  contacted: "Contacted",
  interested: "Interested",
  site_visit: "Site visit",
  rate_finalised: "Rate finalised",
  work_order: "Work order",
  travel_confirmed: "Travel confirmed",
  mobilised: "Mobilised",
  reported: "Reported",
  verified: "Verified",
  dropped: "Dropped",
};

export const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  pending_approval: "Waiting approval",
  approved: "Approved",
  rejected: "Rejected",
  partially_filled: "Partly filled",
  filled: "Filled",
  cancelled: "Cancelled",
  closed: "Closed",
};
