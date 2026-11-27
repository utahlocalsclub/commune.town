import { useState } from "react";
import ActivityDetailModal from "@/components/ActivityDetailModal";

// Map any task/activity item to the shared ActivityDetailModal's expected shape.
// Works for raw entity records (pass fallbackEntity) and for normalized items
// from computeTaskStats (which carry _entity and _raw).
export function toModalActivity(item, fallbackEntity) {
  const entity = item._entity || fallbackEntity || "Activity";
  const raw = item._raw || item;
  let activity;
  if (entity === "Contact") activity = { ...raw, _type: "followup", _entity: "Contact" };
  else if (entity === "Opportunity") activity = { ...raw, _type: "followup", _entity: "Opportunity" };
  else if (entity === "CalendarEvent") activity = { ...raw, _type: item.type || "meeting", _entity: "CalendarEvent" };
  else if (entity === "TodoItem") activity = { ...raw, _type: "task", _entity: "TodoItem" };
  else activity = { ...raw, _type: item.type, _entity: "Activity" };
  return {
    activity,
    contactId: item.contact_id || raw.contact_id || null,
    contactName: item.contact_name || raw.contact_name || "",
  };
}

// Shared site-wide activity detail window — the exact same modal the
// Activities page uses. open(item, fallbackEntity) shows it.
export function useActivityDetail(onChanged) {
  const [detail, setDetail] = useState(null);
  return {
    open: (item, fallbackEntity) => setDetail(toModalActivity(item, fallbackEntity)),
    modal: detail ? (
      <ActivityDetailModal
        activity={detail.activity}
        contactId={detail.contactId}
        contactName={detail.contactName}
        onClose={() => setDetail(null)}
        onUpdated={() => { setDetail(null); onChanged?.(); }}
      />
    ) : null,
  };
}