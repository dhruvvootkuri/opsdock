import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Phone, ArrowRight, GitBranch, AlertTriangle, 
  CheckCircle2, MessageSquare, DollarSign, RotateCcw 
} from "lucide-react";
import type { CallPlanStep } from "@shared/schema";

interface CallPlanPanelProps {
  steps: CallPlanStep[];
  currentStep?: number;
}

const STEP_ICONS: Record<string, typeof Phone> = {
  call: Phone,
  negotiate: DollarSign,
  followup: RotateCcw,
  branch: GitBranch,
  escalate: AlertTriangle,
  confirm: CheckCircle2,
  message: MessageSquare,
};

function getStepIcon(action: string) {
  const key = action.toLowerCase();
  for (const [k, Icon] of Object.entries(STEP_ICONS)) {
    if (key.includes(k)) return Icon;
  }
  return ArrowRight;
}

export function CallPlanPanel({ steps, currentStep = -1 }: CallPlanPanelProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-1 px-4 py-3 border-b">
        <h3 className="text-sm font-semibold tracking-tight" data-testid="text-call-plan-title">Call Plan</h3>
        <Badge variant="secondary" className="text-xs" data-testid="badge-step-count">
          {steps.length} steps
        </Badge>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-1">
          {steps.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground text-sm">
              <GitBranch className="w-8 h-8 mb-2 opacity-40" />
              <p>No call plan yet</p>
              <p className="text-xs mt-1">Start a campaign to generate one</p>
            </div>
          ) : (
            steps.map((step, idx) => {
              const Icon = getStepIcon(step.action);
              const isActive = idx === currentStep;
              const isPast = idx < currentStep;

              return (
                <div key={step.id} className="relative" data-testid={`step-${step.id}`}>
                  {idx < steps.length - 1 && (
                    <div className={`absolute left-[19px] top-[36px] w-[2px] h-[calc(100%-8px)] ${isPast ? "bg-primary/30" : "bg-border"}`} />
                  )}
                  <div className={`flex items-start gap-3 p-2.5 rounded-md transition-colors ${
                    isActive ? "bg-primary/8" : ""
                  }`}>
                    <div className={`flex items-center justify-center w-[22px] h-[22px] rounded-full mt-0.5 shrink-0 ${
                      isActive ? "bg-primary text-primary-foreground" :
                      isPast ? "bg-primary/20 text-primary" :
                      "bg-muted text-muted-foreground"
                    }`}>
                      <Icon className="w-3 h-3" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm leading-snug ${isActive ? "font-medium" : ""}`}>{step.action}</p>
                      {step.condition && (
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                          <GitBranch className="w-3 h-3 shrink-0" />
                          <span className="truncate">If: {step.condition}</span>
                        </p>
                      )}
                      {step.fallback && (
                        <p className="text-xs text-chart-4 mt-0.5 flex items-center gap-1">
                          <RotateCcw className="w-3 h-3 shrink-0" />
                          <span className="truncate">Else: {step.fallback}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
