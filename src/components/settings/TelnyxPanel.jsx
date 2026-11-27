import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Phone, Plus, Check, Loader2, Copy, RefreshCw, AlertTriangle, ExternalLink, MessageSquare, Mic, ListChecks, FileText } from "lucide-react";
import { testTelnyxConnection, listTelnyxNumbers, getTelnyxWebhookUrl, generateWebhookToken } from "@/lib/telnyx";

export default function TelnyxPanel() {
  const { user } = useAuth();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  // Form state
  const [apiKey, setApiKey] = useState("");
  const [webhookToken, setWebhookToken] = useState("");
  const [recordingEnabled, setRecordingEnabled] = useState(true);
  const [transcriptionEnabled, setTranscriptionEnabled] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [autoTodos, setAutoTodos] = useState(true);
  const [autoActivities, setAutoActivities] = useState(true);
  const [phoneNumbers, setPhoneNumbers] = useState([]);

  useEffect(() => {
    if (user?.id) loadConfig();
  }, [user?.id]);

  const loadConfig = async () => {
    setLoading(true);
    try {
      // Only the user's OWN config — each person connects their own Telnyx account.
      const configs = await base44.entities.TelnyxConfig.filter({ created_by_id: user?.id });
      if (configs && configs.length > 0) {
        const c = configs[0];
        setConfig(c);
        setApiKey(c.api_key || "");
        setWebhookToken(c.webhook_token || "");
        setRecordingEnabled(c.recording_enabled ?? true);
        setTranscriptionEnabled(c.transcription_enabled ?? true);
        setSmsEnabled(c.sms_enabled ?? true);
        setAutoTodos(c.auto_create_todos ?? true);
        setAutoActivities(c.auto_create_activities ?? true);
        setPhoneNumbers(c.phone_numbers || []);
      }
    } catch (e) {}
    setLoading(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      const data = {
        label: "Telnyx",
        api_key: apiKey,
        webhook_token: webhookToken,
        recording_enabled: recordingEnabled,
        transcription_enabled: transcriptionEnabled,
        sms_enabled: smsEnabled,
        auto_create_todos: autoTodos,
        auto_create_activities: autoActivities,
        phone_numbers: phoneNumbers,
        connection_status: config?.connection_status || "disconnected",
      };
      if (config?.id) {
        await base44.entities.TelnyxConfig.update(config.id, data);
      } else {
        const created = await base44.entities.TelnyxConfig.create(data);
        setConfig(created);
      }
    } catch (e) {}
    setSaving(false);
  };

  const testConnection = async () => {
    await save();
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testTelnyxConnection();
      setTestResult(result);
      if (result.connected) {
        setPhoneNumbers(result.numbers || []);
        setConfig(c => ({ ...c, connection_status: "connected" }));
      }
    } catch (e) {
      setTestResult({ success: false, error: e?.response?.data?.error || e.message });
    }
    setTesting(false);
  };

  const copyWebhookUrl = () => {
    const url = getTelnyxWebhookUrl(webhookToken);
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isConnected = config?.connection_status === "connected";

  if (loading) {
    return (
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm flex items-center justify-center min-h-[200px]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Connection status banner */}
      <div className={`rounded-2xl p-5 border shadow-sm ${isConnected ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900" : "bg-card border-border"}`}>
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${isConnected ? "bg-emerald-100 dark:bg-emerald-900/40" : "bg-muted"}`}>
            <Phone className={`w-6 h-6 ${isConnected ? "text-emerald-600" : "text-muted-foreground"}`} />
          </div>
          <div className="flex-1">
            <p className="font-semibold">{isConnected ? "Telnyx Connected" : "Telnyx Not Connected"}</p>
            <p className="text-sm text-muted-foreground">
              {isConnected
                ? `${phoneNumbers.length || 0} phone number${phoneNumbers.length === 1 ? "" : "s"} active`
                : "Add your API key and test the connection to enable calling, SMS, and voicemail."}
            </p>
          </div>
          {isConnected && config?.last_event_at && (
            <span className="text-xs text-muted-foreground hidden sm:block">
              Last event: {new Date(config.last_event_at).toLocaleString()}
            </span>
          )}
        </div>
      </div>

      {/* Per-user privacy note */}
      <p className="text-[11px] text-muted-foreground bg-primary/5 border border-primary/20 rounded-xl px-3 py-2">
        <b>Private to you.</b> Your Telnyx account, API key, and phone numbers are used only on your behalf — no other user or teammate can see or use them. Every teammate connects their own.
      </p>

      {/* Setup guide (shown when not connected) */}
      {!isConnected && (
        <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-2xl p-5 space-y-3">
          <p className="text-sm font-semibold flex items-center gap-2"><FileText className="w-4 h-4 text-blue-600" /> How to connect Telnyx</p>
          <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal list-inside">
            <li>Create a Telnyx account at <a href="https://telnyx.com" target="_blank" rel="noopener" className="text-blue-600 hover:underline inline-flex items-center gap-0.5">telnyx.com <ExternalLink className="w-3 h-3" /></a></li>
            <li>Buy a phone number (SMS + voice capable)</li>
            <li>Generate an API key in Telnyx Dashboard → API Keys</li>
            <li>Paste the API key below and click "Test & Save"</li>
            <li>Copy the Webhook URL below. In Telnyx Dashboard → Webhooks → Add Webhook, paste it as the URL for message.received, call.hangup, call.recording.* and call.transcription.* events</li>
          </ol>
        </div>
      )}

      {/* API Key */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Telnyx API Key</label>
          <div className="flex gap-2">
            <input
              type={showApiKey ? "text" : "password"}
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder="KEY0123456789..."
              className="flex-1 px-3 py-2.5 bg-background border border-border rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button onClick={() => setShowApiKey(!showApiKey)} className="px-3 py-2.5 border border-border rounded-xl text-xs text-muted-foreground hover:bg-muted">
              {showApiKey ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {/* Webhook URL */}
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Webhook URL — paste this in Telnyx Dashboard → Webhooks</label>
          <div className="flex gap-2">
            <input
              readOnly
              value={getTelnyxWebhookUrl(webhookToken)}
              className="flex-1 px-3 py-2.5 bg-muted border border-border rounded-xl text-xs font-mono text-muted-foreground"
            />
            <button onClick={copyWebhookUrl} className="px-3 py-2.5 border border-border rounded-xl text-xs hover:bg-muted flex items-center gap-1">
              {copied ? <><Check className="w-3 h-3 text-emerald-600" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
            </button>
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            <input
              value={webhookToken}
              onChange={e => setWebhookToken(e.target.value)}
              placeholder="Webhook verification token (auto-generated)"
              className="flex-1 px-2 py-1 bg-background border border-border rounded-lg text-xs font-mono"
            />
            <button onClick={() => setWebhookToken(generateWebhookToken())} className="px-2 py-1 text-xs border border-border rounded-lg hover:bg-muted flex items-center gap-1">
              <RefreshCw className="w-3 h-3" /> New
            </button>
          </div>
        </div>

        {/* Test result */}
        {testResult && (
          <div className={`p-3 rounded-lg text-sm ${testResult.success ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 border border-emerald-200 dark:border-emerald-900" : "bg-destructive/10 text-destructive border border-destructive/20"}`}>
            {testResult.success ? (
              <span className="flex items-center gap-2"><Check className="w-4 h-4" /> Connected! Found {testResult.numbers?.length || 0} phone number(s).</span>
            ) : (
              <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {testResult.error || "Connection failed"}</span>
            )}
          </div>
        )}

        <button
          onClick={testConnection}
          disabled={testing || !apiKey}
          className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-3 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Phone className="w-4 h-4" />}
          {testing ? "Testing…" : "Test & Save Connection"}
        </button>
      </div>

      {/* Phone numbers */}
      {phoneNumbers.length > 0 && (
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase">Telnyx Phone Numbers</p>
          {phoneNumbers.map((n, i) => (
            <div key={i} className="flex items-center gap-2 p-2.5 bg-muted/40 rounded-lg">
              <Phone className="w-4 h-4 text-primary flex-shrink-0" />
              <span className="text-sm font-medium flex-1">{n.number}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${n.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                {n.status || "active"}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Automation settings */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-3">
        <p className="text-xs font-semibold text-muted-foreground uppercase">Incoming Communication Settings</p>
        <p className="text-xs text-muted-foreground">When texts, calls, or voicemails arrive via Telnyx, automatically:</p>

        <ToggleRow
          icon={FileText}
          label="Create Activity records"
          description="Log each incoming SMS/call/voicemail on the contact's timeline"
          checked={autoActivities}
          onChange={setAutoActivities}
        />
        <ToggleRow
          icon={ListChecks}
          label="Create follow-up TodoItems"
          description="Add a task to your Today list for each incoming message or missed call"
          checked={autoTodos}
          onChange={setAutoTodos}
        />

        <div className="border-t border-border pt-3 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase">Feature Toggles</p>
          <ToggleRow icon={MessageSquare} label="SMS" description="Receive incoming text messages" checked={smsEnabled} onChange={setSmsEnabled} />
          <ToggleRow icon={Mic} label="Call Recording" description="Automatically record incoming and outgoing calls" checked={recordingEnabled} onChange={setRecordingEnabled} />
          <ToggleRow icon={FileText} label="Auto-Transcription" description="Transcribe call recordings using AI (Whisper)" checked={transcriptionEnabled} onChange={setTranscriptionEnabled} />
        </div>
      </div>

      {/* Save button */}
      <button
        onClick={save}
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-3 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
        {saving ? "Saving…" : "Save Settings"}
      </button>
    </div>
  );
}

function ToggleRow({ icon: Icon, label, description, checked, onChange }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${checked ? "bg-primary" : "bg-muted"}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${checked ? "translate-x-4" : ""}`} />
      </button>
    </label>
  );
}