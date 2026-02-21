# OpsDock Demo Script

## What is OpsDock?

OpsDock is a chat-native mission control widget for managing real-world call operations. It lets you create campaigns to book venues, do internship outreach, or order food - with AI-powered call scripts, live timelines, and human-in-the-loop approval gates.

## Quick Demo (Dev Mode - Browser)

### Step 1: View the Pre-loaded Campaign
When you open the app, you'll see a demo campaign already running:
- **Goal**: "Book a 30-person venue in Berkeley under $4,000 for March 20"
- **Status**: Active with 3 calls completed (1 success, 1 negotiating, 1 voicemail)

### Step 2: Review the 4 Panels
1. **Call Plan (Left)**: 6-step plan with branching logic (if voicemail → follow-up, if over budget → negotiate)
2. **Targets (Center-Left)**: 5 venues with color-coded status badges
3. **Live Timeline (Center-Right)**: Call events with expandable transcripts and AI recommendations
4. **Approvals Queue (Right)**: 3 pending actions requiring human approval

### Step 3: Interact with Approvals
- Click "Approve" on the Berkeley Community Center booking ($3,200)
- Click "Approve" on the Hillside Club negotiation
- Watch the timeline update with approval events

### Step 4: Run Next Call
- Click "Run Next Call" button in the header
- Watch as the next pending target gets called
- See the timeline update with the call result
- A toast notification summarizes the outcome with AI-generated recommendations

### Step 5: Create a New Campaign
- Click "New" button
- Select workflow type (Venue / Internship / Food)
- Enter a goal and constraints
- Adjust safety controls (max calls/day, call hours)
- Click "Create Campaign"
- See auto-generated call plan, targets, and script

### Step 6: Try Teach Mode
- Click "Teach" button
- Answer 3 questions:
  1. What counts as success?
  2. When should I escalate?
  3. What concessions can I offer?
- Save as a reusable playbook template

### Step 7: Search for More Targets
- Click "Add" button in the Targets panel
- Additional targets are discovered and added to the list

## ChatGPT MCP Demo Flow

When deployed as an MCP App and running inside ChatGPT:

1. User types: "Book me a 30-person venue in Berkeley under $4,000 for March 20."
2. Widget appears with auto-generated Call Plan and initial Targets list
3. User clicks "Start Campaign" → tool call via useCallTool → UI shows campaign created
4. User clicks "Run Next Call" → tool call → timeline updates with result
5. Widget sends follow-up message into chat summarizing outcome
6. User approves or rejects actions in the widget
7. Model adapts and suggests next steps based on results

## Three Workflow Types

### 1. Venue Hunter + Negotiation
- Find and book venues within budget
- Automated negotiation when over budget
- Hold/booking confirmation flow

### 2. Internship Outreach Sprint
- Reach out to companies about internship positions
- Track application deadlines
- Schedule screening calls

### 3. Food Order Operator
- Order catering within budget
- Handle menu substitutions
- Manage delivery logistics
