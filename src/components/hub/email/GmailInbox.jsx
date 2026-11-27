import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Inbox, Search, Mail, ArrowLeft, Reply, ReplyAll, Forward, RefreshCw } from "lucide-react";
import SentTaskCompleter from "./SentTaskCompleter";

export default function GmailInbox({ initialQuery = "", onCompose, labelIds = ["INBOX"], linkTasks = false }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(initialQuery);
  const [selected, setSelected] = useState(null); // message id
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [profile, setProfile] = useState("");

  const load = async (q = "") => {
    setLoading(true); setError("");
    try {
      const [listRes, profRes] = await Promise.all([
        base44.functions.invoke("gmailInbox", { action: "list", query: q, maxResults: 30, labelIds }),
        base44.functions.invoke("gmailInbox", { action: "profile" }).catch(() => null),
      ]);
      setMessages(listRes.data?.messages || []);
      setProfile(profRes?.data?.profile?.emailAddress || "");
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load inbox");
    } finally {
      setLoading(false);
    }
  };

  // Reload whenever the query changes (e.g. when a contact's email resolves
  // after the component mounts) — not just on initial mount.
  useEffect(() => { load(initialQuery); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [initialQuery, labelIds?.join(",")]);

  const openMessage = async (id) => {
    setSelected(id);
    setLoadingDetail(true);
    setDetail(null);
    try {
      const res = await base44.functions.invoke("gmailInbox", { action: "get", messageId: id });
      setDetail(res.data?.message || null);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to load message");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    load(query);
  };

  const extractEmail = (s) => {
    if (!s) return "";
    const m = String(s).match(/<([^>]+)>/);
    return m ? m[1] : String(s).trim();
  };
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // Quote the ORIGINAL email as HTML (like Gmail) so links, images and phone
  // numbers stay intact instead of collapsing into a plain-text string.
  const quoteBody = (d) => {
    const inner = d.html || (d.text ? `<pre style="white-space:pre-wrap;font-family:inherit;margin:0">${esc(d.text)}</pre>` : esc(d.snippet || ""));
    return `<br><br><blockquote style="border-left:2px solid #ccc;margin:0;padding:8px 12px;color:#555">---------- Original Message ----------<br><b>From:</b> ${esc(d.from)}<br><b>Date:</b> ${esc(d.date)}<br><b>Subject:</b> ${esc(d.subject)}<br><br>${inner}</blockquote>`;
  };
  const reSubject = (subj) => (subj && subj.toLowerCase().startsWith("re:") ? subj : `Re: ${subj || ""}`);
  const fwdSubject = (subj) => (subj && subj.toLowerCase().startsWith("fwd:") ? subj : `Fwd: ${subj || ""}`);

  const buildReply = () => onCompose?.({ to: extractEmail(detail.from), subject: reSubject(detail.subject), body: quoteBody(detail) });
  const buildReplyAll = () => {
    const me = (profile || "").toLowerCase();
    const recips = [detail.from, ...String(detail.to || "").split(","), ...String(detail.cc || "").split(",")]
      .map(extractEmail).map(s => s.trim()).filter(s => s && s.toLowerCase() !== me);
    onCompose?.({ to: [...new Set(recips)].join(", "), subject: reSubject(detail.subject), body: quoteBody(detail) });
  };
  const buildForward = () => onCompose?.({ to: "", subject: fwdSubject(detail.subject), body: quoteBody(detail) });

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Account indicator */}
      {profile && (
        <div className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] text-muted-foreground">
          <Mail className="w-3 h-3 text-primary" /> Connected: <span className="font-medium text-foreground">{profile}</span>
        </div>
      )}

      {selected ? (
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
                  <button onClick={buildReply} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90"><Reply className="w-3 h-3" /> Reply</button>
                  <button onClick={buildReplyAll} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary/90 text-white rounded-lg text-xs font-medium hover:bg-primary"><ReplyAll className="w-3 h-3" /> Reply All</button>
                  <button onClick={buildForward} className="flex items-center gap-1 px-2.5 py-1.5 border border-border text-muted-foreground rounded-lg text-xs font-medium hover:bg-muted"><Forward className="w-3 h-3" /> Forward</button>
                </div>
              </div>
              <div className="p-3 text-sm">
                {detail.html ? (
                  <div className="prose prose-sm max-w-none [&_img]:max-w-full" dangerouslySetInnerHTML={{ __html: detail.html }} />
                ) : (
                  <pre className="whitespace-pre-wrap font-sans text-sm text-foreground">{detail.text || detail.snippet || "(empty message)"}</pre>
                )}
              </div>
              {linkTasks && (
                <SentTaskCompleter toEmail={extractEmail(detail.to)} messageDate={detail.date} />
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">Could not load message.</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col h-full min-h-0">
          <form onSubmit={handleSearch} className="flex items-center gap-1.5 mb-2 flex-shrink-0">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search inbox..." className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <button type="submit" className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Search</button>
            <button type="button" onClick={() => load(query)} disabled={loading} className="p-1.5 text-muted-foreground hover:text-primary rounded-lg hover:bg-muted flex-shrink-0" title="Refresh">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </form>

          {error && <div className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg mb-2 flex-shrink-0">{error}</div>}

          <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
            {loading ? (
              <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            ) : messages.length === 0 ? (
              <div className="text-center py-8">
                <Inbox className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No messages found.</p>
              </div>
            ) : (
              messages.map(m => (
                <button key={m.id} onClick={() => openMessage(m.id)} className={`w-full text-left p-2.5 rounded-lg border border-border hover:bg-muted/30 transition-colors ${m.unread ? "bg-primary/5 border-primary/20" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-sm truncate flex-1 ${m.unread ? "font-semibold" : "font-medium"}`}>{m.subject}</p>
                    <span className="text-[10px] text-muted-foreground flex-shrink-0">{m.date ? new Date(m.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ""}</span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{m.from}</p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{m.snippet}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}