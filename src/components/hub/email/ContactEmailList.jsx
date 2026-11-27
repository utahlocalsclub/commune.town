import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Mail, Search, ArrowLeft, Reply, ReplyAll, Forward, RefreshCw, Inbox } from "lucide-react";

// Shows ALL emails (sent + received) for a specific contact's email address,
// using the gmailInbox "contact" action which queries `from: OR to: OR cc:`.
export default function ContactEmailList({ email, onCompose }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    if (!email) { setMessages([]); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const res = await base44.functions.invoke("gmailInbox", { action: "contact", email, maxResults: 30 });
      setMessages(res?.data?.messages || []);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load emails");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [email]);

  const openMessage = async (id) => {
    setSelected(id);
    setLoadingDetail(true);
    setDetail(null);
    try {
      const res = await base44.functions.invoke("gmailInbox", { action: "get", messageId: id });
      setDetail(res.data?.message || null);
    } catch (err) {
      setError(err?.message || "Failed to load message");
    } finally {
      setLoadingDetail(false);
    }
  };

  const extractEmail = (s) => {
    if (!s) return "";
    const m = String(s).match(/<([^>]+)>/);
    return m ? m[1] : String(s).trim();
  };
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const quoteBody = (d) => {
    const inner = d.html || (d.text ? `<pre style="white-space:pre-wrap;font-family:inherit;margin:0">${esc(d.text)}</pre>` : esc(d.snippet || ""));
    return `<br><br><blockquote style="border-left:2px solid #ccc;margin:0;padding:8px 12px;color:#555">---------- Original Message ----------<br><b>From:</b> ${esc(d.from)}<br><b>Date:</b> ${esc(d.date)}<br><b>Subject:</b> ${esc(d.subject)}<br><br>${inner}</blockquote>`;
  };
  const reSubject = (subj) => (subj && subj.toLowerCase().startsWith("re:") ? subj : `Re: ${subj || ""}`);

  if (selected) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <button onClick={() => setSelected(null)} className="flex items-center gap-1 text-xs text-primary hover:underline mb-2 flex-shrink-0">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
        {loadingDetail ? (
          <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : detail ? (
          <div className="flex-1 min-h-0 overflow-y-auto border border-border rounded-lg">
            <div className="p-3 border-b border-border bg-muted/30">
              <p className="text-sm font-semibold">{detail.subject}</p>
              <p className="text-xs text-muted-foreground mt-1"><span className="font-medium">{detail.from}</span> → {detail.to}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{detail.date}</p>
              <div className="flex gap-1.5 mt-2">
                <button onClick={() => onCompose?.({ to: extractEmail(detail.from), subject: reSubject(detail.subject), body: quoteBody(detail) })} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90"><Reply className="w-3 h-3" /> Reply</button>
                <button onClick={() => onCompose?.({ to: extractEmail(detail.from), subject: reSubject(detail.subject), body: quoteBody(detail) })} className="flex items-center gap-1 px-2.5 py-1.5 border border-border text-muted-foreground rounded-lg text-xs font-medium hover:bg-muted"><ReplyAll className="w-3 h-3" /> Reply All</button>
              </div>
            </div>
            <div className="p-3 text-sm">
              {detail.html ? (
                <div className="prose prose-sm max-w-none [&_img]:max-w-full" dangerouslySetInnerHTML={{ __html: detail.html }} />
              ) : (
                <pre className="whitespace-pre-wrap font-sans text-sm text-foreground">{detail.text || detail.snippet || "(empty message)"}</pre>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-8">Could not load message.</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-1.5 mb-2 flex-shrink-0">
        <p className="text-xs text-muted-foreground flex-1">{messages.length} emails with {email}</p>
        <button onClick={load} disabled={loading} className="p-1.5 text-muted-foreground hover:text-primary rounded-lg hover:bg-muted flex-shrink-0" title="Refresh">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error && <div className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg mb-2 flex-shrink-0">{error}</div>}

      <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
        {loading ? (
          <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : messages.length === 0 ? (
          <div className="text-center py-8">
            <Inbox className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No emails found for this contact.</p>
          </div>
        ) : (
          messages.map(m => (
            <button key={m.id} onClick={() => openMessage(m.id)} className={`w-full text-left p-2.5 rounded-lg border border-border hover:bg-muted/30 transition-colors ${m.unread ? "bg-primary/5 border-primary/20" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <p className={`text-sm truncate flex-1 ${m.unread ? "font-semibold" : "font-medium"}`}>{m.subject || "(no subject)"}</p>
                <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full flex-shrink-0 ${m.direction === "received" ? "bg-blue-100 text-blue-700" : "bg-emerald-100 text-emerald-700"}`}>{m.direction === "received" ? "In" : "Out"}</span>
              </div>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{m.direction === "received" ? m.from : `To: ${m.to}`}</p>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{m.snippet}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{m.date ? new Date(m.date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ""}</p>
            </button>
          ))
        )}
      </div>
    </div>
  );
}