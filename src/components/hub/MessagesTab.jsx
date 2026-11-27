import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Send, Users, UserPlus, Loader2 } from "lucide-react";

export default function MessagesTab() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [inviteLink, setInviteLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([
      base44.entities.Team.list("-updated_date", 50).catch(() => []),
      base44.entities.User.list().catch(() => []),
    ]).then(([t, u]) => {
      setTeams(t || []);
      setUsers(u || []);
      setLoading(false);
    });
  }, []);

  const teammates = [];
  teams.forEach(t => (t.member_ids || []).forEach(id => {
    if (id !== user?.id && !teammates.find(u => u.id === id)) {
      const u = users.find(x => x.id === id);
      teammates.push({ id, name: u?.full_name || `User ${String(id).slice(-4)}`, email: u?.email });
    }
  }));

  const myTeam = teams.find(t => t.member_ids?.includes(user?.id));
  const inviteUrl = myTeam?.referral_code ? `${window.location.origin}/?ref=${myTeam.referral_code}` : "";

  useEffect(() => {
    if (!activeUser || !user) return;
    base44.entities.DirectMessage.filter({ $or: [{ from_user_id: user.id, to_user_id: activeUser.id }, { from_user_id: activeUser.id, to_user_id: user.id }] }, "created_date", 200).then(setMessages).catch(() => setMessages([]));
    const unsub = base44.entities.DirectMessage.subscribe?.((e) => {
      if (e.type !== "create") return;
      const d = e.data;
      if ((d.from_user_id === activeUser.id && d.to_user_id === user.id) || (d.from_user_id === user.id && d.to_user_id === activeUser.id)) setMessages(prev => [...prev, d]);
    });
    return () => unsub?.();
  }, [activeUser?.id, user?.id]);

  const send = async () => {
    const text = input.trim(); if (!text || !activeUser || !user) return;
    setInput("");
    const msg = await base44.entities.DirectMessage.create({ from_user_id: user.id, from_name: user.full_name, to_user_id: activeUser.id, to_name: activeUser.name, content: text });
    setMessages(prev => [...prev, msg]);
  };

  const copyInvite = () => {
    if (!inviteUrl) { navigate("/team"); return; }
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) return <div className="flex items-center justify-center h-full"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;

  return (
    <div className="h-full flex">
      <div className="w-28 sm:w-48 border-r border-border overflow-y-auto flex-shrink-0">
        <p className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase">Team</p>
        {teammates.length === 0 ? (
          <div className="px-3 py-3 space-y-2">
            <p className="text-xs text-muted-foreground">No team members yet.</p>
            <button onClick={copyInvite} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">
              <UserPlus className="w-3.5 h-3.5" /> {copied ? "Copied!" : "Invite Team Member"}
            </button>
          </div>
        ) : teammates.map(u => (
          <button key={u.id} onClick={() => setActiveUser(u)} className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm ${activeUser?.id === u.id ? "bg-primary/10" : "hover:bg-muted"}`}>
            <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-semibold text-primary">{u.name.charAt(0)}</div>
            <span className="truncate">{u.name}</span>
          </button>
        ))}
      </div>
      <div className="flex-1 flex flex-col min-w-0">
        {activeUser ? (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {messages.map(m => (
                <div key={m.id} className={`flex ${m.from_user_id === user.id ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${m.from_user_id === user.id ? "bg-primary text-white rounded-tr-sm" : "bg-muted border border-border rounded-tl-sm"}`}>{m.content}</div>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-border flex gap-2">
              <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} placeholder={`Message ${activeUser.name}...`} className="flex-1 px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              <button onClick={send} className="px-4 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center gap-1.5"><Send className="w-4 h-4" /></button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
            {teammates.length === 0 ? (
              <div className="text-center space-y-3">
                <Users className="w-10 h-10 mx-auto opacity-30" />
                <p>Invite team members to start messaging</p>
                <button onClick={copyInvite} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 mx-auto">
                  <UserPlus className="w-4 h-4" /> {copied ? "Link Copied!" : "Invite Team Member"}
                </button>
              </div>
            ) : <p>Select a teammate to start messaging</p>}
          </div>
        )}
      </div>
    </div>
  );
}