import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Mail, Loader2, ChevronDown, ChevronUp, Inbox, RefreshCw, AlertCircle } from "lucide-react";

export default function ContactEmailsTab({ email }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [body, setBody] = useState({});
  const [loadingBody, setLoadingBody] = useState(false);

  const load = async () => {
    if (!email) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const res = await base44.functions.invoke("gmailInbox", { action: "contact", email, maxResults: 20 });
      setMessages(res.data?.messages || []);
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Could not load emails";
      setError(msg.includes("not connected") ? msg : "Gmail not connected — connect your account in Settings → Connected Accounts");
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [email]);

  const open = async (m) => {
    if (openId === m.id) { setOpenId(null); return; }
    setOpenId(m.id);
    if (body[m.id]) return;
    setLoadingBody(true);
    try {
      const res = await base44.functions.invoke("gmailInbox", { action: "get", messageId: m.id });
      setBody(b => ({ ...b, [m.id]: res.data?.message }));
    } catch (err) { setError(err?.response?.data?.error || err?.message); }
    finally { setLoadingBody(false); }
  };

  if (!email) {
    return <div className="text-center py-10 text-sm text-muted-foreground">Add an email to this contact to see their messages.</div>;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Inbox className="w-3.5 h-3.5" /> Messages with {email}</p>
        <button onClick={load} disabled={loading} className="p-1 text-muted-foreground hover:bg-muted rounded"><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /></button>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><div className="break-words">{error}</div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : messages.length === 0 && !error ? (
        <p className="text-center py-10 text-sm text-muted-foreground">No messages found with this contact.</p>
      ) : (
        <div className="space-y-1.5 max-h-96 overflow-y-auto">
          {messages.map(m => (
            <div key={m.id} className="border border-border rounded-lg overflow-hidden">
              <button onClick={() => open(m)} className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-muted/40">
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${m.direction === "received" ? "bg-blue-500" : "bg-emerald-500"}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium truncate">{m.subject || "(no subject)"}</span>
                    {m.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">{m.direction === "received" ? m.from : `To: ${m.to}`}</p>
                </div>
                <span className="text-[10px] text-muted-foreground flex-shrink-0">{m.date ? new Date(m.date).toLocaleDateString() : ""}</span>
                {openId === m.id ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
              </button>
              {openId === m.id && (
                <div className="px-3 py-2 border-t border-border bg-muted/20 text-xs">
                  {loadingBody && !body[m.id] ? <div className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</div> : (
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-1 flex flex-wrap gap-x-3"><span>From: {m.from}</span><span>Date: {m.date}</span></div>
                      <p className="whitespace-pre-wrap text-foreground max-h-60 overflow-y-auto">{body[m.id]?.text || body[m.id]?.snippet || m.snippet || "(empty body)"}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}