import { useEffect, useState } from "react";
import { Sun, ListTodo, Phone } from "lucide-react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import FocusCard from "@/components/dashboard/FocusCard";
import DueToday from "@/components/Dashboard/DueToday";
import TodoPanel from "@/components/Activities/TodoPanel";
import CallsToMakePanel from "@/components/Activities/CallsToMakePanel";

// My Day — the 3-column My Daily Tasks layout:
//   1. Today's  (Focus + Due Today — overdue, due today, upcoming meetings)
//   2. Tasks    (the to-do list)
//   3. Calls to Make (pending call-list contacts)
function ColumnHeader({ icon: Icon, label }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
        <Icon className="w-4 h-4 text-primary" />
      </div>
      <h2 className="font-syne font-bold text-lg">{label}</h2>
    </div>
  );
}

export default function MyDayView() {
  const ws = useWorkspaceEntities();
  const [shared, setShared] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      ws.list("Contact", "-updated_date", 10000).catch(() => []),
      ws.list("Activity", "-created_date", 10000).catch(() => []),
      ws.list("TodoItem", "-due_date", 1000).catch(() => []),
      ws.list("CalendarEvent", "-date", 1000).catch(() => []),
      ws.list("Opportunity", "-updated_date", 1000).catch(() => []),
    ]).then(([contacts, activities, todos, events, opportunities]) => {
      if (alive) setShared({ contacts, activities, todos, events, opportunities });
    });
    return () => { alive = false; };
  }, [ws.isTeamMode]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
      {/* 1 — Today's */}
      <div className="min-w-0">
        <ColumnHeader icon={Sun} label="Today's" />
        <div className="space-y-4">
          <FocusCard sharedData={shared} />
          <DueToday />
        </div>
      </div>
      {/* 2 — Tasks */}
      <div className="min-w-0">
        <ColumnHeader icon={ListTodo} label="Tasks" />
        <TodoPanel />
      </div>
      {/* 3 — Calls to Make */}
      <div className="min-w-0">
        <ColumnHeader icon={Phone} label="Calls to Make" />
        <CallsToMakePanel />
      </div>
    </div>
  );
}