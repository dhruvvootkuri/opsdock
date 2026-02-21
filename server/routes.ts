import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCampaignSchema, insertPlaybookSchema } from "@shared/schema";
import { generateCallPlanWithAI, generateTargetsWithAI, generateMoreTargetsWithAI, simulateCallWithAI, generateScript, generateCallPlan, generateTargets } from "./campaign-engine";
import { z } from "zod";
import OpenAI from "openai";
import { isTwilioConfigured, makeCall, getTwilioFromPhoneNumber } from "./twilio-client";
import { isElevenLabsConfigured, generateSpeech, listVoices, getApiUsage } from "./elevenlabs-client";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import path from "path";

function getBaseUrl(): string {
  if (process.env.REPLIT_DEV_DOMAIN) {
    return `https://${process.env.REPLIT_DEV_DOMAIN}`;
  }
  if (process.env.REPLIT_DOMAINS) {
    return `https://${process.env.REPLIT_DOMAINS.split(",")[0]}`;
  }
  return `http://localhost:${process.env.PORT || 5000}`;
}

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

      let plan;
      try {
        plan = await generateCallPlanWithAI(campaign.workflowType, campaign.goal, campaign.constraints);
      } catch (planErr: any) {
        console.log("[CAMPAIGN] Call plan generation error:", planErr?.message);
        plan = [];
      }
      console.log("[CAMPAIGN] Generated call plan with", plan.length, "steps");
      for (const step of plan) {
        await storage.createCallPlanStep({
          campaignId: campaign.id,
          ...step,
        });
      }

      let targets;
      try {
        targets = await generateTargetsWithAI(campaign.workflowType, campaign.goal, campaign.constraints);
      } catch (targetErr: any) {
        console.log("[CAMPAIGN] Target generation error:", targetErr?.message);
        targets = [];
      }
      console.log("[CAMPAIGN] Generated", targets.length, "targets");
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
      const outsideHours = hour < campaign.callHoursStart || hour >= campaign.callHoursEnd;
      const forceCall = req.body?.force === true;
      if (outsideHours && !forceCall) {
        return res.status(400).json({ 
          message: "Outside of call hours",
          callHoursStart: campaign.callHoursStart,
          callHoursEnd: campaign.callHoursEnd,
          currentHour: hour,
          canForce: true,
        });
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

      const twilioReady = await isTwilioConfigured();
      let callMode = "simulated";
      let callSid: string | null = null;

      if (twilioReady && nextTarget.phone) {
        try {
          const script = campaign.scripts?.[0]?.content || generateScript(campaign.workflowType, campaign.goal);
          const baseUrl = getBaseUrl();
          const twimlUrl = `${baseUrl}/api/twilio/twiml`;

          await fetch(twimlUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ script, campaignId: id }),
          });

          const result = await makeCall(
            nextTarget.phone,
            twimlUrl,
            `${baseUrl}/api/twilio/status`
          );
          callSid = result.callSid;
          callMode = "real";

          await storage.updateTargetStatus(nextTarget.id, "called");

          const event = await storage.createTimelineEvent({
            campaignId: id,
            targetId: nextTarget.id,
            type: "call_started",
            outcome: "initiated",
            details: `Real call initiated to ${nextTarget.name} (${nextTarget.phone}). Call SID: ${callSid}`,
            recommendation: "Call is in progress. Results will update when the call completes.",
          });

          const full = await storage.getCampaignWithRelations(id);
          res.json({ ...full, callMode, callSid, followUpMessage: `Real call placed to ${nextTarget.name}. Twilio is handling the call now.` });
          return;
        } catch (err: any) {
          console.error("Real call failed, falling back to simulation:", err.message);
          callMode = "simulated";
        }
      }

      const result = await simulateCallWithAI(campaign.workflowType, nextTarget.name, campaign.goal, campaign.constraints);

      await storage.updateTargetStatus(nextTarget.id, result.targetStatus);

      const event = await storage.createTimelineEvent({
        campaignId: id,
        targetId: nextTarget.id,
        type: result.eventType,
        outcome: result.outcome,
        details: `[Simulated] ${result.details}`,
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
      res.json({ ...full, callMode, followUpMessage });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to run call" });
    }
  });

  app.post("/api/campaigns/:id/search-targets", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const campaign = await storage.getCampaign(id);
      if (!campaign) return res.status(404).json({ message: "Campaign not found" });

      const existing = await storage.getCampaignWithRelations(id);
      const existingNames = existing?.targets.map(t => t.name) || [];
      const newTargets = await generateMoreTargetsWithAI(campaign.workflowType, campaign.goal, campaign.constraints, existingNames);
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

  app.get("/api/integrations/status", async (_req, res) => {
    try {
      const [twilioOk, elevenLabsOk] = await Promise.all([
        isTwilioConfigured(),
        isElevenLabsConfigured(),
      ]);

      let elevenLabsUsage = null;
      if (elevenLabsOk) {
        try {
          elevenLabsUsage = await getApiUsage();
        } catch {}
      }

      let twilioPhone = null;
      if (twilioOk) {
        try {
          twilioPhone = await getTwilioFromPhoneNumber();
        } catch {}
      }

      res.json({
        twilio: { connected: twilioOk, phoneNumber: twilioPhone },
        elevenlabs: { connected: elevenLabsOk, usage: elevenLabsUsage },
        openai: { connected: true },
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to check integrations" });
    }
  });

  app.get("/api/elevenlabs/voices", async (_req, res) => {
    try {
      const voices = await listVoices();
      res.json(voices);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to list voices" });
    }
  });

  app.post("/api/tts/generate", async (req, res) => {
    try {
      const { text, voiceId } = req.body;
      if (!text) return res.status(400).json({ message: "Text is required" });

      const audioBuffer = await generateSpeech(text, voiceId);

      res.set({
        "Content-Type": "audio/mpeg",
        "Content-Length": audioBuffer.length.toString(),
      });
      res.send(audioBuffer);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to generate speech" });
    }
  });

  const audioDir = path.join(process.cwd(), "tmp", "audio");
  if (!existsSync(audioDir)) {
    mkdirSync(audioDir, { recursive: true });
  }

  app.post("/api/twilio/twiml", async (req, res) => {
    try {
      const { script, campaignId } = req.body;

      let audioUrl: string | null = null;
      const elConfigured = await isElevenLabsConfigured();

      if (elConfigured && script) {
        try {
          const audioBuffer = await generateSpeech(script);
          const filename = `call_${campaignId}_${Date.now()}.mp3`;
          const filepath = path.join(audioDir, filename);
          writeFileSync(filepath, audioBuffer);
          audioUrl = `${getBaseUrl()}/tmp/audio/${filename}`;
        } catch (err) {
          console.error("ElevenLabs TTS failed, falling back to Twilio TTS:", err);
        }
      }

      const twiml = audioUrl
        ? `<?xml version="1.0" encoding="UTF-8"?><Response><Play>${audioUrl}</Play><Pause length="30"/></Response>`
        : `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">${escapeXml(script || "Hello, this is an automated call from OpsDock.")}</Say><Pause length="30"/></Response>`;

      res.set("Content-Type", "text/xml");
      res.send(twiml);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate TwiML" });
    }
  });

  app.use("/tmp/audio", (await import("express")).static(audioDir));

  app.post("/api/twilio/status", async (req, res) => {
    const { CallSid, CallStatus, CallDuration } = req.body;
    console.log(`Twilio status update: ${CallSid} -> ${CallStatus} (${CallDuration}s)`);

    if (CallSid && (CallStatus === "completed" || CallStatus === "busy" || CallStatus === "no-answer" || CallStatus === "failed" || CallStatus === "canceled")) {
      try {
        const startEvent = await storage.findTimelineEventByCallSid(CallSid);
        if (startEvent && startEvent.campaignId) {
          const duration = CallDuration ? `${CallDuration}s` : "unknown duration";
          let outcome: string;
          let details: string;
          let recommendation: string;
          let targetStatus: string;

          switch (CallStatus) {
            case "completed":
              outcome = `Call completed (${duration})`;
              details = `Call finished successfully after ${duration}. The recipient answered and heard the message.`;
              recommendation = "Call was delivered. Review and decide on next steps.";
              targetStatus = "called";
              break;
            case "busy":
              outcome = "Line busy";
              details = "The recipient's line was busy. Call could not connect.";
              recommendation = "Try calling again later.";
              targetStatus = "failed";
              break;
            case "no-answer":
              outcome = "No answer";
              details = "The call rang but was not answered.";
              recommendation = "Consider trying again at a different time or moving to the next target.";
              targetStatus = "voicemail";
              break;
            case "failed":
              outcome = "Call failed";
              details = "The call could not be completed due to a technical issue.";
              recommendation = "Check the phone number and try again.";
              targetStatus = "failed";
              break;
            default:
              outcome = `Call ${CallStatus}`;
              details = `Call ended with status: ${CallStatus}`;
              recommendation = "Review and decide on next steps.";
              targetStatus = "called";
          }

          await storage.createTimelineEvent({
            campaignId: startEvent.campaignId,
            targetId: startEvent.targetId,
            type: "call_ended",
            outcome,
            details,
            recommendation,
          });

          if (startEvent.targetId) {
            await storage.updateTargetStatus(startEvent.targetId, targetStatus);
          }

          if (CallStatus === "completed" && startEvent.targetId) {
            await storage.createApproval({
              campaignId: startEvent.campaignId,
              targetId: startEvent.targetId,
              timelineEventId: startEvent.id,
              actionType: "review_call",
              description: `Review completed call (${duration}). Decide on follow-up actions.`,
              status: "pending",
            });
          }

          console.log(`[TWILIO] Updated timeline for call ${CallSid}: ${outcome}`);
        }
      } catch (err: any) {
        console.error(`[TWILIO] Failed to update timeline for ${CallSid}:`, err?.message);
      }
    }

    res.sendStatus(200);
  });

  return httpServer;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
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
