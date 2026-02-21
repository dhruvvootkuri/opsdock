const VENUE_TARGETS = [
  { name: "Berkeley Community Center", phone: "+15101234567", details: "$3,500 for 50-person hall, AV available", priority: 1 },
  { name: "The Hillside Club", phone: "+15102345678", details: "$4,200 for main hall, outdoor patio included", priority: 2 },
  { name: "David Brower Center", phone: "+15103456789", details: "$3,800 for conference room, eco-friendly", priority: 3 },
  { name: "UC Berkeley Faculty Club", phone: "+15104567890", details: "$4,500 for Heyns Room, campus location", priority: 4 },
  { name: "Freight & Salvage", phone: "+15105678901", details: "$2,800 for performance space, 200 capacity", priority: 5 },
];

const VENUE_TARGETS_EXTRA = [
  { name: "Hotel Shattuck Plaza", phone: "+15106789012", details: "$5,000 for ballroom, full catering", priority: 6 },
  { name: "Brazilian Room", phone: "+15107890123", details: "$3,200 for outdoor venue, Tilden Park", priority: 7 },
  { name: "Anna Head Alumnae Hall", phone: "+15108901234", details: "$2,500 for historic hall, limited AV", priority: 8 },
];

const INTERNSHIP_TARGETS = [
  { name: "Stripe", phone: "+14151234567", details: "Software Engineering Intern, Summer 2025", priority: 1 },
  { name: "Scale AI", phone: "+14152345678", details: "ML Engineering Intern, Bay Area", priority: 2 },
  { name: "Anthropic", phone: "+14153456789", details: "Research Intern, SF Office", priority: 3 },
  { name: "Notion", phone: "+14154567890", details: "Product Engineering Intern, SF", priority: 4 },
  { name: "Figma", phone: "+14155678901", details: "Design Engineering Intern, SF", priority: 5 },
];

const INTERNSHIP_TARGETS_EXTRA = [
  { name: "Vercel", phone: "+14156789012", details: "Frontend Engineering Intern, Remote", priority: 6 },
  { name: "Linear", phone: "+14157890123", details: "Full Stack Engineering Intern, SF", priority: 7 },
  { name: "Replit", phone: "+14158901234", details: "Product Engineering Intern, Foster City", priority: 8 },
];

const FOOD_TARGETS = [
  { name: "Chez Panisse Catering", phone: "+15101112222", details: "Mediterranean cuisine, $15/person min", priority: 1 },
  { name: "Gregoire Restaurant", phone: "+15102223333", details: "French cuisine, $12/person, pickup/delivery", priority: 2 },
  { name: "La Note", phone: "+15103334444", details: "Provencal brunch catering, $18/person", priority: 3 },
  { name: "Comal Restaurant", phone: "+15104445555", details: "Mexican cuisine, $10/person, large orders", priority: 4 },
  { name: "Ippuku", phone: "+15105556666", details: "Japanese izakaya, $14/person, custom menus", priority: 5 },
];

const FOOD_TARGETS_EXTRA = [
  { name: "Great China", phone: "+15106667777", details: "Chinese cuisine, $9/person, family style", priority: 6 },
  { name: "Angeline's Louisiana Kitchen", phone: "+15107778888", details: "Southern, $13/person, party platters", priority: 7 },
];

export function generateTargets(workflowType: string, _goal: string, extra = false): Array<{name: string; phone: string; details: string; status: string; priority: number}> {
  const targetSets: Record<string, typeof VENUE_TARGETS> = {
    venue: extra ? VENUE_TARGETS_EXTRA : VENUE_TARGETS,
    internship: extra ? INTERNSHIP_TARGETS_EXTRA : INTERNSHIP_TARGETS,
    food: extra ? FOOD_TARGETS_EXTRA : FOOD_TARGETS,
  };
  const targets = targetSets[workflowType] || targetSets.venue;
  return targets.map(t => ({ ...t, status: "pending" }));
}

export function generateCallPlan(workflowType: string, _goal: string): Array<{stepOrder: number; action: string; condition: string | null; fallback: string | null}> {
  const plans: Record<string, Array<{stepOrder: number; action: string; condition: string | null; fallback: string | null}>> = {
    venue: [
      { stepOrder: 1, action: "Call venue to check availability", condition: null, fallback: null },
      { stepOrder: 2, action: "Confirm date and capacity", condition: "Available for date", fallback: "Ask for alternative dates" },
      { stepOrder: 3, action: "Request pricing quote", condition: "Capacity meets requirements", fallback: "Ask about flexible layouts" },
      { stepOrder: 4, action: "Negotiate if over budget", condition: "Price exceeds budget", fallback: "Ask about off-peak discounts" },
      { stepOrder: 5, action: "Request hold or provisional booking", condition: "Price is acceptable", fallback: "Escalate to user for approval" },
      { stepOrder: 6, action: "Confirm booking details", condition: "Hold confirmed", fallback: "Follow up next business day" },
    ],
    internship: [
      { stepOrder: 1, action: "Call company HR / recruiting line", condition: null, fallback: null },
      { stepOrder: 2, action: "Ask about internship openings", condition: "Reached HR department", fallback: "Leave voicemail with callback number" },
      { stepOrder: 3, action: "Request application details", condition: "Positions available", fallback: "Ask to be notified when openings arise" },
      { stepOrder: 4, action: "Ask about timeline and deadlines", condition: "Application process shared", fallback: "Request email with details" },
      { stepOrder: 5, action: "Express interest and request interview", condition: "Deadline not passed", fallback: "Ask about next intake cycle" },
      { stepOrder: 6, action: "Follow up with thank you", condition: "Positive response", fallback: "Escalate to user" },
    ],
    food: [
      { stepOrder: 1, action: "Call restaurant about catering", condition: null, fallback: null },
      { stepOrder: 2, action: "Confirm cuisine and group size capacity", condition: "Catering available", fallback: "Ask about partial catering or pickup" },
      { stepOrder: 3, action: "Request per-person pricing", condition: "Can handle group size", fallback: "Ask about menu substitutions" },
      { stepOrder: 4, action: "Discuss menu customization", condition: "Price within budget", fallback: "Negotiate for simpler menu options" },
      { stepOrder: 5, action: "Confirm delivery logistics", condition: "Menu agreed", fallback: "Ask about pickup alternative" },
      { stepOrder: 6, action: "Place order with approval", condition: "All details confirmed", fallback: "Escalate for user approval" },
    ],
  };

  return plans[workflowType] || plans.venue;
}

export function generateScript(workflowType: string, goal: string): string {
  const scripts: Record<string, string> = {
    venue: `Hi, my name is [Agent Name] calling on behalf of [Client]. I'm reaching out about booking a venue for an upcoming event.\n\nWe're looking for a space that can accommodate 30 people on March 20th, with our budget around $4,000.\n\nCould you let me know about availability and pricing? We'd also need [specific requirements from goal].\n\nIf the price is above our budget, we're flexible on some details and would love to discuss options.\n\nThank you for your time!`,
    internship: `Hello, I'm calling to inquire about internship opportunities at your company.\n\nI'm representing a candidate interested in [role type] positions for the upcoming term.\n\nCould you direct me to the right person in recruiting, or let me know the best way to apply?\n\nWe'd love to learn about your timeline and any open positions.\n\nThank you!`,
    food: `Hi there! I'm calling about catering for an upcoming event.\n\nWe have a group of about 50 people and are looking for [cuisine type] cuisine within a budget of $500.\n\nCould you share your catering menu and per-person pricing?\n\nWe're open to menu suggestions and would love to discuss customization options.\n\nThank you!`,
  };
  return scripts[workflowType] || scripts.venue;
}

const CALL_OUTCOMES = {
  venue: [
    {
      outcome: "Available and within budget",
      eventType: "call_ended",
      targetStatus: "success",
      details: "Venue available on requested date. Quoted $3,200 for full hall rental including AV setup. 30-person capacity confirmed.",
      transcript: "Agent: Hi, I'm calling about booking your venue for March 20th.\nVenue: Let me check... Yes, we have availability that day.\nAgent: Great! We need space for about 30 people. What's the pricing?\nVenue: For our main hall with AV, it would be $3,200 for the day.\nAgent: That's within our budget. Can we put a hold on it?\nVenue: Absolutely! I'll send over the booking form.",
      recommendation: "Approve booking - venue meets all criteria and is under budget.",
      approval: { actionType: "approve_booking", description: "Book venue at $3,200 (under $4,000 budget)" },
    },
    {
      outcome: "Available but over budget",
      eventType: "call_ended",
      targetStatus: "negotiating",
      details: "Venue available but quoted at $4,800. Negotiation opportunity: they mentioned weekday discount and off-peak pricing.",
      transcript: "Agent: Hi, I'm inquiring about booking for March 20th.\nVenue: We're available. Our rate for that room is $4,800.\nAgent: Our budget is closer to $4,000. Any flexibility?\nVenue: We do offer a 10% discount for weekday events. Would a Thursday work?\nAgent: Let me check with the organizer and get back to you.",
      recommendation: "Negotiate further - venue is $800 over budget but has discount options.",
      approval: { actionType: "negotiate", description: "Negotiate price from $4,800 toward $4,000 budget" },
    },
    {
      outcome: "Voicemail",
      eventType: "voicemail",
      targetStatus: "voicemail",
      details: "Reached voicemail. Left message with callback number and event details.",
      transcript: "Agent: Hi, this is [Agent] calling about booking your venue for an event on March 20th for 30 people. Our budget is around $4,000. Please call back at [number]. Thank you!",
      recommendation: "Schedule follow-up call for tomorrow morning.",
      approval: { actionType: "approve_followup", description: "Schedule follow-up call (voicemail left)" },
    },
    {
      outcome: "Not available",
      eventType: "call_ended",
      targetStatus: "failed",
      details: "Venue is already booked for the requested date. No alternative dates offered within our window.",
      transcript: "Agent: Hi, I'm calling about availability on March 20th.\nVenue: I'm sorry, we're fully booked that weekend.\nAgent: Any availability the week before or after?\nVenue: We're booked solid through the end of March unfortunately.\nAgent: Thank you for your time.",
      recommendation: "Move to next target. This venue is fully booked.",
      approval: null,
    },
  ],
  internship: [
    {
      outcome: "Positions available",
      eventType: "call_ended",
      targetStatus: "success",
      details: "HR confirmed 3 open intern positions. Application deadline is in 2 weeks. Will email details.",
      transcript: "Agent: Hi, I'm calling about internship opportunities.\nHR: Yes, we have openings in engineering and design for this summer.\nAgent: That's great! What's the application process?\nHR: I'll email you the application link. Deadline is in two weeks.",
      recommendation: "Approve follow-up - submit application before deadline.",
      approval: { actionType: "approve_followup", description: "Submit internship application within 2 weeks" },
    },
    {
      outcome: "No current openings",
      eventType: "call_ended",
      targetStatus: "failed",
      details: "Company not hiring interns this cycle. Suggested checking back next quarter.",
      transcript: "Agent: Hi, I'm inquiring about internship positions.\nHR: Unfortunately, we've filled all our intern positions for this cycle.\nAgent: When does the next cycle open?\nHR: We typically post new positions in Q3. Check our careers page.",
      recommendation: "Skip for now. Add to follow-up list for Q3.",
      approval: null,
    },
    {
      outcome: "Transferred to recruiter",
      eventType: "call_ended",
      targetStatus: "called",
      details: "Connected with recruiter who showed interest. Scheduled a 15-min screening call for next week.",
      transcript: "Agent: Hi, calling about internship opportunities.\nRecruiter: I'd love to hear more about the candidate. Can we schedule a quick call?\nAgent: Absolutely! When works best?\nRecruiter: How about next Tuesday at 2pm?",
      recommendation: "Approve follow-up - screening call scheduled.",
      approval: { actionType: "approve_followup", description: "Confirm screening call for next Tuesday" },
    },
  ],
  food: [
    {
      outcome: "Can accommodate order",
      eventType: "call_ended",
      targetStatus: "success",
      details: "Restaurant can cater for 50 people at $12/person ($600 total). Mediterranean buffet with 3 entree options.",
      transcript: "Agent: Hi, we'd like to order catering for 50 people.\nRestaurant: Sure! Our catering menu starts at $12/person.\nAgent: What does that include?\nRestaurant: Choice of 3 entrees, 2 sides, bread, and drinks. Delivery included for orders over $400.",
      recommendation: "Order is slightly over budget at $600. Approve or negotiate.",
      approval: { actionType: "approve_order", description: "Approve catering order at $600 ($100 over $500 budget)" },
    },
    {
      outcome: "Limited menu available",
      eventType: "call_ended",
      targetStatus: "negotiating",
      details: "Can do a simplified menu at $9/person ($450). Limited to 2 entree options but includes delivery.",
      transcript: "Agent: We're looking for catering under $500 for 50 people.\nRestaurant: Our full menu is $12/person, but we have a simplified option at $9.\nAgent: What's included in the $9 option?\nRestaurant: Two entree choices, one side, and drinks.",
      recommendation: "Budget-friendly option available. Approve simplified menu.",
      approval: { actionType: "approve_order", description: "Approve simplified catering at $450 (within budget)" },
    },
    {
      outcome: "Minimum order too high",
      eventType: "call_ended",
      targetStatus: "failed",
      details: "Restaurant requires minimum $1,000 for catering orders. Not within our budget.",
      transcript: "Agent: Hi, looking for catering for 50 people.\nRestaurant: Our catering minimum is $1,000.\nAgent: Is there a way to do a smaller order?\nRestaurant: I'm afraid not for catering. You could do individual orders for pickup.",
      recommendation: "Skip - minimum order exceeds budget. Try next target.",
      approval: null,
    },
  ],
};

export function simulateCall(workflowType: string, targetName: string) {
  const outcomes = CALL_OUTCOMES[workflowType as keyof typeof CALL_OUTCOMES] || CALL_OUTCOMES.venue;
  const idx = Math.floor(Math.random() * outcomes.length);
  const result = outcomes[idx];

  return {
    ...result,
    details: result.details.replace(/\[target\]/gi, targetName),
    transcript: result.transcript.replace(/\[target\]/gi, targetName),
  };
}
