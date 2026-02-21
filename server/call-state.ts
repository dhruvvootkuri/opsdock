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

export async function generateOpeningLine(state: CallState): Promise<string> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `You are making a phone call on behalf of a user. You need to achieve this goal: "${state.goal}".
You are calling ${state.targetName}.
Workflow type: ${state.workflowType}
Constraints: ${state.constraints || "None"}

Script guidance:
${state.script}

Call plan steps:
${state.callPlanSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}

Generate a natural, friendly opening line for this phone call. Be conversational, not robotic. Introduce yourself as an assistant calling on behalf of the user. State the purpose clearly but warmly. Keep it to 2-3 sentences max.`
        },
        {
          role: "user",
          content: "Generate the opening line for this call."
        }
      ],
      max_completion_tokens: 150,
    });
    return response.choices[0]?.message?.content || getFallbackOpening(state);
  } catch {
    return getFallbackOpening(state);
  }
}

function getFallbackOpening(state: CallState): string {
  return `Hi, this is a call from OpsDock. I'm reaching out regarding ${state.goal.slice(0, 100)}. Do you have a moment to chat?`;
}

export async function generateNextResponse(state: CallState, humanSpeech: string): Promise<{ response: string; isDone: boolean; actionNeeded: string | null }> {
  state.turns.push({ role: "human", text: humanSpeech, timestamp: Date.now() });

  const conversationHistory = state.turns.map(t => ({
    role: (t.role === "ai" ? "assistant" : "user") as "assistant" | "user",
    content: t.text,
  }));

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `You are on a live phone call with ${state.targetName}. Your goal: "${state.goal}".
Workflow type: ${state.workflowType}
Constraints: ${state.constraints || "None"}

Call plan steps:
${state.callPlanSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}

You are currently on step ${state.currentStep + 1} of the plan.

Rules:
- Be conversational and natural. You're on a real phone call.
- Listen carefully to what they say and respond appropriately.
- Follow the call plan but adapt based on the conversation.
- If they agree to something that needs user approval (booking, ordering, committing to a price), note it.
- If the conversation reaches a natural conclusion, or you've achieved (or clearly can't achieve) the goal, end the call politely.

Respond with JSON (no markdown):
{
  "response": "your spoken response to them",
  "isDone": false,
  "actionNeeded": null,
  "stepAdvance": false
}

Set isDone=true when the call should end (goal achieved, rejected, or natural conclusion).
Set actionNeeded to a brief description if something needs user approval (e.g., "Book venue for $500 on March 15").
Set stepAdvance=true if this response moves to the next step of the plan.`
        },
        ...conversationHistory,
      ],
      max_completion_tokens: 300,
    });

    const content = response.choices[0]?.message?.content || "";
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

    try {
      const parsed = JSON.parse(cleaned);
      const aiResponse = parsed.response || "I understand. Let me think about that.";
      
      state.turns.push({ role: "ai", text: aiResponse, timestamp: Date.now() });
      if (parsed.stepAdvance) state.currentStep++;
      
      if (state.turns.length >= state.maxTurns * 2) {
        return { response: aiResponse + " Thank you so much for your time today. I'll have someone follow up with you. Have a great day!", isDone: true, actionNeeded: parsed.actionNeeded || null };
      }

      return {
        response: aiResponse,
        isDone: parsed.isDone === true,
        actionNeeded: parsed.actionNeeded || null,
      };
    } catch {
      const fallback = cleaned || "Thank you for that information. Let me note that down.";
      state.turns.push({ role: "ai", text: fallback, timestamp: Date.now() });
      return { response: fallback, isDone: false, actionNeeded: null };
    }
  } catch (err: any) {
    console.error("[CALL-AI] Error generating response:", err?.message);
    const fallback = "I appreciate your time. Let me get back to you on that. Have a great day!";
    state.turns.push({ role: "ai", text: fallback, timestamp: Date.now() });
    return { response: fallback, isDone: true, actionNeeded: null };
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
          content: `Analyze this phone call transcript and provide a structured summary.
Goal was: "${state.goal}"
Target: ${state.targetName}

Return JSON (no markdown):
{
  "summary": "2-3 sentence summary of what happened",
  "outcome": "one of: success, partial_success, needs_followup, declined, no_info",
  "nextSteps": ["step 1", "step 2"],
  "approvalNeeded": {"actionType": "book/order/confirm/etc", "description": "what needs approval"} or null
}`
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
  } catch {
    return {
      summary: `Call with ${state.targetName} completed. ${state.turns.length} exchanges were made.`,
      outcome: "needs_followup",
      nextSteps: ["Review the transcript and decide on next steps"],
      approvalNeeded: null,
    };
  }
}
