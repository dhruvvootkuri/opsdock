import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCampaignSchema, insertPlaybookSchema } from "@shared/schema";
import { generateCallPlan, generateTargets, simulateCall, generateScript } from "./campaign-engine";
import { z } from "zod";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  app.get("/api/campaigns", async (_req, res) => {
    try {
      const campaigns = await storage.getAllCampaigns();
      res.json(campaigns);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch campaigns" });
    }
  });

  app.get("/api/campaigns/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const campaign = await storage.getCampaignWithRelations(id);
      if (!campaign) return res.status(404).json({ message: "Campaign not found" });
      res.json(campaign);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch campaign" });
    }
  });

  app.post("/api/campaigns", async (req, res) => {
    try {
      const parsed = insertCampaignSchema.parse(req.body);
      const campaign = await storage.createCampaign(parsed);

      const plan = generateCallPlan(campaign.workflowType, campaign.goal);
      for (const step of plan) {
        await storage.createCallPlanStep({
          campaignId: campaign.id,
          ...step,
        });
      }

      const targets = generateTargets(campaign.workflowType, campaign.goal);
      for (const target of targets) {
        await storage.createTarget({
          campaignId: campaign.id,
          ...target,
        });
      }

      try {
        const scriptContent = await generateScriptWithAI(campaign.goal, campaign.constraints, campaign.workflowType);
        await storage.createScript({
          campaignId: campaign.id,
          tone: "professional",
          version: "A",
          content: scriptContent,
        });
      } catch {
        await storage.createScript({
          campaignId: campaign.id,
          tone: "professional",
          version: "A",
          content: generateScript(campaign.workflowType, campaign.goal),
        });
      }

      const full = await storage.getCampaignWithRelations(campaign.id);
      res.status(201).json(full);
    } catch (error: any) {
      res.status(400).json({ message: error.message || "Failed to create campaign" });
    }
  });

  app.post("/api/campaigns/:id/start", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const campaign = await storage.updateCampaignStatus(id, "active");
      if (!campaign) return res.status(404).json({ message: "Campaign not found" });

      await storage.createTimelineEvent({
        campaignId: id,
        type: "campaign_started",
        outcome: "active",
        details: "Campaign activated. Ready to begin calls.",
        recommendation: "Click 'Run Next Call' to start reaching out to targets.",
      });

      const full = await storage.getCampaignWithRelations(id);
      res.json(full);
    } catch (error) {
      res.status(500).json({ message: "Failed to start campaign" });
    }
  });

  app.post("/api/campaigns/:id/run-next-call", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const campaign = await storage.getCampaignWithRelations(id);
      if (!campaign) return res.status(404).json({ message: "Campaign not found" });

      const hour = new Date().getHours();
      if (hour < campaign.callHoursStart || hour >= campaign.callHoursEnd) {
        return res.status(400).json({ message: "Outside of call hours" });
      }

      const todayCalls = campaign.timeline.filter(e => {
        const d = new Date(e.createdAt);
        const today = new Date();
        return d.toDateString() === today.toDateString() && e.type.includes("call");
      });
      if (todayCalls.length >= campaign.maxCallsPerDay) {
        return res.status(400).json({ message: "Daily call limit reached" });
      }

      const nextTarget = campaign.targets.find(t => t.status === "pending");
      if (!nextTarget) {
        return res.status(400).json({ message: "No pending targets" });
      }

      await storage.updateTargetStatus(nextTarget.id, "calling");

      const result = simulateCall(campaign.workflowType, nextTarget.name);

      await storage.updateTargetStatus(nextTarget.id, result.targetStatus);

      const event = await storage.createTimelineEvent({
        campaignId: id,
        targetId: nextTarget.id,
        type: result.eventType,
        outcome: result.outcome,
        details: result.details,
        transcript: result.transcript,
        recommendation: result.recommendation,
      });

      if (result.approval) {
        await storage.createApproval({
          campaignId: id,
          targetId: nextTarget.id,
          timelineEventId: event.id,
          actionType: result.approval.actionType,
          description: result.approval.description,
          status: "pending",
        });
      }

      let followUpMessage = "";
      try {
        const aiResponse = await openai.chat.completions.create({
          model: "gpt-5-nano",
          messages: [
            {
              role: "system",
              content: "You are OpsDock, a call operations assistant. Summarize call results briefly and suggest next steps. Keep it under 2 sentences."
            },
            {
              role: "user",
              content: `Call to ${nextTarget.name}: ${result.outcome}. ${result.details}. What should we do next?`
            }
          ],
          max_completion_tokens: 150,
        });
        followUpMessage = aiResponse.choices[0]?.message?.content || result.recommendation || "";
      } catch {
        followUpMessage = result.recommendation || "Call completed. Review the result and decide on next steps.";
      }

      const full = await storage.getCampaignWithRelations(id);
      res.json({ ...full, followUpMessage });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to run call" });
    }
  });

  app.post("/api/campaigns/:id/search-targets", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const campaign = await storage.getCampaign(id);
      if (!campaign) return res.status(404).json({ message: "Campaign not found" });

      const newTargets = generateTargets(campaign.workflowType, campaign.goal, true);
      for (const target of newTargets) {
        await storage.createTarget({
          campaignId: id,
          ...target,
        });
      }

      res.json({ added: newTargets.length });
    } catch (error) {
      res.status(500).json({ message: "Failed to search targets" });
    }
  });

  app.post("/api/approvals/:id/approve", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const approval = await storage.updateApprovalStatus(id, "approved");
      if (!approval) return res.status(404).json({ message: "Approval not found" });

      if (approval.campaignId) {
        await storage.createTimelineEvent({
          campaignId: approval.campaignId,
          targetId: approval.targetId,
          type: "approval_granted",
          outcome: "approved",
          details: `Action approved: ${approval.description}`,
          recommendation: "Proceeding with approved action.",
        });
      }

      res.json(approval);
    } catch (error) {
      res.status(500).json({ message: "Failed to approve" });
    }
  });

  app.post("/api/approvals/:id/reject", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const approval = await storage.updateApprovalStatus(id, "rejected");
      if (!approval) return res.status(404).json({ message: "Approval not found" });

      if (approval.campaignId) {
        await storage.createTimelineEvent({
          campaignId: approval.campaignId,
          targetId: approval.targetId,
          type: "approval_rejected",
          outcome: "rejected",
          details: `Action rejected: ${approval.description}`,
          recommendation: "Consider alternative approach or skip this target.",
        });
      }

      res.json(approval);
    } catch (error) {
      res.status(500).json({ message: "Failed to reject" });
    }
  });

  const generateScriptBodySchema = z.object({
    campaignId: z.number(),
    tone: z.string().default("professional"),
    version: z.string().default("B"),
  });

  app.post("/api/scripts/generate", async (req, res) => {
    try {
      const { campaignId, tone, version } = generateScriptBodySchema.parse(req.body);
      const campaign = await storage.getCampaign(campaignId);
      if (!campaign) return res.status(404).json({ message: "Campaign not found" });

      let content: string;
      try {
        content = await generateScriptWithAI(campaign.goal, campaign.constraints, campaign.workflowType, tone);
      } catch {
        content = generateScript(campaign.workflowType, campaign.goal);
      }

      const script = await storage.createScript({
        campaignId,
        tone,
        version,
        content,
      });

      res.status(201).json(script);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate script" });
    }
  });

  app.get("/api/playbooks", async (_req, res) => {
    try {
      const playbooks = await storage.getPlaybooks();
      res.json(playbooks);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch playbooks" });
    }
  });

  app.post("/api/playbooks", async (req, res) => {
    try {
      const parsed = insertPlaybookSchema.parse(req.body);
      const playbook = await storage.createPlaybook(parsed);
      res.status(201).json(playbook);
    } catch (error: any) {
      res.status(400).json({ message: error.message || "Failed to create playbook" });
    }
  });

  return httpServer;
}

async function generateScriptWithAI(goal: string, constraints: string, workflowType: string, tone: string = "professional"): Promise<string> {
  const response = await openai.chat.completions.create({
    model: "gpt-5-nano",
    messages: [
      {
        role: "system",
        content: `You are a call script writer for OpsDock. Write a concise, ${tone} phone call script for the given goal. Include greeting, main ask, handling objections, and closing. Keep it under 200 words.`
      },
      {
        role: "user",
        content: `Goal: ${goal}\nConstraints: ${constraints}\nWorkflow type: ${workflowType}`
      }
    ],
    max_completion_tokens: 500,
  });
  return response.choices[0]?.message?.content || "Script generation failed.";
}
