import { Link } from "react-router-dom";
import { MapPin, Mail, Pencil } from "lucide-react";

export default function AutomationMapRow({ auto, info, templateNames, onEdit }) {
  const active = auto.status === "active";
  return (
    <div className="bg-card border border-border rounded-xl p-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-sm">{auto.name}</p>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${active ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>{active ? "Active" : "Paused"}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${info.connected ? "bg-primary/10 text-primary" : "bg-amber-100 text-amber-700"}`}>Trigger: {info.label}</span>
            {auto.auto_send ? <span className="text-[10px] text-muted-foreground">Sends automatically</span> : <span className="text-[10px] text-muted-foreground">Held for review</span>}
          </div>
          <p className="text-xs text-muted-foreground mt-1">{info.how}</p>
        </div>
        <button onClick={() => onEdit(auto)} className="flex items-center gap-1 text-xs px-2 py-1 border border-border rounded-lg hover:bg-muted"><Pencil className="w-3 h-3" /> Edit</button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs">
        <span className="flex items-center gap-1 flex-wrap"><MapPin className="w-3 h-3 text-muted-foreground" />
          {info.where.map((w, i) => <Link key={i} to={w.path} className="text-primary hover:underline">{w.label}</Link>)}
        </span>
        <span className="flex items-center gap-1 text-muted-foreground"><Mail className="w-3 h-3" />
          {templateNames.length ? templateNames.join(", ") : "No email templates"}
        </span>
        <span className="text-muted-foreground">{(auto.steps || []).length} steps · {auto.enrolled_count || 0} enrolled</span>
      </div>
    </div>
  );
}