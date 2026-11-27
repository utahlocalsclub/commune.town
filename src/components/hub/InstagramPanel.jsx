import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import {
  Loader2, RefreshCw, Instagram, Heart, MessageCircle, ExternalLink, Send,
  ChevronLeft, AlertCircle, Newspaper, MessageSquare,
} from "lucide-react";

export default function InstagramPanel() {
  const [profile, setProfile] = useState(null);
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("feed");
  const [activeMedia, setActiveMedia] = useState(null);
  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  // inbox
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [inboxError, setInboxError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const [p, m] = await Promise.all([
        base44.functions.invoke("instagramSocial", { action: "profile" }),
        base44.functions.invoke("instagramSocial", { action: "media" }),
      ]);
      setProfile(p.data?.profile || null);
      setMedia(m.data?.media || []);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load Instagram");
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const loadInbox = async () => {
    setInboxError("");
    try {
      const res = await base44.functions.invoke("instagramSocial", { action: "conversations" });
      setConversations(res.data?.conversations || []);
    } catch (err) {
      setInboxError(err?.response?.data?.error || err?.message || "Could not load conversations");
    }
  };
  useEffect(() => { if (tab === "inbox") loadInbox(); }, [tab]);

  const openMedia = async (m) => {
    setActiveMedia(m); setComments([]); setLoadingComments(true);
    try {
      const res = await base44.functions.invoke("instagramSocial", { action: "comments", mediaId: m.id });
      setComments(res.data?.comments || []);
    } catch (err) { setError(err?.response?.data?.error || err?.message); }
    finally { setLoadingComments(false); }
  };

  const sendReply = async () => {
    if (!activeMedia || !reply.trim()) return;
    setSending(true);
    try {
      await base44.functions.invoke("instagramSocial", { action: "reply", mediaId: activeMedia.id, message: reply });
      setReply("");
      const res = await base44.functions.invoke("instagramSocial", { action: "comments", mediaId: activeMedia.id });
      setComments(res.data?.comments || []);
    } catch (err) { setError(err?.response?.data?.error || err?.message); }
    finally { setSending(false); }
  };

  const openConv = async (c) => {
    setActiveConv(c); setMessages([]); setLoadingMsgs(true);
    try {
      const res = await base44.functions.invoke("instagramSocial", { action: "messages", conversationId: c.id });
      setMessages(res.data?.messages || []);
    } catch (err) { setInboxError(err?.response?.data?.error || err?.message); }
    finally { setLoadingMsgs(false); }
  };

  if (loading) return <div className="flex items-center justify-center h-full"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border flex-shrink-0">
        <Instagram className="w-4 h-4 text-pink-600 flex-shrink-0" />
        {profile && (
          <>
            {profile.profile_picture_url && <img src={profile.profile_picture_url} className="w-6 h-6 rounded-full" alt="" />}
            <span className="font-medium text-xs">@{profile.username}</span>
            <span className="text-[10px] text-muted-foreground">{profile.followers_count || 0} followers · {profile.media_count || 0} posts</span>
          </>
        )}
        <div className="flex-1" />
        <button onClick={load} className="p-1.5 text-muted-foreground hover:bg-muted rounded" title="Refresh"><RefreshCw className="w-3.5 h-3.5" /></button>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 flex-shrink-0">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <div className="break-words whitespace-pre-line">{error}</div>
        </div>
      )}

      <div className="flex gap-1 px-3 py-1.5 border-b border-border flex-shrink-0">
        {[{ k: "feed", label: "Feed", icon: Newspaper }, { k: "inbox", label: "Inbox", icon: MessageSquare }].map(t => {
          const Icon = t.icon;
          return <button key={t.k} onClick={() => setTab(t.k)} className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium ${tab === t.k ? "bg-primary text-white" : "hover:bg-muted text-muted-foreground"}`}><Icon className="w-3.5 h-3.5" /> {t.label}</button>;
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {tab === "feed" && (
          activeMedia ? (
            <div className="space-y-3">
              <button onClick={() => setActiveMedia(null)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ChevronLeft className="w-3.5 h-3.5" /> Back to feed</button>
              <div className="bg-card rounded-lg border border-border overflow-hidden">
                {activeMedia.media_url && <img src={activeMedia.media_url} alt="" className="w-full max-h-72 object-cover" />}
                <div className="p-3 space-y-2">
                  <p className="text-sm whitespace-pre-wrap">{activeMedia.caption || <span className="text-muted-foreground italic">(no caption)</span>}</p>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {activeMedia.like_count || 0}</span>
                    <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3" /> {activeMedia.comments_count || 0}</span>
                    {activeMedia.permalink && <a href={activeMedia.permalink} target="_blank" rel="noreferrer" className="flex items-center gap-1 ml-auto hover:text-primary"><ExternalLink className="w-3 h-3" /> View</a>}
                  </div>
                </div>
              </div>
              <div className="bg-card rounded-lg border border-border p-3 space-y-2">
                <p className="text-xs font-medium">Comments</p>
                {loadingComments ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /> : comments.length === 0 ? <p className="text-xs text-muted-foreground">No comments.</p> : comments.map(c => (
                  <div key={c.id} className="text-sm p-2 bg-muted/40 rounded-lg">
                    <p className="whitespace-pre-wrap">{c.text}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{c.from?.username || c.from?.id || ""} · {c.timestamp && new Date(c.timestamp).toLocaleString()}</p>
                  </div>
                ))}
                <div className="flex items-center gap-2 pt-1">
                  <input value={reply} onChange={e => setReply(e.target.value)} placeholder="Reply to comments..." className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                  <button onClick={sendReply} disabled={!reply.trim() || sending} className="flex items-center gap-1.5 px-3 py-1.5 bg-pink-600 text-white rounded-lg text-xs font-medium hover:bg-pink-700 disabled:opacity-50">{sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Reply</button>
                </div>
              </div>
            </div>
          ) : media.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">No posts yet.</p> : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {media.map(m => (
                <button key={m.id} onClick={() => openMedia(m)} className="relative aspect-square rounded-lg overflow-hidden border border-border group">
                  {m.media_type === "VIDEO" && m.thumbnail_url ? <img src={m.thumbnail_url} alt="" className="w-full h-full object-cover" /> : m.media_url ? <img src={m.media_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-muted" />}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-3 text-white text-xs opacity-0 group-hover:opacity-100">
                    <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {m.like_count || 0}</span>
                    <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3" /> {m.comments_count || 0}</span>
                  </div>
                </button>
              ))}
            </div>
          )
        )}

        {tab === "inbox" && (
          <div className="grid md:grid-cols-2 gap-3 h-full">
            <div className="space-y-2">
              {inboxError ? (
                <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/40 px-3 py-2 rounded-lg"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><div className="break-words">{inboxError}</div></div>
              ) : conversations.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">No conversations.</p> : conversations.map(c => {
                const parts = c.participants?.data || [];
                return (
                  <button key={c.id} onClick={() => openConv(c)} className={`w-full text-left p-2.5 rounded-lg border ${activeConv?.id === c.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
                    <span className="font-medium text-sm">{parts.map(p => p.username || p.id).join(", ") || "Conversation"}</span>
                    <p className="text-xs text-muted-foreground truncate mt-1">{c.snippet || ""}</p>
                  </button>
                );
              })}
            </div>
            <div className="bg-card rounded-lg border border-border p-3">
              {!activeConv ? <p className="text-sm text-muted-foreground text-center py-8">Select a conversation</p> : (
                <div className="flex flex-col h-full">
                  <button onClick={() => setActiveConv(null)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-2"><ChevronLeft className="w-3.5 h-3.5" /> Back</button>
                  {loadingMsgs ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div> : (
                    <div className="space-y-2 flex-1 overflow-y-auto">
                      {messages.map((m, i) => (
                        <div key={i} className="p-2 rounded-lg text-sm max-w-[85%] bg-muted">
                          <p className="whitespace-pre-wrap">{m.message}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">{m.from?.username || m.from?.id || ""} · {m.created_time && new Date(m.created_time).toLocaleString()}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-2">Replying via Instagram isn't supported yet — reply from your Instagram inbox.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}