import { Droppable, Draggable } from "@hello-pangea/dnd";
import { Plus, Calendar, DollarSign, Phone, PhoneOff, Mail, ListTodo, Clock, Users, Zap, Video, Flag } from "lucide-react";
import { getGoogleVoiceCallUrl } from "@/lib/businessSettings";
import CommunicationActions from "@/components/comm/CommunicationActions";
import CardMenu from "./CardMenu";
import { getDemoStatus } from "@/lib/demoStatus";
import ActivityMiniPopup from "./ActivityMiniPopup";

/**
 * Find the most relevant demo meeting synced to Google Calendar for a contact.
 * Returns null if no demo meeting with google_event_id exists.
 */
function getDemoMeeting(activities) {
  if (!activities) return null;
  const demos = activities.filter(a =>
    a._type === "meeting" &&
    (a.type === "Demo" || (a.title || "").startsWith("[DEMO]"))
  );
  if (!demos.length) return null;
  // Prefer scheduled (not completed) demos; among those, the soonest
  const scheduled = demos.filter(d => d.status !== "completed" && d.status !== "cancelled");
  const pool = scheduled.length ? scheduled : demos;
  return pool.sort((a, b) => new Date(a.date) - new Date(b.date))[0];
}

const TYPE_META = {
  meeting: { label: "Meeting", icon: Users },
  call: { label: "Call", icon: Phone },
  email: { label: "Email", icon: Mail },
  task: { label: "Tasks", icon: ListTodo },
  sequence: { label: "Sequence", icon: Zap },
};

const DATE_COLORS = {
  future: { color: "text-green-600", bg: "bg-green-100 dark:bg-green-900/40" },
  today: { color: "text-yellow-600", bg: "bg-yellow-100 dark:bg-yellow-900/40" },
  overdue: { color: "text-red-600", bg: "bg-red-100 dark:bg-red-900/40" },
  completed: { color: "text-muted-foreground", bg: "bg-muted" },
  nodate: { color: "text-muted-foreground/40", bg: "bg-muted/30" },
};

function getDateStatus(dateStr, status) {
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  if (!dateStr) return "nodate";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = new Date(dateStr);
  const ad = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (ad < today) return "overdue";
  if (ad.getTime() === today.getTime()) return "today";
  return "future";
}

const AVATAR_COLORS = ["bg-blue-500", "bg-green-500", "bg-purple-500", "bg-orange-500", "bg-pink-500", "bg-teal-500", "bg-indigo-500", "bg-red-500"];

function getAvatarColor(name) {
  const hash = (name || "?").charCodeAt(0) || 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getActivityDateStr(activity) {
  if (!activity) return null;
  // Meetings store date (date-only) + a separate time field. Combine them into a
  // local datetime so new Date() doesn't shift the day back one (UTC parse of a
  // bare YYYY-MM-DD) and so the scheduled time is honored.
  if (activity._type === "meeting") return activity.time ? `${activity.date}T${activity.time}` : (activity.date ? `${activity.date}T00:00:00` : null);
  // Tasks may be TodoItems (due_date) or CalendarEvent tasks (date + time).
  if (activity._type === "task") {
    if (activity.due_date) return activity.due_date;
    if (activity.date) return activity.time ? `${activity.date}T${activity.time}` : `${activity.date}T00:00:00`;
    return null;
  }
  if (activity._type === "followup") return activity.followup_date;
  return activity.due_date;
}

function getActivityStats(activities, contact) {
  const stats = {};
  (activities || []).forEach(a => {
    const type = a._type || "task";
    if (!stats[type]) stats[type] = { planned: 0, completed: 0, nextActivity: null };
    if (a.status === "completed") {
      stats[type].completed++;
    } else if (a.status !== "cancelled") {
      stats[type].planned++;
      const date = getActivityDateStr(a);
      if (date) {
        if (!stats[type].nextActivity || new Date(date) < new Date(getActivityDateStr(stats[type].nextActivity))) {
          stats[type].nextActivity = a;
        }
      }
    }
  });
  // Add sequence info from contact tags
  if (contact?.tags) {
    const seqTags = contact.tags.filter(t => typeof t === "string" && t.startsWith("sequence:"));
    if (seqTags.length) {
      stats.sequence = {
        planned: seqTags.length,
        completed: 0,
        nextActivity: { _type: "sequence", title: seqTags.map(s => s.replace("sequence:", "")).join(", "), note: `Enrolled in ${seqTags.length} sequence(s)`, status: "planned" }
      };
    }
  }
  return stats;
}

function KanbanCardItem({ card, index, onContactClick, onEdit, onDelete, onActivityClick, onColorChange, onCreateActivity, onEditActivity, onActivityCompleteAndNew, activePopup, onSetActivePopup }) {
  const contact = card._contact;
  const relatedName = card._relatedName || "";
  const cardColor = card.card_color;
  const stats = getActivityStats(card._activities, card._contact);

  const displayName = contact?.name || card.title || "";
  const avatarLetter = (displayName || "?")[0].toUpperCase();
  const avatarColor = getAvatarColor(displayName);

  // Demo meeting highlighting — only Google-synced demo meetings
  const demoMeeting = getDemoMeeting(card._activities);
  const demoDateStr = demoMeeting ? (demoMeeting.time ? `${demoMeeting.date}T${demoMeeting.time}` : (demoMeeting.date ? `${demoMeeting.date}T00:00:00` : null)) : null;
  const demoDateStatus = demoMeeting ? getDateStatus(demoDateStr, demoMeeting.status) : null;
  const demoIsScheduled = demoDateStatus && demoDateStatus !== "completed" && demoDateStatus !== "cancelled" && demoDateStatus !== "nodate";
  // Green while a demo is still ahead, red once it has passed — always.
  const demoState = getDemoStatus(card._activities).state;
  const demoRing = demoState === "upcoming" ? "ring-2 ring-green-500" : demoState === "passed" ? "ring-2 ring-red-500" : "";
  const demoDateLabel = demoDateStr ? new Date(demoDateStr).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";

  const handleIconClick = (type, e) => {
    if (type === "sequence") {
      onCreateActivity?.(card);
      return;
    }
    const stat = stats[type];
    if (stat && (stat.planned + stat.completed) > 0) {
      const isActive = activePopup?.cardId === card.id && activePopup?.type === type;
      if (isActive) {
        onSetActivePopup?.(null);
      } else {
        const rect = e.currentTarget.getBoundingClientRect();
        onSetActivePopup?.({ cardId: card.id, type, rect });
      }
    } else {
      onCreateActivity?.(card);
    }
  };

  return (
    <Draggable draggableId={card.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          className={`group relative border rounded-lg p-2 transition-all ${snapshot.isDragging ? "shadow-xl rotate-1 opacity-90 z-50" : "hover:shadow-md"} ${cardColor ? "border-transparent" : "bg-card border-border"} ${demoRing}`}
          style={{ ...(provided.draggableProps?.style || {}), ...(cardColor ? { backgroundColor: cardColor, borderColor: cardColor } : {}) }}
        >
          {/* Drag handle overlay — sits below interactive elements so clicks pass through to buttons */}
          <div {...provided.dragHandleProps} className="absolute inset-0 z-0 cursor-grab active:cursor-grabbing rounded-lg" />

          {/* Interactive content — sits above drag handle */}
          <div className="relative z-10">
            {(contact?.no_answer_count || 0) >= 3 && (
              <span
                className="absolute top-0.5 left-0.5 z-20 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold shadow"
                title={`Called ${contact.no_answer_count} times with no answer`}
              >
                <PhoneOff className="w-2.5 h-2.5" /> {contact.no_answer_count}
              </span>
            )}
            {contact?.priority && contact.priority !== "low" && (
              <span
                className={`absolute top-0.5 right-0.5 z-20 w-3.5 h-3.5 rounded-full flex items-center justify-center text-white ${
                  contact.priority === "high" ? "bg-red-500" :
                  contact.priority === "medium" ? "bg-amber-500" :
                  contact.priority === "decision_maker" ? "bg-purple-500" : "bg-blue-400"
                }`}
                title={`Priority: ${contact.priority.replace("_", " ")}`}
              >
                <Flag className="w-2 h-2" />
              </span>
            )}
            <div className="flex items-start gap-1.5">
              <button onClick={(e) => { e.stopPropagation(); onContactClick?.(card); }} className="flex-shrink-0 mt-0.5" title="View contact">
                {contact?.photo_url ? (
                  <img src={contact.photo_url} alt={displayName} className="w-10 h-10 rounded-lg object-cover border border-border" />
                ) : (
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-white text-sm font-bold ${avatarColor}`}>{avatarLetter}</div>
                )}
              </button>
              <div className="flex-1 min-w-0">
                <button onClick={(e) => { e.stopPropagation(); onContactClick?.(card); }} className="text-xs font-semibold leading-tight text-left hover:text-primary block w-full truncate" title={displayName}>
                  {displayName}
                </button>
                {relatedName && <p className="text-[10px] text-muted-foreground truncate">{relatedName}</p>}
                {(contact?.phone || contact?.email) && (
                  <div className="flex flex-col gap-0.5 mt-0.5">
                    {contact?.phone && (
                      <div onClick={(e) => e.stopPropagation()}>
                        <CommunicationActions size="xs" contact={contact} sourcePage="Kanban" />
                      </div>
                    )}
                    {contact?.email && (
                      <a href={`mailto:${contact.email}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 text-[10px] text-blue-600 hover:underline truncate" title={`Email ${contact.email}`}>
                        <Mail className="w-2.5 h-2.5 flex-shrink-0" /> <span className="truncate">{contact.email}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
              <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <CardMenu card={card} onDelete={onDelete} onColorChange={onColorChange} onEdit={onEdit} />
              </div>
            </div>

            {card.description && <p className="text-[10px] text-muted-foreground mt-1 whitespace-pre-wrap break-words">{card.description}</p>}

            {/* Demo badge — only for Google-synced demo meetings */}
            {demoMeeting && (
              <div className={`flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                demoDateStatus === "completed" ? "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400" :
                demoDateStatus === "future" ? "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400" :
                demoDateStatus === "today" ? "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-400" :
                demoDateStatus === "overdue" ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400" :
                "bg-muted text-muted-foreground"
              }`} title={demoMeeting.title || "Demo meeting"}>
                <Video className="w-2.5 h-2.5" />
                {demoDateStatus === "completed" ? "Demo ✓" :
                 demoDateStatus === "future" ? `Demo ${demoDateLabel}` :
                 demoDateStatus === "today" ? "Demo Today" :
                 demoDateStatus === "overdue" ? "Demo Overdue" : "Demo"}
              </div>
            )}

            {/* Activity icons — only show when activities of that type exist */}
            <div className="flex flex-wrap items-center gap-1 mt-1.5">
              {Object.entries(TYPE_META).map(([type, meta]) => {
                const stat = stats[type] || { planned: 0, completed: 0, nextActivity: null };
                const hasActivity = stat.planned + stat.completed > 0;
                if (!hasActivity) return null;
                const Icon = meta.icon;
                const showNumber = stat.completed > 0;
                const nextDate = stat.nextActivity ? getActivityDateStr(stat.nextActivity) : null;
                const dateLabel = nextDate ? new Date(nextDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
                const dateStatus = stat.nextActivity ? getDateStatus(nextDate, stat.nextActivity.status) : (stat.completed > 0 ? "completed" : "nodate");
                const dc = DATE_COLORS[dateStatus] || DATE_COLORS.nodate;
                const isColored = stat.planned > 0;

                return (
                  <div key={type} className="relative">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleIconClick(type, e); }}
                      className={`flex items-center gap-0.5 px-1 py-0.5 rounded transition-all hover:scale-105 ${dc.bg} ${dc.color}`}
                      title={`${meta.label}${stat.completed > 0 ? ` · ${stat.completed} done` : ""}${stat.planned > 0 ? ` · ${stat.planned} planned` : ""}${dateLabel ? ` · ${dateLabel}` : ""}`}
                    >
                      <Icon className="w-3 h-3" />
                      {showNumber && <span className="text-[9px] font-bold">{stat.completed}</span>}
                      {isColored && dateLabel && <span className="text-[9px] font-medium">{dateLabel}</span>}
                    </button>
                    {activePopup?.cardId === card.id && activePopup?.type === type && hasActivity && (
                      <ActivityMiniPopup
                        activity={stat.nextActivity || card._activities?.find(a => a._type === type)}
                        card={card}
                        anchorRect={activePopup?.rect}
                        onComplete={(act, c) => { onSetActivePopup?.(null); onActivityClick?.(act, c); }}
                        onCompleteAndNew={(act, c) => { onSetActivePopup?.(null); onActivityCompleteAndNew?.(act, c); }}
                        onEdit={(act, c) => { onSetActivePopup?.(null); onEditActivity?.(act, c); }}
                        onClose={() => onSetActivePopup?.(null)}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1">
              {card.value > 0 && (
                <span className="flex items-center gap-0.5 text-[10px] text-green-600 font-medium">
                  <DollarSign className="w-2.5 h-2.5" />{card.value.toLocaleString()}
                </span>
              )}
              {card.due_date && (
                <span className={`flex items-center gap-0.5 text-[10px] ${new Date(card.due_date) < new Date() ? "text-red-500" : "text-muted-foreground"}`}>
                  <Calendar className="w-2.5 h-2.5" />
                  {new Date(card.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </Draggable>
  );
}

export default function KanbanColumn({ column, cards, onAddCard, onCardClick, onContactClick, onDeleteCard, onActivityClick, onColorChange, onCreateActivity, onEditActivity, onActivityCompleteAndNew, hideHeader, activePopup, onSetActivePopup }) {
  return (
    <div className="flex flex-col w-full flex-shrink-0">
      {!hideHeader && (
        <div className="flex items-center justify-between mb-2 px-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm">{column}</span>
            <span className="text-xs bg-muted text-muted-foreground rounded-full px-2 py-0.5 font-medium">{cards.length}</span>
          </div>
          <button onClick={onAddCard} className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
            <Plus className="w-4 h-4" />
          </button>
        </div>
      )}

      <Droppable droppableId={column}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`flex-1 rounded-xl p-1 space-y-1 min-h-[120px] transition-colors ${snapshot.isDraggingOver ? "bg-primary/5 border-2 border-dashed border-primary/30" : "bg-muted/30"}`}
          >
            {cards.map((card, i) => (
              <KanbanCardItem
                key={card.id}
                card={card}
                index={i}
                onContactClick={onContactClick}
                onEdit={onCardClick}
                onDelete={onDeleteCard}
                onActivityClick={onActivityClick}
                onColorChange={onColorChange}
                onCreateActivity={onCreateActivity}
                onEditActivity={onEditActivity}
                onActivityCompleteAndNew={onActivityCompleteAndNew}
                activePopup={activePopup}
                onSetActivePopup={onSetActivePopup}
              />
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}