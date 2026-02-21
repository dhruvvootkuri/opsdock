# OpsDock - Mission Control for Call Operations

## Overview
OpsDock is a chat-native MCP App mission control widget for managing call campaigns (venue booking, internship outreach, food ordering). Features a 4-panel dashboard with Call Plan, Targets, Live Timeline, and Approvals Queue.

## Architecture
- **Frontend**: React + TypeScript + Tailwind CSS + shadcn/ui (Vite, port 5000)
- **Backend**: Express + TypeScript + Drizzle ORM + PostgreSQL
- **AI**: OpenAI via Replit AI Integrations (gpt-5-nano for scripts/summaries)
- **Calling**: Twilio (via Replit Connector) + ElevenLabs (via API key secret) for real calls; falls back to simulation

## Key Files
- `shared/schema.ts` - Database schema (campaigns, targets, call_plan_steps, timeline_events, approvals, scripts, playbooks)
- `server/routes.ts` - API endpoints
- `server/campaign-engine.ts` - Call simulation, target generation, plan generation
- `server/twilio-client.ts` - Twilio integration via Replit Connector (real phone calls)
- `server/elevenlabs-client.ts` - ElevenLabs TTS integration (AI voice for calls)
- `server/seed.ts` - Demo data seeding
- `server/storage.ts` - Storage interface (CRUD operations)
- `client/src/pages/dashboard.tsx` - Main 4-panel dashboard
- `client/src/components/` - All UI components (campaign-header, teach-mode-dialog, etc.)

## API Endpoints
- `GET /api/campaigns` - List campaigns
- `GET /api/campaigns/:id` - Get campaign with all relations
- `POST /api/campaigns` - Create campaign (auto-generates plan, targets, script)
- `POST /api/campaigns/:id/start` - Activate campaign
- `POST /api/campaigns/:id/run-next-call` - Execute next call (simulated)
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
- `POST /api/twilio/twiml` - Generate TwiML for Twilio calls
- `POST /api/twilio/status` - Twilio call status webhook

## Integration Notes
- Twilio: Connected via Replit Connector (managed credentials, no manual API keys needed)
- ElevenLabs: Connected via ELEVENLABS_API_KEY secret (manual API key)
- OpenAI: Connected via Replit AI Integrations (automatic, billed to Replit credits)
- When Twilio is not connected, calls are simulated with realistic outcomes
- When ElevenLabs is not connected but Twilio is, calls use Twilio's built-in Polly TTS

## Recent Changes
- 2026-02-21: Added Twilio + ElevenLabs integration with real calling support
- 2026-02-21: Initial build with full schema, 4-panel dashboard, campaign engine, seed data

## User Preferences
- Font: Inter for UI, JetBrains Mono for code/transcripts
- Design: Dark mode with professional operations console aesthetic
- Safety: Always require human approval for bookings/orders
