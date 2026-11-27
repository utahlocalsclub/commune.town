import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Phone, Check, Loader2, Copy, RefreshCw, AlertTriangle, ExternalLink, MessageSquare, Mic, ListChecks, FileText, Headphones } from "lucide-react";
import { testTwilioConnection, getTwilioWebhookUrl, generateWebhookToken } from "@/lib/twilio";

export default function TwilioPanel() {
  const { user } = useAuth();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showToken, setShowToken] = useState(false);

  // Form state
  const [accountSid, setAccountSid] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [webhookToken, setWebhookToken] = useState("");
  const [voiceUrl, setVoiceUrl] = useState("");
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
      // Only the user's OWN config — each person connects their own Twilio account.
      const configs = await base44.entities.TwilioConfig.filter({ created_by_id: user?.id });
      if (configs && configs.length > 0) {
        const c = configs[0];
        setConfig(c);
        setAccountSid(c.account_sid || "");
        setAuthToken(c.auth_token || "");
        setWebhookToken(c.webhook_token || "");
        setVoiceUrl(c.voice_url || "");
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
        label: "Twilio",
        account_sid: accountSid,
        auth_token: authToken,
        webhook_token: webhookToken,
        voice_url: voiceUrl,
        recording_enabled: recordingEnabled,
        transcription_enabled: transcriptionEnabled,
        sms_enabled: smsEnabled,
        auto_create_todos: autoTodos,
        auto_create_activities: autoActivities,
        phone_numbers: phoneNumbers,
        connection_status: config?.connection_status || "disconnected",
      };
      if (config?.id) {
        await base44.entities.TwilioConfig.update(config.id, data);
      } else {
        const created = await base44.entities.TwilioConfig.create(data);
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
      const result = await testTwilioConnection();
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
    const url = getTwilioWebhookUrl(webhookToken);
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
            <Headphones className={`w-6 h-6 ${isConnected ? "text-emerald-600" : "text-muted-foreground"}`} />
          </div>
          <div className="flex-1">
            <p className="font-semibold">{isConnected ? "Twilio Connected" : "Twilio Not Connected"}</p>
            <p className="text-sm text-muted-foreground">
              {isConnected
                ? `${phoneNumbers.length || 0} phone number${phoneNumbers.length === 1 ? "" : "s"} active`
                : "Add your Account SID and Auth Token, then test the connection to enable calling and SMS."}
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
        <b>Private to you.</b> Your Twilio account, credentials, and phone numbers are used only on your behalf — no other user or teammate can see or use them. Every teammate connects their own.
      </p>

      {/* Setup guide */}
      {!isConnected && (
        <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-2xl p-5 space-y-3">
          <p className="text-sm font-semibold flex items-center gap-2"><FileText className="w-4 h-4 text-red-600" /> How to connect Twilio</p>
          <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal list-inside">
            <li>Create a Twilio account at <a href="https://twilio.com" target="_blank" rel="noopener" className="text-red-600 hover:underline inline-flex items-center gap-0.5">twilio.com <ExternalLink className="w-3 h-3" /></a></li>
            <li>Buy a phone number with SMS + voice capabilities</li>
            <li>Copy your Account SID and Auth Token from the Twilio Console home page</li>
            <li>Paste them below and click "Test & Save"</li>
            <li>Copy the Webhook URL below. In Twilio Console → Phone Numbers → Active numbers → click your number → set "A Message Comes In" (under Messaging) to Webhook and paste the URL there. If you also want call events logged, set "Call Status Changes" to the same URL.</li>
          </ol>
        </div>
      )}

      {/* Credentials */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Twilio Account SID</label>
          <input
            type="text"
            value={accountSid}
            onChange={e => setAccountSid(e.target.value)}
            placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Twilio Auth Token</label>
          <div className="flex gap-2">
            <input
              type={showToken ? "text" : "password"}
              value={authToken}
              onChange={e => setAuthToken(e.target.value)}
              placeholder="Your Twilio auth token"
              className="flex-1 px-3 py-2.5 bg-background border border-border rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button onClick={() => setShowToken(!showToken)} className="px-3 py-2.5 border border-border rounded-xl text-xs text-muted-foreground hover:bg-muted">
              {showToken ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Voice URL (for outbound calls) — optional</label>
          <input
            type="text"
            value={voiceUrl}
            onChange={e => setVoiceUrl(e.target.value)}
            placeholder="https://your-twiml-app.example/voice.xml"
            className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <p className="text-[10px] text-muted-foreground mt-1">Twilio fetches TwiML from this URL to control outbound calls. SMS works without it.</p>
        </div>

        {/* Webhook URL */}
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Webhook URL — paste this in your Twilio number's messaging webhook</label>
          <div className="flex gap-2">
            <input
              readOnly
              value={getTwilioWebhookUrl(webhookToken)}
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
          disabled={testing || !accountSid || !authToken}
          className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-3 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Headphones className="w-4 h-4" />}
          {testing ? "Testing…" : "Test & Save Connection"}
        </button>
      </div>

      {/* Phone numbers */}
      {phoneNumbers.length > 0 && (
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase">Twilio Phone Numbers</p>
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
        <p className="text-xs text-muted-foreground">When texts or calls arrive via Twilio, automatically:</p>

        <ToggleRow
          icon={FileText}
          label="Create Activity records"
          description="Log each incoming SMS/call on the contact's timeline"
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
          <ToggleRow icon={Mic} label="Call Recording" description="Record incoming and outgoing calls" checked={recordingEnabled} onChange={setRecordingEnabled} />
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