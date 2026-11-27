import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, RefreshCw, Send, Newspaper, MessageSquare, Facebook, ChevronLeft, AlertCircle, Heart, MessageCircle, ExternalLink } from "lucide-react";

export default function SocialMedia() {
  const [pages, setPages] = useState([]);
  const [page, setPage] = useState(null);
  const [tab, setTab] = useState("feed");
  const [loadingPages, setLoadingPages] = useState(true);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [error, setError] = useState("");
  const [posts, setPosts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftLink, setDraftLink] = useState("");
  const [posting, setPosting] = useState(false);

  const loadPages = async () => {
    setLoadingPages(true); setError("");
    try {
      const res = await base44.functions.invoke("facebookSocial", { action: "pages" });
      setPages(res.data?.pages || []);
      if (res.data?.pages?.[0]) setPage(res.data.pages[0]);
      else setError("No Facebook Pages found on your account. Make sure you manage at least one Page.");
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load Facebook pages");
    } finally { setLoadingPages(false); }
  };
  useEffect(() => { loadPages(); }, []);

  useEffect(() => {
    if (!page?.id) return;
    setLoadingFeed(true); setError("");
    Promise.all([
      base44.functions.invoke("facebookSocial", { action: "posts", pageId: page.id }),
      base44.functions.invoke("facebookSocial", { action: "conversations", pageId: page.id }),
    ]).then(([p, c]) => { setPosts(p.data?.posts || []); setConversations(c.data?.conversations || []); })
      .catch(err => setError(err?.response?.data?.error || err?.message || "Load failed"))
      .finally(() => setLoadingFeed(false));
  }, [page?.id]);

  const openConv = async (conv) => {
    setActiveConv(conv); setMessages([]); setLoadingMsgs(true);
    try {
      const res = await base44.functions.invoke("facebookSocial", { action: "messages", pageId: page.id, conversationId: conv.id });
      setMessages(res.data?.messages || []);
    } catch (err) { setError(err?.response?.data?.error || err?.message); }
    finally { setLoadingMsgs(false); }
  };

  const publish = async () => {
    if (!draft.trim() || !page) return;
    setPosting(true);
    try {
      const res = await base44.functions.invoke("facebookSocial", { action: "publish", pageId: page.id, message: draft, link: draftLink || undefined });
      if (res.data?.needs_human_review || res.data?.error) {
        setError(res.data.error || "This medical post was held for a human confirm on Today.");
        return;
      }
      setDraft(""); setDraftLink("");
      const posts = await base44.functions.invoke("facebookSocial", { action: "posts", pageId: page.id });
      setPosts(posts.data?.posts || []);
    } catch (err) { setError(err?.response?.data?.error || err?.message || "Publish failed"); }
    finally { setPosting(false); }
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-syne font-bold flex items-center gap-2"><Facebook className="w-7 h-7 text-blue-600" /> Social Media</h1>
          <p className="text-muted-foreground mt-1">Manage your Facebook Pages — post, read inbox, and reply.</p>
        </div>
        <button onClick={loadPages} disabled={loadingPages} className="flex items-center gap-2 px-3 py-2 border border-border rounded-xl text-sm hover:bg-muted">
          {loadingPages ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2.5 rounded-xl">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div className="break-words whitespace-pre-line">
            {error}
            {/session|expired|invalid|reconnect/i.test(error) && <p className="mt-1 font-medium">⚠️ Your Facebook session expired — go to Settings → Connected Accounts → Reconnect Facebook, then come back and click Refresh.</p>}
          </div>
        </div>
      )}

      {loadingPages ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : (
        <>
          {/* Page selector */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Page</label>
            <select value={page?.id || ""} onChange={e => { setPage(pages.find(p => p.id === e.target.value)); setActiveConv(null); }} className="px-3 py-2 bg-card border border-border rounded-xl text-sm">
              {pages.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          {page && (
            <>
              <div className="flex gap-1 border-b border-border">
                {[{ k: "feed", label: "Feed", icon: Newspaper }, { k: "inbox", label: "Inbox", icon: MessageSquare }].map(t => (
                  <button key={t.k} onClick={() => setTab(t.k)} className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 ${tab === t.k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                    <t.icon className="w-4 h-4" /> {t.label}
                  </button>
                ))}
              </div>

              {tab === "feed" && (
                <div className="space-y-4">
                  {/* Composer */}
                  <div className="bg-card rounded-2xl border border-border p-4 space-y-3">
                    <textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder="Write a post to this Page..." rows={3} className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30" />
                    <div className="flex items-center gap-2">
                      <input value={draftLink} onChange={e => setDraftLink(e.target.value)} placeholder="Optional link..." className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
                      <button onClick={publish} disabled={!draft.trim() || posting} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
                        {posting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Publish
                      </button>
                    </div>
                  </div>
                  {/* Posts */}
                  {loadingFeed ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div> : posts.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">No posts yet.</p>
                  ) : posts.map(p => (
                    <div key={p.id} className="bg-card rounded-2xl border border-border p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        {page.picture?.data?.url && <img src={page.picture.data.url} alt="" className="w-8 h-8 rounded-full" />}
                        <span className="font-medium text-sm">{page.name}</span>
                        <span className="text-xs text-muted-foreground">· {new Date(p.created_time).toLocaleString()}</span>
                      </div>
                      {p.full_picture && <img src={p.full_picture} alt="" className="rounded-xl max-h-64 object-cover" />}
                      <p className="text-sm whitespace-pre-wrap">{p.message || <span className="text-muted-foreground italic">(no text — link/photo post)</span>}</p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Heart className="w-3.5 h-3.5" /> {p.likes?.summary?.total_count || 0}</span>
                        <span className="flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" /> {p.comments?.summary?.total_count || 0}</span>
                        {p.permalink_url && <a href={p.permalink_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 ml-auto hover:text-primary"><ExternalLink className="w-3.5 h-3.5" /> View</a>}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {tab === "inbox" && (
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    {conversations.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">No conversations.</p> : conversations.map(c => {
                      const other = (c.participants?.data || []).find(p => p.id !== page.id) || c.participants?.data?.[0];
                      return (
                        <button key={c.id} onClick={() => openConv(c)} className={`w-full text-left p-3 rounded-xl border ${activeConv?.id === c.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
                          <div className="flex items-center gap-2">
                            {other?.picture?.data?.url && <img src={other.picture.data.url} alt="" className="w-8 h-8 rounded-full" />}
                            <span className="font-medium text-sm truncate">{other?.name || "Unknown"}</span>
                          </div>
                          <p className="text-xs text-muted-foreground truncate mt-1">{c.snippet || ""}</p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="bg-card rounded-2xl border border-border p-4">
                    {!activeConv ? <p className="text-sm text-muted-foreground text-center py-8">Select a conversation</p> : (
                      <div className="flex flex-col h-full">
                        <button onClick={() => setActiveConv(null)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-2"><ChevronLeft className="w-3.5 h-3.5" /> Back</button>
                        {loadingMsgs ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div> : (
                          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                            {messages.map((m, i) => (
                              <div key={i} className={`p-2 rounded-lg text-sm max-w-[85%] ${m.from?.id === page.id ? "bg-blue-600 text-white ml-auto" : "bg-muted"}`}>
                                <p className="whitespace-pre-wrap">{m.message}</p>
                                <p className={`text-[10px] mt-0.5 ${m.from?.id === page.id ? "text-blue-100" : "text-muted-foreground"}`}>{new Date(m.created_time).toLocaleString()}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-[11px] text-muted-foreground mt-2">Replying via Facebook isn't supported yet — post from your Page inbox on Facebook.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}