import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { MessageCircle, Plus, Trash2, Star, Loader2, Send, Phone } from "lucide-react";
import { getTextSendUrl, CHANNEL_LABELS, CHANNEL_HINTS } from "@/lib/textChannels";

const PROVIDERS = [
  { value: "carrier", label: "Carrier SMS", hint: "Your normal cell number. Opens your phone's messages app pre-filled." },
  { value: "whatsapp", label: "WhatsApp", hint: "Connect a WhatsApp Business number. Opens WhatsApp pre-filled." },
  { value: "google_voice", label: "Google Voice", hint: "Connect a Google Voice number. Opens Google Voice to text." },
];

export default function TextTab({ contactFilter }) {
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newCh, setNewCh] = useState({ provider: "carrier", phone_number: "", label: "" });
  const [saving, setSaving] = useState(false);

  const [templates, setTemplates] = useState([]);
  const [body, setBody] = useState("");
  const [channelId, setChannelId] = useState("");
  const [contact, setContact] = useState(null);
  const [recent, setRecent] = useState([]);
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    const [ch, tpls] = await Promise.all([
      base44.entities.TextChannel.list("-updated_date", 50).catch(() => []),
      base44.entities.EmailTemplate.filter({ channel: "text" }).catch(() => []),
    ]);
    setChannels(ch || []);
    setTemplates(tpls || []);
    const def = (ch || []).find((c) => c.is_default) || (ch || [])[0];
    if (def && !channelId) setChannelId(def.id);
    setLoading(false);
  };

  // Load the filtered contact + its text history when opened from a contact card.
  // Also reload channels so the composer is ready as soon as a contact is scoped.
  useEffect(() => {
    load();
    if (!contactFilter) { setContact(null); setRecent([]); return; }
    let active = true;
    (async () => {
      const [c, acts] = await Promise.all([
        base44.entities.Contact.get(contactFilter).catch(() => null),
        base44.entities.Activity.filter({ contact_id: contactFilter, type: "text" }, "-created_date", 50).catch(() => []),
      ]);
      if (!active) return;
      setContact(c);
      setRecent(acts || []);
    })();
    return () => { active = false; };
  }, [contactFilter]);

  const handleAdd = async () => {
    if (!newCh.phone_number.trim()) return;
    setSaving(true);
    const me = await base44.auth.me().catch(() => null);
    const created = await base44.entities.TextChannel.create({
      provider: newCh.provider,
      phone_number: newCh.phone_number.trim(),
      label: newCh.label.trim() || CHANNEL_LABELS[newCh.provider],
      is_default: channels.length === 0,
      user_id: me?.id || "",
    }).catch(() => null);
    if (created) {
      setChannels((p) => [...p, created]);
      if (created.is_default) setChannelId(created.id);
      setNewCh({ provider: "carrier", phone_number: "", label: "" });
      setAdding(false);
    }
    setSaving(false);
  };

  const setDefault = async (ch) => {
    await base44.entities.TextChannel.update(ch.id, { is_default: true }).catch(() => {});
    for (const c of channels) if (c.id !== ch.id && c.is_default) base44.entities.TextChannel.update(c.id, { is_default: false }).catch(() => {});
    setChannels((p) => p.map((c) => ({ ...c, is_default: c.id === ch.id })));
    setChannelId(ch.id);
  };

  const remove = async (ch) => {
    if (!confirm(`Remove ${CHANNEL_LABELS[ch.provider]} number ${ch.phone_number}?`)) return;
    await base44.entities.TextChannel.delete(ch.id).catch(() => {});
    setChannels((p) => p.filter((c) => c.id !== ch.id));
    if (channelId === ch.id) setChannelId("");
  };

  const channel = channels.find((c) => c.id === channelId);

  const handleSend = async () => {
    if (!contact?.phone || !channel) return;
    setSending(true);
    try {
      const url = getTextSendUrl(channel, contact.phone, body);
      if (url) window.open(url, "_blank");
      const created = await base44.entities.Activity.create({
        type: "text",
        subject: `Text to ${contact.name || ""}`,
        description: body.slice(0, 200),
        status: "completed",
        contact_id: contact.id,
        contact_name: contact.name,
        owner: "me",
      }).catch(() => null);
      if (created) setRecent((r) => [created, ...r]);
      setBody("");
    } finally { setSending(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Channels */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-xs font-semibold text-muted-foreground uppercase">My Text Numbers</p>
          <button onClick={() => setAdding(!adding)} className="flex items-center gap-1 text-xs text-primary hover:underline"><Plus className="w-3.5 h-3.5" /> Add</button>
        </div>
        {adding && (
          <div className="space-y-1.5 mb-2 p-2 bg-muted/40 rounded-lg">
            <div className="flex gap-1">
              {PROVIDERS.map((p) => (
                <button key={p.value} onClick={() => setNewCh((s) => ({ ...s, provider: p.value }))} className={`flex-1 px-2 py-1 rounded text-[11px] font-medium ${newCh.provider === p.value ? "bg-primary text-white" : "bg-background border border-border"}`}>{p.label}</button>
              ))}
            </div>
            <input value={newCh.phone_number} onChange={(e) => setNewCh((s) => ({ ...s, phone_number: e.target.value }))} placeholder="+1 555 123 4567" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
            <input value={newCh.label} onChange={(e) => setNewCh((s) => ({ ...s, label: e.target.value }))} placeholder="Label (e.g. Work cell)" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
            <p className="text-[10px] text-muted-foreground">{PROVIDERS.find((p) => p.value === newCh.provider)?.hint}</p>
            <div className="flex gap-1">
              <button onClick={handleAdd} disabled={saving || !newCh.phone_number.trim()} className="flex-1 px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium disabled:opacity-50">Save</button>
              <button onClick={() => setAdding(false)} className="px-2 py-1.5 border border-border rounded-lg text-xs">Cancel</button>
            </div>
          </div>
        )}
        {channels.length === 0 && !adding ? (
          <p className="text-xs text-muted-foreground text-center py-2">Connect a phone number to start texting contacts.</p>
        ) : (
          <div className="space-y-1">
            {channels.map((ch) => (
              <div key={ch.id} className="flex items-center gap-2 p-2 rounded-lg border border-border bg-card">
                <MessageCircle className={`w-4 h-4 ${ch.is_default ? "text-cyan-600" : "text-muted-foreground"}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{CHANNEL_LABELS[ch.provider]} · {ch.phone_number}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{ch.label}</p>
                </div>
                <button onClick={() => setDefault(ch)} className={`p-1 rounded ${ch.is_default ? "text-amber-500" : "text-muted-foreground hover:text-amber-500"}`} title="Set default"><Star className="w-3.5 h-3.5" fill={ch.is_default ? "currentColor" : "none"} /></button>
                <button onClick={() => remove(ch)} className="p-1 rounded text-muted-foreground hover:text-destructive" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="p-3 border-b border-border flex-shrink-0">
        {contactFilter && (
          <div className="mb-2 px-2.5 py-1.5 bg-cyan-50 dark:bg-cyan-950/30 rounded-lg flex items-center gap-2">
            <Phone className="w-3.5 h-3.5 text-cyan-600" />
            <span className="text-xs font-medium truncate">{contact?.name || "Loading…"}{contact?.phone ? ` · ${contact.phone}` : ""}</span>
          </div>
        )}
        {channels.length > 0 ? (
          <>
            <select value={channelId} onChange={(e) => setChannelId(e.target.value)} className="w-full mb-2 px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
              {channels.map((c) => <option key={c.id} value={c.id}>{CHANNEL_LABELS[c.provider]} · {c.phone_number}</option>)}
            </select>
            {templates.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-2">
                {templates.map((t) => (
                  <button key={t.id} onClick={() => setBody(t.body || "")} className="text-[10px] px-1.5 py-0.5 bg-cyan-50 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400 rounded-full hover:bg-cyan-100">{t.name}</button>
                ))}
              </div>
            )}
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={contact?.phone ? "Type a text message..." : "Select a contact to text..."} rows={3} className="w-full px-2 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y" />
            <button onClick={handleSend} disabled={sending || !contact?.phone || !channel} className="w-full mt-2 px-3 py-2 bg-cyan-600 text-white rounded-lg text-xs font-medium hover:bg-cyan-700 disabled:opacity-50 flex items-center justify-center gap-1.5">
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Open in {channel ? CHANNEL_LABELS[channel.provider] : "app"}
            </button>
          </>
        ) : (
          <p className="text-xs text-muted-foreground text-center py-3">{CHANNEL_HINTS[newCh.provider]}</p>
        )}
      </div>

      {/* Recent texts (filtered to contact when opened from a card) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
        <p className="text-xs font-semibold text-muted-foreground uppercase">{contactFilter ? "This contact's texts" : "Recent texts"}</p>
        {recent.length === 0 ? <p className="text-xs text-muted-foreground text-center py-6">{contactFilter ? "No texts with this contact yet." : "No recent texts."}</p> : recent.map((r) => (
          <div key={r.id} className="p-2 rounded-lg border border-border bg-card">
            <p className="text-sm line-clamp-2">{r.description}</p>
            <p className="text-[10px] text-muted-foreground">{r.contact_name || "—"} · {new Date(r.created_date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
          </div>
        ))}
      </div>
    </div>
  );
}