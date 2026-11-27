import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { UserPlus, FileEdit, TrendingUp, Trash2, Users, Loader2, ChevronRight } from "lucide-react";

const ACTION_META = {
  created: { verb: "added", icon: UserPlus, chip: "bg-green-500/10 text-green-600" },
  updated: { verb: "updated", icon: FileEdit, chip: "bg-blue-500/10 text-blue-600" },
  stage_change: { verb: "moved", icon: TrendingUp, chip: "bg-purple-500/10 text-purple-600" },
  deleted: { verb: "deleted", icon: Trash2, chip: "bg-red-500/10 text-red-600" },
};
const ENTITY_LABEL = { Contact: "contact", Deck: "deck", Opportunity: "deal" };
const AVATAR_COLORS = ["bg-blue-500", "bg-purple-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-cyan-500", "bg-indigo-500", "bg-teal-500"];

function timeAgo(iso) {
  if (!iso) return "";
  const diffH = (Date.now() - new Date(iso).getTime()) / 3600000;
  if (diffH < 1) return "just now";
  if (diffH < 24) return `${Math.floor(diffH)}h ago`;
  if (diffH < 48) return "yesterday";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function linkFor(ev) {
  if (ev.entity_type === "Contact" && ev.entity_id) return `/add-lead?id=${ev.entity_id}`;
  if (ev.entity_type === "Deck") return "/decks";
  if (ev.entity_type === "Opportunity" && ev.entity_id) return `/opportunity?id=${ev.entity_id}`;
  return null;
}

// Centralized team activity feed — who updated contacts, modified decks, or
// changed deal statuses. Logged automatically by the Team Feed workflows.
export default function TeamFeedCard({ limit = 10 }) {
  const navigate = useNavigate();
  const { team } = useWorkspace();
  const [events, setEvents] = useState(null);

  useEffect(() => {
    if (!team?.id) { setEvents([]); return; }
    let active = true;
    base44.functions.invoke("workspaceQuery", {
      action: "list",
      entity_name: "TeamActivityEvent",
      team_id: team.id,
      sort: "-created_date",
      limit: 30,
    }).then((res) => {
      if (!active) return;
      const rows = res?.data?.data !== undefined ? res.data.data : res?.data;
      setEvents(Array.isArray(rows) ? rows.filter((ev) => ev.team_id === team.id) : []);
    }).catch(() => { if (active) setEvents([]); });
    return () => { active = false; };
  }, [team?.id]);

  if (!events) return <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  if (!events.length) {
    return (
      <div className="text-center py-8">
        <Users className="w-8 h-8 mx-auto mb-2 text-muted-foreground/30" />
        <p className="text-xs text-muted-foreground">Team activity will appear here as members update contacts, decks, and deals.</p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {events.slice(0, limit).map(ev => {
        const meta = ACTION_META[ev.action] || ACTION_META.updated;
        const Icon = meta.icon;
        const initials = (ev.user_name || ev.user_email || "?")
          .split(" ")
          .map(w => w[0])
          .slice(0, 2)
          .join("")
          .toUpperCase();
        const avatarColor = AVATAR_COLORS[(ev.user_name || ev.user_email || "").length % AVATAR_COLORS.length];
        const to = linkFor(ev);
        const row = (
          <>
            <span className={`w-7 h-7 rounded-full ${avatarColor} text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0`}>
              {initials}
            </span>
            <span className={`w-5 h-5 rounded-lg ${meta.chip} flex items-center justify-center flex-shrink-0 -ml-2 -mt-3 ring-2 ring-card`}>
              <Icon className="w-3 h-3" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="text-xs block truncate">
                <span className="font-semibold">{ev.user_name || ev.user_email || "Teammate"}</span>{" "}
                {meta.verb} {ENTITY_LABEL[ev.entity_type] || ev.entity_type}
                {ev.entity_name ? <span className="font-medium"> “{ev.entity_name}”</span> : null}
                {ev.details ? <span className="text-muted-foreground"> — {ev.details}</span> : null}
              </span>
              <span className="text-[10px] text-muted-foreground">{timeAgo(ev.created_date)}</span>
            </span>
            {to && <ChevronRight className="w-3 h-3 text-muted-foreground/40 flex-shrink-0" />}
          </>
        );
        return to ? (
          <button key={ev.id} type="button" onClick={() => navigate(to)} className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-muted/60 transition-colors text-left group">
            {row}
          </button>
        ) : (
          <div key={ev.id} className="w-full flex items-center gap-2 p-1.5">{row}</div>
        );
      })}
    </div>
  );
}