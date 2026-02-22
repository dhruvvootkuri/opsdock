# OpsDock

**OpsDock** is a chat-native mission control widget for managing real-world call operations. Built as an MCP (Model Context Protocol) App, it allows you to create campaigns to book venues, perform internship outreach, or order food—complete with AI-powered call scripts, a live timeline, and human-in-the-loop approval gates.

## Features

- **Call Campaigns**: Create automated campaigns for venue booking, internships, and food orders.
- **Interactive AI Phone Calls**: Integrates Twilio and ElevenLabs for real, interactive voice conversations. Includes a fallback to simulation.
- **Mission Control Dashboard**: A specialized 4-panel UI:
  1. **Call Plan (Left)**: Multi-step plans with branching logic.
  2. **Targets (Center-Left)**: Track prospects with status badges.
  3. **Live Timeline (Center-Right)**: Monitor live calls with expandable transcripts and real-time AI recommendations.
  4. **Approvals Queue (Right)**: Human-in-the-loop authorization for sensitive actions like finalizing a booking or processing a payment.
- **ChatGPT MCP Integration**: Fully supports `mcp-use` SDK, allowing the widget to be operated directly from a ChatGPT conversational UI.

## Architecture

- **Frontend**: React + TypeScript + Tailwind CSS + shadcn/ui + Vite
- **Backend**: Express + TypeScript + Drizzle ORM + PostgreSQL
- **AI Engine**: OpenAI via Replit AI Integrations
- **Calling**: Twilio (voice bridging) + ElevenLabs (Text-to-Speech)
- **MCP Server**: Built-in MCP Server with SSE transport to stream updates to the AI model.

## Setup & Installation

### Prerequisites
- Node.js (v20+)
- PostgreSQL Database

### Process

1. **Clone and Install**
   ```bash
   git clone <your-repo> opsdock
   cd opsdock
   npm install
   ```

2. **Environment Variables**
   Create a `.env` file in the root directory:
   ```env
   # Mandatory
   DATABASE_URL="postgresql://user:pass@localhost:5432/opsdock"
   SESSION_SECRET="your-super-secret-key"
   
   # AI Integration
   AI_INTEGRATIONS_OPENAI_API_KEY="your-openai-api-key"
   
   # Optional: Real Phone Call Setup (Twilio & ElevenLabs)
   TWILIO_ACCOUNT_SID="your-twilio-sid"
   TWILIO_AUTH_TOKEN="your-twilio-auth-token"
   TWILIO_PHONE_NUMBER="+1234567890"        # E.164 format
   ELEVENLABS_API_KEY="your-elevenlabs-key" # For realistic TTS voices
   ```
   *Note: If Twilio integration is omitted, OpsDock falls back to simulating call outcomes.*

3. **Database Setup**
   Push the schema to your database:
   ```bash
   npm run db:push
   ```

4. **Run Development Server**
   Start the frontend (Vite) and backend (Express) concurrently:
   ```bash
   npm run dev
   ```

## Usage & Demo

### Running a Campaign
1. Open the OpsDock UI in your browser (defaults to `http://localhost:5000`).
2. Click **New** to create a campaign (e.g., "Book a 30-person venue in Berkeley under $4,000").
3. Review the auto-generated Call Plan, initial Targets, and Call Scripts.
4. Click **Run Next Call** to initiate outreach. You will see live transcribing and events populate the **Live Timeline**.
5. Once a target negotiates a deal or requires final payment, check the **Approvals Queue** to *Approve* or *Reject* the action.

### Teach Mode
Click the **Teach** button on the dashboard to build custom playbooks. You can specify constraints (e.g., What counts as success? What concessions can I offer? When should I escalate?) to guide the AI for future calls.

### ChatGPT MCP Integration
OpsDock is built to be an MCP tool. To run it inside ChatGPT:
1. Ensure the backend is deployed and the MCP Server is active (e.g., exposed via `/mcp/sse`).
2. Register the tool definitions (`create_campaign`, `run_next_call`, `approve_action`, etc.) with your ChatGPT/MCP setup.
3. Once registered, you can direct ChatGPT to "Book a venue..." and the OpsDock UI widget will render directly in the chat, enabling tool calls and live state synchronization.

## License
MIT
