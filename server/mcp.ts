import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";
import { storage } from "./storage";
import { generateCallPlanWithAI, generateTargetsWithAI, generateScript, simulateCallWithAI } from "./campaign-engine";
import type { Express } from "express";

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "opsdock",
    version: "1.0.0",
  }, {
    capabilities: {
      tools: {},
      resources: {},
    },
  });

  server.tool(
    "list_campaigns",
    "List all call campaigns with their current status",
    {},
    async () => {
      const campaigns = await storage.getAllCampaigns();
      return {
        content: [{
          type: "text",
          text: JSON.stringify(campaigns, null, 2),
        }],
      };
    }
  );

  server.tool(
    "get_campaign",
    "Get detailed information about a specific campaign including targets, call plan, timeline, and approvals",
    { campaignId: z.number().describe("The campaign ID to retrieve") },
    async ({ campaignId }) => {
      const campaign = await storage.getCampaignWithRelations(campaignId);
      if (!campaign) {
        return { content: [{ type: "text", text: "Campaign not found" }], isError: true };
      }
      return {
        content: [{
          type: "text",
          text: JSON.stringify(campaign, null, 2),
        }],
      };
    }
  );

  server.tool(
    "create_campaign",
    "Create a new call campaign. This will auto-generate a call plan, targets, and script based on the goal.",
    {
      goal: z.string().describe("The goal of the campaign (e.g., 'Book a venue for 50 people under $2000')"),
      constraints: z.string().default("").describe("Any constraints or preferences (e.g., 'Must be downtown, prefer weekday')"),
      workflowType: z.enum(["venue", "food", "internship", "appointment", "survey", "sales", "support", "reminder", "fundraising", "custom"]).default("custom").describe("Type of calling workflow"),
      maxCallsPerDay: z.number().default(10).describe("Maximum calls allowed per day"),
      callHoursStart: z.number().default(9).describe("Start hour for calls (0-23)"),
      callHoursEnd: z.number().default(17).describe("End hour for calls (0-23)"),
    },
    async ({ goal, constraints, workflowType, maxCallsPerDay, callHoursStart, callHoursEnd }) => {
      const campaign = await storage.createCampaign({ goal, constraints, status: "planning", workflowType, maxCallsPerDay, callHoursStart, callHoursEnd });

      let plan;
      try {
        plan = await generateCallPlanWithAI(workflowType, goal, constraints);
      } catch { plan = []; }
      for (const step of plan) {
        await storage.createCallPlanStep({ campaignId: campaign.id, ...step });
      }

      let targets;
      try {
        targets = await generateTargetsWithAI(workflowType, goal, constraints);
      } catch { targets = []; }
      for (const target of targets) {
        await storage.createTarget({ campaignId: campaign.id, ...target });
      }

      const scriptContent = generateScript(workflowType, goal);
      await storage.createScript({ campaignId: campaign.id, tone: "professional", version: "A", content: scriptContent });

      const full = await storage.getCampaignWithRelations(campaign.id);
      return {
        content: [{
          type: "text",
          text: `Campaign created successfully (ID: ${campaign.id}).\n\n${JSON.stringify(full, null, 2)}`,
        }],
      };
    }
  );

  server.tool(
    "start_campaign",
    "Activate a campaign so calls can be made",
    { campaignId: z.number().describe("The campaign ID to start") },
    async ({ campaignId }) => {
      const campaign = await storage.updateCampaignStatus(campaignId, "active");
      if (!campaign) {
        return { content: [{ type: "text", text: "Campaign not found" }], isError: true };
      }
      await storage.createTimelineEvent({
        campaignId,
        type: "campaign_started",
        outcome: "active",
        details: "Campaign activated via MCP. Ready to begin calls.",
        recommendation: "Use run_next_call to start reaching out to targets.",
      });
      return {
        content: [{ type: "text", text: `Campaign ${campaignId} is now active and ready for calls.` }],
      };
    }
  );

  server.tool(
    "run_next_call",
    "Execute the next call in the campaign (simulated mode). Returns call results including transcript and recommendations.",
    {
      campaignId: z.number().describe("The campaign ID to run the next call for"),
      force: z.boolean().default(true).describe("Force call even outside normal hours"),
    },
    async ({ campaignId, force }) => {
      const campaign = await storage.getCampaignWithRelations(campaignId);
      if (!campaign) {
        return { content: [{ type: "text", text: "Campaign not found" }], isError: true };
      }

      const nextTarget = campaign.targets.find(t => t.status === "pending");
      if (!nextTarget) {
        return { content: [{ type: "text", text: "No pending targets remaining" }], isError: true };
      }

      await storage.updateTargetStatus(nextTarget.id, "calling");

      const result = await simulateCallWithAI(campaign.workflowType, nextTarget.name, campaign.goal, campaign.constraints);
      await storage.updateTargetStatus(nextTarget.id, result.targetStatus);

      const event = await storage.createTimelineEvent({
        campaignId,
        targetId: nextTarget.id,
        type: result.eventType,
        outcome: result.outcome,
        details: result.details,
        transcript: result.transcript,
        recommendation: result.recommendation,
      });

      if (result.approval) {
        await storage.createApproval({
          campaignId,
          targetId: nextTarget.id,
          timelineEventId: event.id,
          actionType: result.approval.actionType,
          description: result.approval.description,
          status: "pending",
        });
      }

      return {
        content: [{
          type: "text",
          text: `Call to ${nextTarget.name}:\nOutcome: ${result.outcome}\nDetails: ${result.details}\n${result.transcript ? `Transcript:\n${result.transcript}` : ""}\nRecommendation: ${result.recommendation}${result.approval ? `\n\n⚠️ APPROVAL NEEDED: ${result.approval.description}` : ""}`,
        }],
      };
    }
  );

  server.tool(
    "approve_action",
    "Approve a pending action/decision from a call",
    { approvalId: z.number().describe("The approval ID to approve") },
    async ({ approvalId }) => {
      const approval = await storage.updateApprovalStatus(approvalId, "approved");
      if (!approval) {
        return { content: [{ type: "text", text: "Approval not found" }], isError: true };
      }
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
      return { content: [{ type: "text", text: `Approved: ${approval.description}` }] };
    }
  );

  server.tool(
    "reject_action",
    "Reject a pending action/decision from a call",
    { approvalId: z.number().describe("The approval ID to reject") },
    async ({ approvalId }) => {
      const approval = await storage.updateApprovalStatus(approvalId, "rejected");
      if (!approval) {
        return { content: [{ type: "text", text: "Approval not found" }], isError: true };
      }
      if (approval.campaignId) {
        await storage.createTimelineEvent({
          campaignId: approval.campaignId,
          targetId: approval.targetId,
          type: "approval_rejected",
          outcome: "rejected",
          details: `Action rejected: ${approval.description}`,
          recommendation: "Consider alternative approach.",
        });
      }
      return { content: [{ type: "text", text: `Rejected: ${approval.description}` }] };
    }
  );

  server.tool(
    "get_pending_approvals",
    "Get all pending approvals for a campaign that need human review",
    { campaignId: z.number().describe("The campaign ID") },
    async ({ campaignId }) => {
      const pendingApprovals = await storage.getPendingApprovals(campaignId);
      if (pendingApprovals.length === 0) {
        return { content: [{ type: "text", text: "No pending approvals" }] };
      }
      return {
        content: [{
          type: "text",
          text: `Pending approvals:\n${pendingApprovals.map(a => `- [ID ${a.id}] ${a.description} (${a.actionType})`).join("\n")}`,
        }],
      };
    }
  );

  server.tool(
    "add_target",
    "Add a specific target/contact to a campaign",
    {
      campaignId: z.number().describe("The campaign ID"),
      name: z.string().describe("Contact name"),
      phone: z.string().describe("Phone number in +1XXXXXXXXXX format"),
      details: z.string().default("").describe("Additional details about this target"),
    },
    async ({ campaignId, name, phone, details }) => {
      const campaign = await storage.getCampaign(campaignId);
      if (!campaign) {
        return { content: [{ type: "text", text: "Campaign not found" }], isError: true };
      }
      const targets = await storage.getTargets(campaignId);
      const target = await storage.createTarget({
        campaignId,
        name,
        phone,
        details,
        status: "pending",
        priority: targets.length + 1,
      });
      return { content: [{ type: "text", text: `Added target: ${name} (${phone}) to campaign ${campaignId}` }] };
    }
  );

  server.tool(
    "get_campaign_summary",
    "Get a high-level summary of a campaign's progress",
    { campaignId: z.number().describe("The campaign ID") },
    async ({ campaignId }) => {
      const campaign = await storage.getCampaignWithRelations(campaignId);
      if (!campaign) {
        return { content: [{ type: "text", text: "Campaign not found" }], isError: true };
      }

      const totalTargets = campaign.targets.length;
      const completed = campaign.targets.filter(t => ["success", "called", "failed", "voicemail"].includes(t.status)).length;
      const pending = campaign.targets.filter(t => t.status === "pending").length;
      const successCount = campaign.targets.filter(t => t.status === "success").length;
      const pendingApprovals = campaign.approvals.filter(a => a.status === "pending").length;

      const summary = `Campaign: ${campaign.goal}
Status: ${campaign.status}
Type: ${campaign.workflowType}
Progress: ${completed}/${totalTargets} targets contacted (${pending} pending)
Successes: ${successCount}
Pending approvals: ${pendingApprovals}
Timeline events: ${campaign.timeline.length}
Call plan: ${campaign.callPlan.length} steps`;

      return { content: [{ type: "text", text: summary }] };
    }
  );

  return server;
}

const transports = new Map<string, SSEServerTransport>();

export function registerMcpRoutes(app: Express) {
  const mcpServer = createMcpServer();

  app.get("/mcp/sse", async (req, res) => {
    console.log("[MCP] New SSE connection");
    const transport = new SSEServerTransport("/mcp/messages", res);
    transports.set(transport.sessionId, transport);

    res.on("close", () => {
      transports.delete(transport.sessionId);
      console.log("[MCP] SSE connection closed:", transport.sessionId);
    });

    await mcpServer.connect(transport);
  });

  app.post("/mcp/messages", async (req, res) => {
    const sessionId = req.query.sessionId as string;
    const transport = transports.get(sessionId);

    if (!transport) {
      res.status(400).json({ error: "No active session found. Connect via /mcp/sse first." });
      return;
    }

    await transport.handlePostMessage(req, res);
  });

  app.get("/mcp/info", (_req, res) => {
    res.json({
      name: "opsdock",
      version: "1.0.0",
      description: "OpsDock - Mission Control for Call Operations. Create and manage calling campaigns with AI-powered conversations.",
      transport: "sse",
      endpoints: {
        sse: "/mcp/sse",
        messages: "/mcp/messages",
      },
      tools: [
        "list_campaigns", "get_campaign", "create_campaign", "start_campaign",
        "run_next_call", "approve_action", "reject_action", "get_pending_approvals",
        "add_target", "get_campaign_summary",
      ],
    });
  });
}
