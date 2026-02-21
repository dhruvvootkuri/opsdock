# OpsDock - Mission Control for Call Operations

## Overview
OpsDock is a chat-native MCP App mission control widget for managing call campaigns (venue booking, internship outreach, food ordering). Features a 4-panel dashboard with Call Plan, Targets, Live Timeline, and Approvals Queue.

## Architecture
- **Frontend**: React + TypeScript + Tailwind CSS + shadcn/ui (Vite, port 5000)
- **Backend**: Express + TypeScript + Drizzle ORM + PostgreSQL
- **AI**: OpenAI via Replit AI Integrations (gpt-5-nano for scripts/summaries)
- **Calling**: Simulated in Dev Mode, architecture ready for Twilio + ElevenLabs

## Key Files
- `shared/schema.ts` - Database schema (campaigns, targets, call_plan_steps, timeline_events, approvals, scripts, playbooks)
- `server/routes.ts` - API endpoints
- `server/campaign-engine.ts` - Call simulation, target generation, plan generation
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

## Recent Changes
- 2026-02-21: Initial build with full schema, 4-panel dashboard, campaign engine, seed data

## User Preferences
- Font: Inter for UI, JetBrains Mono for code/transcripts
- Design: Dark mode with professional operations console aesthetic
- Safety: Always require human approval for bookings/orders
