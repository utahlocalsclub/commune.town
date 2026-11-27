import { Phone, MessageSquare, Users, Mail, MessageCircle, NotebookPen, Settings as Gear, HelpCircle, Link2, Link2Off, Bot, BookUser, Camera } from "lucide-react";

/**
 * PhoneHomeScreen — the phone's home screen. The old top nav row (Chat,
 * Messages, Groups, Email, Text, Call Notes + the settings / help / mirror
 * buttons) lives here as app icons, like a real cell phone: tap an app to
 * open it.
 */
export default function PhoneHomeScreen({ onOpen, wallpaper, linked, onToggleLinked }) {
  const apps = [
    { id: "chat", label: "Chat", icon: Phone, color: "bg-blue-500" },
    { id: "messages", label: "Messages", icon: MessageSquare, color: "bg-emerald-500" },
    { id: "team", label: "Groups", icon: Users, color: "bg-purple-500" },
    { id: "email", label: "Email", icon: Mail, color: "bg-orange-500" },
    { id: "text", label: "Text", icon: MessageCircle, color: "bg-teal-500" },
    { id: "notes", label: "Call Notes", icon: NotebookPen, color: "bg-pink-500" },
    { id: "notesarchive", label: "Notes", icon: NotebookPen, color: "bg-rose-500" },
    { id: "ais", label: "AIs", icon: Bot, color: "bg-sky-500" },
    { id: "contacts", label: "Contacts", icon: BookUser, color: "bg-cyan-500" },
    { id: "scanphoto", label: "Scan Photo", icon: Camera, color: "bg-fuchsia-500" },
    { id: "settings", label: "Settings", icon: Gear, color: "bg-slate-500" },
    { id: "help", label: "Help", icon: HelpCircle, color: "bg-indigo-500" },
  ];
  return (
    <div className="flex-1 min-h-0 relative overflow-hidden bg-black">
      {wallpaper && <img src={wallpaper} className="absolute inset-0 w-full h-full object-cover opacity-30" alt="" />}
      <div className="relative h-full flex flex-col items-center justify-center px-4 py-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40 mb-6">Commune Phone</p>
        <div className="grid grid-cols-3 gap-x-4 gap-y-5">
          {apps.map(a => {
            const Icon = a.icon;
            return (
              <button key={a.id} onClick={() => onOpen(a.id)} className="flex flex-col items-center gap-1.5 group">
                <span className={`w-14 h-14 rounded-2xl ${a.color} flex items-center justify-center shadow-lg group-active:scale-95 group-hover:scale-105 transition-transform`}>
                  <Icon className="w-6 h-6 text-white" />
                </span>
                <span className="text-[10px] font-medium text-white/80">{a.label}</span>
              </button>
            );
          })}
        </div>
        <button onClick={onToggleLinked} title={linked ? "The phone mirrors the Communication Hub's tab" : "The phone keeps its own tab"}
          className="mt-8 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-medium bg-white/10 text-white/80 hover:bg-white/20 transition-colors">
          {linked ? <Link2 className="w-3 h-3" /> : <Link2Off className="w-3 h-3" />}
          {linked ? "Mirroring the hub" : "Independent of the hub"}
        </button>
      </div>
    </div>
  );
}