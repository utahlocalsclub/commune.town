import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Wand2, Mail, RefreshCw, Sparkles, Clock, ChevronDown, EyeOff, Send, Inbox, Folder, FolderOpen } from "lucide-react";
import ReviewSendModal from "../../Today/ReviewSendModal";
import EmailFolderManager from "./EmailFolderManager";

// Email review queue — one card per unread incoming thread that needs a reply.
// Click a card to read the FULL email, then "Draft reply" generates an AI reply
// to edit & send. File emails into folders for organization; mark a folder
// "ignored" to stop its emails from surfacing or triggering automations.
export default function ReviewDrafts() {
  const [userEmail, setUserEmail] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [emailDetail, setEmailDetail] = useState(null);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [draftingId, setDraftingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState("");
  const [folders, setFolders] = useState([]); // [{name, ignored}]
  const [folderFilter, setFolderFilter] = useState("all");
  const [movingId, setMovingId] = useState(null);
  const [moveInput, setMoveInput] = useState("");
  const [showFolderMgr, setShowFolderMgr] = useState(false);

  useEffect(() => {
    base44.auth.me().then(u => setUserEmail((u?.email || "").toLowerCase())).catch(() => setUserEmail(""));
  }, []);

  const loadFolders = useCallback(async () => {
    try {
      const list = await base44.entities.EmailRule.filter({ rule_type: { $in: ["folder", "ignore_folder"] } }, "-created_date", 200).catch(() => []);
      const map = {};
      for (const r of (list || [])) {
        if (!r.folder) continue;
        if (!map[r.folder]) map[r.folder] = { name: r.folder, ignored: false };
        if (r.rule_type === "ignore_folder") map[r.folder].ignored = true;
      }
      setFolders(Object.values(map));
    } catch {}
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await base44.entities.EmailTriage.filter({ action_needed: true, handled: false }, "-received_date", 60).catch(() => []);
      let filtered = list || [];
      if (userEmail) filtered = filtered.filter(t => (t.from_email || "").toLowerCase() !== userEmail);
      if (folderFilter !== "all") filtered = filtered.filter(t => (t.folder || "(Unfiled)") === folderFilter);
      const byThread = new Map();
      for (const t of filtered) {
        const key = t.thread_id || t.id;
        if (!byThread.has(key)) byThread.set(key, t);
      }
      setItems([...byThread.values()]);
    } finally { setLoading(false); }
  }, [userEmail, folderFilter]);

  useEffect(() => { if (userEmail !== "") { load(); loadFolders(); } }, [userEmail]);

  const scanNow = async () => {
    setScanning(true); setMsg("");
    try {
      await base44.functions.invoke("triageEmail", { scan: true });
      setMsg("Scanned for new unread emails.");
      await load();
    } catch (e) { setMsg("Scan failed: " + (e?.message || "error")); }
    finally { setScanning(false); }
  };

  const expand = async (t) => {
    if (expandedId === t.id) { setExpandedId(null); setEmailDetail(null); setDraft(null); return; }
    setExpandedId(t.id); setEmailDetail(null); setDraft(null); setMsg(""); setMovingId(null);
    setLoadingEmail(true);
    try {
      const res = await base44.functions.invoke("gmailInbox", { action: "get", messageId: t.message_id });
      setEmailDetail(res?.data?.message || null);
    } catch { setEmailDetail(null); }
    finally { setLoadingEmail(false); }
  };

  const draftReply = async (t) => {
    setDraftingId(t.id); setDraft(null); setMsg("");
    try {
      await base44.functions.invoke("draftEmailReplies", { triageId: t.id });
      const pend = await base44.entities.PendingMessage.filter({ automation_id: t.id, status: "pending" }, "-created_date", 1).catch(() => []);
      if (pend && pend.length) { setDraft(pend[0]); setMsg("Draft ready — review & send."); }
      else setMsg("Could not draft a reply for this email.");
      await load();
    } catch (e) { setMsg("Draft failed: " + (e?.message || "error")); }
    finally { setDraftingId(null); }
  };

  const ignoreThread = async (t) => {
    if (!confirm("Ignore this thread? Future emails in this conversation won't surface for review.")) return;
    try {
      if (t.thread_id) await base44.entities.EmailTriage.updateMany({ thread_id: t.thread_id }, { $set: { handled: true, user_category: "ignored" } }).catch(() => {});
      else await base44.entities.EmailTriage.update(t.id, { handled: true, user_category: "ignored" }).catch(() => {});
      setMsg("Thread ignored.");
      setExpandedId(null); setEmailDetail(null); setDraft(null);
      await load();
    } catch (e) { setMsg("Failed: " + (e?.message || "error")); }
  };

  const startMove = (t) => { setMovingId(t.id); setMoveInput(t.folder || ""); };
  const submitMove = async (t) => {
    const name = moveInput.trim();
    if (!name) { setMovingId(null); return; }
    const isIgnored = folders.some(f => f.name === name && f.ignored);
    try {
      await base44.entities.EmailTriage.update(t.id, { folder: name, ...(isIgnored ? { handled: true, user_category: "ignored", is_important: false, action_needed: false } : {}) }).catch(() => {});
      // upsert a sender→folder rule so future emails from this sender auto-file
      if (t.from_email) {
        const existing = await base44.entities.EmailRule.filter({ rule_type: "folder", email_address: t.from_email.toLowerCase() }, "-created_date", 1).catch(() => []);
        if (existing && existing.length) await base44.entities.EmailRule.update(existing[0].id, { folder: name }).catch(() => {});
        else await base44.entities.EmailRule.create({ rule_type: "folder", email_address: t.from_email.toLowerCase(), folder: name, label: `${name}`, active: true }).catch(() => {});
      }
      setMsg(isIgnored ? `Filed to "${name}" (ignored) — removed from review.` : `Filed to "${name}".`);
      setMovingId(null);
      await load(); await loadFolders();
    } catch (e) { setMsg("Move failed: " + (e?.message || "error")); }
  };

  const onDone = () => { setEditing(null); setDraft(null); load(); };

  const urgencyColor = (u) => u === "high" ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400" : u === "medium" ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400" : "bg-muted text-muted-foreground";
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const folderNames = folders.map(f => f.name);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header: scan + folder filter + folder manager */}
      <div className="flex items-center gap-1.5 px-1 pb-2 flex-shrink-0">
        <select value={folderFilter} onChange={e => setFolderFilter(e.target.value)} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 max-w-[120px]">
          <option value="all">All folders</option>
          <option value="(Unfiled)">Unfiled</option>
          {folderNames.map(f => <option key={f} value={f}>{f}</option>)}
        </select>
        <button onClick={() => setShowFolderMgr(true)} className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-border text-muted-foreground text-xs font-medium hover:bg-muted" title="Manage folders">
          <FolderOpen className="w-3.5 h-3.5" /> Folders
        </button>
        <button onClick={scanNow} disabled={scanning} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 disabled:opacity-50 ml-auto">
          {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          {scanning ? "Scanning…" : "Scan unread"}
        </button>
      </div>

      {msg && <div className="text-[11px] text-primary bg-primary/10 px-2.5 py-1.5 rounded-lg mb-2 flex-shrink-0">{msg}</div>}

      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
        {loading ? (
          <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : items.length === 0 ? (
          <div className="text-center py-10 px-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3"><Inbox className="w-6 h-6 text-primary" /></div>
            <p className="text-sm font-medium">{folderFilter === "all" ? "All caught up" : "Nothing in this folder"}</p>
            <p className="text-xs text-muted-foreground mt-1">No unread incoming emails need a reply right now. New emails are scanned automatically — tap "Scan unread" to check for anything missed.</p>
          </div>
        ) : (
          items.map(t => (
            <div key={t.id} className="border border-border rounded-lg bg-card overflow-hidden">
              <button onClick={() => expand(t)} className="w-full text-left p-2.5 hover:bg-muted/30 transition-colors">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="text-sm font-semibold truncate flex-1">{t.from_name || t.contact_name || t.from_email}</p>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {t.folder && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground flex items-center gap-0.5"><Folder className="w-2.5 h-2.5" />{t.folder}</span>}
                    {t.urgency && <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${urgencyColor(t.urgency)}`}>{t.urgency}</span>}
                    <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${expandedId === t.id ? "rotate-180" : ""}`} />
                  </div>
                </div>
                <p className="text-xs font-medium truncate mb-0.5">{t.subject || "(no subject)"}</p>
                <p className="text-[11px] text-muted-foreground truncate">{t.snippet}</p>
                {t.recommendation && <p className="text-[11px] text-primary mt-1 truncate">💡 {t.recommendation}</p>}
              </button>

              {expandedId === t.id && (
                <div className="border-t border-border p-2.5 space-y-2 bg-muted/20">
                  {t.ai_summary && (
                    <div className="bg-primary/5 rounded-md p-2">
                      <p className="text-[10px] font-semibold text-primary/70 uppercase tracking-wide mb-0.5">AI summary</p>
                      <p className="text-[11px] text-foreground/80">{t.ai_summary}</p>
                    </div>
                  )}

                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1">Full email</p>
                    {loadingEmail ? (
                      <div className="flex items-center justify-center py-4"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>
                    ) : emailDetail ? (
                      <div className="border border-border rounded-md bg-card p-2 max-h-48 overflow-y-auto text-[11px]">
                        <p className="text-[10px] text-muted-foreground mb-1"><b>From:</b> {esc(emailDetail.from)} · <b>Date:</b> {emailDetail.date}</p>
                        {emailDetail.html ? (
                          <div className="prose prose-sm max-w-none [&_img]:max-w-full" dangerouslySetInnerHTML={{ __html: emailDetail.html }} />
                        ) : (
                          <pre className="whitespace-pre-wrap font-sans text-[11px] text-foreground">{emailDetail.text || emailDetail.snippet || "(empty)"}</pre>
                        )}
                      </div>
                    ) : <p className="text-[11px] text-muted-foreground">Could not load the full email.</p>}
                  </div>

                  {/* Move to folder */}
                  {movingId === t.id ? (
                    <div className="flex items-center gap-1.5">
                      <input list="folder-options" value={moveInput} onChange={e => setMoveInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") submitMove(t); if (e.key === "Escape") setMovingId(null); }} placeholder="Folder name…" className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" autoFocus />
                      <datalist id="folder-options">{folderNames.map(f => <option key={f} value={f} />)}</datalist>
                      <button onClick={() => submitMove(t)} className="px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Save</button>
                      <button onClick={() => setMovingId(null)} className="p-1.5 text-muted-foreground hover:text-foreground"><EyeOff className="w-3.5 h-3.5" /></button>
                    </div>
                  ) : null}

                  {draft && (
                    <div className="border-l-2 border-primary/40 pl-2">
                      <p className="text-[10px] font-semibold text-primary/70 uppercase tracking-wide mb-0.5 flex items-center gap-1"><Sparkles className="w-2.5 h-2.5" /> Drafted reply</p>
                      <p className="text-[11px] font-medium mb-0.5">{draft.subject}</p>
                      <div className="text-[11px] text-foreground/80 max-h-32 overflow-y-auto" dangerouslySetInnerHTML={{ __html: draft.body || "" }} />
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                    <button onClick={() => setEditing(draft || { to: t.from_email, subject: "Re: " + (t.subject || ""), body: "", contact_id: t.contact_id, contact_name: t.contact_name, automation_id: t.id, channel: "email", status: "pending" })} disabled={!draft && draftingId !== t.id} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 disabled:opacity-40">
                      <Send className="w-3 h-3" /> {draft ? "Edit & Send" : "No draft yet"}
                    </button>
                    <button onClick={() => draftReply(t)} disabled={draftingId === t.id} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground text-xs font-medium hover:bg-muted disabled:opacity-40">
                      {draftingId === t.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />} {draft ? "Redraft" : "Draft reply"}
                    </button>
                    {movingId !== t.id && (
                      <button onClick={() => startMove(t)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground text-xs font-medium hover:bg-muted">
                        <Folder className="w-3 h-3" /> {t.folder ? "Move" : "File"}
                      </button>
                    )}
                    <button onClick={() => ignoreThread(t)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground text-xs font-medium hover:bg-muted ml-auto">
                      <EyeOff className="w-3 h-3" /> Ignore thread
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {editing && <ReviewSendModal item={editing} onClose={() => setEditing(null)} onDone={onDone} />}
      {showFolderMgr && <EmailFolderManager onClose={() => setShowFolderMgr(false)} onChanged={() => { loadFolders(); load(); }} />}
    </div>
  );
}