import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  CheckCircle2, XCircle, RotateCcw, AlertTriangle,
  ShieldCheck, Clock, ArrowUpRight
} from "lucide-react";
import type { Approval } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";

interface ApprovalsPanelProps {
  approvals: Approval[];
  onApprove?: (id: number) => void;
  onReject?: (id: number) => void;
}

const ACTION_CONFIGS: Record<string, { icon: typeof CheckCircle2; color: string }> = {
  approve_booking: { icon: CheckCircle2, color: "text-chart-3" },
  approve_followup: { icon: RotateCcw, color: "text-chart-2" },
  retry_call: { icon: RotateCcw, color: "text-chart-4" },
  escalate: { icon: AlertTriangle, color: "text-destructive" },
  approve_order: { icon: ShieldCheck, color: "text-chart-3" },
  negotiate: { icon: ArrowUpRight, color: "text-chart-5" },
};

export function ApprovalsPanel({ approvals, onApprove, onReject }: ApprovalsPanelProps) {
  const pending = approvals.filter(a => a.status === "pending");
  const resolved = approvals.filter(a => a.status !== "pending");

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-1 px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold tracking-tight" data-testid="text-approvals-title">Approvals</h3>
          {pending.length > 0 && (
            <div className="flex items-center justify-center w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
              {pending.length}
            </div>
          )}
        </div>
        <Badge variant="secondary" className="text-xs">
          {pending.length} pending
        </Badge>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {approvals.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground text-sm">
              <ShieldCheck className="w-8 h-8 mb-2 opacity-40" />
              <p>No approvals needed</p>
              <p className="text-xs mt-1">Actions will appear here</p>
            </div>
          ) : (
            <>
              {pending.map((approval) => {
                const config = ACTION_CONFIGS[approval.actionType] || { icon: Clock, color: "text-muted-foreground" };
                const Icon = config.icon;

                return (
                  <div
                    key={approval.id}
                    className="p-3 rounded-md bg-card border border-primary/10"
                    data-testid={`approval-${approval.id}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className={`mt-0.5 ${config.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{approval.description}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {approval.actionType.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      <Button
                        size="sm"
                        onClick={() => onApprove?.(approval.id)}
                        className="flex-1"
                        data-testid={`button-approve-${approval.id}`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onReject?.(approval.id)}
                        className="flex-1"
                        data-testid={`button-reject-${approval.id}`}
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" />
                        Reject
                      </Button>
                    </div>
                  </div>
                );
              })}
              {resolved.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs text-muted-foreground px-1 mb-2">Resolved</p>
                  {resolved.map((approval) => (
                    <div
                      key={approval.id}
                      className="flex items-center gap-2.5 p-2.5 rounded-md opacity-60"
                      data-testid={`approval-resolved-${approval.id}`}
                    >
                      {approval.status === "approved" ? (
                        <CheckCircle2 className="w-4 h-4 text-chart-3 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-destructive shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs truncate">{approval.description}</p>
                      </div>
                      <Badge variant="secondary" className="text-[10px]">
                        {approval.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
