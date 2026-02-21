import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { 
  Building2, Phone, MapPin, Users, Search, 
  Plus, ChevronRight, Utensils, Briefcase 
} from "lucide-react";
import type { Target } from "@shared/schema";
import { TARGET_STATUS_COLORS } from "@/lib/types";

interface TargetsPanelProps {
  targets: Target[];
  workflowType: string;
  onSearchTargets?: () => void;
}

const WORKFLOW_ICONS: Record<string, typeof Building2> = {
  venue: Building2,
  internship: Briefcase,
  food: Utensils,
};

export function TargetsPanel({ targets, workflowType, onSearchTargets }: TargetsPanelProps) {
  const Icon = WORKFLOW_ICONS[workflowType] || Building2;
  const pending = targets.filter(t => t.status === "pending").length;
  const completed = targets.filter(t => ["success", "called"].includes(t.status)).length;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-1 px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold tracking-tight" data-testid="text-targets-title">Targets</h3>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{completed}/{targets.length}</span>
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={onSearchTargets} data-testid="button-search-targets">
          <Search className="w-3.5 h-3.5 mr-1.5" />
          Add
        </Button>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-1.5">
          {targets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground text-sm">
              <Icon className="w-8 h-8 mb-2 opacity-40" />
              <p>No targets added</p>
              <p className="text-xs mt-1">Search to find targets</p>
            </div>
          ) : (
            targets.map((target) => (
              <div
                key={target.id}
                className="flex items-center gap-3 p-2.5 rounded-md hover-elevate cursor-default"
                data-testid={`target-${target.id}`}
              >
                <div className="flex items-center justify-center w-8 h-8 rounded-md bg-muted shrink-0">
                  <Icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{target.name}</p>
                  {target.details && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{target.details}</p>
                  )}
                </div>
                <Badge
                  variant="secondary"
                  className={`text-xs shrink-0 ${TARGET_STATUS_COLORS[target.status] || ""}`}
                  data-testid={`badge-target-status-${target.id}`}
                >
                  {target.status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
