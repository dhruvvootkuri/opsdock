export type CampaignStatus = "planning" | "active" | "paused" | "completed";
export type TargetStatus = "pending" | "calling" | "called" | "success" | "failed" | "negotiating" | "voicemail";
export type ApprovalStatus = "pending" | "approved" | "rejected";
export type WorkflowType = "venue" | "internship" | "food";

export const WORKFLOW_LABELS: Record<WorkflowType, string> = {
  venue: "Venue Hunter",
  internship: "Internship Outreach",
  food: "Food Order Operator",
};

export const TARGET_STATUS_COLORS: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  calling: "bg-chart-4/15 text-chart-4",
  called: "bg-chart-2/15 text-chart-2",
  success: "bg-chart-3/15 text-chart-3",
  failed: "bg-destructive/15 text-destructive",
  negotiating: "bg-chart-5/15 text-chart-5",
  voicemail: "bg-muted text-muted-foreground",
};

export const APPROVAL_ACTIONS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" }> = {
  approve_booking: { label: "Approve Booking", variant: "default" },
  approve_followup: { label: "Approve Follow-up", variant: "secondary" },
  retry_call: { label: "Retry Call", variant: "secondary" },
  escalate: { label: "Escalate to User", variant: "destructive" },
  approve_order: { label: "Approve Order", variant: "default" },
  negotiate: { label: "Negotiate", variant: "secondary" },
};
