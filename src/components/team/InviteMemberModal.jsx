import { useState } from "react";
import { X, Mail, Phone, Loader2, Copy, Check, MessageSquare } from "lucide-react";

const ROLES = [
  { value: "team_member", label: "Team Member" },
  { value: "team_captain", label: "Team Captain" },
  { value: "team_leader", label: "Team Leader" },
  { value: "admin", label: "Admin" },
];

export default function InviteMemberModal({ team, onClose, onInvite }) {
  const [method, setMethod] = useState("email"); // email | phone
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("team_member");
  const [inviting, setInviting] = useState(false);
  const [inviteUrl, setInviteUrl] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleInvite = async () => {
    if (method === "email" && !email.trim()) return;
    if (method === "phone" && !phone.trim()) return;
    setInviting(true);
    try {
      const payload = { action: "invite_member", team_id: team.id, role };
      if (method === "email") payload.email = email;
      else payload.phone = phone;
      const res = await onInvite(payload);
      if (res?.invite_url) setInviteUrl(res.invite_url);
      else onClose();
    } catch (err) {
      alert(err?.message || "Failed to invite");
    } finally {
      setInviting(false);
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">Invite Team Member</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        {inviteUrl ? (
          <div className="p-6 space-y-4">
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center mx-auto mb-3"><Check className="w-7 h-7 text-green-600" /></div>
              <p className="font-semibold">Invite sent!</p>
              <p className="text-sm text-muted-foreground mt-1">Share this link with them directly:</p>
            </div>
            <div className="bg-muted rounded-xl p-3 border border-border">
              <p className="text-xs font-mono break-all">{inviteUrl}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={copyLink} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">
                {copied ? <><Check className="w-4 h-4" /> Copied!</> : <><Copy className="w-4 h-4" /> Copy Link</>}
              </button>
              <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Done</button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4">
            {/* Method toggle */}
            <div className="flex gap-1 bg-muted rounded-lg p-1">
              <button onClick={() => setMethod("email")} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium ${method === "email" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
                <Mail className="w-3.5 h-3.5" /> Email
              </button>
              <button onClick={() => setMethod("phone")} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium ${method === "phone" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
                <Phone className="w-3.5 h-3.5" /> Phone
              </button>
            </div>

            {method === "email" ? (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Email Address</label>
                <input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="colleague@example.com" className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" autoFocus />
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Phone Number</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} type="tel" placeholder="+1 555 000 0000" className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" autoFocus />
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><MessageSquare className="w-3 h-3" /> We'll generate a text-friendly invite link you can share.</p>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Role</label>
              <select value={role} onChange={e => setRole(e.target.value)} className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
          </div>
        )}

        {!inviteUrl && (
          <div className="flex gap-3 p-6 border-t border-border bg-muted/30">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={handleInvite} disabled={inviting || (method === "email" ? !email.trim() : !phone.trim())} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {inviting ? <Loader2 className="w-4 h-4 animate-spin" /> : method === "email" ? <Mail className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
              Send Invite
            </button>
          </div>
        )}
      </div>
    </div>
  );
}