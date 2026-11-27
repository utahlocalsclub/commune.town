import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { X, CheckCircle2, Clock, Plus, Calendar, FileText, Loader2, Save, Ban, Car, MapPin, ExternalLink, Building2, ChevronDown, Palette } from "lucide-react";
import AIAssistBar from "@/components/ai/AIAssistBar";
import VoiceInput from "@/components/VoiceInput";
import MeetingBookingModal from "@/components/CallList/MeetingBookingModal";
import CompletionModal from "@/components/AddLead/CompletionModal";
import { OUTCOME_STATES, GOOGLE_CALENDAR_COLORS, colorHex, getOutcomeColorId, getOutcomeColorIdFor, loadOutcomeColorMap, saveOutcomeColorMap } from "@/lib/calendarOutcomeColors";
import { runMeetingCompletedAutomations, runTaskCompletedAutomations } from "@/lib/triggerAutomations";
import MileageTracker from "@/components/calendar/MileageTracker";

function getEntityInfo(activity) {
  if (!activity) return { entity: "Activity", dateField: "due_date", titleField: "subject" };
  if (activity._entity === "CalendarEvent" || activity._type === "meeting")
    return { entity: "CalendarEvent", dateField: "date", titleField: "title", hasTime: true };
  if (activity._entity === "TodoItem" || (activity._type === "task" && activity.title && !activity.subject))
    return { entity: "TodoItem", dateField: "due_date", titleField: "title" };
  if (activity._entity === "Opportunity")
    return { entity: "Opportunity", dateField: "followup_date", titleField: "name", isFollowup: true };
  if (activity._type === "followup")
    return { entity: "Contact", dateField: "followup_date", titleField: "name", isFollowup: true };
  // Raw records without _entity/_type markers (some lists pass plain records):
  // a CalendarEvent always has `date`, a TodoItem has `due_date`, an Activity
  // always has `subject`. Classify from shape so completing a MEETING never
  // falls through to the task/activity flow and saves to the wrong record.
  if (activity.date && !activity.subject)
    return { entity: "CalendarEvent", dateField: "date", titleField: "title", hasTime: true };
  if (activity.due_date && activity.title && !activity.subject)
    return { entity: "TodoItem", dateField: "due_date", titleField: "title" };
  return { entity: "Activity", dateField: "due_date", titleField: "subject" };
}

function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

function fromMeetingDate(date, time) {
  if (!date) return "";
  return `${date}T${time || "10:00"}`;
}

export default function ActivityDetailModal({ activity, contactId, contactName, onClose, onUpdated, autoComplete }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(activity || {});
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");
  const [noShow, setNoShow] = useState(false);
  const [rebook, setRebook] = useState(null);
  const [colorMap, setColorMap] = useState(() => loadOutcomeColorMap());
  const [showCompletion, setShowCompletion] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  // Latest mileage estimate for this meeting (from MileageTracker) — recorded
  // on the CalendarEvent when the meeting is saved or completed.
  const [calcMiles, setCalcMiles] = useState(null);
  // Linked contact record — used for the Account shortcut in the header.
  const [linkedContact, setLinkedContact] = useState(null);
  // Expandable text boxes (description / add-note) + collapsible outcome colors.
  const [descExpanded, setDescExpanded] = useState(false);
  // Other still-pending items for this contact — after completing this one the
  // user is reminded so old follow-ups never pile up silently.
  const [pendingOthers, setPendingOthers] = useState(null);
  const [showPending, setShowPending] = useState(false);
  const [showColors, setShowColors] = useState(false);

  const info = getEntityInfo(activity);

  useEffect(() => {
    if (!contactId) { setLinkedContact(null); return; }
    let active = true;
    base44.entities.Contact.get(contactId).then(c => { if (active) setLinkedContact(c); }).catch(() => { if (active) setLinkedContact(null); });
    return () => { active = false; };
  }, [contactId]);

  useEffect(() => {
    if (activity) {
      setForm(activity);
      setReason("");
      setNoShow(false);
      setRebook(null);
    }
  }, [activity]);

  // Load the other pending meetings/tasks for this contact (reminder on close).
  useEffect(() => {
    if (!contactId || !activity?.id || activity?.status === "completed" || activity?.status === "cancelled") { setPendingOthers(null); return; }
    let active = true;
    Promise.all([
      base44.entities.CalendarEvent.filter({ contact_id: contactId }).catch(() => []),
      base44.entities.TodoItem.filter({ contact_id: contactId }).catch(() => []),
    ]).then(([events, todos]) => {
      if (!active) return;
      const others = [
        ...(events || []).filter(e => e.status === "scheduled" && e.id !== activity.id)
          .map(e => ({ id: e.id, entity: "CalendarEvent", title: e.title || "Meeting", date: e.time ? `${e.date}T${e.time}` : e.date, type: "Meeting" })),
        ...(todos || []).filter(t => t.status !== "completed" && t.id !== activity.id)
          .map(t => ({ id: t.id, entity: "TodoItem", title: t.title || "Task", date: t.due_date, type: "Task" })),
      ].sort((a, b) => new Date(a.date || 8640000000000000) - new Date(b.date || 8640000000000000));
      setPendingOthers(others);
    });
    return () => { active = false; };
  }, [contactId, activity?.id, activity?.status]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const originalDate = info.hasTime
    ? fromMeetingDate(activity?.date, activity?.time)
    : toLocalInput(activity?.[info.dateField] || activity?.due_date);

  const currentDate = form._dateLocal ?? (info.hasTime
    ? fromMeetingDate(form.date, form.time)
    : toLocalInput(form[info.dateField] || form.due_date));

  const dateChanged = !!currentDate && !!originalDate && currentDate !== originalDate;
  const isMeeting = info.entity === "CalendarEvent";
  // Driving is the norm — traveled defaults to checked unless explicitly turned off.
  const traveled = form.traveled ?? true;

  const syncGC = async (action, params = {}) => {
    if (!form.google_event_id) return;
    try {
      await base44.functions.invoke("googleCalendar", { action, eventId: form.google_event_id, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", ...params });
    } catch (e) { console.error("Google Calendar sync failed:", e); }
  };

  // logToFeed(type, note, details) — `details` carries the FULL description /
  // notes for the activity so the feed's expandable arrow can show everything
  // without opening the modal.
  const logToFeed = async (type, note, details) => {
    if (!contactId) return;
    try {
      const contact = await base44.entities.Contact.get(contactId).catch(() => null);
      if (!contact) return;
      const entry = { type, timestamp: new Date().toISOString(), note };
      if (details) entry.details = details;
      const log = [...(contact.activity_log || []), entry];
      await base44.entities.Contact.update(contactId, { activity_log: log, last_activity: new Date().toISOString() });
    } catch (e) { console.error("Feed log error:", e); }
  };

  // Marks the EXISTING feed entry for this activity as completed/cancelled so
  // there's ONE box per activity — returns whether an entry was found, so the
  // caller knows not to append a duplicate "Completed" card. Older unlinked
  // entries match by the moment the activity was created.
  const markFeedEntryCompleted = async (entityId, status) => {
    if (!entityId) return false;
    let matched = false;
    const createdMs = activity?.created_date ? new Date(activity.created_date).getTime() : null;
    const matches = (e) => {
      if (!e || e.removed) return false;
      if (e.entity_id === entityId) return true;
      return !!(createdMs && e.timestamp && ["meeting", "call_back", "todo"].includes(e.type) && Math.abs(new Date(e.timestamp).getTime() - createdMs) < 300000);
    };
    try {
      // Update opportunity activity_log if activity belongs to an opportunity
      if (form.opportunity_id) {
        const opp = await base44.entities.Opportunity.get(form.opportunity_id).catch(() => null);
        if (opp) {
          const log = (opp.activity_log || []).map(e => {
            if (matches(e)) { matched = true; return { ...e, completed: status === "completed", cancelled: status === "cancelled", completed_date: status === "completed" ? new Date().toISOString() : undefined }; }
            return e;
          });
          await base44.entities.Opportunity.update(form.opportunity_id, { activity_log: log });
        }
      }
      // Also update contact activity_log
      if (contactId) {
        const contact = await base44.entities.Contact.get(contactId).catch(() => null);
        if (contact) {
          const log = (contact.activity_log || []).map(e => {
            if (matches(e)) { matched = true; return { ...e, completed: status === "completed", cancelled: status === "cancelled", completed_date: status === "completed" ? new Date().toISOString() : undefined }; }
            return e;
          });
          await base44.entities.Contact.update(contactId, { activity_log: log, last_activity: new Date().toISOString() });
        }
      }
    } catch (e) { console.error("Mark feed error:", e); }
    return matched;
  };

  const getGCParams = () => {
    const title = form[info.titleField] ?? form.title ?? form.subject;
    const dateLocal = form._dateLocal ?? currentDate;
    // NOTE: no description sent — Google Calendar notes are never overwritten, only appended to on complete/cancel.
    const params = { summary: title };
    if (dateLocal) {
      const start = new Date(dateLocal).toISOString();
      const end = new Date(new Date(dateLocal).getTime() + (form.duration_minutes || 30) * 60000).toISOString();
      params.start = start;
      params.end = end;
    }
    return params;
  };

  const editTitle = form[info.titleField] || form.title || form.subject || "";
  const editDesc = form.description || form.notes || "";

  const buildPayload = (overrides = {}) => {
    const payload = { ...overrides };
    payload[info.titleField] = form[info.titleField] ?? form.title ?? form.subject;
    payload.description = form.description ?? form.notes;
    if (info.hasTime && form._dateLocal !== undefined) {
      const dt = new Date(form._dateLocal);
      payload.date = dt.toISOString().split("T")[0];
      payload.time = dt.toTimeString().slice(0, 5);
    } else if (!info.isFollowup && form._dateLocal !== undefined) {
      payload[info.dateField] = form._dateLocal ? new Date(form._dateLocal).toISOString() : null;
    } else if (info.isFollowup && form._dateLocal !== undefined) {
      payload[info.dateField] = form._dateLocal ? new Date(form._dateLocal).toISOString() : null;
    }
    // Add traveled flag + recorded miles for meetings
    if (isMeeting) {
      payload.traveled = traveled;
      if (traveled && calcMiles != null) payload.miles = calcMiles;
    }
    // Add reschedule reason if date changed
    if (dateChanged && reason.trim()) {
      payload.reschedule_reason = reason.trim();
      const reasonNote = `[${new Date().toLocaleString()}] Date changed from ${originalDate ? new Date(originalDate).toLocaleString() : "none"} to ${currentDate ? new Date(currentDate).toLocaleString() : "none"}. Reason: ${reason.trim()}`;
      payload.notes = form.notes ? `${form.notes}\n${reasonNote}` : reasonNote;
    }
    delete payload._dateLocal;
    return payload;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = buildPayload();
      if (form.id) {
        await base44.entities[info.entity].update(form.id, payload);
        if (form.google_event_id) syncGC("update", getGCParams());
      }
      await logToFeed("note", `${editTitle || "Activity"} updated${dateChanged ? " (date changed)" : ""}`, editDesc || undefined);
      onUpdated?.({ ...form, ...payload }, "saved");
      onClose?.();
    } finally { setSaving(false); }
  };

  // Opens the CompletionModal for notes + objection tracking
  const handleComplete = () => {
    setShowCompletion(true);
  };

  // Auto-open completion modal when triggered from "Done" button in PlannedActivities
  useEffect(() => {
    if (autoComplete && !isCompleted) {
      setShowCompletion(true);
    }
  }, [autoComplete]);

  // Called by CompletionModal with the chosen action + payload
  const handleCompletionAction = async (action, payload, capture) => {
    setShowCompletion(false);
    setSaving(true);
    try {
      const now = new Date().toISOString();
      // Outcome color: "Not Interested" (red) when the objection says so,
      // otherwise the no-show / rebook combos (orange family).
      const rebooked = isMeeting && !info.isFollowup && action === "book_another";
      const outcomeColorId = isMeeting
        ? (capture.objectionType === "no_need"
          ? getOutcomeColorIdFor("not_interested", colorMap)
          : getOutcomeColorId(!!noShow, rebooked, colorMap))
        : null;
      const fullPayload = { ...payload };
      if (isMeeting) {
        fullPayload.outcome = noShow ? "no_show" : "completed";
        fullPayload.traveled = traveled;
        // Record the miles when a traveled meeting completes (tax tracking)
        if (traveled && calcMiles != null) fullPayload.miles = calcMiles;
      }
      if (outcomeColorId) fullPayload.calendar_color = String(outcomeColorId);
      if (form.id) {
        await base44.entities[info.entity].update(form.id, info.isFollowup ? { followup_date: null, last_activity: now } : fullPayload);
        if (form.google_event_id) {
          if (form.type === "Task") syncGC("complete_task", { notes: `✅ Completed ${now}${capture.notes ? " — " + capture.notes : ""}` });
          else syncGC("update", { description: `✅ Completed ${now}${capture.notes ? " — " + capture.notes : ""}`, ...(outcomeColorId ? { colorId: String(outcomeColorId) } : {}) });
        }
      }
      const wasLogged = await markFeedEntryCompleted(form.id, "completed");
      if (!wasLogged) {
        await logToFeed("call", `${noShow ? "No-show: " : "Completed: "}${editTitle || "activity"}${capture.notes ? " — " + capture.notes : ""}${capture.objectionType ? ` (Objection: ${capture.objectionType})` : ""}`, fullPayload.description || editDesc || undefined);
      }
      if (contactId) {
        if (info.entity === "CalendarEvent") runMeetingCompletedAutomations(contactId).catch(() => {});
        else if (info.entity === "TodoItem") runTaskCompletedAutomations(contactId).catch(() => {});
      }
      // Action: close — remind about other pending items first (if any)
      if (action === "close") {
        if ((pendingOthers || []).length > 0) { setShowPending(true); return; }
        onUpdated?.({ ...form, ...fullPayload }, "completed");
        onClose?.();
      }
      // Action: book_another — complete current, open rebook modal
      else if (action === "book_another" && info.entity === "CalendarEvent" && !info.isFollowup) {
        const baseDT = form._dateLocal ? new Date(form._dateLocal) : (form.date ? new Date(fromMeetingDate(form.date, form.time)) : new Date());
        const next = new Date(baseDT.getTime() + 7 * 24 * 60 * 60 * 1000);
        const contact = await base44.entities.Contact.get(contactId).catch(() => null);
        setRebook({
          lead: contact || { id: contactId, name: contactName },
          values: {
            title: editTitle,
            date: next.toISOString().split("T")[0],
            time: next.toTimeString().slice(0, 5) || "08:00",
            duration: form.duration_minutes || 30,
            location: form.location || "",
            description: capture.notes || form.description || "",
            isDemo: (form.type || "").toLowerCase().includes("demo"),
            priority: form.priority || "medium",
          },
        });
        // Keep the detail modal mounted under the rebook modal
      }
      // Action: create_task — complete current, open task modal
      else if (action === "create_task") {
        onUpdated?.({ ...form, ...fullPayload }, "completed");
        onClose?.();
        if (contactId) {
          setTimeout(() => {
            navigate(`/add-lead?id=${contactId}${form.opportunity_id ? `&opp=${form.opportunity_id}` : ""}&showTask=1`);
          }, 100);
        }
      }
    } finally { setSaving(false); }
  };

  const handleReschedule = async () => {
    if (!currentDate) return;
    setSaving(true);
    try {
      const payload = buildPayload();
      // A reschedule is a rebook — apply the user's "Rebooked" outcome color.
      if (isMeeting) {
        const rebookColorId = getOutcomeColorIdFor("rebooked", colorMap);
        payload.calendar_color = String(rebookColorId);
        if (form.google_event_id) syncGC("update", { ...getGCParams(), colorId: String(rebookColorId) });
      }
      if (form.id) {
        await base44.entities[info.entity].update(form.id, payload);
        if (form.google_event_id && !isMeeting) syncGC("update", getGCParams());
      }
      await logToFeed("call_back", `Rescheduled: ${editTitle || "activity"} to ${currentDate ? new Date(currentDate).toLocaleString() : "new date"}`, editDesc || undefined);
      onUpdated?.({ ...form, ...payload }, "rescheduled");
      onClose?.();
    } finally { setSaving(false); }
  };

  const handleCancel = async () => {
    setSaving(true);
    try {
      const statusPayload = { status: "cancelled" };
      if (form.id) {
        await base44.entities[info.entity].update(form.id, statusPayload);
        if (form.google_event_id) {
          // Never delete the Google event / task — preserve its notes. For meetings,
          // append a "Cancelled" note so the calendar reflects it without losing history.
          if (form.type === "Task") {
            // leave Google Task intact (notes preserved)
          } else {
            syncGC("update", { description: `❌ Cancelled ${new Date().toLocaleString()}` });
          }
        }
      }
      const wasLogged = await markFeedEntryCompleted(form.id, "cancelled");
      if (!wasLogged) await logToFeed("note", `Cancelled: ${editTitle || "activity"}`, editDesc || undefined);
      onUpdated?.({ ...form, ...statusPayload }, "cancelled");
      onClose?.();
    } finally { setSaving(false); }
  };

  const handleCompleteAndNew = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      // 1. Complete the current item (meetings can be marked no-show)
      if (form.id && !info.isFollowup) {
        // A rebook only happens for meetings (the booking modal opens next), so
        // rebooked=true there — this drives the complete+rebook / no-show+rebook color.
        const rebooked = info.entity === "CalendarEvent" && !info.isFollowup;
        const outcomeColorId = isMeeting ? getOutcomeColorId(noShow, rebooked, colorMap) : null;
        const statusPayload = info.entity === "CalendarEvent"
          ? { status: "completed", outcome: noShow ? "no_show" : "completed", traveled, ...(traveled && calcMiles != null ? { miles: calcMiles } : {}), ...(outcomeColorId ? { calendar_color: String(outcomeColorId) } : {}) }
          : { status: "completed" };
        await base44.entities[info.entity].update(form.id, statusPayload);
        if (form.google_event_id) {
          if (form.type === "Task") syncGC("complete_task", { notes: `✅ Completed ${new Date().toLocaleString()}${editDesc.trim() ? " — " + editDesc.trim() : ""}` });
          else syncGC("update", { description: `${noShow ? "🙈 No-show" : "✅ Completed"} ${new Date().toLocaleString()}${editDesc.trim() ? " — " + editDesc.trim() : ""}`, ...(outcomeColorId ? { colorId: String(outcomeColorId) } : {}) });
        }
        const wasLogged = await markFeedEntryCompleted(form.id, "completed");
        if (!wasLogged) await logToFeed(noShow ? "note" : "call", `${noShow ? "No-show: " : "Completed: "}${editTitle || "activity"}${editDesc.trim() ? " — " + editDesc.trim() : ""}`, editDesc || undefined);
      } else {
        await logToFeed("call_back", `Completed: ${editTitle}`);
      }
      // 2. Meetings: open a fresh booking form pre-filled with the current details
      //    (a "duplicate") so the user can adjust date/time/demo before rebooking.
      //    Tasks: keep the existing follow-up-task creation flow.
      if (info.entity === "CalendarEvent" && !info.isFollowup) {
        const baseDT = form._dateLocal ? new Date(form._dateLocal) : (form.date ? new Date(fromMeetingDate(form.date, form.time)) : new Date());
        const next = new Date(baseDT.getTime() + 7 * 24 * 60 * 60 * 1000);
        const contact = await base44.entities.Contact.get(contactId).catch(() => null);
        setRebook({
          lead: contact || { id: contactId, name: contactName },
          values: {
            title: editTitle,
            date: next.toISOString().split("T")[0],
            time: next.toTimeString().slice(0, 5) || "08:00",
            duration: form.duration_minutes || 30,
            location: form.location || "",
            description: editDesc.trim() || form.description || "",
            isDemo: (form.type || "").toLowerCase().includes("demo"),
            priority: form.priority || "medium",
          },
        });
        setSaving(false);
        return; // keep detail modal mounted; rebook modal renders on top
      }
      onUpdated?.({ ...form, status: "completed" }, noShow ? "no_show" : "completed");
      onClose?.();
    } catch (e) { console.error("Complete+rebook error:", e); setSaving(false); }
  };

  const handleRebookSaved = async (ev) => {
    await logToFeed("meeting", `Rebooked: ${ev.title} to ${ev.date} ${ev.time || ""}`);
    setRebook(null);
    onUpdated?.(ev, "rescheduled");
    onClose?.();
  };
  const handleRebookCancel = () => {
    setRebook(null);
    onUpdated?.({ ...form, status: "completed" }, noShow ? "no_show" : "completed");
    onClose?.();
  };

  // ONE uniform place for notes: the description. A dictated note (mic on the
  // description box) appends with a timestamp and saves immediately so nothing
  // is lost — no separate note box, no duplicated history section.
  const handleMicNote = async (t) => {
    const text = (t || "").trim();
    if (!text) return;
    const stamped = `[${new Date().toLocaleString()}] ${text}`;
    const base = editDesc || "";
    const next = base ? `${base}\n${stamped}` : stamped;
    set("description", next);
    if (form.id && !info.isFollowup) {
      base44.entities[info.entity].update(form.id, { description: next }).catch(e => console.error("Note save error:", e));
    }
    await logToFeed("note", `Note added: ${text}`, next);
  };

  // After completing an item, remind about anything still pending for this
  // contact — one tap closes them all so old follow-ups never pile up.
  const handlePendingChoice = async (closeThem) => {
    setShowPending(false);
    if (closeThem) {
      const now = new Date().toISOString();
      for (const p of (pendingOthers || [])) {
        try {
          await base44.entities[p.entity].update(p.id, p.entity === "CalendarEvent"
            ? { status: "completed", outcome: "completed", completed_date: now }
            : { status: "completed", completed_date: now });
          await markFeedEntryCompleted(p.id, "completed");
        } catch (e) { console.error("Pending close error:", e); }
      }
      await logToFeed("note", `Also completed ${(pendingOthers || []).length} pending item(s)`);
    }
    onUpdated?.({ ...form }, "completed");
    onClose?.();
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";
  const isCompleted = form.status === "completed";

  // Still-pending reminder — shown after completing this item when other open
  // meetings/tasks exist for the same contact.
  if (showPending) {
    return (
      <div className="fixed inset-0 bg-black/60 z-[80] flex items-center justify-center p-4">
        <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-border">
            <h3 className="font-syne font-bold text-lg flex items-center gap-2"><Clock className="w-5 h-5 text-amber-500" /> Still pending for {contactName || "this contact"}</h3>
            <button onClick={() => handlePendingChoice(false)} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
          </div>
          <div className="p-5 space-y-2">
            <p className="text-sm text-muted-foreground">You just completed <span className="font-medium text-foreground">{editTitle || "this item"}</span>. These are still open:</p>
            {(pendingOthers || []).map(p => (
              <div key={p.id} className="flex items-center justify-between gap-2 p-2.5 bg-muted/40 border border-border rounded-lg text-sm">
                <span className="font-medium truncate">{p.title}</span>
                <span className="text-xs text-muted-foreground flex-shrink-0">{p.type}{p.date ? ` · ${new Date(p.date).toLocaleDateString()}` : ""}</span>
              </div>
            ))}
            <div className="flex gap-2 pt-3">
              <button onClick={() => handlePendingChoice(true)} className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700">Mark them done</button>
              <button onClick={() => handlePendingChoice(false)} className="flex-1 px-4 py-2.5 bg-muted border border-border rounded-xl text-sm font-medium hover:bg-muted/80">Keep them open</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (showCompletion) {
    return (
      <CompletionModal
        activity={{ ...form, _entity: info.entity, _type: info.isFollowup ? "followup" : info.entity === "CalendarEvent" ? "meeting" : "task" }}
        noShow={noShow}
        contactId={contactId}
        contactName={contactName}
        onClose={() => setShowCompletion(false)}
        onComplete={handleCompletionAction}
      />
    );
  }

  if (rebook) {
    return (
      <MeetingBookingModal
        lead={rebook.lead}
        initialValues={rebook.values}
        opportunityId={form.opportunity_id || null}
        onClose={handleRebookCancel}
        onSave={handleRebookSaved}
      />
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="min-w-0">
            <h3 className="font-syne font-bold text-lg flex items-center gap-2"><FileText className="w-5 h-5 text-primary" /> {info.entity === "CalendarEvent" ? "Meeting" : info.entity === "TodoItem" ? "To-Do" : info.isFollowup ? "Follow-Up" : "Activity"} Detail</h3>
            {/* Quick links — jump to the contact card or its account from here */}
            <div className="flex items-center gap-2.5 mt-1 flex-wrap">
              {contactId && (
                <button onClick={() => navigate(`/add-lead?id=${contactId}`)} className="text-xs text-primary hover:underline flex items-center gap-0.5">
                  <ExternalLink className="w-3 h-3" /> Contact Card
                </button>
              )}
              {linkedContact?.account_id && (
                <button onClick={() => navigate(`/accounts?account=${linkedContact.account_id}`)} className="text-xs text-indigo-600 hover:underline flex items-center gap-0.5">
                  <Building2 className="w-3 h-3" /> Account
                </button>
              )}
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Type</label>
              <div className="px-3 py-2 bg-muted/40 rounded-lg text-sm capitalize">{form._type || form.type || "—"}</div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Status</label>
              <div className={`px-3 py-2 rounded-lg text-sm capitalize ${isCompleted ? "bg-green-100 text-green-700" : form.status === "overdue" ? "bg-red-100 text-red-700" : "bg-muted/40"}`}>{form.status || "—"}</div>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">{info.titleField === "name" ? "Contact" : "Subject"}</label>
            <input
              value={editTitle}
              onChange={e => { const v = e.target.value; setForm(f => ({ ...f, [info.titleField]: v, _dateLocal: f._dateLocal ?? (info.hasTime ? fromMeetingDate(f.date, f.time) : toLocalInput(f[info.dateField] || f.due_date)) })); }}
              className={inputCls}
              disabled={info.isFollowup}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Date & Time</label>
            <input
              type="datetime-local"
              value={currentDate}
              onChange={e => set("_dateLocal", e.target.value)}
              className={inputCls}
            />
            {dateChanged && (
              <div className="mt-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-lg space-y-2">
                <label className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase flex items-center gap-1"><Clock className="w-3 h-3" /> Reason for Date Change (Optional)</label>
                <input
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder="e.g., Client requested later date"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          {isMeeting && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Location</label>
              <input value={form.location || ""} onChange={e => set("location", e.target.value)} placeholder="Meeting location..." className={inputCls} />
            </div>
          )}

          {isMeeting && (
            <MileageTracker
              traveled={traveled}
              onTraveledChange={v => set("traveled", v)}
              location={form.location || ""}
              onMiles={m => setCalcMiles(m)}
            />
          )}

          {info.entity === "TodoItem" && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Priority</label>
              <select value={form.priority || "medium"} onChange={e => set("priority", e.target.value)} className={inputCls}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase">Description</label>
              <button type="button" onClick={() => setDescExpanded(v => !v)} className="text-[10px] text-primary hover:underline flex items-center gap-0.5" title={descExpanded ? "Collapse text box" : "Expand text box"}>
                <ChevronDown className={`w-3 h-3 transition-transform ${descExpanded ? "rotate-180" : ""}`} /> {descExpanded ? "Collapse" : "Expand"}
              </button>
            </div>
            <div className="relative">
              <textarea value={editDesc} onChange={e => set("description", e.target.value)} rows={descExpanded ? 12 : 4} className={inputCls + " resize-y min-h-[70px] pr-9"} />
              <VoiceInput onTranscript={handleMicNote} className="absolute right-1.5 bottom-1.5 bg-card/80 rounded-lg p-1" title="Dictate a note — appended to the description with a timestamp" />
            </div>
            <div className="mt-1.5"><AIAssistBar value={editDesc} onApply={t => set("description", t)} format="plain" kind="activity note" compact /></div>
          </div>

          {isMeeting && (
            <div className="border border-border rounded-xl overflow-hidden">
              <button type="button" onClick={() => setShowColors(v => !v)} className="w-full flex items-center justify-between px-3 py-2.5 bg-muted/30 hover:bg-muted/60 text-left">
                <span className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5"><Palette className="w-3.5 h-3.5" /> Calendar Outcome Colors</span>
                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showColors ? "rotate-180" : ""}`} />
              </button>
              {showColors && (
              <div className="p-3 space-y-1.5 border-t border-border">
                <p className="text-[11px] text-muted-foreground mb-2">Each outcome is color-coded on Google Calendar and the site calendar. Pick a color for each:</p>
                {OUTCOME_STATES.map(s => {
                  const cid = colorMap[s.key] || s.colorId;
                  return (
                    <div key={s.key} className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-full flex-shrink-0 ring-1 ring-black/10" style={{ backgroundColor: colorHex(cid) }} />
                      <span className="text-xs flex-1">{s.label}</span>
                      <select
                        value={cid}
                        onChange={e => { const m = { ...colorMap, [s.key]: +e.target.value }; setColorMap(m); saveOutcomeColorMap(m); }}
                        className="text-xs px-2 py-1 bg-background border border-border rounded-lg focus:outline-none"
                      >
                        {Object.entries(GOOGLE_CALENDAR_COLORS).map(([id, c]) => (
                          <option key={id} value={id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2 p-5 border-t border-border bg-muted/30">
          <button onClick={handleSave} disabled={saving} className="flex-1 min-w-[120px] px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </button>
          {!isCompleted && (
            <button onClick={handleComplete} disabled={saving} className="flex-1 min-w-[120px] px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Complete
            </button>
          )}
          {!isCompleted && (
            <button onClick={handleCancel} disabled={saving} className="flex-1 min-w-[120px] px-4 py-2.5 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-xl text-sm font-medium hover:bg-red-200 disabled:opacity-50 flex items-center justify-center gap-1.5">
              <Ban className="w-4 h-4" /> Cancel
            </button>
          )}
          {isMeeting && !isCompleted && !info.isFollowup && (
            <label className="flex items-center gap-1.5 px-3 py-2.5 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 rounded-xl text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={noShow} onChange={e => setNoShow(e.target.checked)} className="w-3.5 h-3.5" />
              No-show
            </label>
          )}

        </div>
      </div>
    </div>
  );
}