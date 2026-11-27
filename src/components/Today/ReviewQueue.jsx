import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { recordVisibleToUser } from "@/lib/teamDataLayer";
import { Inbox, Mail, MessageCircle, Edit3, ChevronRight, Loader2 } from "lucide-react";
import ReviewSendModal from "./ReviewSendModal";
import { socialDraftCall, socialReviewState } from "@/lib/socialDraftReview";

// The review-by-default queue: every message an automation generated while
// "auto_send" is off lands here. Review, edit, and send (or skip) with one click.
export default function ReviewQueue() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isTeamMode } = useWorkspace();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [queueError, setQueueError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await base44.entities.PendingMessage.filter({ status: "pending" }, "-created_date", 200).catch(() => []);
      let rows = res || [];
      const socials = rows.filter((row) => row.channel === "social");
      if (socials.length) {
        const refreshed = await Promise.all(socials.map(async (row) => {
          try {
            const data = await socialDraftCall("classify", { id: row.id });
            return data.draft || row;
          } catch (e) {
            return { ...row, medical_flag: true, review_required: true, medical_reasons: row.medical_reasons?.length ? row.medical_reasons : ["classification_missing"] };
          }
        }));
        const byId = new Map(refreshed.map((row) => [row.id, row]));
        rows = rows.map((row) => byId.get(row.id) || row);
      }
      // Personal queue: a draft with owner_user_id belongs to that user, even
      // when an admin created it. Team workspace already queried that team only.
      setItems(isTeamMode ? rows : rows.filter((row) => recordVisibleToUser(row, user?.id, "PendingMessage")));
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [user?.id, isTeamMode]);

  const onDone = () => { setEditing(null); setConfirming(null); load(); };

  const startApprove = async (it) => {
    setQueueError("");
    try {
      const data = await socialDraftCall("issue_confirm", { id: it.id });
      if (data.needed === false) { load(); return; }
      setConfirming({ id: it.id, nonce: data.nonce, reasons: data.reasons || [] });
    } catch (err) {
      setQueueError(err?.message || "Could not start the confirm step.");
    }
  };

  const finishApprove = async () => {
    if (!confirming?.nonce) return;
    setQueueError("");
    try {
      await socialDraftCall("approve", { id: confirming.id, confirm_nonce: confirming.nonce });
      setConfirming(null);
      load();
    } catch (err) {
      setQueueError(err?.message || "Approval was not saved.");
    }
  };

  if (!loading && items.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 px-1">
        <Inbox className="w-4 h-4 text-amber-600" />
        <h2 className="text-sm font-semibold">Review Queue</h2>
        <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{items.length}</span>
        <span className="text-[11px] text-muted-foreground">— automation drafts waiting for your approval</span>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading drafts…</div>
      ) : (
        <div className="space-y-1.5">
          {queueError && <p className="text-xs text-destructive px-1">{queueError}</p>}
          {items.map(it => {
            const isEmail = it.channel !== "text" && it.channel !== "social" && it.channel !== "ad";
            const review = socialReviewState(it);
            const border = review?.medical ? "border-red-300 dark:border-red-900/60" : review ? "border-emerald-300 dark:border-emerald-900/50" : "border-amber-200 dark:border-amber-900/50";
            return (
              <div key={it.id} className={`flex items-center gap-3 p-3 bg-card border rounded-xl ${border}`}>
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${isEmail ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700"}`}>
                  {isEmail ? <Mail className="w-4 h-4" /> : <MessageCircle className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-sm font-medium truncate">{it.subject || (isEmail ? "(no subject)" : "Message draft")}</p>
                    {review?.medical && <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-800">Medical - needs human review</span>}
                    {review && !review.medical && <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Auto</span>}
                    {review?.medical && review.approved && <span className="flex-shrink-0 text-[10px] font-medium text-emerald-700">Confirmed</span>}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {it.contact_name || it.to || it.platform || "—"}{it.automation_name ? ` · ⚡ ${it.automation_name}` : ""}
                  </p>
                  {review?.medical && review.reasons.length > 0 && (
                    <p className="text-[11px] text-red-700 dark:text-red-300 truncate">{review.reasons.join("; ")}</p>
                  )}
                  {confirming?.id === it.id && (
                    <div className="mt-2 flex items-center gap-2">
                      <button onClick={finishApprove} className="text-xs px-2.5 py-1.5 rounded-lg bg-red-700 text-white">Confirm approval</button>
                      <button onClick={() => setConfirming(null)} className="text-xs px-2 py-1.5 rounded-lg border border-border">Cancel</button>
                    </div>
                  )}
                </div>
                {review?.medical && !review.approved && confirming?.id !== it.id && (
                  <button onClick={() => startApprove(it)} className="text-xs px-2.5 py-1.5 rounded-lg border border-red-300 text-red-800 hover:bg-red-50 flex-shrink-0">Approve</button>
                )}
                <button onClick={() => setEditing(it)} className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 flex-shrink-0">
                  <Edit3 className="w-3 h-3" /> {review?.medical ? "Review" : "Edit & Send"}
                </button>
                {it.contact_id && <button onClick={() => navigate(`/add-lead?id=${it.contact_id}`)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground" title="Open contact"><ChevronRight className="w-4 h-4" /></button>}
              </div>
            );
          })}
        </div>
      )}
      {editing && <ReviewSendModal item={editing} onClose={() => setEditing(null)} onDone={onDone} />}
    </div>
  );
}