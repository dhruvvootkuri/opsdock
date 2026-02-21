import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import {
  Phone, PhoneOff, PhoneMissed, Clock, CheckCircle2,
  AlertTriangle, MessageSquare, ChevronDown, ChevronUp,
  Activity, Headphones
} from "lucide-react";
import type { TimelineEvent } from "@shared/schema";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";

interface TimelinePanelProps {
  events: TimelineEvent[];
  isCallActive?: boolean;
  liveTranscript?: string;
}

const EVENT_ICONS: Record<string, typeof Phone> = {
  call_started: Phone,
  call_ended: PhoneOff,
  call_failed: PhoneMissed,
  voicemail: MessageSquare,
  negotiation: Activity,
  success: CheckCircle2,
  warning: AlertTriangle,
  scheduled: Clock,
};

const OUTCOME_STYLES: Record<string, string> = {
  success: "text-chart-3",
  connected: "text-chart-3",
  voicemail: "text-muted-foreground",
  busy: "text-chart-4",
  no_answer: "text-muted-foreground",
  declined: "text-destructive",
  interested: "text-chart-2",
  negotiating: "text-chart-5",
  too_expensive: "text-chart-4",
  booked: "text-chart-3",
  initiated: "text-chart-2",
  line_busy: "text-chart-4",
  call_failed: "text-destructive",
  active: "text-chart-2",
  no_answer: "text-muted-foreground",
  call_completed: "text-chart-3",
};

function TimelineEventCard({ event }: { event: TimelineEvent }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = EVENT_ICONS[event.type] || Phone;
  const outcomeStyle = event.outcome ? OUTCOME_STYLES[event.outcome.toLowerCase().replace(/\s+/g, "_")] || "" : "";

  return (
    <div className="relative" data-testid={`timeline-event-${event.id}`}>
      <div className="flex items-start gap-3 p-3 rounded-md bg-card">
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-muted shrink-0 mt-0.5">
          <Icon className="w-4 h-4 text-muted-foreground" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <p className="text-sm font-medium">{event.type.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}</p>
            <span className="text-xs text-muted-foreground shrink-0">
              {event.createdAt ? formatDistanceToNow(new Date(event.createdAt), { addSuffix: true }) : ""}
            </span>
          </div>
          {event.outcome && (
            <Badge variant="secondary" className={`text-xs mt-1.5 ${outcomeStyle}`}>
              {event.outcome}
            </Badge>
          )}
          {event.details && (
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{event.details}</p>
          )}
          {event.recommendation && (
            <div className="mt-2 p-2 rounded bg-primary/5 text-xs">
              <span className="font-medium text-primary">Recommended: </span>
              <span>{event.recommendation}</span>
            </div>
          )}
          {event.transcript && (
            <div className="mt-2">
              <button
                onClick={() => setExpanded(!expanded)}
                className="flex items-center gap-1 text-xs text-muted-foreground cursor-pointer"
                data-testid={`button-expand-transcript-${event.id}`}
              >
                <Headphones className="w-3 h-3" />
                <span>Transcript</span>
                {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              {expanded && (
                <div className="mt-1.5 p-2 rounded bg-muted/50 text-xs leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto">
                  {event.transcript}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TimelinePanel({ events, isCallActive, liveTranscript }: TimelinePanelProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-1 px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold tracking-tight" data-testid="text-timeline-title">Live Timeline</h3>
          {isCallActive && (
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-chart-3 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-chart-3" />
              </span>
              <span className="text-xs text-chart-3 font-medium">Live</span>
            </div>
          )}
        </div>
        <Badge variant="secondary" className="text-xs">
          {events.length} events
        </Badge>
      </div>

      {isCallActive && liveTranscript && (
        <div className="mx-3 mt-3 p-3 rounded-md bg-chart-3/5 border border-chart-3/20">
          <div className="flex items-center gap-2 mb-2">
            <Headphones className="w-3.5 h-3.5 text-chart-3" />
            <span className="text-xs font-medium text-chart-3">Live Transcript</span>
          </div>
          <p className="text-xs leading-relaxed text-foreground/80">{liveTranscript}</p>
        </div>
      )}

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {events.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground text-sm">
              <Activity className="w-8 h-8 mb-2 opacity-40" />
              <p>No activity yet</p>
              <p className="text-xs mt-1">Run a call to see results here</p>
            </div>
          ) : (
            events.map((event) => (
              <TimelineEventCard key={event.id} event={event} />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
