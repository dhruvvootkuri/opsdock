import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Rocket, Clock, Phone, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useMutation } from "@tanstack/react-query";

interface NewCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCampaignCreated?: (campaignId: number) => void;
}

export function NewCampaignDialog({ open, onOpenChange, onCampaignCreated }: NewCampaignDialogProps) {
  const { toast } = useToast();
  const [goal, setGoal] = useState("");
  const [constraints, setConstraints] = useState("");
  const [workflowType, setWorkflowType] = useState("venue");
  const [maxCalls, setMaxCalls] = useState([10]);
  const [callHoursStart, setCallHoursStart] = useState(9);
  const [callHoursEnd, setCallHoursEnd] = useState(17);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/campaigns", {
        goal,
        constraints,
        workflowType,
        maxCallsPerDay: maxCalls[0],
        callHoursStart,
        callHoursEnd,
      });
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Campaign created!", description: "Your call plan has been generated." });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      onCampaignCreated?.(data.id);
      onOpenChange(false);
      setGoal("");
      setConstraints("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create campaign.", variant: "destructive" });
    },
  });

  const GOAL_PLACEHOLDERS: Record<string, string> = {
    venue: "Book a 30-person venue in Berkeley under $4,000 for March 20",
    internship: "Reach out to 15 tech companies in SF for summer internship positions",
    food: "Order catering for 50 people, Mediterranean cuisine, under $500",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary/10">
              <Rocket className="w-4 h-4 text-primary" />
            </div>
            <div>
              <DialogTitle>New Campaign</DialogTitle>
              <DialogDescription>
                Define your goal and let OpsDock handle the calls
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Workflow Type</Label>
            <Select value={workflowType} onValueChange={setWorkflowType}>
              <SelectTrigger data-testid="select-campaign-workflow">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="venue">Venue Hunter + Negotiation</SelectItem>
                <SelectItem value="internship">Internship Outreach Sprint</SelectItem>
                <SelectItem value="food">Food Order Operator</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="campaign-goal">Goal</Label>
            <Textarea
              id="campaign-goal"
              placeholder={GOAL_PLACEHOLDERS[workflowType]}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              data-testid="input-campaign-goal"
              className="resize-none"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="campaign-constraints">Constraints</Label>
            <Textarea
              id="campaign-constraints"
              placeholder="e.g., Must have parking, AV equipment, wheelchair accessible..."
              value={constraints}
              onChange={(e) => setConstraints(e.target.value)}
              data-testid="input-campaign-constraints"
              className="resize-none"
              rows={2}
            />
          </div>

          <div className="p-3 rounded-md bg-muted/50 space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Shield className="w-4 h-4 text-muted-foreground" />
              Safety Controls
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-1">
                <Label className="text-xs flex items-center gap-1.5">
                  <Phone className="w-3 h-3" />
                  Max calls per day
                </Label>
                <span className="text-xs font-mono text-muted-foreground">{maxCalls[0]}</span>
              </div>
              <Slider
                value={maxCalls}
                onValueChange={setMaxCalls}
                min={1}
                max={30}
                step={1}
                data-testid="slider-max-calls"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                Call hours
              </Label>
              <div className="flex items-center gap-2">
                <Select value={String(callHoursStart)} onValueChange={(v) => setCallHoursStart(Number(v))}>
                  <SelectTrigger className="flex-1" data-testid="select-call-start">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 24 }, (_, i) => (
                      <SelectItem key={i} value={String(i)}>
                        {i === 0 ? "12 AM" : i < 12 ? `${i} AM` : i === 12 ? "12 PM" : `${i - 12} PM`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground">to</span>
                <Select value={String(callHoursEnd)} onValueChange={(v) => setCallHoursEnd(Number(v))}>
                  <SelectTrigger className="flex-1" data-testid="select-call-end">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 24 }, (_, i) => (
                      <SelectItem key={i} value={String(i)}>
                        {i === 0 ? "12 AM" : i < 12 ? `${i} AM` : i === 12 ? "12 PM" : `${i - 12} PM`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!goal || !constraints || mutation.isPending}
            data-testid="button-create-campaign"
          >
            <Rocket className="w-3.5 h-3.5 mr-1.5" />
            {mutation.isPending ? "Creating..." : "Create Campaign"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
