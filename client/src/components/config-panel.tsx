import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Settings, Phone, Mic, Shield,
  CheckCircle2, Zap, RefreshCw
} from "lucide-react";

interface ConfigPanelProps {
  open: boolean;
  onClose: () => void;
}

interface IntegrationStatus {
  twilio: { connected: boolean; phoneNumber: string | null };
  elevenlabs: { connected: boolean; usage: { character_count: number; character_limit: number } | null };
  openai: { connected: boolean };
}

export function ConfigPanel({ open, onClose }: ConfigPanelProps) {
  const [autopilotPurchases, setAutopilotPurchases] = useState(false);

  const { data: status, isLoading, refetch } = useQuery<IntegrationStatus>({
    queryKey: ["/api/integrations/status"],
    enabled: open,
    refetchOnWindowFocus: false,
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" data-testid="config-overlay">
      <div className="bg-background border rounded-lg w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between gap-1 px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-muted-foreground" />
            <h2 className="font-semibold">Configuration</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button size="icon" variant="ghost" onClick={() => refetch()} data-testid="button-refresh-status">
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="secondary" onClick={onClose} data-testid="button-close-config">
              Done
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-5 space-y-5">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-chart-2" />
                    <h3 className="text-sm font-medium">Twilio (Calling)</h3>
                    {status?.twilio.connected ? (
                      <Badge variant="secondary" className="text-xs bg-chart-3/15 text-chart-3" data-testid="badge-twilio-status">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Connected
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-xs" data-testid="badge-twilio-status">Not connected</Badge>
                    )}
                  </div>
                  <div className="pl-6">
                    {status?.twilio.connected ? (
                      <div className="space-y-1">
                        {status.twilio.phoneNumber && (
                          <p className="text-xs text-muted-foreground">
                            Phone: <span className="font-mono text-foreground">{status.twilio.phoneNumber}</span>
                          </p>
                        )}
                        <p className="text-xs text-chart-3">Ready to make real phone calls</p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Connect your Twilio account to make real phone calls. Set up through the integrations panel.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Mic className="w-4 h-4 text-chart-5" />
                    <h3 className="text-sm font-medium">ElevenLabs (Voice)</h3>
                    {status?.elevenlabs.connected ? (
                      <Badge variant="secondary" className="text-xs bg-chart-3/15 text-chart-3" data-testid="badge-elevenlabs-status">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Connected
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-xs" data-testid="badge-elevenlabs-status">Not connected</Badge>
                    )}
                  </div>
                  <div className="pl-6">
                    {status?.elevenlabs.connected ? (
                      <div className="space-y-1">
                        {status.elevenlabs.usage && (
                          <p className="text-xs text-muted-foreground">
                            Credits used: <span className="font-mono text-foreground">
                              {status.elevenlabs.usage.character_count.toLocaleString()} / {status.elevenlabs.usage.character_limit.toLocaleString()}
                            </span>
                          </p>
                        )}
                        <p className="text-xs text-chart-3">AI voice ready for calls</p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Add your ElevenLabs API key to use AI voice. Without it, calls use Twilio's built-in text-to-speech.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-chart-1" />
                    <h3 className="text-sm font-medium">AI (Conversation Engine)</h3>
                    <Badge variant="secondary" className="text-xs bg-chart-3/15 text-chart-3" data-testid="badge-openai-status">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Connected
                    </Badge>
                  </div>
                  <div className="pl-6">
                    <p className="text-xs text-muted-foreground">
                      Using OpenAI via Replit AI Integrations. Handles script generation and call summaries.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-destructive" />
                    <h3 className="text-sm font-medium">Safety Gates</h3>
                  </div>
                  <div className="pl-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm">No autopilot purchases</p>
                        <p className="text-xs text-muted-foreground">Booking/ordering requires manual approval</p>
                      </div>
                      <Switch
                        checked={!autopilotPurchases}
                        onCheckedChange={(v) => setAutopilotPurchases(!v)}
                        data-testid="switch-no-autopilot"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-md bg-muted/50 text-xs text-muted-foreground">
                  {status?.twilio.connected ? (
                    <>
                      <p className="font-medium mb-1">Real Calling Mode</p>
                      <p>Twilio is connected. "Run Next Call" will make real phone calls{status?.elevenlabs.connected ? " using ElevenLabs AI voice" : " using Twilio's built-in text-to-speech"}.</p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium mb-1">Dev Mode Active</p>
                      <p>Running with simulated calls. Connect Twilio to enable real phone calls.</p>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
