import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertCampaignSchema, insertPlaybookSchema } from "@shared/schema";
import { generateCallPlanWithAI, generateTargetsWithAI, generateMoreTargetsWithAI, simulateCallWithAI, generateScript, generateCallPlan, generateTargets } from "./campaign-engine";
import { z } from "zod";
import OpenAI from "openai";
import { isTwilioConfigured, makeCall, getTwilioFromPhoneNumber } from "./twilio-client";
import { isElevenLabsConfigured, generateSpeech, listVoices, getApiUsage } from "./elevenlabs-client";
import {
  createCallState, getCallState, endCallState, removeCallState,
  generateOpeningLine, generateNextResponse, analyzeCallTranscript,
  getTranscriptText,
} from "./call-state";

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

const audioCache = new Map<string, Buffer>();

const AUDIO_CACHE_TTL = 10 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const key of audioCache.keys()) {
    const ts = parseInt(key.split("-").pop() || "0");
    if (ts && now - ts > AUDIO_CACHE_TTL) {
      audioCache.delete(key);
    }
  }
}, 60 * 1000);

async function generateTtsAudioCached(text: string, audioId: string): Promise<boolean> {
  const elConfigured = await isElevenLabsConfigured();
  if (!elConfigured) {
    console.log(`[TTS] ElevenLabs not configured, will use Twilio Polly voice`);
    return false;
  }

  try {
    console.log(`[TTS] Generating ElevenLabs audio for: "${text.substring(0, 60)}..." (id: ${audioId})`);
    const startTime = Date.now();
    const audioBuffer = await generateSpeech(text);
    const elapsed = Date.now() - startTime;
    console.log(`[TTS] ElevenLabs audio generated in ${elapsed}ms, ${audioBuffer.length} bytes (id: ${audioId})`);
    audioCache.set(audioId, audioBuffer);
    return true;
  } catch (err: any) {
    console.error(`[TTS] ElevenLabs TTS failed: ${err?.message}`);
    return false;
  }
}

function hasValidAudio(audioId: string): boolean {
  const buf = audioCache.get(audioId);
  return !!buf && buf.length > 0;
}

function buildSayTwiml(text: string, audioId: string | null): string {
  if (audioId && hasValidAudio(audioId)) {
    const audioUrl = `${getBaseUrl()}/api/tts/audio/${audioId}`;
    console.log(`[TTS] Using ElevenLabs audio: ${audioUrl}`);
    return `<Play>${audioUrl}</Play>`;
  }
  console.log(`[TTS] Using Twilio Polly voice for: "${text.substring(0, 40)}..."`);
  return `<Say voice="Polly.Joanna">${escapeXml(text)}</Say>`;
}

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
      for (const step of plan) {
        await storage.createCallPlanStep({ campaignId: campaign.id, ...step });
      }

      let targets;
      try {
        targets = await generateTargetsWithAI(campaign.workflowType, campaign.goal, campaign.constraints);
      } catch (targetErr: any) {
        console.log("[CAMPAIGN] Target generation error:", targetErr?.message);
        targets = [];
      }
      for (const target of targets) {
        await storage.createTarget({ campaignId: campaign.id, ...target });
      }

      try {
        const scriptContent = await generateScriptWithAI(campaign.goal, campaign.constraints, campaign.workflowType);
        await storage.createScript({ campaignId: campaign.id, tone: "professional", version: "A", content: scriptContent });
      } catch {
        await storage.createScript({ campaignId: campaign.id, tone: "professional", version: "A", content: generateScript(campaign.workflowType, campaign.goal) });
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

      const nextTarget = campaign.targets.find(t => t.status === "pending")
        || campaign.targets.find(t => t.status === "voicemail" || t.status === "failed")
        || campaign.targets.find(t => t.status === "negotiating");
      if (!nextTarget) {
        return res.status(400).json({ message: "All targets have been contacted. Add more targets or reset existing ones to try again." });
      }

      await storage.updateTargetStatus(nextTarget.id, "calling");

      const twilioReady = await isTwilioConfigured();
      let callMode = "simulated";

      if (twilioReady && nextTarget.phone) {
        try {
          const baseUrl = getBaseUrl();
          const script = campaign.scripts?.[0]?.content || generateScript(campaign.workflowType, campaign.goal);
          const planSteps = campaign.callPlan?.map((s: any) => s.action) || [];

          const preCallState = createCallState({
            callSid: `pre_${Date.now()}`,
            campaignId: id,
            targetId: nextTarget.id,
            targetName: nextTarget.name,
            goal: campaign.goal,
            constraints: campaign.constraints || "",
            workflowType: campaign.workflowType,
            script,
            callPlanSteps: planSteps,
          });

          console.log(`[CALL] Pre-generating opening line + TTS for ${nextTarget.name}...`);
          const opening = await generateOpeningLine(preCallState);
          preCallState.turns.push({ role: "ai", text: opening, timestamp: Date.now() });

          const greetingAudioId = `greeting-${id}-${nextTarget.id}-${Date.now()}`;
          await generateTtsAudioCached(opening, greetingAudioId);

          const twimlUrl = `${baseUrl}/api/twilio/voice?campaignId=${id}&targetId=${nextTarget.id}&preCallSid=${encodeURIComponent(preCallState.callSid)}&greetingAudioId=${encodeURIComponent(greetingAudioId)}`;

          const result = await makeCall(
            nextTarget.phone,
            twimlUrl,
            `${baseUrl}/api/twilio/status`
          );
          callMode = "real";

          removeCallState(preCallState.callSid);
          preCallState.callSid = result.callSid;
          const realState = createCallState({
            callSid: result.callSid,
            campaignId: id,
            targetId: nextTarget.id,
            targetName: nextTarget.name,
            goal: campaign.goal,
            constraints: campaign.constraints || "",
            workflowType: campaign.workflowType,
            script,
            callPlanSteps: planSteps,
          });
          realState.turns = preCallState.turns;

          await storage.updateTargetStatus(nextTarget.id, "calling");

          const event = await storage.createTimelineEvent({
            campaignId: id,
            targetId: nextTarget.id,
            type: "call_started",
            outcome: "initiated",
            details: `Real interactive call initiated to ${nextTarget.name} (${nextTarget.phone}). Call SID: ${result.callSid}. AI will converse with the recipient.`,
            recommendation: "Call is in progress. Live transcript will update as the conversation progresses.",
          });

          const full = await storage.getCampaignWithRelations(id);
          res.json({ ...full, callMode, callSid: result.callSid, followUpMessage: `Interactive call placed to ${nextTarget.name}. AI is handling the conversation.` });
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
            { role: "system", content: "You are OpsDock, a call operations assistant. Summarize call results briefly and suggest next steps. Keep it under 2 sentences." },
            { role: "user", content: `Call to ${nextTarget.name}: ${result.outcome}. ${result.details}. What should we do next?` }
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
        await storage.createTarget({ campaignId: id, ...target });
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

      const script = await storage.createScript({ campaignId, tone, version, content });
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
        try { elevenLabsUsage = await getApiUsage(); } catch {}
      }

      let twilioPhone = null;
      if (twilioOk) {
        try { twilioPhone = await getTwilioFromPhoneNumber(); } catch {}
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
      res.set({ "Content-Type": "audio/mpeg", "Content-Length": audioBuffer.length.toString() });
      res.send(audioBuffer);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to generate speech" });
    }
  });

  app.get("/api/tts/audio/:audioId", (req, res) => {
    const { audioId } = req.params;
    const buffer = audioCache.get(audioId);
    if (!buffer || buffer.length === 0) {
      console.log(`[TTS] Audio not found in cache: ${audioId}`);
      return res.status(404).send("Audio not found");
    }
    console.log(`[TTS] Serving cached audio: ${audioId} (${buffer.length} bytes)`);
    res.set({
      "Content-Type": "audio/mpeg",
      "Content-Length": buffer.length.toString(),
      "Cache-Control": "public, max-age=300",
    });
    res.send(buffer);
  });

  // ==========================================
  // TWILIO INTERACTIVE CALL ENDPOINTS
  // ==========================================

  app.post("/api/twilio/voice", async (req, res) => {
    try {
      const campaignId = parseInt(req.query.campaignId as string || req.body.campaignId || "0");
      const targetId = parseInt(req.query.targetId as string || req.body.targetId || "0");
      const callSid = req.body.CallSid || `pending_${Date.now()}`;
      const greetingAudioId = req.query.greetingAudioId as string || "";
      const preCallSid = req.query.preCallSid as string || "";

      console.log(`[TWILIO-VOICE] Incoming call. CampaignId=${campaignId}, TargetId=${targetId}, CallSid=${callSid}, PreCallSid=${preCallSid}, GreetingAudioId=${greetingAudioId}`);

      if (isNaN(campaignId) || campaignId <= 0 || isNaN(targetId) || targetId <= 0) {
        res.set("Content-Type", "text/xml");
        res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">Sorry, invalid call parameters. Goodbye.</Say><Hangup/></Response>`);
        return;
      }

      let state = getCallState(callSid);
      if (!state && preCallSid) {
        state = getCallState(preCallSid);
        if (state) {
          removeCallState(preCallSid);
          state.callSid = callSid;
          createCallState({
            callSid,
            campaignId: state.campaignId,
            targetId: state.targetId,
            targetName: state.targetName,
            goal: state.goal,
            constraints: state.constraints,
            workflowType: state.workflowType,
            script: state.script,
            callPlanSteps: state.callPlanSteps,
          });
          const freshState = getCallState(callSid);
          if (freshState) {
            freshState.turns = state.turns;
            state = freshState;
          }
        }
      }

      if (!state) {
        const campaign = await storage.getCampaignWithRelations(campaignId);
        if (!campaign) {
          res.set("Content-Type", "text/xml");
          res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">Sorry, campaign not found. Goodbye.</Say><Hangup/></Response>`);
          return;
        }
        const target = campaign.targets.find(t => t.id === targetId);
        const script = campaign.scripts?.[0]?.content || generateScript(campaign.workflowType, campaign.goal);
        const planSteps = campaign.callPlan?.map((s: any) => s.action) || [];

        state = createCallState({
          callSid,
          campaignId,
          targetId,
          targetName: target?.name || "Contact",
          goal: campaign.goal,
          constraints: campaign.constraints || "",
          workflowType: campaign.workflowType,
          script,
          callPlanSteps: planSteps,
        });
      }

      let opening = state.turns.find(t => t.role === "ai")?.text || "";
      if (!opening) {
        opening = await generateOpeningLine(state);
        state.turns.push({ role: "ai", text: opening, timestamp: Date.now() });
      }

      if (!greetingAudioId || !hasValidAudio(greetingAudioId)) {
        const newAudioId = `greeting-${campaignId}-${targetId}-${Date.now()}`;
        await generateTtsAudioCached(opening, newAudioId);
        if (hasValidAudio(newAudioId)) {
          const baseUrl = getBaseUrl();
          const gatherAction = `${baseUrl}/api/twilio/gather?callSid=${encodeURIComponent(callSid)}`;
          const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" speechTimeout="3" timeout="10" action="${gatherAction}" method="POST">
    ${buildSayTwiml(opening, newAudioId)}
  </Gather>
  <Redirect method="POST">${gatherAction}</Redirect>
</Response>`;
          await updateLiveTranscript(state);
          res.set("Content-Type", "text/xml");
          res.send(twiml);
          return;
        }
      }

      const baseUrl = getBaseUrl();
      const gatherAction = `${baseUrl}/api/twilio/gather?callSid=${encodeURIComponent(callSid)}`;

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" speechTimeout="3" timeout="10" action="${gatherAction}" method="POST">
    ${buildSayTwiml(opening, greetingAudioId || null)}
  </Gather>
  <Redirect method="POST">${gatherAction}</Redirect>
</Response>`;

      await updateLiveTranscript(state);

      res.set("Content-Type", "text/xml");
      res.send(twiml);
    } catch (error: any) {
      console.error("[TWILIO-VOICE] Error:", error?.message);
      res.set("Content-Type", "text/xml");
      res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">Sorry, there was a technical issue. Goodbye.</Say><Hangup/></Response>`);
    }
  });

  app.post("/api/twilio/gather", async (req, res) => {
    try {
      const callSid = (req.query.callSid as string) || req.body.CallSid || "";
      const speechResult = req.body.SpeechResult || "";

      console.log(`[TWILIO-GATHER] CallSid=${callSid}, Speech="${speechResult}"`);

      let state = getCallState(callSid);
      if (!state && req.body.CallSid) {
        state = getCallState(req.body.CallSid);
      }

      if (!state) {
        console.error("[TWILIO-GATHER] No call state found for", callSid);
        res.set("Content-Type", "text/xml");
        res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">Thank you for your time. Goodbye!</Say><Hangup/></Response>`);
        return;
      }

      if (!speechResult || speechResult.trim() === "") {
        const baseUrl = getBaseUrl();
        const gatherAction = `${baseUrl}/api/twilio/gather?callSid=${encodeURIComponent(callSid)}`;
        const silenceCount = state.turns.filter(t => t.role === "ai").length;
        if (silenceCount > 3) {
          res.set("Content-Type", "text/xml");
          res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">It seems like you might be busy. I'll let you go. Have a great day!</Say><Hangup/></Response>`);
          return;
        }
        res.set("Content-Type", "text/xml");
        res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" speechTimeout="3" timeout="8" action="${gatherAction}" method="POST">
    <Say voice="Polly.Joanna">Are you still there?</Say>
  </Gather>
  <Say voice="Polly.Joanna">I'll try again another time. Have a great day!</Say>
  <Hangup/>
</Response>`);
        return;
      }

      console.log(`[TWILIO-GATHER] Generating AI response...`);
      const aiStart = Date.now();
      const { response, isDone, actionNeeded } = await generateNextResponse(state, speechResult);
      console.log(`[TWILIO-GATHER] AI response in ${Date.now() - aiStart}ms: "${response.substring(0, 60)}..."`);

      const responseAudioId = `resp-${callSid}-${Date.now()}`;
      await generateTtsAudioCached(response, responseAudioId);

      console.log(`[CALL-AI] Spoken response: "${response.substring(0, 80)}"`);

      await updateLiveTranscript(state);

      if (isDone) {
        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${buildSayTwiml(response, responseAudioId)}
  <Pause length="1"/>
  <Hangup/>
</Response>`;
        res.set("Content-Type", "text/xml");
        res.send(twiml);

        if (actionNeeded) {
          await storage.createApproval({
            campaignId: state.campaignId,
            targetId: state.targetId,
            actionType: "call_action",
            description: actionNeeded,
            status: "pending",
          });
        }
        return;
      }

      const baseUrl = getBaseUrl();
      const gatherAction = `${baseUrl}/api/twilio/gather?callSid=${encodeURIComponent(callSid)}`;

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" speechTimeout="3" timeout="10" action="${gatherAction}" method="POST">
    ${buildSayTwiml(response, responseAudioId)}
  </Gather>
  <Redirect method="POST">${gatherAction}</Redirect>
</Response>`;

      res.set("Content-Type", "text/xml");
      res.send(twiml);
    } catch (error: any) {
      console.error("[TWILIO-GATHER] Error:", error?.message);
      res.set("Content-Type", "text/xml");
      res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">I apologize, there was an issue. Thank you for your time. Goodbye!</Say><Hangup/></Response>`);
    }
  });

  // Legacy TwiML endpoint (kept for backwards compatibility)
  app.post("/api/twilio/twiml", async (req, res) => {
    try {
      const { script } = req.body;
      const audioUrl = await generateTtsAudio(script || "Hello, this is an automated call from OpsDock.", 0);

      const twiml = audioUrl
        ? `<?xml version="1.0" encoding="UTF-8"?><Response><Play>${audioUrl}</Play><Pause length="30"/></Response>`
        : `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">${escapeXml(script || "Hello, this is an automated call from OpsDock.")}</Say><Pause length="30"/></Response>`;

      res.set("Content-Type", "text/xml");
      res.send(twiml);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate TwiML" });
    }
  });

  app.post("/api/twilio/status", async (req, res) => {
    const { CallSid, CallStatus, CallDuration } = req.body;
    console.log(`[TWILIO-STATUS] ${CallSid} -> ${CallStatus} (${CallDuration}s)`);

    if (CallSid && (CallStatus === "completed" || CallStatus === "busy" || CallStatus === "no-answer" || CallStatus === "failed" || CallStatus === "canceled")) {
      try {
        const callState = getCallState(CallSid);
        const startEvent = await storage.findTimelineEventByCallSid(CallSid);

        if (callState && callState.turns.length > 0) {
          const transcript = getTranscriptText(callState);
          const analysis = await analyzeCallTranscript(callState);

          const campaignId = callState.campaignId;
          const targetId = callState.targetId;

          const statusMap: Record<string, string> = {
            completed: "success",
            busy: "failed",
            "no-answer": "voicemail",
            failed: "failed",
            canceled: "failed",
          };

          const targetStatus = analysis.outcome === "success" ? "success"
            : analysis.outcome === "declined" ? "failed"
            : analysis.outcome === "needs_followup" ? "negotiating"
            : statusMap[CallStatus] || "called";

          await storage.createTimelineEvent({
            campaignId,
            targetId,
            type: "call_ended",
            outcome: analysis.outcome,
            details: analysis.summary + (analysis.nextSteps.length > 0 ? `\n\nNext steps:\n${analysis.nextSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` : ""),
            transcript,
            recommendation: analysis.nextSteps[0] || "Review the transcript and decide on next steps.",
          });

          await storage.updateTargetStatus(targetId, targetStatus);

          if (analysis.approvalNeeded) {
            await storage.createApproval({
              campaignId,
              targetId,
              actionType: analysis.approvalNeeded.actionType,
              description: analysis.approvalNeeded.description,
              status: "pending",
            });
          }

          console.log(`[TWILIO-STATUS] Call ${CallSid} analyzed: ${analysis.outcome}, ${callState.turns.length} turns`);
          removeCallState(CallSid);
        } else if (callState) {
          const campaignId = callState.campaignId;
          const targetId = callState.targetId;
          const duration = CallDuration ? `${CallDuration}s` : "0s";
          const statusDescriptions: Record<string, { outcome: string; details: string; targetStatus: string }> = {
            busy: { outcome: "Line busy", details: `Could not connect to ${callState.targetName} - line was busy.`, targetStatus: "failed" },
            "no-answer": { outcome: "No answer", details: `${callState.targetName} did not answer the call.`, targetStatus: "voicemail" },
            failed: { outcome: "Call failed", details: `Call to ${callState.targetName} failed to connect.`, targetStatus: "failed" },
            canceled: { outcome: "Call canceled", details: `Call to ${callState.targetName} was canceled.`, targetStatus: "failed" },
            completed: { outcome: `Call completed (${duration})`, details: `Call with ${callState.targetName} completed after ${duration} but no conversation was captured.`, targetStatus: "called" },
          };
          const desc = statusDescriptions[CallStatus] || { outcome: `Call ${CallStatus}`, details: `Call ended: ${CallStatus}`, targetStatus: "called" };

          await storage.createTimelineEvent({
            campaignId,
            targetId,
            type: "call_ended",
            outcome: desc.outcome,
            details: desc.details,
            transcript: null,
            recommendation: CallStatus === "busy" || CallStatus === "no-answer" ? "Try calling again later." : "Review and decide on next steps.",
          });

          await storage.updateTargetStatus(targetId, desc.targetStatus);
          removeCallState(CallSid);
          console.log(`[TWILIO-STATUS] Call ${CallSid} ended (no conversation): ${desc.outcome}`);
        } else if (startEvent && startEvent.campaignId) {
          const duration = CallDuration ? `${CallDuration}s` : "unknown duration";
          let outcome: string, details: string, recommendation: string, targetStatus: string;

          switch (CallStatus) {
            case "completed":
              outcome = `Call completed (${duration})`;
              details = `Call finished after ${duration}. The recipient answered.`;
              recommendation = "Review and decide on next steps.";
              targetStatus = "called";
              break;
            case "busy":
              outcome = "Line busy";
              details = "The recipient's line was busy.";
              recommendation = "Try calling again later.";
              targetStatus = "failed";
              break;
            case "no-answer":
              outcome = "No answer";
              details = "The call rang but was not answered.";
              recommendation = "Try again at a different time.";
              targetStatus = "voicemail";
              break;
            case "failed":
              outcome = "Call failed";
              details = "The call could not be completed.";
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
            outcome, details, recommendation,
          });

          if (startEvent.targetId) {
            await storage.updateTargetStatus(startEvent.targetId, targetStatus);
          }
        }
      } catch (err: any) {
        console.error(`[TWILIO-STATUS] Error processing ${CallSid}:`, err?.message);
      }
    }

    res.sendStatus(200);
  });

  // ==========================================
  // LIVE TRANSCRIPT ENDPOINT
  // ==========================================

  app.get("/api/calls/:callSid/transcript", (req, res) => {
    const state = getCallState(req.params.callSid);
    if (!state) {
      return res.status(404).json({ message: "Call not found or already ended" });
    }
    res.json({
      callSid: state.callSid,
      turns: state.turns,
      isComplete: state.isComplete,
      currentStep: state.currentStep,
      transcript: getTranscriptText(state),
    });
  });

  return httpServer;
}

async function updateLiveTranscript(state: any) {
  try {
    const transcript = getTranscriptText(state);
    const startEvent = await storage.findTimelineEventByCallSid(state.callSid);
    if (startEvent) {
      await storage.updateTimelineEvent(startEvent.id, {
        transcript,
        details: `Real interactive call in progress with ${state.targetName}. Call SID: ${state.callSid}. ${state.turns.length} exchanges so far.`,
      });
    }
  } catch (err: any) {
    console.error("[LIVE-TRANSCRIPT] Failed to update:", err?.message);
  }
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
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        { role: "system", content: `You are a call script writer. Write a concise, ${tone} phone call script for the given goal. Include: natural greeting, main purpose, how to handle common responses, and a polite closing. Keep it under 200 words. Write it as natural dialogue guidance, not robotic instructions.` },
        { role: "user", content: `Goal: ${goal}\nConstraints: ${constraints || "None"}\nWorkflow type: ${workflowType}` }
      ],
      max_completion_tokens: 500,
    });
    const content = response.choices[0]?.message?.content;
    if (content && content.length > 10) return content;
    return generateFallbackScript(goal, workflowType);
  } catch (err: any) {
    console.error("[SCRIPT-AI] Failed to generate script:", err?.message);
    return generateFallbackScript(goal, workflowType);
  }
}

function generateFallbackScript(goal: string, workflowType: string): string {
  return `Call Goal: ${goal}\n\nApproach:\n1. Greet them warmly and introduce yourself\n2. Explain why you're calling in simple terms\n3. Listen to their response and adapt\n4. If they're interested, work out the details\n5. If they're busy, offer to call back\n6. Thank them and say goodbye\n\nKeep it natural and friendly.`;
}
