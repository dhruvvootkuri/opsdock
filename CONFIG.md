# OpsDock Configuration Guide

## Architecture Overview

OpsDock consists of:
1. **Widget Frontend** (React) - Mission control dashboard UI
2. **MCP App Server** (Express) - Exposes tools and manages campaign state
3. **AI Engine** (OpenAI GPT-5.2 via Replit AI Integrations) - Script generation and call summarization

## Current Development Setup (Replit)

### Environment Variables (Auto-configured)
- `AI_INTEGRATIONS_OPENAI_API_KEY` - Provided by Replit AI Integrations
- `AI_INTEGRATIONS_OPENAI_BASE_URL` - Provided by Replit AI Integrations
- `DATABASE_URL` - PostgreSQL connection string
- `SESSION_SECRET` - Session encryption key

### Optional: Real Calling Integration

To enable real phone calls (currently using simulated outcomes):

#### Twilio Setup
Set these environment variables:
- `TWILIO_ACCOUNT_SID` - Your Twilio Account SID
- `TWILIO_AUTH_TOKEN` - Your Twilio Auth Token
- `TWILIO_PHONE_NUMBER` - Your Twilio phone number (E.164 format)

#### ElevenLabs Setup
- `ELEVENLABS_API_KEY` - Your ElevenLabs API key

These can be configured in the app's Settings panel (gear icon) or as environment secrets.

## Manufact MCP Cloud Deployment

### What moves to MCP Cloud:
1. **MCP Server** (`server/`) - The Express backend with all API routes
2. **Tool Definitions** - `create_campaign`, `generate_script`, `run_next_call`, `approve_action`, `search_targets`
3. **Widget Bundle** - The React frontend compiled as a standalone widget

### Deployment Steps:
1. Build the frontend: `npm run build`
2. Package the MCP server with the mcp-use SDK
3. Configure tool registrations for ChatGPT integration
4. Set environment variables in MCP Cloud dashboard
5. Register the MCP App with your ChatGPT plugin

### MCP App Bridge APIs Used:
- `useCallTool()` - Triggers server-side tool calls
- `state/setState` - Shared state between widget and model
- `sendFollowUpMessage()` - Sends results back into chat

### Database:
- PostgreSQL (currently Neon-backed via Replit)
- For production: Use a managed PostgreSQL service
- Schema auto-migrates via Drizzle ORM (`npm run db:push`)

## Safety Controls

These are configurable per-campaign:
- **Max calls per day**: Default 10, configurable 1-30
- **Call hours**: Default 9 AM - 5 PM local time
- **No autopilot purchases**: Booking/ordering always requires human approval
- **Escalation gates**: Configurable via Teach Mode playbooks
