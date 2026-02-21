import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const campaigns = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  goal: text("goal").notNull(),
  constraints: text("constraints").notNull(),
  status: text("status").notNull().default("planning"),
  maxCallsPerDay: integer("max_calls_per_day").notNull().default(10),
  callHoursStart: integer("call_hours_start").notNull().default(9),
  callHoursEnd: integer("call_hours_end").notNull().default(17),
  workflowType: text("workflow_type").notNull().default("venue"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const targets = pgTable("targets", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone"),
  details: text("details"),
  status: text("status").notNull().default("pending"),
  priority: integer("priority").notNull().default(0),
});

export const callPlanSteps = pgTable("call_plan_steps", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  stepOrder: integer("step_order").notNull(),
  action: text("action").notNull(),
  condition: text("condition"),
  fallback: text("fallback"),
});

export const timelineEvents = pgTable("timeline_events", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  targetId: integer("target_id").references(() => targets.id),
  type: text("type").notNull(),
  outcome: text("outcome"),
  details: text("details"),
  transcript: text("transcript"),
  recommendation: text("recommendation"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const approvals = pgTable("approvals", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  targetId: integer("target_id").references(() => targets.id),
  timelineEventId: integer("timeline_event_id").references(() => timelineEvents.id),
  actionType: text("action_type").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const scripts = pgTable("scripts", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  tone: text("tone").notNull().default("professional"),
  version: text("version").notNull().default("A"),
  content: text("content").notNull(),
});

export const playbooks = pgTable("playbooks", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  successCriteria: text("success_criteria").notNull(),
  escalationRules: text("escalation_rules").notNull(),
  concessions: text("concessions").notNull(),
  workflowType: text("workflow_type").notNull().default("venue"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertCampaignSchema = createInsertSchema(campaigns).omit({ id: true, createdAt: true });
export const insertTargetSchema = createInsertSchema(targets).omit({ id: true });
export const insertCallPlanStepSchema = createInsertSchema(callPlanSteps).omit({ id: true });
export const insertTimelineEventSchema = createInsertSchema(timelineEvents).omit({ id: true, createdAt: true });
export const insertApprovalSchema = createInsertSchema(approvals).omit({ id: true, createdAt: true });
export const insertScriptSchema = createInsertSchema(scripts).omit({ id: true });
export const insertPlaybookSchema = createInsertSchema(playbooks).omit({ id: true, createdAt: true });

export type Campaign = typeof campaigns.$inferSelect;
export type InsertCampaign = z.infer<typeof insertCampaignSchema>;
export type Target = typeof targets.$inferSelect;
export type InsertTarget = z.infer<typeof insertTargetSchema>;
export type CallPlanStep = typeof callPlanSteps.$inferSelect;
export type InsertCallPlanStep = z.infer<typeof insertCallPlanStepSchema>;
export type TimelineEvent = typeof timelineEvents.$inferSelect;
export type InsertTimelineEvent = z.infer<typeof insertTimelineEventSchema>;
export type Approval = typeof approvals.$inferSelect;
export type InsertApproval = z.infer<typeof insertApprovalSchema>;
export type Script = typeof scripts.$inferSelect;
export type InsertScript = z.infer<typeof insertScriptSchema>;
export type Playbook = typeof playbooks.$inferSelect;
export type InsertPlaybook = z.infer<typeof insertPlaybookSchema>;

export type CampaignWithRelations = Campaign & {
  targets: Target[];
  callPlan: CallPlanStep[];
  timeline: TimelineEvent[];
  approvals: Approval[];
  scripts: Script[];
};
