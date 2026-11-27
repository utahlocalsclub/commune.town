import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Send, Loader2, Users, X, Check } from "lucide-react";

export default function SendToTeamModal({ recordId, recordName, type = "contact", onClose }) {
  const { user } = useAuth();
  const [members, setMembers] = useState(null); // null = still loading
  const [hasTeam, setHasTeam] = useState(false);
  const [selected, setSelected] = useState([]);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    base44.functions.invoke("teamManagement", { action: "get_my_team" })
      .then(res => {
        const team = res.data?.team;
        if (!team) { setMembers([]); return; }
        setHasTeam(true);
        const list = (team.member_ids || [])
          .map((id, i) => ({ id, email: (team.member_emails || [])[i] || "Teammate" }))
          .filter(m => m.id && m.id !== user?.id);
        setMembers(list);
      })
      .catch(() => { setMembers([]); setError("Could not load your team."); });
  }, []);

  const toggle = (id) => setSelected(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));

  const send = async () => {
    if (!selected.length) return;
    setSending(true);
    setError("");
    try {
      await base44.functions.invoke("teamShareCopy", { action: "share", type, id: recordId, recipient_ids: selected });
      setDone(true);
      setTimeout(onClose, 1600);
    } catch (err) {
      setError(err?.response?.data?.error || err.message || "Send failed");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl border border-border shadow-xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-syne font-bold text-lg">Send to Team</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          Sends <b className="text-foreground">{recordName || "this record"}</b> as a <b className="text-foreground">copy</b> — it becomes theirs to work on, with no ongoing link to your original.
        </p>

        {done ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
              <Check className="w-6 h-6 text-emerald-600" />
            </div>
            <p className="text-sm font-medium">Sent! They now have their own copy.</p>
          </div>
        ) : (
          <>
            {members === null ? (
              <div className="flex items-center justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            ) : members.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                <Users className="w-4 h-4" /> {hasTeam
                  ? "You're the only member of your team so far — invite teammates on the Team page first."
                  : (error || "You're not on a team yet — create or join one on the Team page first.")}
              </div>
            ) : (
              <>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {members.map(m => (
                    <button key={m.id} onClick={() => toggle(m.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors ${selected.includes(m.id) ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}>
                      <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center text-xs font-semibold flex-shrink-0">
                        {(m.email || "?").charAt(0).toUpperCase()}
                      </div>
                      <span className="truncate flex-1">{m.email}</span>
                      {selected.includes(m.id) && <Check className="w-4 h-4 text-primary flex-shrink-0" />}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground mt-2">Your team lead automatically keeps oversight of everything shared in the team.</p>
              </>
            )}

            {error && members !== null && members.length > 0 && <p className="text-xs text-destructive mt-2">{error}</p>}

            <button onClick={send} disabled={sending || !selected.length}
              className="w-full mt-4 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send copy{selected.length > 0 ? ` to ${selected.length}` : ""}
            </button>
          </>
        )}
      </div>
    </div>
  );
}