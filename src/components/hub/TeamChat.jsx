import { useState, useEffect, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { Hash, Users, Plus, Send, ArrowUpRight, Loader2, Search, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

// Live team chat: rooms (channels) + direct messages, with realtime updates.
// In the Communication Hub tab it renders as a SINGLE full-width pane that
// toggles between the room list and the active conversation (no cramped
// split view). In standalone (pop-out) mode it keeps the two-pane layout.
export default function TeamChat({ standalone }) {
  const { user } = useAuth();
  const { team } = useWorkspace();
  const [rooms, setRooms] = useState([]);
  const [members, setMembers] = useState([]);
  const [activeRoomId, setActiveRoomId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [newRoomName, setNewRoomName] = useState("");
  const [showNewRoom, setShowNewRoom] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [showList, setShowList] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!standalone) return;
    const p = new URLSearchParams(window.location.search).get("room");
    if (p) setActiveRoomId(p);
  }, [standalone]);

  const load = useCallback(async () => {
    if (!team) { setLoading(false); return; }
    try {
      let teamRooms = [];
      try { teamRooms = await base44.entities.ChatRoom.filter({ team_id: team.id }, "-updated_date", 200); } catch (e) {}
      teamRooms = teamRooms || [];
      let general = teamRooms.find(r => r.type === "channel" && r.name === "General");
      if (!general) {
        general = await base44.entities.ChatRoom.create({
          name: "General", team_id: team.id, type: "channel",
          member_ids: [team.team_lead_id, ...(team.member_ids || [])],
        });
        teamRooms = [general, ...teamRooms];
      }
      setRooms(teamRooms);
      setActiveRoomId(prev => prev || general.id);

      const ids = [...new Set([team.team_lead_id, ...(team.member_ids || [])])].filter(Boolean);
      const emails = team.member_emails || [];
      let users = [];
      try { users = await base44.entities.User.list("-created_date", 200); } catch (e) {}
      const map = {};
      (users || []).forEach(u => { map[u.id] = u; });
      setMembers(ids.map((id, i) => map[id] || { id, full_name: emails[i] || "Teammate", email: emails[i] || "" }));
    } catch (e) {
      console.error("TeamChat load:", e);
    } finally {
      setLoading(false);
    }
  }, [team?.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!activeRoomId) return;
    const loadMsgs = async () => {
      try { setMessages(await base44.entities.DirectMessage.filter({ room_id: activeRoomId }, "created_date", 200) || []); }
      catch (e) { setMessages([]); }
    };
    loadMsgs();
    const unsub = base44.entities.DirectMessage.subscribe((event) => {
      if (!event.data || event.data.room_id !== activeRoomId) return;
      if (event.type === "create") setMessages(prev => prev.some(m => m.id === event.data.id) ? prev : [...prev, event.data]);
      else if (event.type === "delete") setMessages(prev => prev.filter(m => m.id !== event.data.id));
      else loadMsgs();
    });
    return () => unsub();
  }, [activeRoomId]);

  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [messages]);

  const activeRoom = rooms.find(r => r.id === activeRoomId);
  const roomTitle = activeRoom?.type === "dm"
    ? (members.find(m => activeRoom?.member_ids?.includes(m.id) && m.id !== user.id)?.full_name || "Direct message")
    : (activeRoom?.name || "");

  const send = async () => {
    const content = text.trim();
    if (!content || !activeRoomId) return;
    setText("");
    try {
      await base44.entities.DirectMessage.create({
        room_id: activeRoomId, room_name: activeRoom?.name || "",
        team_id: team?.id, from_user_id: user.id, from_name: user.full_name || user.email,
        to_user_id: null, to_name: "", content,
      });
      try { await base44.entities.ChatRoom.update(activeRoomId, { last_message: content.slice(0, 120), last_message_at: new Date().toISOString() }); } catch (e) {}
    } catch (e) { setText(content); alert("Send failed: " + e.message); }
  };

  const openDM = async (otherUser) => {
    let dm = rooms.find(r => r.type === "dm" && (r.member_ids || []).length === 2 && r.member_ids.includes(user.id) && r.member_ids.includes(otherUser.id));
    if (!dm) {
      dm = await base44.entities.ChatRoom.create({ name: otherUser.full_name || otherUser.email, team_id: team.id, type: "dm", member_ids: [user.id, otherUser.id] });
      setRooms(prev => [dm, ...prev]);
    }
    setActiveRoomId(dm.id);
    setShowList(false);
    setMemberSearch("");
  };

  const createRoom = async () => {
    const name = newRoomName.trim();
    if (!name) return;
    const r = await base44.entities.ChatRoom.create({ name, team_id: team.id, type: "channel", member_ids: [team.team_lead_id, ...(team.member_ids || [])] });
    setRooms(prev => [r, ...prev]);
    setActiveRoomId(r.id);
    setShowList(false);
    setNewRoomName(""); setShowNewRoom(false);
  };

  const popOut = () => {
    const w = window.open(`/team-chat?room=${activeRoomId || ""}`, "commune-team-chat", "width=440,height=720");
    if (w) w.focus();
  };

  const channels = rooms.filter(r => r.type === "channel");
  const dms = rooms.filter(r => r.type === "dm");
  const filteredMembers = members.filter(m => m.id !== user.id && (!memberSearch || (m.full_name || "").toLowerCase().includes(memberSearch.toLowerCase()) || (m.email || "").toLowerCase().includes(memberSearch.toLowerCase())));

  if (loading) return <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  if (!team) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
        <div><Users className="w-8 h-8 mx-auto mb-2 opacity-40" /><p>Join or create a team to use live chat.</p><p className="text-xs mt-1">Go to Team to get started.</p></div>
      </div>
    );
  }

  // -------- Room list (shared markup) --------
  const renderList = (
    <div className="flex flex-col flex-1 min-h-0 bg-muted/20">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase text-muted-foreground">Rooms</span>
        <button onClick={() => setShowNewRoom(s => !s)} className="p-1 rounded hover:bg-muted"><Plus className="w-3.5 h-3.5 text-muted-foreground" /></button>
      </div>
      {showNewRoom && (
        <div className="px-2 py-2 border-b border-border flex gap-1">
          <input value={newRoomName} onChange={e => setNewRoomName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") createRoom(); }} placeholder="New channel…" className="flex-1 px-2 py-1 bg-card border border-border rounded text-xs focus:outline-none" autoFocus />
          <button onClick={createRoom} className="px-2 py-1 bg-primary text-white rounded text-xs">Add</button>
        </div>
      )}
      <div className="overflow-y-auto flex-1">
        {channels.map(r => (
          <button key={r.id} onClick={() => { setActiveRoomId(r.id); setShowList(false); }} className={cn("w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors", activeRoomId === r.id ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground")}>
            <Hash className="w-3.5 h-3.5 flex-shrink-0 opacity-60" /><span className="truncate">{r.name}</span>
          </button>
        ))}
        <p className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase text-muted-foreground">Direct Messages</p>
        {dms.length > 0 && dms.map(r => {
          const other = members.find(m => r.member_ids?.includes(m.id) && m.id !== user.id);
          return (
            <button key={r.id} onClick={() => { setActiveRoomId(r.id); setShowList(false); }} className={cn("w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors", activeRoomId === r.id ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground")}>
              <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0 text-[10px] font-semibold text-primary">{(other?.full_name || "?").charAt(0)}</div>
              <span className="truncate">{other?.full_name || "Direct message"}</span>
            </button>
          );
        })}
        <div className="px-2 py-1.5 mt-1">
          <div className="relative">
            <Search className="absolute left-2 top-1.5 w-3 h-3 text-muted-foreground" />
            <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} placeholder="Message a teammate…" className="w-full pl-7 pr-2 py-1.5 bg-card border border-border rounded text-xs focus:outline-none" />
          </div>
        </div>
        {memberSearch && filteredMembers.map(m => (
          <button key={m.id} onClick={() => openDM(m)} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted text-foreground">
            <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center flex-shrink-0 text-[10px] font-semibold">{(m.full_name || "?").charAt(0)}</div>
            <span className="truncate">{m.full_name}{m.email && <span className="text-muted-foreground text-[11px]"> · {m.email}</span>}</span>
          </button>
        ))}
      </div>
    </div>
  );

  // -------- Conversation (shared markup) --------
  const renderConversation = (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {!standalone && (
            <button onClick={() => setShowList(true)} className="p-1 rounded hover:bg-muted text-muted-foreground" title="Back to rooms">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <Hash className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span className="font-semibold text-sm truncate">{roomTitle}</span>
        </div>
        {!standalone && (
          <button onClick={popOut} title="Pop out chat" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary px-2 py-1 rounded hover:bg-muted">
            <ArrowUpRight className="w-3.5 h-3.5" /> Pop out
          </button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {messages.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-8">No messages yet. Say hi 👋</p>
        ) : messages.map(m => {
          const mine = m.from_user_id === user.id;
          return (
            <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-3 py-1.5 text-sm", mine ? "bg-primary text-white" : "bg-card border border-border")}>
                {!mine && <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">{m.from_name || "Teammate"}</p>}
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
              </div>
              <span className="text-[10px] text-muted-foreground mt-0.5">{m.created_date ? new Date(m.created_date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}</span>
            </div>
          );
        })}
      </div>

      <div className="px-3 py-2.5 border-t border-border bg-card flex-shrink-0 flex items-center gap-2">
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder={`Message ${roomTitle || "team"}…`}
          className="flex-1 px-3 py-2 bg-background border border-border rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
        <button onClick={send} disabled={!text.trim()} className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center disabled:opacity-40 hover:bg-primary/90 flex-shrink-0">
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  // Standalone pop-out keeps the wide two-pane layout; the hub tab is a single
  // full-width pane that toggles between list and conversation.
  if (standalone) {
    return (
      <div className="h-screen flex flex-col bg-background">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-card flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center"><Hash className="w-4 h-4 text-white" /></div>
            <span className="font-semibold text-sm">Team Chat</span>
          </div>
          <a href="/" className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1"><ArrowUpRight className="w-3.5 h-3.5" /> Open full app</a>
        </div>
        <div className="flex-1 min-h-0 flex">
          <div className="w-52 border-r border-border flex flex-col flex-shrink-0 bg-muted/20">{renderList}</div>
          <div className="flex-1 flex flex-col min-w-0">{renderConversation}</div>
        </div>
      </div>
    );
  }

  // Hub tab — single pane, fills the whole box.
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {showList ? renderList : (activeRoomId ? renderConversation : renderList)}
    </div>
  );
}