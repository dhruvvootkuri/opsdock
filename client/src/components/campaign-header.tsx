import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Play, Phone, Settings, GraduationCap,
  Zap, Building2, Briefcase, Utensils, Rocket,
  AlertTriangle, Clock, MessageSquare, ShoppingCart,
  HeartHandshake, Search, Megaphone, Wrench
} from "lucide-react";
import type { Campaign } from "@shared/schema";
import { WORKFLOW_LABELS, type WorkflowType } from "@/lib/types";

interface CampaignHeaderProps {
  campaign: Campaign | null;
  onStartCampaign?: () => void;
  onRunNextCall?: () => void;
  onNewCampaign?: () => void;
  onOpenConfig?: () => void;
  onOpenTeachMode?: () => void;
  isRunning?: boolean;
  callsToday?: number;
}

const WORKFLOW_ICONS: Record<string, typeof Building2> = {
  venue: Building2,
  internship: Briefcase,
  food: Utensils,
  sales: Megaphone,
  support: HeartHandshake,
  research: Search,
  appointment: Clock,
  survey: MessageSquare,
  procurement: ShoppingCart,
  custom: Wrench,
};

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  planning: { bg: "bg-muted", text: "text-muted-foreground", label: "Planning" },
  active: { bg: "bg-chart-3/15", text: "text-chart-3", label: "Active" },
  paused: { bg: "bg-chart-4/15", text: "text-chart-4", label: "Paused" },
  completed: { bg: "bg-chart-2/15", text: "text-chart-2", label: "Completed" },
};

export function CampaignHeader({
  campaign,
  onStartCampaign,
  onRunNextCall,
  onNewCampaign,
  onOpenConfig,
  onOpenTeachMode,
  isRunning,
  callsToday = 0,
}: CampaignHeaderProps) {
  const isOutsideCallHours = campaign ? (() => {
    const hour = new Date().getHours();
    return hour < campaign.callHoursStart || hour >= campaign.callHoursEnd;
  })() : false;

  const isAtCallLimit = campaign ? callsToday >= campaign.maxCallsPerDay : false;

  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3 border-b bg-background flex-wrap">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary/10">
            <Zap className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight" data-testid="text-app-title">OpsDock</h1>
          </div>
        </div>

        {campaign && (
          <>
            <div className="w-px h-6 bg-border" />
            <div className="flex items-center gap-2">
              {(() => {
                const Icon = WORKFLOW_ICONS[campaign.workflowType] || Wrench;
                return <Icon className="w-4 h-4 text-muted-foreground" />;
              })()}
              <span className="text-sm font-medium truncate max-w-[200px]" data-testid="text-campaign-goal">
                {campaign.goal.length > 40 ? campaign.goal.slice(0, 40) + "..." : campaign.goal}
              </span>
              {(() => {
                const style = STATUS_STYLES[campaign.status] || STATUS_STYLES.planning;
                return (
                  <Badge variant="secondary" className={`text-xs ${style.bg} ${style.text}`} data-testid="badge-campaign-status">
                    {style.label}
                  </Badge>
                );
              })()}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {isOutsideCallHours && (
          <div className="flex items-center gap-1.5 text-xs text-chart-4 mr-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Outside call hours</span>
          </div>
        )}
        {isAtCallLimit && (
          <div className="flex items-center gap-1.5 text-xs text-destructive mr-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Daily limit reached</span>
          </div>
        )}

        {campaign && campaign.status === "planning" && (
          <Button size="sm" onClick={onStartCampaign} data-testid="button-start-campaign">
            <Play className="w-3.5 h-3.5 mr-1.5" />
            Start Campaign
          </Button>
        )}

        {campaign && campaign.status === "active" && (
          <Button
            size="sm"
            onClick={onRunNextCall}
            disabled={isAtCallLimit || isRunning}
            data-testid="button-run-next-call"
          >
            <Phone className="w-3.5 h-3.5 mr-1.5" />
            {isRunning ? "Calling..." : isOutsideCallHours ? "Run Call (After Hours)" : "Run Next Call"}
          </Button>
        )}

        <Button size="sm" variant="secondary" onClick={onNewCampaign} data-testid="button-new-campaign">
          <Rocket className="w-3.5 h-3.5 mr-1.5" />
          New
        </Button>

        <Button size="sm" variant="secondary" onClick={onOpenTeachMode} data-testid="button-teach-mode">
          <GraduationCap className="w-3.5 h-3.5 mr-1.5" />
          Teach
        </Button>

        <Button size="icon" variant="secondary" onClick={onOpenConfig} data-testid="button-config">
          <Settings className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
