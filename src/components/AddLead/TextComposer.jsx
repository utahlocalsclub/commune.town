import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { MessageCircle, Send, Loader2, Plus, Phone } from "lucide-react";
import { getTextSendUrl, CHANNEL_LABELS } from "@/lib/textChannels";
import { openHubTab } from "@/lib/hubControl";
import AIAssistBar from "@/components/ai/AIAssistBar";
import VoiceInput from "@/components/VoiceInput";

/**
 * Inline texting composer. Loads the user's connected text channels + text
 * templates, drafts a message, opens the chosen app pre-filled, and logs it.
 * Used in the contact-card Activity sidebar "Texting" tab.
 */
export default function TextComposer({ contact, onSent }) {
  const [channels, setChannels] = useState([]);
  const [channelId, setChannelId] = useState("");
  const [templates, setTemplates] = useState([]);
  const [body, setBody] = useState("");
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    const [ch, tpls, acts] = await Promise.all([
      base44.entities.TextChannel.list("-updated_date", 50).catch(() => []),
      base44.entities.EmailTemplate.filter({ channel: "text" }).catch(() => []),
      contact?.id
        ? base44.entities.Activity.filter({ contact_id: contact.id, type: "text" }, "-created_date", 20).catch(() => [])
        : Promise.resolve([]),
    ]);
    setChannels(ch || []);
    setTemplates(tpls || []);
    setRecent(acts || []);
    const def = (ch || []).find((c) => c.is_default) || (ch || [])[0];
    if (def && !channelId) setChannelId(def.id);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id]);

  const channel = channels.find((c) => c.id === channelId);

  const handleSend = async () => {
    if (!contact?.phone || !channel) return;
    setSending(true);
    try {
      const url = getTextSendUrl(channel, contact.phone, body);
      if (url) window.open(url, "_blank");
      const created = await base44.entities.Activity
        .create({
          type: "text",
          subject: `Text to ${contact.name || ""}`,
          description: body.slice(0, 200),
          status: "completed",
          contact_id: contact.id,
          contact_name: contact.name,
          owner: "me",
        })
        .catch(() => null);
      if (created) setRecent((r) => [created, ...r]);
      setBody("");
      onSent?.();
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>;
  }

  if (channels.length === 0) {
    return (
      <div className="text-center space-y-2 py-4">
        <MessageCircle className="w-8 h-8 text-cyan-600 mx-auto" />
        <p className="text-xs text-muted-foreground">No text number connected yet.</p>
        <button onClick={() => openHubTab("text")} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">
          Connect a number →
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <select value={channelId} onChange={(e) => setChannelId(e.target.value)} className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20">
          {channels.map((c) => (
            <option key={c.id} value={c.id}>{CHANNEL_LABELS[c.provider] || c.provider} · {c.phone_number}</option>
          ))}
        </select>
        <button onClick={() => openHubTab("text")} className="p-1.5 border border-border rounded-lg text-muted-foreground hover:text-primary" title="Manage numbers"><Plus className="w-3.5 h-3.5" /></button>
      </div>

      {!contact?.phone && <p className="text-[10px] text-amber-600">This contact has no phone number.</p>}

      {templates.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {templates.map((t) => (
            <button key={t.id} onClick={() => setBody(t.body || "")} className="text-[10px] px-1.5 py-0.5 bg-cyan-50 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400 rounded-full hover:bg-cyan-100" title={t.body}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      <div className="relative">
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type your text message..." rows={3} className="w-full px-2 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y" />
        <VoiceInput onTranscript={t => setBody(b => b + t)} className="absolute right-1.5 bottom-1.5 bg-card/80 rounded-lg p-1" title="Dictate text" />
      </div>
      <AIAssistBar value={body} onApply={setBody} context={contact} format="plain" kind="text message" compact />

      <button onClick={handleSend} disabled={sending || !contact?.phone || !channel} className="w-full px-2 py-1.5 bg-cyan-600 text-white rounded-lg text-xs font-medium hover:bg-cyan-700 disabled:opacity-50 flex items-center justify-center gap-1.5">
        {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        Open in {CHANNEL_LABELS[channel?.provider] || "app"}
      </button>

      {recent.length > 0 && (
        <div className="space-y-1 pt-1">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase">Recent texts</p>
          {recent.slice(0, 6).map((r) => (
            <div key={r.id} className="text-xs p-1.5 bg-muted/30 rounded-lg">
              <p className="text-foreground line-clamp-2">{r.description}</p>
              <p className="text-[10px] text-muted-foreground">{new Date(r.created_date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}