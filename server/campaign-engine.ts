import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

function extractPhoneNumbers(text: string): string[] {
  const rawDigitGroups: string[] = [];

  const formatted = /\+?1?\s*\(?(\d{3})\)?[-.\s]*(\d{3})[-.\s]*(\d{4})(?!\d)/g;
  let match;
  while ((match = formatted.exec(text)) !== null) {
    rawDigitGroups.push(match[1] + match[2] + match[3]);
  }

  const continuous = /(?<!\d)1(\d{10})(?!\d)/g;
  while ((match = continuous.exec(text)) !== null) {
    rawDigitGroups.push(match[1]);
  }

  const unique = Array.from(new Set(rawDigitGroups));
  return unique.map(d => `+1${d}`);
}

function extractContactNames(text: string): string[] {
  const namePatterns = [
    /(?:call|contact|reach|phone)\s+(?:my\s+)?(\w+(?:\s+\w+)?)/gi,
    /(?:named?|called?)\s+(\w+(?:\s+\w+)?)/gi,
  ];
  const names: string[] = [];
  const stopWords = new Set(["the", "a", "an", "my", "this", "that", "him", "her", "them", "it", "to", "and", "or", "at", "in", "on", "for", "about"]);
  for (const pattern of namePatterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const name = match[1].trim();
      if (name.length > 1 && !stopWords.has(name.toLowerCase()) && !/^\d+$/.test(name)) {
        names.push(name);
      }
    }
  }
  return names;
}

export async function generateTargetsWithAI(workflowType: string, goal: string, constraints: string): Promise<Array<{name: string; phone: string; details: string; status: string; priority: number}>> {
  const explicitPhones = extractPhoneNumbers(goal + " " + constraints);
  const explicitNames = extractContactNames(goal);
  
  if (explicitPhones.length > 0) {
    console.log("[TARGETS] Found explicit phone numbers in goal:", explicitPhones);
    return explicitPhones.map((phone, i) => ({
      name: explicitNames[i] || `Contact ${i + 1}`,
      phone,
      details: goal.slice(0, 100),
      status: "pending",
      priority: i + 1,
    }));
  }

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `Generate 5 realistic business/contact targets for a calling campaign. If the goal mentions specific phone numbers or contact names, use those EXACTLY. Return ONLY a JSON array of objects with "name", "phone" (in +1XXXXXXXXXX format), and "details" fields. No markdown fences.`
        },
        {
          role: "user",
          content: `Campaign type: ${workflowType}. Goal: ${goal}. Constraints: ${constraints}. Generate targets as JSON array.`
        }
      ],
      max_completion_tokens: 500,
    });
    const content = response.choices[0]?.message?.content || "";
    console.log("[AI-TARGETS] Raw:", content.slice(0, 300));
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    
    if (cleaned.startsWith("[")) {
      const targets = JSON.parse(cleaned);
      if (Array.isArray(targets) && targets.length > 0) {
        return targets.map((t: any, i: number) => ({
          name: t.name || `Target ${i + 1}`,
          phone: t.phone || generateFakePhone(i),
          details: t.details || "Contact for outreach",
          status: "pending",
          priority: i + 1,
        }));
      }
    }
    
    const lines = cleaned.split("\n").filter(l => l.trim().length > 5);
    if (lines.length > 0) {
      return lines.slice(0, 5).map((line, i) => ({
        name: line.replace(/^\d+[\.\)]\s*/, "").replace(/^[-*]\s*/, "").split(" - ")[0].trim().slice(0, 60),
        phone: generateFakePhone(i),
        details: line.split(" - ").slice(1).join(" - ").trim() || `Contact for: ${goal.slice(0, 50)}`,
        status: "pending",
        priority: i + 1,
      }));
    }
    
    return generateTargetsFallback(workflowType, goal);
  } catch (err: any) {
    console.log("[AI-TARGETS] Error:", err?.message || String(err));
    return generateTargetsFallback(workflowType, goal);
  }
}

function generateFakePhone(index: number): string {
  const areaCodes = ["415", "510", "650", "408", "628", "925", "707", "831"];
  const area = areaCodes[index % areaCodes.length];
  const num = String(1000000 + Math.floor(Math.random() * 8999999));
  return `+1${area}${num.slice(0, 7)}`;
}

function generateTargetsFallback(workflowType: string, goal: string): Array<{name: string; phone: string; details: string; status: string; priority: number}> {
  const goalLower = goal.toLowerCase();
  
  if (workflowType === "venue" || goalLower.includes("venue") || goalLower.includes("book") || goalLower.includes("space") || goalLower.includes("room")) {
    return [
      { name: "City Conference Center", phone: generateFakePhone(0), details: "Large event space, AV equipped", status: "pending", priority: 1 },
      { name: "The Grand Hall", phone: generateFakePhone(1), details: "Historic venue, premium location", status: "pending", priority: 2 },
      { name: "Community Event Space", phone: generateFakePhone(2), details: "Affordable, flexible layout", status: "pending", priority: 3 },
      { name: "Park View Banquet Room", phone: generateFakePhone(3), details: "Scenic views, catering available", status: "pending", priority: 4 },
      { name: "The Modern Loft", phone: generateFakePhone(4), details: "Contemporary space, downtown", status: "pending", priority: 5 },
    ];
  }
  
  if (workflowType === "food" || goalLower.includes("cater") || goalLower.includes("food") || goalLower.includes("restaurant")) {
    return [
      { name: "Fresh Kitchen Catering", phone: generateFakePhone(0), details: "Full-service catering, diverse menu", status: "pending", priority: 1 },
      { name: "Urban Bites", phone: generateFakePhone(1), details: "Modern cuisine, group orders", status: "pending", priority: 2 },
      { name: "Garden Fresh Meals", phone: generateFakePhone(2), details: "Farm-to-table, dietary options", status: "pending", priority: 3 },
      { name: "Flavor House Restaurant", phone: generateFakePhone(3), details: "Popular local spot, bulk orders", status: "pending", priority: 4 },
      { name: "The Daily Table", phone: generateFakePhone(4), details: "Budget-friendly, large groups", status: "pending", priority: 5 },
    ];
  }
  
  if (workflowType === "internship" || goalLower.includes("intern") || goalLower.includes("job") || goalLower.includes("hiring")) {
    return [
      { name: "Tech Innovations Inc", phone: generateFakePhone(0), details: "Software engineering positions", status: "pending", priority: 1 },
      { name: "Digital Solutions Co", phone: generateFakePhone(1), details: "Multiple departments hiring", status: "pending", priority: 2 },
      { name: "Future Labs", phone: generateFakePhone(2), details: "Research and development roles", status: "pending", priority: 3 },
      { name: "Startup Hub", phone: generateFakePhone(3), details: "Fast-growing, diverse roles", status: "pending", priority: 4 },
      { name: "Enterprise Systems", phone: generateFakePhone(4), details: "Enterprise software, structured program", status: "pending", priority: 5 },
    ];
  }
  
  return [
    { name: "Contact 1", phone: generateFakePhone(0), details: `Primary contact for: ${goal.slice(0, 60)}`, status: "pending", priority: 1 },
    { name: "Contact 2", phone: generateFakePhone(1), details: `Secondary option for: ${goal.slice(0, 60)}`, status: "pending", priority: 2 },
    { name: "Contact 3", phone: generateFakePhone(2), details: `Alternative for: ${goal.slice(0, 60)}`, status: "pending", priority: 3 },
    { name: "Contact 4", phone: generateFakePhone(3), details: `Additional option for: ${goal.slice(0, 60)}`, status: "pending", priority: 4 },
    { name: "Contact 5", phone: generateFakePhone(4), details: `Backup contact for: ${goal.slice(0, 60)}`, status: "pending", priority: 5 },
  ];
}

export async function generateMoreTargetsWithAI(workflowType: string, goal: string, constraints: string, existingNames: string[]): Promise<Array<{name: string; phone: string; details: string; status: string; priority: number}>> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `Generate 3 MORE business/contact names different from the existing ones. Return ONLY a JSON array with "name" and "details" fields. No markdown.`
        },
        {
          role: "user",
          content: `Goal: ${goal}. Existing: ${existingNames.join(", ")}. Generate 3 new different targets as JSON.`
        }
      ],
      max_completion_tokens: 300,
    });
    const content = response.choices[0]?.message?.content || "";
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const startPriority = existingNames.length + 1;
    
    if (cleaned.startsWith("[")) {
      const targets = JSON.parse(cleaned);
      if (Array.isArray(targets) && targets.length > 0) {
        return targets.map((t: any, i: number) => ({
          name: t.name || `New Contact ${startPriority + i}`,
          phone: t.phone || generateFakePhone(startPriority + i),
          details: t.details || "Additional contact",
          status: "pending",
          priority: startPriority + i,
        }));
      }
    }
    
    return [
      { name: `Additional Contact ${startPriority}`, phone: generateFakePhone(startPriority), details: `Extra option for: ${goal.slice(0, 50)}`, status: "pending", priority: startPriority },
      { name: `Additional Contact ${startPriority + 1}`, phone: generateFakePhone(startPriority + 1), details: `Extra option for: ${goal.slice(0, 50)}`, status: "pending", priority: startPriority + 1 },
      { name: `Additional Contact ${startPriority + 2}`, phone: generateFakePhone(startPriority + 2), details: `Extra option for: ${goal.slice(0, 50)}`, status: "pending", priority: startPriority + 2 },
    ];
  } catch {
    const startPriority = existingNames.length + 1;
    return [
      { name: `Additional Contact ${startPriority}`, phone: generateFakePhone(startPriority), details: `Extra option for: ${goal.slice(0, 50)}`, status: "pending", priority: startPriority },
      { name: `Additional Contact ${startPriority + 1}`, phone: generateFakePhone(startPriority + 1), details: `Extra option for: ${goal.slice(0, 50)}`, status: "pending", priority: startPriority + 1 },
    ];
  }
}

export async function generateCallPlanWithAI(workflowType: string, goal: string, constraints: string): Promise<Array<{stepOrder: number; action: string; condition: string | null; fallback: string | null}>> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `Generate a 6-step phone call plan as a JSON array. Each step has: stepOrder, action, condition, fallback. No markdown.`
        },
        {
          role: "user",
          content: `Create a call plan for: ${goal}. Type: ${workflowType}. Constraints: ${constraints}.`
        }
      ],
      max_completion_tokens: 500,
    });
    const content = response.choices[0]?.message?.content || "";
    console.log("[AI-PLAN] Raw:", content.slice(0, 300));
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    
    if (cleaned.startsWith("[")) {
      const plan = JSON.parse(cleaned);
      if (Array.isArray(plan) && plan.length > 0) {
        return plan.map((s: any, i: number) => ({
          stepOrder: s.stepOrder || i + 1,
          action: s.action || `Step ${i + 1}`,
          condition: s.condition || null,
          fallback: s.fallback || null,
        }));
      }
    }
    
    return generateCallPlanFallback(workflowType, goal);
  } catch (err: any) {
    console.log("[AI-PLAN] Error:", err?.message || err);
    return generateCallPlanFallback(workflowType, goal);
  }
}

function generateCallPlanFallback(_workflowType: string, goal: string): Array<{stepOrder: number; action: string; condition: string | null; fallback: string | null}> {
  const goalShort = goal.slice(0, 60);
  return [
    { stepOrder: 1, action: "Call and introduce yourself and purpose", condition: null, fallback: null },
    { stepOrder: 2, action: `Explain the goal: ${goalShort}`, condition: "Reached the right person", fallback: "Ask to be transferred or leave a message" },
    { stepOrder: 3, action: "Ask about availability and options", condition: "Person is interested", fallback: "Request callback at better time" },
    { stepOrder: 4, action: "Discuss details, pricing, and requirements", condition: "Options available", fallback: "Ask about alternatives" },
    { stepOrder: 5, action: "Negotiate terms if needed", condition: "Initial terms shared", fallback: "Ask about flexibility or discounts" },
    { stepOrder: 6, action: "Confirm arrangement and get approval", condition: "Terms acceptable", fallback: "Escalate to user for decision" },
  ];
}

export function generateScript(workflowType: string, goal: string): string {
  return `Hi, my name is [Agent] calling on behalf of [Client]. I'm reaching out regarding: ${goal}.\n\nCould you help me with this? I'd love to discuss the details and see if we can work something out.\n\nThank you for your time!`;
}

export async function simulateCallWithAI(workflowType: string, targetName: string, goal: string, constraints: string): Promise<{
  outcome: string;
  eventType: string;
  targetStatus: string;
  details: string;
  transcript: string | null;
  recommendation: string;
  approval: { actionType: string; description: string } | null;
}> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-nano",
      messages: [
        {
          role: "system",
          content: `Simulate a phone call to "${targetName}" about: "${goal}". Return JSON with: outcome (short text), eventType ("call_ended" or "voicemail"), targetStatus ("success" or "negotiating" or "voicemail" or "failed"), details (1-2 sentences), transcript (dialog format), recommendation (1 sentence), approval (object with actionType and description, or null). No markdown.`
        },
        {
          role: "user",
          content: `Call ${targetName}. Goal: ${goal}. Constraints: ${constraints}.`
        }
      ],
      max_completion_tokens: 500,
    });
    const content = response.choices[0]?.message?.content || "";
    console.log("[AI-SIM] Raw:", content.slice(0, 300));
    const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    
    if (cleaned.startsWith("{")) {
      const result = JSON.parse(cleaned);
      if (result.outcome && result.targetStatus) {
        return {
          outcome: result.outcome,
          eventType: result.eventType || "call_ended",
          targetStatus: result.targetStatus,
          details: result.details || `Called ${targetName} about ${goal.slice(0, 50)}`,
          transcript: result.transcript || null,
          recommendation: result.recommendation || "Review the result.",
          approval: result.approval || null,
        };
      }
    }
    
    return simulateCallFallback(targetName, goal);
  } catch (err: any) {
    console.log("[AI-SIM] Error:", err?.message || String(err));
    return simulateCallFallback(targetName, goal);
  }
}

function simulateCallFallback(targetName: string, goal: string): {
  outcome: string;
  eventType: string;
  targetStatus: string;
  details: string;
  transcript: string | null;
  recommendation: string;
  approval: { actionType: string; description: string } | null;
} {
  const outcomes = [
    {
      outcome: "Connected - positive response",
      eventType: "call_ended",
      targetStatus: "success",
      details: `${targetName} responded positively to inquiry about: ${goal.slice(0, 80)}`,
      transcript: `Agent: Hi, I'm calling about ${goal.slice(0, 50)}.\n${targetName}: Yes, I can help with that. Let me share some details.\nAgent: Thank you, that's very helpful!`,
      recommendation: "Positive response received. Review details and approve next steps.",
      approval: { actionType: "approve_action", description: `Confirm arrangement with ${targetName}` },
    },
    {
      outcome: "Voicemail left",
      eventType: "voicemail",
      targetStatus: "voicemail",
      details: `Left voicemail for ${targetName} regarding: ${goal.slice(0, 80)}`,
      transcript: `Agent: Hi, this is OpsDock calling about ${goal.slice(0, 50)}. Please call us back at your earliest convenience. Thank you!`,
      recommendation: "Schedule follow-up call for tomorrow.",
      approval: { actionType: "approve_followup", description: `Follow up with ${targetName} (voicemail left)` },
    },
    {
      outcome: "Interested but needs discussion",
      eventType: "call_ended",
      targetStatus: "negotiating",
      details: `${targetName} is interested but needs to discuss details regarding: ${goal.slice(0, 80)}`,
      transcript: `Agent: Hi, I'm calling about ${goal.slice(0, 50)}.\n${targetName}: That sounds interesting, but I have some questions about the specifics.\nAgent: Of course! Let me get those details for you.\n${targetName}: Can you call back tomorrow with more information?`,
      recommendation: "Follow up with more details. The contact is interested.",
      approval: { actionType: "negotiate", description: `Continue discussion with ${targetName}` },
    },
    {
      outcome: "Not available",
      eventType: "call_ended",
      targetStatus: "failed",
      details: `${targetName} unable to help with: ${goal.slice(0, 80)}`,
      transcript: `Agent: Hi, I'm calling about ${goal.slice(0, 50)}.\n${targetName}: Unfortunately, we can't accommodate that right now.\nAgent: Thank you for your time.`,
      recommendation: "Move to next target.",
      approval: null,
    },
  ];
  return outcomes[Math.floor(Math.random() * outcomes.length)];
}

export { generateTargetsFallback as generateTargets, generateCallPlanFallback as generateCallPlan };
