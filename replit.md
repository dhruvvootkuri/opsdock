# OpsDock - Mission Control for Call Operations

## Overview
OpsDock is a chat-native MCP App mission control widget for managing call campaigns (venue booking, internship outreach, food ordering). Features a 4-panel dashboard with Call Plan, Targets, Live Timeline, and Approvals Queue. Supports interactive AI-powered phone calls via Twilio + ElevenLabs + OpenAI, and exposes an MCP server for ChatGPT integration.

## Architecture
- **Frontend**: React + TypeScript + Tailwind CSS + shadcn/ui (Vite, port 5000)
- **Backend**: Express + TypeScript + Drizzle ORM + PostgreSQL
- **AI**: OpenAI via Replit AI Integrations (gpt-5-nano for scripts/summaries/call conversations)
- **Calling**: Twilio (via Replit Connector) + ElevenLabs (via API key secret) for real interactive calls; falls back to simulation
- **MCP**: Model Context Protocol server with SSE transport for ChatGPT widget integration

## Key Files
- `shared/schema.ts` - Database schema (campaigns, targets, call_plan_steps, timeline_events, approvals, scripts, playbooks)
- `server/routes.ts` - API endpoints including Twilio voice/gather webhooks
- `server/campaign-engine.ts` - Call simulation, target generation, plan generation
- `server/call-state.ts` - In-memory call state manager for interactive AI conversations
- `server/twilio-client.ts` - Twilio integration via Replit Connector (real phone calls)
- `server/elevenlabs-client.ts` - ElevenLabs TTS integration (AI voice for calls)
- `server/mcp.ts` - MCP server with SSE transport exposing OpsDock tools
- `server/seed.ts` - Demo data seeding
- `server/storage.ts` - Storage interface (CRUD operations + transcript updates)
- `client/src/pages/dashboard.tsx` - Main 4-panel dashboard
- `client/src/components/timeline-panel.tsx` - Timeline with conversation transcript viewer
- `client/src/components/` - All UI components (campaign-header, teach-mode-dialog, etc.)

## API Endpoints
- `GET /api/campaigns` - List campaigns
- `GET /api/campaigns/:id` - Get campaign with all relations
- `POST /api/campaigns` - Create campaign (auto-generates plan, targets, script)
- `POST /api/campaigns/:id/start` - Activate campaign
- `POST /api/campaigns/:id/run-next-call` - Execute next call (interactive real or simulated)
- `POST /api/campaigns/:id/search-targets` - Find more targets
- `POST /api/approvals/:id/approve` - Approve action
- `POST /api/approvals/:id/reject` - Reject action
- `POST /api/scripts/generate` - Generate new script variant
- `GET /api/playbooks` - List playbooks
- `POST /api/playbooks` - Create playbook (Teach Mode)

## API Endpoints (Integration)
- `GET /api/integrations/status` - Check Twilio, ElevenLabs, OpenAI connection status
- `GET /api/elevenlabs/voices` - List available ElevenLabs voices
- `POST /api/tts/generate` - Generate speech audio from text

## Twilio Call Flow (Interactive)
- `POST /api/twilio/voice` - Initial TwiML with AI opening line + Gather for speech
- `POST /api/twilio/gather` - Handles each speech turn: processes speech → OpenAI response → TTS → next Gather loop
- `POST /api/twilio/status` - Call completion webhook: analyzes full transcript, creates summary, approvals
- `GET /api/calls/:callSid/transcript` - Get live transcript of active call

## MCP Server (ChatGPT Integration)
- `GET /mcp/sse` - SSE connection endpoint for MCP clients
- `POST /mcp/messages` - JSON-RPC message endpoint
- `GET /mcp/info` - Server info and available tools
- **Tools**: list_campaigns, get_campaign, create_campaign, start_campaign, run_next_call, approve_action, reject_action, get_pending_approvals, add_target, get_campaign_summary

## Interactive Call Architecture
1. When a call is placed, the system creates an in-memory CallState keyed by CallSid
2. Twilio's `<Gather input="speech">` captures the recipient's speech each turn
3. Each turn: speech → OpenAI (with full conversation history + campaign context) → response → ElevenLabs TTS → new Gather
4. AI follows the call plan steps and can advance through them based on conversation flow
5. AI can determine when conversation is complete (isDone flag)
6. On call end, full transcript is analyzed by AI for summary, outcome, next steps, and approval items
7. Live transcript updates are pushed to the timeline event during the call

## Integration Notes
- Twilio: Connected via Replit Connector (managed credentials, no manual API keys needed)
- ElevenLabs: Connected via ELEVENLABS_API_KEY secret (manual API key)
- OpenAI: Connected via Replit AI Integrations (automatic, billed to Replit credits)
- When Twilio is not connected, calls are simulated with realistic outcomes
- When ElevenLabs is not connected but Twilio is, calls use Twilio's built-in Polly TTS

## Recent Changes
- 2026-02-21: Added MCP server with SSE transport for ChatGPT/mcp-use integration
- 2026-02-21: Built interactive AI conversation engine (Twilio Gather + OpenAI + call state manager)
- 2026-02-21: Added live transcript updates during calls + post-call AI analysis
- 2026-02-21: Enhanced timeline panel with conversation transcript viewer (speaker labels, formatted turns)
- 2026-02-21: Added Twilio + ElevenLabs integration with real calling support
- 2026-02-21: Initial build with full schema, 4-panel dashboard, campaign engine, seed data

## User Preferences
- Font: Inter for UI, JetBrains Mono for code/transcripts
- Design: Dark mode with professional operations console aesthetic
- Safety: Always require human approval for bookings/orders
- MCP: Should work with mcp-app-builder and mcp-use for ChatGPT widget integration
