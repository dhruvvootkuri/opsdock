import { db } from "./db";
import { eq, desc, asc, like } from "drizzle-orm";
import {
  campaigns, targets, callPlanSteps, timelineEvents, approvals, scripts, playbooks,
  type Campaign, type InsertCampaign,
  type Target, type InsertTarget,
  type CallPlanStep, type InsertCallPlanStep,
  type TimelineEvent, type InsertTimelineEvent,
  type Approval, type InsertApproval,
  type Script, type InsertScript,
  type Playbook, type InsertPlaybook,
  type CampaignWithRelations,
} from "@shared/schema";

export interface IStorage {
  getCampaign(id: number): Promise<Campaign | undefined>;
  getCampaignWithRelations(id: number): Promise<CampaignWithRelations | undefined>;
  getAllCampaigns(): Promise<Campaign[]>;
  createCampaign(data: InsertCampaign): Promise<Campaign>;
  updateCampaignStatus(id: number, status: string): Promise<Campaign | undefined>;

  getTargets(campaignId: number): Promise<Target[]>;
  createTarget(data: InsertTarget): Promise<Target>;
  updateTargetStatus(id: number, status: string): Promise<Target | undefined>;

  getCallPlan(campaignId: number): Promise<CallPlanStep[]>;
  createCallPlanStep(data: InsertCallPlanStep): Promise<CallPlanStep>;

  getTimeline(campaignId: number): Promise<TimelineEvent[]>;
  createTimelineEvent(data: InsertTimelineEvent): Promise<TimelineEvent>;
  updateTimelineEvent(id: number, data: Partial<InsertTimelineEvent>): Promise<TimelineEvent | undefined>;

  getApprovals(campaignId: number): Promise<Approval[]>;
  getPendingApprovals(campaignId: number): Promise<Approval[]>;
  createApproval(data: InsertApproval): Promise<Approval>;
  updateApprovalStatus(id: number, status: string): Promise<Approval | undefined>;

  getScripts(campaignId: number): Promise<Script[]>;
  createScript(data: InsertScript): Promise<Script>;

  getPlaybooks(): Promise<Playbook[]>;
  createPlaybook(data: InsertPlaybook): Promise<Playbook>;

  findTimelineEventByCallSid(callSid: string): Promise<TimelineEvent | undefined>;
}

export class DatabaseStorage implements IStorage {
  async getCampaign(id: number): Promise<Campaign | undefined> {
    const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id));
    return c;
  }

  async getCampaignWithRelations(id: number): Promise<CampaignWithRelations | undefined> {
    const campaign = await this.getCampaign(id);
    if (!campaign) return undefined;
    const [t, cp, tl, ap, sc] = await Promise.all([
      this.getTargets(id),
      this.getCallPlan(id),
      this.getTimeline(id),
      this.getApprovals(id),
      this.getScripts(id),
    ]);
    return { ...campaign, targets: t, callPlan: cp, timeline: tl, approvals: ap, scripts: sc };
  }

  async getAllCampaigns(): Promise<Campaign[]> {
    return db.select().from(campaigns).orderBy(desc(campaigns.createdAt));
  }

  async createCampaign(data: InsertCampaign): Promise<Campaign> {
    const [c] = await db.insert(campaigns).values(data).returning();
    return c;
  }

  async updateCampaignStatus(id: number, status: string): Promise<Campaign | undefined> {
    const [c] = await db.update(campaigns).set({ status }).where(eq(campaigns.id, id)).returning();
    return c;
  }

  async getTargets(campaignId: number): Promise<Target[]> {
    return db.select().from(targets).where(eq(targets.campaignId, campaignId)).orderBy(asc(targets.priority));
  }

  async createTarget(data: InsertTarget): Promise<Target> {
    const [t] = await db.insert(targets).values(data).returning();
    return t;
  }

  async updateTargetStatus(id: number, status: string): Promise<Target | undefined> {
    const [t] = await db.update(targets).set({ status }).where(eq(targets.id, id)).returning();
    return t;
  }

  async getCallPlan(campaignId: number): Promise<CallPlanStep[]> {
    return db.select().from(callPlanSteps).where(eq(callPlanSteps.campaignId, campaignId)).orderBy(asc(callPlanSteps.stepOrder));
  }

  async createCallPlanStep(data: InsertCallPlanStep): Promise<CallPlanStep> {
    const [s] = await db.insert(callPlanSteps).values(data).returning();
    return s;
  }

  async getTimeline(campaignId: number): Promise<TimelineEvent[]> {
    return db.select().from(timelineEvents).where(eq(timelineEvents.campaignId, campaignId)).orderBy(desc(timelineEvents.createdAt));
  }

  async createTimelineEvent(data: InsertTimelineEvent): Promise<TimelineEvent> {
    const [e] = await db.insert(timelineEvents).values(data).returning();
    return e;
  }

  async updateTimelineEvent(id: number, data: Partial<InsertTimelineEvent>): Promise<TimelineEvent | undefined> {
    const [e] = await db.update(timelineEvents).set(data).where(eq(timelineEvents.id, id)).returning();
    return e;
  }

  async getApprovals(campaignId: number): Promise<Approval[]> {
    return db.select().from(approvals).where(eq(approvals.campaignId, campaignId)).orderBy(desc(approvals.createdAt));
  }

  async getPendingApprovals(campaignId: number): Promise<Approval[]> {
    const all = await this.getApprovals(campaignId);
    return all.filter(a => a.status === "pending");
  }

  async createApproval(data: InsertApproval): Promise<Approval> {
    const [a] = await db.insert(approvals).values(data).returning();
    return a;
  }

  async updateApprovalStatus(id: number, status: string): Promise<Approval | undefined> {
    const [a] = await db.update(approvals).set({ status }).where(eq(approvals.id, id)).returning();
    return a;
  }

  async getScripts(campaignId: number): Promise<Script[]> {
    return db.select().from(scripts).where(eq(scripts.campaignId, campaignId));
  }

  async createScript(data: InsertScript): Promise<Script> {
    const [s] = await db.insert(scripts).values(data).returning();
    return s;
  }

  async getPlaybooks(): Promise<Playbook[]> {
    return db.select().from(playbooks).orderBy(desc(playbooks.createdAt));
  }

  async createPlaybook(data: InsertPlaybook): Promise<Playbook> {
    const [p] = await db.insert(playbooks).values(data).returning();
    return p;
  }

  async findTimelineEventByCallSid(callSid: string): Promise<TimelineEvent | undefined> {
    const results = await db.select().from(timelineEvents)
      .where(like(timelineEvents.details, `%Call SID: ${callSid}%`))
      .orderBy(desc(timelineEvents.createdAt));
    return results[0];
  }
}

export const storage = new DatabaseStorage();
