import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GraduationCap, Sparkles, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useMutation } from "@tanstack/react-query";

interface TeachModeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TeachModeDialog({ open, onOpenChange }: TeachModeDialogProps) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [successCriteria, setSuccessCriteria] = useState("");
  const [escalationRules, setEscalationRules] = useState("");
  const [concessions, setConcessions] = useState("");
  const [workflowType, setWorkflowType] = useState("venue");

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/playbooks", {
        name, successCriteria, escalationRules, concessions, workflowType,
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Playbook saved!", description: "Your reusable playbook template has been created." });
      queryClient.invalidateQueries({ queryKey: ["/api/playbooks"] });
      onOpenChange(false);
      setName("");
      setSuccessCriteria("");
      setEscalationRules("");
      setConcessions("");
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to save playbook.", variant: "destructive" });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-8 h-8 rounded-md bg-chart-5/10">
              <GraduationCap className="w-4 h-4 text-chart-5" />
            </div>
            <div>
              <DialogTitle>Teach Mode</DialogTitle>
              <DialogDescription>
                Answer 3 questions to create a reusable playbook template
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="playbook-name">Playbook Name</Label>
            <Input
              id="playbook-name"
              placeholder="e.g., Budget Venue Booking"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="input-playbook-name"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="workflow-type">Workflow Type</Label>
            <Select value={workflowType} onValueChange={setWorkflowType}>
              <SelectTrigger data-testid="select-workflow-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="venue">Venue Hunter</SelectItem>
                <SelectItem value="internship">Internship Outreach</SelectItem>
                <SelectItem value="food">Food Order Operator</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="success-criteria" className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-chart-3" />
              What counts as success?
            </Label>
            <Textarea
              id="success-criteria"
              placeholder="e.g., Venue booked under $4,000 with AV equipment included..."
              value={successCriteria}
              onChange={(e) => setSuccessCriteria(e.target.value)}
              data-testid="input-success-criteria"
              className="resize-none"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="escalation-rules" className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-chart-4" />
              When should I escalate to you?
            </Label>
            <Textarea
              id="escalation-rules"
              placeholder="e.g., If price exceeds $5,000, or if venue requires insurance..."
              value={escalationRules}
              onChange={(e) => setEscalationRules(e.target.value)}
              data-testid="input-escalation-rules"
              className="resize-none"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="concessions" className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-chart-2" />
              What concessions can I offer?
            </Label>
            <Textarea
              id="concessions"
              placeholder="e.g., Flexible on date by +/- 3 days, can pay deposit upfront..."
              value={concessions}
              onChange={(e) => setConcessions(e.target.value)}
              data-testid="input-concessions"
              className="resize-none"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!name || !successCriteria || !escalationRules || !concessions || mutation.isPending}
            data-testid="button-save-playbook"
          >
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {mutation.isPending ? "Saving..." : "Save Playbook"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
