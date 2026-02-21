import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

import { CampaignHeader } from "@/components/campaign-header";
import { CallPlanPanel } from "@/components/call-plan-panel";
import { TargetsPanel } from "@/components/targets-panel";
import { TimelinePanel } from "@/components/timeline-panel";
import { ApprovalsPanel } from "@/components/approvals-panel";
import { NewCampaignDialog } from "@/components/new-campaign-dialog";
import { TeachModeDialog } from "@/components/teach-mode-dialog";
import { ConfigPanel } from "@/components/config-panel";
import { Skeleton } from "@/components/ui/skeleton";

import type { CampaignWithRelations } from "@shared/schema";

export default function Dashboard() {
  const { toast } = useToast();
  const [activeCampaignId, setActiveCampaignId] = useState<number | null>(null);
  const [newCampaignOpen, setNewCampaignOpen] = useState(false);
  const [teachModeOpen, setTeachModeOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [isCallActive, setIsCallActive] = useState(false);

  const { data: campaigns, isLoading: campaignsLoading } = useQuery<any[]>({
    queryKey: ["/api/campaigns"],
  });

  const { data: campaign, isLoading: campaignLoading } = useQuery<CampaignWithRelations>({
    queryKey: ["/api/campaigns", activeCampaignId],
    enabled: !!activeCampaignId,
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (campaigns && campaigns.length > 0 && !activeCampaignId) {
      setActiveCampaignId(campaigns[0].id);
    }
  }, [campaigns, activeCampaignId]);

  const startCampaign = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/campaigns/${activeCampaignId}/start`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Campaign started!", description: "Ready to make calls." });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", activeCampaignId] });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to start campaign.", variant: "destructive" });
    },
  });

  const runNextCall = useMutation({
    mutationFn: async () => {
      setIsRunning(true);
      setIsCallActive(true);
      setLiveTranscript("");
      const res = await apiRequest("POST", `/api/campaigns/${activeCampaignId}/run-next-call`, { force: true });
      return res.json();
    },
    onSuccess: (data) => {
      setIsRunning(false);
      setIsCallActive(false);
      setLiveTranscript("");
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", activeCampaignId] });

      if (data.followUpMessage) {
        toast({
          title: "Call completed",
          description: data.followUpMessage,
        });
      }
    },
    onError: () => {
      setIsRunning(false);
      setIsCallActive(false);
      toast({ title: "Error", description: "Failed to run call.", variant: "destructive" });
    },
  });

  const approveAction = useMutation({
    mutationFn: async (approvalId: number) => {
      const res = await apiRequest("POST", `/api/approvals/${approvalId}/approve`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Approved" });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", activeCampaignId] });
    },
  });

  const rejectAction = useMutation({
    mutationFn: async (approvalId: number) => {
      const res = await apiRequest("POST", `/api/approvals/${approvalId}/reject`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Rejected" });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", activeCampaignId] });
    },
  });

  const searchTargets = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/campaigns/${activeCampaignId}/search-targets`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Targets found", description: `Added ${data.added} new targets.` });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", activeCampaignId] });
    },
  });

  const callsToday = campaign?.timeline?.filter(e => {
    const d = new Date(e.createdAt);
    const today = new Date();
    return d.toDateString() === today.toDateString() && e.type.includes("call");
  }).length || 0;

  useEffect(() => {
    if (!activeCampaignId || !isRunning) return;

    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", activeCampaignId] });
    }, 2000);

    return () => clearInterval(interval);
  }, [activeCampaignId, isRunning]);

  const currentStep = campaign?.timeline ? 
    Math.min(campaign.timeline.filter(e => e.type.includes("call")).length, (campaign.callPlan?.length || 1) - 1) : -1;

  if (campaignsLoading) {
    return (
      <div className="h-full flex flex-col">
        <div className="px-4 py-3 border-b">
          <Skeleton className="h-8 w-64" />
        </div>
        <div className="flex-1 grid grid-cols-4 gap-0">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="border-r last:border-r-0 p-4 space-y-3">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col" data-testid="dashboard">
      <CampaignHeader
        campaign={campaign || null}
        onStartCampaign={() => startCampaign.mutate()}
        onRunNextCall={() => runNextCall.mutate()}
        onNewCampaign={() => setNewCampaignOpen(true)}
        onOpenConfig={() => setConfigOpen(true)}
        onOpenTeachMode={() => setTeachModeOpen(true)}
        isRunning={isRunning}
        callsToday={callsToday}
      />

      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 min-h-0">
        <div className="border-r min-h-0 overflow-hidden">
          <CallPlanPanel
            steps={campaign?.callPlan || []}
            currentStep={currentStep}
          />
        </div>
        <div className="border-r min-h-0 overflow-hidden">
          <TargetsPanel
            targets={campaign?.targets || []}
            workflowType={campaign?.workflowType || "venue"}
            onSearchTargets={() => searchTargets.mutate()}
          />
        </div>
        <div className="border-r min-h-0 overflow-hidden">
          <TimelinePanel
            events={campaign?.timeline || []}
            isCallActive={isCallActive}
            liveTranscript={liveTranscript}
          />
        </div>
        <div className="min-h-0 overflow-hidden">
          <ApprovalsPanel
            approvals={campaign?.approvals || []}
            onApprove={(id) => approveAction.mutate(id)}
            onReject={(id) => rejectAction.mutate(id)}
          />
        </div>
      </div>

      <NewCampaignDialog
        open={newCampaignOpen}
        onOpenChange={setNewCampaignOpen}
        onCampaignCreated={(id) => setActiveCampaignId(id)}
      />

      <TeachModeDialog
        open={teachModeOpen}
        onOpenChange={setTeachModeOpen}
      />

      <ConfigPanel
        open={configOpen}
        onClose={() => setConfigOpen(false)}
      />
    </div>
  );
}
