import { storage } from "./storage";
import { db } from "./db";
import { campaigns } from "@shared/schema";

export async function seedDatabase() {
  const existing = await storage.getAllCampaigns();
  if (existing.length > 0) return;

  const campaign = await storage.createCampaign({
    goal: "Book a 30-person venue in Berkeley under $4,000 for March 20",
    constraints: "Must have AV equipment, parking, wheelchair accessible. Prefer indoor with natural light.",
    workflowType: "venue",
    maxCallsPerDay: 10,
    callHoursStart: 9,
    callHoursEnd: 17,
    status: "active",
  });

  const planSteps = [
    { stepOrder: 1, action: "Call venue to check availability", condition: null, fallback: null },
    { stepOrder: 2, action: "Confirm date and capacity", condition: "Available for date", fallback: "Ask for alternative dates" },
    { stepOrder: 3, action: "Request pricing quote", condition: "Capacity meets requirements", fallback: "Ask about flexible layouts" },
    { stepOrder: 4, action: "Negotiate if over budget", condition: "Price exceeds $4,000", fallback: "Ask about off-peak discounts" },
    { stepOrder: 5, action: "Request hold or provisional booking", condition: "Price is acceptable", fallback: "Escalate to user for approval" },
    { stepOrder: 6, action: "Confirm booking details", condition: "Hold confirmed", fallback: "Follow up next business day" },
  ];

  for (const step of planSteps) {
    await storage.createCallPlanStep({ campaignId: campaign.id, ...step });
  }

  const targets = [
    { name: "Berkeley Community Center", phone: "+15101234567", details: "$3,500 for 50-person hall, AV available", status: "success", priority: 1 },
    { name: "The Hillside Club", phone: "+15102345678", details: "$4,200 for main hall, outdoor patio", status: "negotiating", priority: 2 },
    { name: "David Brower Center", phone: "+15103456789", details: "$3,800 for conference room, eco-friendly", status: "voicemail", priority: 3 },
    { name: "UC Berkeley Faculty Club", phone: "+15104567890", details: "$4,500 for Heyns Room, campus location", status: "pending", priority: 4 },
    { name: "Freight & Salvage", phone: "+15105678901", details: "$2,800 for performance space, 200 capacity", status: "pending", priority: 5 },
  ];

  for (const target of targets) {
    await storage.createTarget({ campaignId: campaign.id, ...target });
  }

  const communityCenter = targets[0];
  const hillside = targets[1];
  const brower = targets[2];

  await storage.createTimelineEvent({
    campaignId: campaign.id,
    type: "campaign_started",
    outcome: "active",
    details: "Campaign activated. Ready to begin venue outreach.",
    recommendation: "Start calling venues in priority order.",
  });

  const ev1 = await storage.createTimelineEvent({
    campaignId: campaign.id,
    type: "call_ended",
    outcome: "Available and within budget",
    details: "Berkeley Community Center available on March 20. Quoted $3,200 for full hall with AV. 30-person capacity confirmed.",
    transcript: "Agent: Hi, I'm calling about booking your venue for March 20th for about 30 people.\nVenue: Let me check our calendar... Yes, March 20th is available!\nAgent: Wonderful. What's the pricing for your main hall with AV equipment?\nVenue: For the full hall with AV setup, it would be $3,200 for the day.\nAgent: That's within our budget. Does that include parking and accessibility?\nVenue: Yes, we have free parking and the venue is fully wheelchair accessible.\nAgent: Perfect. Can we put a tentative hold on that date?\nVenue: Absolutely! I'll mark it as a hold. We'll need a deposit within 7 days to confirm.",
    recommendation: "Approve booking at $3,200 - all criteria met.",
  });

  await storage.createTimelineEvent({
    campaignId: campaign.id,
    type: "call_ended",
    outcome: "Over budget - negotiating",
    details: "The Hillside Club quoted $4,200. They offered 10% off for booking 3+ events. Exploring weekday rates.",
    transcript: "Agent: Hi, I'm calling about your main hall for March 20th.\nVenue: That date is available. Our rate is $4,200.\nAgent: Our budget is $4,000. Is there any flexibility on pricing?\nVenue: We offer a 10% loyalty discount for clients who book 3+ events with us.\nAgent: That's interesting but this is a one-time event. Any other options?\nVenue: I could check if we have a weekday rate available if the date is flexible.\nAgent: Let me check with the organizer. Thank you!",
    recommendation: "Negotiate further or check with user on budget flexibility.",
  });

  await storage.createTimelineEvent({
    campaignId: campaign.id,
    type: "voicemail",
    outcome: "Voicemail",
    details: "David Brower Center: Left message with event details and callback number.",
    transcript: "Hi, this is the OpsDock calling agent. I'm reaching out about booking your conference room for an event on March 20th for approximately 30 people, with a budget around $4,000. Please call us back at your earliest convenience. Thank you!",
    recommendation: "Schedule follow-up call for tomorrow morning.",
  });

  await storage.createApproval({
    campaignId: campaign.id,
    targetId: null,
    timelineEventId: ev1.id,
    actionType: "approve_booking",
    description: "Book Berkeley Community Center at $3,200 (within $4,000 budget). AV, parking, and accessibility confirmed.",
    status: "pending",
  });

  await storage.createApproval({
    campaignId: campaign.id,
    targetId: null,
    timelineEventId: null,
    actionType: "negotiate",
    description: "Continue negotiation with The Hillside Club. Current quote: $4,200 (budget: $4,000).",
    status: "pending",
  });

  await storage.createApproval({
    campaignId: campaign.id,
    targetId: null,
    timelineEventId: null,
    actionType: "approve_followup",
    description: "Schedule follow-up call with David Brower Center (voicemail left).",
    status: "pending",
  });

  await storage.createScript({
    campaignId: campaign.id,
    tone: "professional",
    version: "A",
    content: "Hi, my name is [Agent] calling on behalf of [Client]. I'm reaching out about booking a venue for an upcoming event on March 20th.\n\nWe need space for approximately 30 people, and our budget is around $4,000. We'd need AV equipment, parking, and wheelchair accessibility.\n\nCould you let me know about availability and pricing? We're flexible on some details and happy to discuss options.\n\nThank you for your time!",
  });

  await storage.createPlaybook({
    name: "Budget Venue Booking",
    successCriteria: "Venue booked under $4,000 with AV, parking, and accessibility. Date confirmed with deposit.",
    escalationRules: "If price exceeds $5,000 or if venue requires special insurance or permits that weren't budgeted.",
    concessions: "Flexible on date by +/- 3 days. Can pay full deposit upfront. Willing to handle own AV if it reduces cost by 15%+.",
    workflowType: "venue",
  });

  console.log("Database seeded with demo campaign data");
}
