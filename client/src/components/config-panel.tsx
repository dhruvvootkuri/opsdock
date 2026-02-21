import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Settings, Phone, Mic, Key, Shield, 
  CheckCircle2, AlertCircle, Zap
} from "lucide-react";

interface ConfigPanelProps {
  open: boolean;
  onClose: () => void;
}

export function ConfigPanel({ open, onClose }: ConfigPanelProps) {
  const [twilioSid, setTwilioSid] = useState("");
  const [twilioToken, setTwilioToken] = useState("");
  const [twilioPhone, setTwilioPhone] = useState("");
  const [elevenLabsKey, setElevenLabsKey] = useState("");
  const [autopilotPurchases, setAutopilotPurchases] = useState(false);

  if (!open) return null;

  const twilioConfigured = twilioSid && twilioToken && twilioPhone;
  const elevenLabsConfigured = !!elevenLabsKey;

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" data-testid="config-overlay">
      <div className="bg-background border rounded-lg w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between gap-1 px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-muted-foreground" />
            <h2 className="font-semibold">Configuration</h2>
          </div>
          <Button size="sm" variant="secondary" onClick={onClose} data-testid="button-close-config">
            Done
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-5 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-chart-2" />
                <h3 className="text-sm font-medium">Twilio (Calling)</h3>
                {twilioConfigured ? (
                  <Badge variant="secondary" className="text-xs bg-chart-3/15 text-chart-3">Connected</Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">Not configured</Badge>
                )}
              </div>
              <div className="space-y-2.5 pl-6">
                <div className="space-y-1">
                  <Label className="text-xs">Account SID</Label>
                  <Input
                    type="password"
                    placeholder="AC..."
                    value={twilioSid}
                    onChange={(e) => setTwilioSid(e.target.value)}
                    data-testid="input-twilio-sid"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Auth Token</Label>
                  <Input
                    type="password"
                    placeholder="Token"
                    value={twilioToken}
                    onChange={(e) => setTwilioToken(e.target.value)}
                    data-testid="input-twilio-token"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Phone Number</Label>
                  <Input
                    placeholder="+1234567890"
                    value={twilioPhone}
                    onChange={(e) => setTwilioPhone(e.target.value)}
                    data-testid="input-twilio-phone"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-chart-5" />
                <h3 className="text-sm font-medium">ElevenLabs (Voice)</h3>
                {elevenLabsConfigured ? (
                  <Badge variant="secondary" className="text-xs bg-chart-3/15 text-chart-3">Connected</Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">Not configured</Badge>
                )}
              </div>
              <div className="pl-6 space-y-1">
                <Label className="text-xs">API Key</Label>
                <Input
                  type="password"
                  placeholder="sk_..."
                  value={elevenLabsKey}
                  onChange={(e) => setElevenLabsKey(e.target.value)}
                  data-testid="input-elevenlabs-key"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-chart-1" />
                <h3 className="text-sm font-medium">AI (Conversation Engine)</h3>
                <Badge variant="secondary" className="text-xs bg-chart-3/15 text-chart-3">Connected</Badge>
              </div>
              <div className="pl-6">
                <p className="text-xs text-muted-foreground">
                  Using Replit AI Integrations (OpenAI GPT-5.2). No additional configuration needed.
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
              <p className="font-medium mb-1">Dev Mode Active</p>
              <p>Running in standalone browser mode. When deployed as an MCP App, the widget will embed directly in ChatGPT and use the host bridge APIs for tool calls and state sharing.</p>
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
