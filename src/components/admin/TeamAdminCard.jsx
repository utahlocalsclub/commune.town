import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { ChevronDown, UserMinus, UserCheck, UserX, Mail, Clock } from "lucide-react";

/**
 * TeamAdminCard — one team in the Admin Panel, expandable to show and manage
 * its members: remove members, accept/decline pending join requests, and see
 * pending invites. Updates go straight to the Team entity (admin access).
 */
export default function TeamAdminCard({ team, users, onChanged }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const members = (team.member_ids || []).map(id => users.find(u => u.id === id)).filter(Boolean);
  const pendingInvites = (team.pending_invites || []).filter(i => i.status === "pending");
  const joinRequests = (team.join_requests || []).filter(r => r.status === "pending");

  const removeMember = async (m) => {
    if (m.id === team.team_lead_id) { alert("The team lead can't be removed."); return; }
    if (!confirm(`Remove ${m.full_name || m.email} from ${team.name}?`)) return;
    setBusy(m.id);
    try {
      const idx = (team.member_ids || []).indexOf(m.id);
      const removedEmail = (team.member_emails || [])[idx];
      await base44.entities.Team.update(team.id, {
        member_ids: (team.member_ids || []).filter(id => id !== m.id),
        member_emails: (team.member_emails || []).filter(e => e !== removedEmail),
      });
      try { await base44.entities.User.update(m.id, { team_id: null }); } catch {}
      onChanged?.();
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || "Remove failed");
    } finally { setBusy(""); }
  };

  const respondRequest = async (r, approve) => {
    setBusy(r.user_id);
    try {
      const updatedRequests = (team.join_requests || []).map(x => x.user_id === r.user_id
        ? { ...x, status: approve ? "accepted" : "declined", responded_at: new Date().toISOString() }
        : x);
      const patch = { join_requests: updatedRequests };
      if (approve) {
        if (!(team.member_ids || []).includes(r.user_id)) patch.member_ids = [...(team.member_ids || []), r.user_id];
        if (!(team.member_emails || []).includes(r.email)) patch.member_emails = [...(team.member_emails || []), r.email];
      }
      await base44.entities.Team.update(team.id, patch);
      if (approve) { try { await base44.entities.User.update(r.user_id, { team_id: team.id }); } catch {} }
      onChanged?.();
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || "Failed");
    } finally { setBusy(""); }
  };

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between p-3 text-left hover:bg-muted/40 transition-colors gap-2">
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{team.name}</p>
          <p className="text-xs text-muted-foreground truncate">
            Lead: {team.team_lead_email || "—"} · {members.length} member{members.length === 1 ? "" : "s"}
            {joinRequests.length > 0 ? ` · ${joinRequests.length} join request${joinRequests.length > 1 ? "s" : ""}` : ""}
            {pendingInvites.length > 0 ? ` · ${pendingInvites.length} pending invite${pendingInvites.length > 1 ? "s" : ""}` : ""}
          </p>
        </div>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform flex-shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="p-3 pt-2 space-y-3 border-t border-border">
          <div>
            <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5">Members</p>
            {members.length === 0 ? <p className="text-xs text-muted-foreground">No members</p> : (
              <div className="space-y-1">
                {members.map(m => (
                  <div key={m.id} className="flex items-center justify-between text-xs bg-muted rounded-lg px-2 py-1.5 gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{m.full_name || m.email}</p>
                      <p className="text-muted-foreground truncate">{m.email} · {(m.role || "user").replace(/_/g, " ")}</p>
                    </div>
                    {m.id !== team.team_lead_id && (
                      <button onClick={() => removeMember(m)} disabled={busy === m.id} className="flex items-center gap-1 text-destructive hover:bg-destructive/10 px-2 py-1 rounded-md flex-shrink-0 disabled:opacity-50">
                        <UserMinus className="w-3 h-3" /> Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          {joinRequests.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5">Join requests</p>
              <div className="space-y-1">
                {joinRequests.map(r => (
                  <div key={r.user_id} className="flex items-center justify-between text-xs bg-amber-50 dark:bg-amber-950/20 rounded-lg px-2 py-1.5 gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{r.name || r.email}</p>
                      <p className="text-muted-foreground truncate flex items-center gap-1"><Clock className="w-3 h-3" /> {r.requested_at ? new Date(r.requested_at).toLocaleDateString() : ""}</p>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      <button onClick={() => respondRequest(r, true)} disabled={busy === r.user_id} className="flex items-center gap-1 text-emerald-600 hover:bg-emerald-500/10 px-2 py-1 rounded-md disabled:opacity-50"><UserCheck className="w-3 h-3" /> Accept</button>
                      <button onClick={() => respondRequest(r, false)} disabled={busy === r.user_id} className="flex items-center gap-1 text-destructive hover:bg-destructive/10 px-2 py-1 rounded-md disabled:opacity-50"><UserX className="w-3 h-3" /> Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {pendingInvites.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5">Pending invites</p>
              <div className="space-y-1">
                {pendingInvites.map((i, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs bg-muted rounded-lg px-2 py-1.5">
                    <Mail className="w-3 h-3 text-muted-foreground" />
                    <span className="truncate">{i.email || i.phone}</span>
                    <span className="text-muted-foreground ml-auto">{i.role || "member"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="text-[10px] text-muted-foreground">Referral code: {team.referral_code || "—"}</p>
        </div>
      )}
    </div>
  );
}