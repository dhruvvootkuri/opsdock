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

async function callLLM(messages: { role: "system" | "user" | "assistant"; content: string }[], maxTokens: number = 150): Promise<string> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages,
      max_completion_tokens: maxTokens,
    });

    const raw = response.choices[0]?.message?.content;
    console.log(`[CALL-AI] Raw LLM response: "${(raw || "NULL").substring(0, 150)}"`);

    if (raw && raw.trim().length > 0) {
      return raw.trim();
    }

    console.warn("[CALL-AI] LLM returned empty, trying simpler prompt...");
    const simpleResponse = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [messages[messages.length - 1]],
      max_completion_tokens: maxTokens,
    });

    const simpleRaw = simpleResponse.choices[0]?.message?.content;
    console.log(`[CALL-AI] Simple retry response: "${(simpleRaw || "NULL").substring(0, 150)}"`);
    return simpleRaw?.trim() || "";
  } catch (err: any) {
    console.error(`[CALL-AI] LLM error: ${err?.message}`);
    return "";
  }
}

export async function generateOpeningLine(state: CallState): Promise<string> {
  const result = await callLLM([
    {
      role: "user",
      content: `You are making a phone call. Your goal is: "${state.goal}". You are calling ${state.targetName}. Write a short, warm, natural opening line (1-2 sentences). Do not say you are an AI. Just the spoken words.`
    }
  ], 100);

  if (result && result.length > 5) {
    let cleaned = result.replace(/^["']|["']$/g, "").trim();
    return cleaned;
  }
  return getFallbackOpening(state);
}

function getFallbackOpening(state: CallState): string {
  const goal = state.goal.toLowerCase();
  if (goal.includes("tell") || goal.includes("message") || goal.includes("love") || goal.includes("value") || goal.includes("friend")) {
    return `Hey! I'm calling on behalf of a mutual friend who asked me to reach out to you. Got a second?`;
  }
  if (goal.includes("book") || goal.includes("venue") || goal.includes("reservation")) {
    return `Hi there! I'm calling to ask about availability for an event. Do you have a moment?`;
  }
  if (goal.includes("order") || goal.includes("food")) {
    return `Hi! I'd like to place an order, please. Is this a good time?`;
  }
  return `Hi there! I'm calling on behalf of someone — do you have a quick moment?`;
}

export async function generateNextResponse(state: CallState, humanSpeech: string): Promise<{ response: string; isDone: boolean; actionNeeded: string | null }> {
  state.turns.push({ role: "human", text: humanSpeech, timestamp: Date.now() });

  const recentTurns = state.turns.slice(-6);
  const convoSummary = recentTurns.map(t =>
    t.role === "ai" ? `You said: "${t.text}"` : `They said: "${t.text}"`
  ).join("\n");

  const prompt = `You are on a live phone call with ${state.targetName}. Your goal: "${state.goal}".

Here's the recent conversation:
${convoSummary}

What do you say next? Reply with ONLY the spoken words (1-2 sentences). Be natural and conversational. Do not say you are an AI. Do not use quotation marks.`;

  const aiText = await callLLM([{ role: "user", content: prompt }], 150);

  let response = aiText;
  if (!response || response.length < 3) {
    const turnCount = state.turns.filter(t => t.role === "human").length;
    const lastSpeech = humanSpeech.toLowerCase();

    if (lastSpeech.includes("hello") || lastSpeech.includes("hi") || lastSpeech.includes("yeah")) {
      if (state.goal.toLowerCase().includes("friend") || state.goal.toLowerCase().includes("tell") || state.goal.toLowerCase().includes("value") || state.goal.toLowerCase().includes("love")) {
        response = turnCount <= 1
          ? `Great! So I'm calling because a friend of yours wanted me to pass along a message. They wanted you to know that they really value your friendship and care about you.`
          : `Your friend just really wanted you to know how much they appreciate you. That's really all — just wanted to make sure you heard it directly!`;
      } else {
        response = `Thanks for picking up! I'm calling about ${state.goal.substring(0, 80)}. Do you have a quick moment?`;
      }
    } else if (lastSpeech.includes("who") || lastSpeech.includes("what")) {
      response = `I'm calling on behalf of someone who asked me to reach out. It's about: ${state.goal.substring(0, 80)}.`;
    } else if (lastSpeech.includes("busy") || lastSpeech.includes("not a good time") || lastSpeech.includes("later")) {
      response = `No problem at all! I'll try you another time. Have a great day!`;
    } else if (lastSpeech.includes("bye") || lastSpeech.includes("goodbye") || lastSpeech.includes("thanks")) {
      response = `Thank you so much for your time! Take care and have a wonderful day!`;
    } else {
      response = `I appreciate that. Just to make sure we're on the same page — I'm reaching out about ${state.goal.substring(0, 60)}. Does that make sense?`;
    }
  }

  response = response.replace(/^["']|["']$/g, "").trim();

  state.turns.push({ role: "ai", text: response, timestamp: Date.now() });

  if (state.turns.length >= state.maxTurns * 2) {
    return { response: response + " Well, it was great talking to you. Have a wonderful day!", isDone: true, actionNeeded: null };
  }

  const goodbyePatterns = /\b(goodbye|bye|take care|have a (great|good|wonderful|nice) day|talk (to you )?later|thanks for your time)\b/i;
  const isDone = goodbyePatterns.test(response);

  let actionNeeded: string | null = null;
  const actionPatterns = /\b(book|reserve|confirm|order|schedule|commit)\b/i;
  if (actionPatterns.test(response) && actionPatterns.test(humanSpeech)) {
    try {
      const actionResult = await callLLM([
        { role: "user", content: `Based on this conversation, has something been agreed upon that needs human approval (a booking, order, commitment)? If yes, describe it briefly. If no, say "no".\n\nConversation:\n${getTranscriptText(state)}` }
      ], 100);
      if (actionResult && actionResult.toLowerCase() !== "no" && actionResult.length > 3) {
        actionNeeded = actionResult;
      }
    } catch {}
  }

  return { response, isDone, actionNeeded };
}

export async function analyzeCallTranscript(state: CallState): Promise<{
  summary: string;
  outcome: string;
  nextSteps: string[];
  approvalNeeded: { actionType: string; description: string } | null;
}> {
  const transcript = getTranscriptText(state);

  const result = await callLLM([
    {
      role: "user",
      content: `Analyze this phone call. Goal was: "${state.goal}". Target: ${state.targetName}.

Transcript:
${transcript}

Reply with JSON only:
{"summary": "2-3 sentence summary", "outcome": "success or partial_success or needs_followup or declined or no_info", "nextSteps": ["step1"], "approvalNeeded": null}`
    }
  ], 300);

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
