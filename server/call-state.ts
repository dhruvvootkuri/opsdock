import { GoogleGenAI } from "@google/genai";

const gemini = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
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
  systemPrompt: string;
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

function buildSystemPrompt(params: {
  targetName: string;
  goal: string;
  constraints: string;
  workflowType: string;
  script: string;
  callPlanSteps: string[];
}): string {
  const goalLower = params.goal.toLowerCase();
  let roleDescription = "";

  if (goalLower.includes("order") || goalLower.includes("food") || goalLower.includes("panda") || goalLower.includes("restaurant")) {
    roleDescription = `You are calling ${params.targetName} to place a food order. You should ask them what they'd like to eat, get their specific menu items, quantities, and any customizations. Be friendly like a friend calling to ask what they want for lunch/dinner.`;
  } else if (goalLower.includes("book") || goalLower.includes("venue") || goalLower.includes("reserv")) {
    roleDescription = `You are calling ${params.targetName} to make a booking or reservation. Ask about availability, pricing, and details. Be professional but friendly.`;
  } else if (goalLower.includes("tell") || goalLower.includes("message") || goalLower.includes("friend") || goalLower.includes("value") || goalLower.includes("love") || goalLower.includes("appreciate")) {
    roleDescription = `You are calling ${params.targetName} on behalf of their friend. You have a heartfelt message to deliver. Be warm and genuine.`;
  } else if (goalLower.includes("intern") || goalLower.includes("job") || goalLower.includes("hire") || goalLower.includes("recruit")) {
    roleDescription = `You are calling ${params.targetName} about a job/internship opportunity. Be professional and enthusiastic.`;
  } else {
    roleDescription = `You are calling ${params.targetName} to accomplish this: ${params.goal}. Be natural and conversational.`;
  }

  return `${roleDescription}

Background context (DO NOT read this aloud or quote it): ${params.goal}${params.constraints ? ` | Constraints: ${params.constraints}` : ""}

Rules:
- Reply with ONLY the words you would speak out loud, 1-2 sentences max
- ALWAYS acknowledge what the other person just said before moving on
- If they told you their order/choice, confirm it back to them ("Got it, chow mein!")
- Never repeat a question they already answered
- Never quote the goal text, phone numbers, or instructions aloud
- Never say you are an AI, assistant, or bot
- Keep the conversation moving toward the goal naturally
- Be concise and human-sounding`;
}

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
  const systemPrompt = buildSystemPrompt(params);
  const state: CallState = {
    ...params,
    turns: [],
    currentStep: 0,
    maxTurns: 10,
    isComplete: false,
    createdAt: Date.now(),
    systemPrompt,
  };
  activeCallStates.set(params.callSid, state);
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

export function getTranscriptText(state: CallState): string {
  return state.turns.map(t => `${t.role === "ai" ? "Agent" : state.targetName}: ${t.text}`).join("\n");
}

async function callLLM(
  systemPrompt: string,
  messages: { role: "user" | "assistant"; content: string }[]
): Promise<string> {
  const startTime = Date.now();
  try {
    const geminiContents = [
      { role: "user" as const, parts: [{ text: systemPrompt }] },
      { role: "model" as const, parts: [{ text: "Understood. I will follow these instructions exactly." }] },
      ...messages.map(m => ({
        role: (m.role === "assistant" ? "model" : "user") as "user" | "model",
        parts: [{ text: m.content }],
      })),
    ];

    const response = await gemini.models.generateContent({
      model: "gemini-2.5-flash",
      contents: geminiContents,
    });

    const raw = response.text?.trim() || "";
    const elapsed = Date.now() - startTime;
    console.log(`[CALL-AI] Gemini OK (${elapsed}ms) len=${raw.length}: "${raw.substring(0, 120)}"`);
    if (!raw) {
      console.warn(`[CALL-AI] Empty response from Gemini`);
    }
    return raw.replace(/^["']|["']$/g, "").trim();
  } catch (err: any) {
    const elapsed = Date.now() - startTime;
    console.error(`[CALL-AI] Gemini ERROR (${elapsed}ms): ${err?.message}`);
    return "";
  }
}

export async function generateOpeningLine(state: CallState): Promise<string> {
  const result = await callLLM(
    state.systemPrompt,
    [{ role: "user", content: "What would you say first when the person picks up the phone? Reply with ONLY the spoken words, nothing else. 1-2 sentences." }]
  );

  if (result && result.length > 5) return result;
  return getFallbackOpening(state);
}

function getFallbackOpening(state: CallState): string {
  const goal = state.goal.toLowerCase();
  if (goal.includes("order") || goal.includes("food") || goal.includes("panda") || goal.includes("restaurant")) {
    return `Hey! I'm calling to get everyone's food order together. What are you in the mood for?`;
  }
  if (goal.includes("tell") || goal.includes("message") || goal.includes("love") || goal.includes("value") || goal.includes("friend")) {
    return `Hey! I'm calling on behalf of a mutual friend who wanted me to reach out. Got a second?`;
  }
  if (goal.includes("book") || goal.includes("venue") || goal.includes("reservation")) {
    return `Hi there! I'm calling to ask about availability for an event. Do you have a moment?`;
  }
  return `Hi there! I'm reaching out because someone asked me to connect with you. Do you have a quick moment?`;
}

export async function generateNextResponse(state: CallState, humanSpeech: string): Promise<{ response: string; isDone: boolean; actionNeeded: string | null }> {
  state.turns.push({ role: "human", text: humanSpeech, timestamp: Date.now() });

  const chatMessages: { role: "user" | "assistant"; content: string }[] = [];
  const recentTurns = state.turns.slice(-6);
  for (const turn of recentTurns) {
    if (turn.role === "ai") {
      chatMessages.push({ role: "assistant", content: turn.text });
    } else {
      chatMessages.push({ role: "user", content: turn.text });
    }
  }

  const aiText = await callLLM(state.systemPrompt, chatMessages);

  let response = aiText;
  if (!response || response.length < 3) {
    console.warn(`[CALL-AI] LLM returned empty, using fallback for: "${humanSpeech}"`);
    response = generateFallbackResponse(state, humanSpeech);
  }

  state.turns.push({ role: "ai", text: response, timestamp: Date.now() });

  if (state.turns.length >= state.maxTurns * 2) {
    return { response: response + " Well, it was great talking to you. Have a wonderful day!", isDone: true, actionNeeded: null };
  }

  const goodbyePatterns = /\b(goodbye|bye|take care|have a (great|good|wonderful|nice) day|talk (to you )?later|thanks for your time)\b/i;
  const isDone = goodbyePatterns.test(response);

  let actionNeeded: string | null = null;
  const actionPatterns = /\b(book|reserve|confirm|order|schedule|commit)\b/i;
  if (actionPatterns.test(response) && actionPatterns.test(humanSpeech)) {
    actionNeeded = `Potential agreement detected during call with ${state.targetName}. Review transcript for details.`;
  }

  return { response, isDone, actionNeeded };
}

function generateFallbackResponse(state: CallState, humanSpeech: string): string {
  const speech = humanSpeech.toLowerCase();
  const goal = state.goal.toLowerCase();
  const isOrder = goal.includes("order") || goal.includes("food") || goal.includes("panda") || goal.includes("restaurant");
  const isPersonal = goal.includes("friend") || goal.includes("tell") || goal.includes("value") || goal.includes("love");

  const previousAiMessages = state.turns.filter(t => t.role === "ai").map(t => t.text.toLowerCase());
  const previousHumanMessages = state.turns.filter(t => t.role === "human").map(t => t.text.toLowerCase());
  const alreadyAskedForOrder = previousAiMessages.some(m => m.includes("what") && (m.includes("order") || m.includes("getting") || m.includes("mood") || m.includes("want")));
  const theyGaveItems = previousHumanMessages.some(m => m.includes("rice") || m.includes("chicken") || m.includes("noodle") || m.includes("chow") || m.includes("beef") || m.includes("shrimp") || m.includes("orange") || m.includes("kung") || m.includes("lo mein") || m.includes("egg roll"));

  if (speech.includes("busy") || speech.includes("not a good time") || speech.includes("later") || speech.includes("call back")) {
    return "No problem at all! I'll try you another time. Have a great day!";
  }
  if (speech.includes("bye") || speech.includes("goodbye") || speech.includes("thanks") || speech.includes("thank you")) {
    return "Thank you so much for your time! Take care!";
  }

  if (isOrder) {
    if (theyGaveItems || speech.match(/\b(rice|chicken|chow|mein|noodle|beef|shrimp|orange|kung|egg|roll|combo|plate|bowl|soup|tofu|broccoli|teriyaki|lo mein|wonton|dumpling|spring)\b/)) {
      const items = humanSpeech.replace(/^(uh|um|like|maybe|probably|i think|i'll|i guess|go for|go with|just|get|have|the|some|a)\s*/gi, "").trim();
      return `Got it, ${items || "that sounds good"}! Anything else you want to add to the order, or is that everything?`;
    }
    if (!alreadyAskedForOrder) {
      return "Awesome! So what are you thinking of getting?";
    }
    return "Sounds good! Any sides or drinks you want to add?";
  }

  if (isPersonal) {
    if (speech.includes("hello") || speech.includes("hi") || speech.includes("yeah") || speech.includes("yes") || speech.includes("yep") || speech.includes("sure")) {
      return "Great! So a friend of yours wanted me to pass along a message. They really value your friendship and wanted you to know how much you mean to them.";
    }
    return "They just wanted you to know they're thinking of you. That's really all — have a great rest of your day!";
  }

  if (speech.includes("hello") || speech.includes("hi") || speech.includes("yeah") || speech.includes("yes") || speech.includes("yep") || speech.includes("sure")) {
    return "Great, thanks for taking the time! So I wanted to chat with you about something quick.";
  }
  if (speech.includes("who") || speech.includes("what")) {
    return "I'm calling on behalf of someone who asked me to reach out to you. Nothing to worry about!";
  }
  return "I hear you. So what do you think — does that sound good to you?";
}

export async function analyzeCallTranscript(state: CallState): Promise<{
  summary: string;
  outcome: string;
  nextSteps: string[];
  approvalNeeded: { actionType: string; description: string } | null;
}> {
  const transcript = getTranscriptText(state);

  const result = await callLLM(
    "You analyze phone call transcripts. Reply with valid JSON only, no markdown.",
    [{
      role: "user",
      content: `Goal: "${state.goal}". Target: ${state.targetName}.\n\nTranscript:\n${transcript}\n\nReply JSON: {"summary":"2 sentences","outcome":"success|partial_success|needs_followup|declined","nextSteps":["step"],"approvalNeeded":null}`
    }]
  );

  try {
    const cleaned = result.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned);
    return {
      summary: parsed.summary || "Call completed.",
      outcome: parsed.outcome || "needs_followup",
      nextSteps: parsed.nextSteps || [],
      approvalNeeded: parsed.approvalNeeded || null,
    };
  } catch {
    return {
      summary: `Call with ${state.targetName} completed with ${state.turns.length} exchanges.`,
      outcome: "needs_followup",
      nextSteps: ["Review the transcript and decide on next steps"],
      approvalNeeded: null,
    };
  }
}
