import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { Loader2, Save, Check, Send, AlertCircle, Bot } from "lucide-react";
import { CHANNEL_CATALOG, EVENT_CATALOG } from "@/lib/discordChannels";
import { BOT_COMMANDS, interactionsUrl } from "@/lib/discordBot";

export default function DiscordIntegration() {
  const { team } = useWorkspace();
  const teamId = team?.id || null;
  const [config, setConfig] = useState(null);
  const [webhooks, setWebhooks] = useState({});
  const [serverName, setServerName] = useState("");
  const [enabledEvents, setEnabledEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState("");
  const [testResult, setTestResult] = useState({});
  const [error, setError] = useState("");
  const [regBusy, setRegBusy] = useState(false);
  const [regResult, setRegResult] = useState(null);
  const botUrl = interactionsUrl();

  useEffect(() => {
    (async () => {
      try {
        const all = await base44.entities.DiscordConfig.list("-updated_date", 50);
        const match = (all || []).find((c) => (c.team_id || null) === (teamId || null)) || (all || [])[0];
        if (match) {
          setConfig(match);
          setWebhooks(match.channel_webhooks || {});
          setServerName(match.server_name || "");
          setEnabledEvents(match.enabled_events || []);
        }
      } catch (e) {
        setError(e?.message || "Could not load config");
      } finally {
        setLoading(false);
      }
    })();
  }, [teamId]);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const payload = { name: "Discord Config", server_name: serverName, channel_webhooks: webhooks, enabled_events: enabledEvents, active: true, team_id: teamId };
      if (config) {
        const u = await base44.entities.DiscordConfig.update(config.id, payload);
        setConfig(u);
      } else {
        const c = await base44.entities.DiscordConfig.create(payload);
        setConfig(c);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const test = async (key) => {
    setTesting(key);
    try {
      await base44.functions.invoke("discordNotify", {
        channel_key: key,
        title: "✅ Discord connected",
        description: `Test from Commune.town — the **${CHANNEL_CATALOG.find((c) => c.key === key)?.label}** channel is working.`,
        team_id: teamId,
      });
      setTestResult((r) => ({ ...r, [key]: "ok" }));
    } catch (e) {
      setTestResult((r) => ({ ...r, [key]: e?.response?.data?.error || e?.message || "failed" }));
    } finally {
      setTesting("");
    }
  };

  const registerCommands = async () => {
    setRegBusy(true);
    setRegResult(null);
    try {
      const r = await base44.functions.invoke("discordInteractions", { action: "register" });
      setRegResult({ ok: true, msg: `Registered ${r.data?.count || 0} slash commands. Allow ~1 min for Discord to show them.` });
    } catch (e) {
      setRegResult({ ok: false, msg: e?.response?.data?.error || e?.message || "Register failed" });
    } finally {
      setRegBusy(false);
    }
  };

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-5">
      <div className="flex items-center gap-2">
        <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center"><Bot className="w-6 h-6 text-indigo-600" /></div>
        <div>
          <h1 className="text-2xl font-bold">Discord Integration</h1>
          <p className="text-sm text-muted-foreground">Post CRM &amp; marketing events to your Discord server via incoming webhooks.</p>
        </div>
      </div>

      {error && <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg"><AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /><span className="break-words">{error}</span></div>}

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Discord server name</label>
          <input value={serverName} onChange={(e) => setServerName(e.target.value)} placeholder="e.g. Company HQ" className="w-full mt-1 px-2.5 py-2 bg-background border border-border rounded-lg text-sm" />
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">Channel webhook URLs</h2>
        <p className="text-xs text-muted-foreground">In Discord: channel → Edit → Integrations → Webhooks → New Webhook → copy the URL, then paste below.</p>
        {CHANNEL_CATALOG.map((ch) => (
          <div key={ch.key} className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: `#${ch.color.toString(16).padStart(6, "0")}` }} />
            <span className="text-xs font-medium w-40 truncate">{ch.label}</span>
            <input value={webhooks[ch.key] || ""} onChange={(e) => setWebhooks({ ...webhooks, [ch.key]: e.target.value })} placeholder="https://discord.com/api/webhooks/…" className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
            <button onClick={() => test(ch.key)} disabled={!webhooks[ch.key] || testing === ch.key} className="flex items-center gap-1 px-2 py-1.5 border border-border rounded-lg text-xs hover:bg-muted disabled:opacity-50 flex-shrink-0">
              {testing === ch.key ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />} Test
            </button>
            {testResult[ch.key] && <span className={`text-[10px] flex-shrink-0 ${testResult[ch.key] === "ok" ? "text-green-600" : "text-destructive"}`}>{testResult[ch.key] === "ok" ? "Sent ✓" : "Failed"}</span>}
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">Enabled notifications</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          {EVENT_CATALOG.map((ev) => {
            const on = enabledEvents.includes(ev.key);
            return (
              <button key={ev.key} onClick={() => setEnabledEvents((prev) => (on ? prev.filter((k) => k !== ev.key) : [...prev, ev.key]))} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs text-left ${on ? "bg-primary/10 border-primary" : "border-border hover:bg-muted"}`}>
                <span className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${on ? "bg-primary border-primary text-white" : "border-border"}`}>{on && <Check className="w-3 h-3" />}</span>
                <span className="flex-1">{ev.label}</span>
                <span className="text-[10px] text-muted-foreground">→ {CHANNEL_CATALOG.find((c) => c.key === ev.channel)?.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />} {saved ? "Saved" : "Save config"}
      </button>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-semibold text-sm">Bot &amp; slash commands</h2>
          <button onClick={registerCommands} disabled={regBusy} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700 disabled:opacity-50">
            {regBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />} Register commands
          </button>
        </div>
        {regResult && (
          <div className={`text-xs px-3 py-2 rounded-lg ${regResult.ok ? "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400" : "bg-destructive/10 text-destructive"}`}>{regResult.msg}</div>
        )}
        <p className="text-xs text-muted-foreground">Create a Discord app (discord.com/developers/applications), add a Bot, then set these app secrets: <code>DISCORD_BOT_TOKEN</code>, <code>DISCORD_APP_ID</code>, <code>DISCORD_PUBLIC_KEY</code>. In <strong>General Information</strong>, paste this Interactions Endpoint URL:</p>
        <code className="block bg-background border border-border rounded p-2 break-all text-[11px]">{botUrl}</code>
        <p className="text-xs text-muted-foreground">Then click <strong>Register commands</strong> above, and invite the bot to your server with the <code>applications.commands</code> + <code>bot</code> scopes (OAuth2 → URL Generator). Available commands:</p>
        <div className="grid sm:grid-cols-2 gap-1.5">
          {BOT_COMMANDS.map((c) => (
            <div key={c.name} className="flex items-center gap-2 text-xs bg-muted/40 rounded-lg px-2.5 py-1.5">
              <code className="text-indigo-600 dark:text-indigo-400">/{c.name}{c.args ? ` ${c.args}:…` : ""}</code>
              <span className="text-muted-foreground truncate">{c.description}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="text-xs text-muted-foreground bg-muted/40 rounded-lg p-3 space-y-1">
        <p className="font-medium text-foreground">How it works</p>
        <p><strong>Notifications:</strong> Save webhook URLs above. CRM event triggers (new lead → #crm-leads, deal won/lost → #sales-activity) are wired as platform workflows that post an embed automatically.</p>
        <p><strong>Bot:</strong> The slash-command bot (above) lets your team query leads, deals, and follow-ups right from Discord.</p>
        <p><strong>Community app:</strong> Your other Base44 app can post to these same webhook URLs and use the same bot once wired in its own chat.</p>
      </div>
    </div>
  );
}