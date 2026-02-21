import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export interface ConversationTurn {
  role: "ai" | "human";
  text: string;
  timestamp: number;
}

export interface CallState {
  callSid: string;
  campaignId: number;
  targetId: number;
  targetName: string;
  goal: string;
  constraints: string;
  workflowType: string;
  script: string;
  callPlanSteps: string[];
  turns: ConversationTurn[];
  currentStep: number;
  maxTurns: number;
  isComplete: boolean;
  createdAt: number;
}

const activeCallStates = new Map<string, CallState>();

const CALL_STATE_TTL = 30 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [sid, state] of activeCallStates) {
    if (now - state.createdAt > CALL_STATE_TTL) {
      activeCallStates.delete(sid);
    }
  }
}, 5 * 60 * 1000);

export function createCallState(params: {
  callSid: string;
  campaignId: number;
  targetId: number;
  targetName: string;
  goal: string;
  constraints: string;
  workflowType: string;
  script: string;
  callPlanSteps: string[];
}): CallState {
  const state: CallState = {
    ...params,
    turns: [],
    currentStep: 0,
    maxTurns: 10,
    isComplete: false,
    createdAt: Date.now(),
  };
  activeCallStates.set(params.callSid, state);
  cleanupOldStates();
  return state;
}

export function getCallState(callSid: string): CallState | undefined {
  return activeCallStates.get(callSid);
}

export function endCallState(callSid: string): CallState | undefined {
  const state = activeCallStates.get(callSid);
  if (state) {
    state.isComplete = true;
  }
  return state;
}

export function removeCallState(callSid: string): void {
  activeCallStates.delete(callSid);
}

function cleanupOldStates() {
  const now = Date.now();
  for (const [sid, state] of activeCallStates) {
    if (now - state.createdAt > CALL_STATE_TTL) {
      activeCallStates.delete(sid);
    }
  }
}

export function getTranscriptText(state: CallState): string {
  return state.turns.map(t => `${t.role === "ai" ? "Agent" : state.targetName}: ${t.text}`).join("\n");
}

function buildSystemPrompt(state: CallState): string {
  const goalLower = state.goal.toLowerCase();

  let persona = "";
  let approach = "";

  if (goalLower.includes("book") || goalLower.includes("venue") || goalLower.includes("reservation")) {
    persona = "You are a friendly, professional assistant helping to book a venue or make a reservation.";
    approach = "Ask about availability for the date/event, inquire about pricing and capacity, and work toward confirming a booking. Be polite but direct.";
  } else if (goalLower.includes("order") || goalLower.includes("food") || goalLower.includes("catering")) {
    persona = "You are placing a food or catering order on behalf of someone.";
    approach = "Know what you want to order, ask about the menu if needed, confirm pricing, and arrange delivery/pickup details.";
  } else if (goalLower.includes("internship") || goalLower.includes("job") || goalLower.includes("hiring")) {
    persona = "You are reaching out about internship or job opportunities on behalf of a candidate.";
    approach = "Introduce the candidate briefly, ask about available positions, and try to schedule an interview or get application details.";
  } else if (goalLower.includes("tell") || goalLower.includes("message") || goalLower.includes("let them know") || goalLower.includes("love")) {
    persona = "You are calling to deliver a personal message from a friend.";
    approach = "Be warm and genuine. Deliver the message naturally as if you're a mutual friend passing along something heartfelt. Don't be robotic about it.";
  } else if (goalLower.includes("schedule") || goalLower.includes("appointment") || goalLower.includes("meeting")) {
    persona = "You are scheduling an appointment or meeting on behalf of someone.";
    approach = "Ask about available times, confirm the purpose, and lock in a date and time that works.";
  } else {
    persona = "You are a helpful assistant making a phone call to accomplish a specific task.";
    approach = "Be natural and conversational. Clearly state your purpose early and work toward the goal efficiently.";
  }

  const hasUsefulScript = state.script && !state.script.includes("Script generation failed") && state.script.length > 20;

  return `${persona}

YOUR GOAL: ${state.goal}
${state.constraints ? `CONSTRAINTS: ${state.constraints}` : ""}
You are calling: ${state.targetName}

${approach}

${hasUsefulScript ? `SCRIPT GUIDANCE (adapt naturally, don't read verbatim):\n${state.script}\n` : ""}
${state.callPlanSteps.length > 0 ? `CONVERSATION MILESTONES:\n${state.callPlanSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\nYou're currently around milestone ${state.currentStep + 1}.` : ""}

CRITICAL RULES:
- You are on a LIVE phone call. Speak naturally like a real person would.
- Do NOT say you are an AI, a bot, or mention "OpsDock". You're just an assistant calling on someone's behalf.
- Keep responses SHORT — 1-3 sentences max. This is a phone call, not an essay.
- Listen and respond to what they actually say. Don't repeat yourself.
- If they say they're busy, offer to call back later.
- If they seem confused about who you are, briefly explain you're calling on behalf of a friend/client.
- Be warm, natural, and human-sounding.`;
}

export async function generateOpeningLine(state: CallState): Promise<string> {
  try {
    const systemPrompt = buildSystemPrompt(state);

    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: `Generate your opening line for this phone call. Remember: short, warm, natural. The person just picked up the phone and said "hello". What do you say? Just the spoken words, nothing else.`
        }
      ],
      max_completion_tokens: 150,
    });

    const result = response.choices[0]?.message?.content?.trim();
    if (result && result.length > 5) {
      console.log(`[CALL-AI] Opening line generated: "${result.substring(0, 80)}..."`);
      return result;
    }
    console.warn("[CALL-AI] Opening line was empty, using fallback");
    return getFallbackOpening(state);
  } catch (err: any) {
    console.error("[CALL-AI] Failed to generate opening:", err?.message);
    return getFallbackOpening(state);
  }
}

function getFallbackOpening(state: CallState): string {
  const goal = state.goal.toLowerCase();
  if (goal.includes("tell") || goal.includes("message") || goal.includes("love")) {
    return `Hey ${state.targetName}! I'm calling on behalf of a friend who wanted me to reach out to you. Do you have a quick second?`;
  }
  if (goal.includes("book") || goal.includes("venue") || goal.includes("reservation")) {
    return `Hi there! I'm calling to ask about availability for an event. Do you have a moment?`;
  }
  if (goal.includes("order") || goal.includes("food")) {
    return `Hi! I'd like to place an order, please. Is this a good time?`;
  }
  return `Hi ${state.targetName}! I'm calling on behalf of someone — do you have a quick moment to chat?`;
}

export async function generateNextResponse(state: CallState, humanSpeech: string): Promise<{ response: string; isDone: boolean; actionNeeded: string | null }> {
  state.turns.push({ role: "human", text: humanSpeech, timestamp: Date.now() });

  const conversationHistory = state.turns.map(t => ({
    role: (t.role === "ai" ? "assistant" : "user") as "assistant" | "user",
    content: t.text,
  }));

  try {
    const systemPrompt = buildSystemPrompt(state);

    const spokenResponse = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `${systemPrompt}

IMPORTANT: Reply with ONLY the words you would speak on the phone. No JSON, no formatting, no stage directions, no quotation marks. Just your next spoken line.
Keep it to 1-3 sentences. Be conversational and natural.
If the goal has been achieved or the person has clearly said no, end with a natural goodbye.`,
        },
        ...conversationHistory,
      ],
      max_completion_tokens: 200,
    });

    let aiText = (spokenResponse.choices[0]?.message?.content || "").trim();

    aiText = aiText.replace(/^["']|["']$/g, "").trim();
    if (aiText.startsWith("{")) {
      try {
        const parsed = JSON.parse(aiText);
        aiText = parsed.response || parsed.text || parsed.message || aiText;
      } catch {}
    }

    if (!aiText || aiText.length < 3) {
      aiText = "Sorry, could you say that again?";
    }

    console.log(`[CALL-AI] Spoken response: "${aiText.substring(0, 100)}"`);

    state.turns.push({ role: "ai", text: aiText, timestamp: Date.now() });

    if (state.turns.length >= state.maxTurns * 2) {
      return { response: aiText + " Well, it was great talking to you. Have a wonderful day!", isDone: true, actionNeeded: null };
    }

    const goodbyePatterns = /\b(goodbye|bye|take care|have a (great|good|wonderful|nice) day|talk (to you )?later|thanks for your time)\b/i;
    const isDone = goodbyePatterns.test(aiText);

    let actionNeeded: string | null = null;
    const actionPatterns = /\b(book|reserve|confirm|order|schedule|commit)\b/i;
    if (actionPatterns.test(aiText) && actionPatterns.test(humanSpeech)) {
      try {
        const actionCheck = await openai.chat.completions.create({
          model: "gpt-5-nano",
          messages: [
            { role: "system", content: `Based on this conversation, has something been agreed upon that needs human approval (a booking, order, commitment, etc.)? If yes, respond with a brief description of what needs approval. If no, respond with just "no".` },
            { role: "user", content: getTranscriptText(state) },
          ],
          max_completion_tokens: 100,
        });
        const actionResult = (actionCheck.choices[0]?.message?.content || "").trim();
        if (actionResult.toLowerCase() !== "no" && actionResult.length > 3) {
          actionNeeded = actionResult;
        }
      } catch {}
    }

    return { response: aiText, isDone, actionNeeded };
  } catch (err: any) {
    console.error("[CALL-AI] Error generating response:", err?.message);
    const fallback = "I'm sorry, I missed that. Could you say that again?";
    state.turns.push({ role: "ai", text: fallback, timestamp: Date.now() });
    return { response: fallback, isDone: false, actionNeeded: null };
  }
}

export async function analyzeCallTranscript(state: CallState): Promise<{
  summary: string;
  outcome: string;
  nextSteps: string[];
  approvalNeeded: { actionType: string; description: string } | null;
}> {
  const transcript = getTranscriptText(state);
  
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `Analyze this phone call transcript. The caller's goal was: "${state.goal}". The target was: ${state.targetName}.

Return ONLY a JSON object (no markdown, no code fences):
{
  "summary": "2-3 sentence summary of what happened on the call",
  "outcome": "one of: success, partial_success, needs_followup, declined, no_info",
  "nextSteps": ["concrete next step 1", "concrete next step 2"],
  "approvalNeeded": null
}

If something was agreed upon that needs human approval (a booking, an order, a commitment), set approvalNeeded to:
{"actionType": "book" or "order" or "confirm", "description": "what exactly needs approval"}`
        },
        {
          role: "user",
          content: `Transcript:\n${transcript}`
        }
      ],
      max_completion_tokens: 300,
    });

    const content = response.choices[0]?.message?.content || "";
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned);

    return {
      summary: parsed.summary || "Call completed.",
      outcome: parsed.outcome || "needs_followup",
      nextSteps: parsed.nextSteps || [],
      approvalNeeded: parsed.approvalNeeded || null,
    };
  } catch (err: any) {
    console.error("[CALL-AI] Failed to analyze transcript:", err?.message);
    return {
      summary: `Call with ${state.targetName} completed with ${state.turns.length} exchanges.`,
      outcome: "needs_followup",
      nextSteps: ["Review the transcript and decide on next steps"],
      approvalNeeded: null,
    };
  }
}
