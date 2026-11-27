import { Loader2 } from "lucide-react";
import CallListCard from "./CallListCard";

export default function CallListManager({ lists, sessionsByList, activeSessionByList, onListSelect, onListDelete, onViewStats, onEdit, isLoading, emptyText }) {
  const readStats = (id) => { try { return JSON.parse(localStorage.getItem(`callListStats_${id}`)) || { calls: 0, totalSeconds: 0 }; } catch { return { calls: 0, totalSeconds: 0 }; } };

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="text-center py-6 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" /><p className="text-sm">Loading lists...</p></div>
      ) : !lists || lists.length === 0 ? (
        <div className="text-center py-6 text-muted-foreground border border-dashed border-border rounded-xl"><p className="text-sm">{emptyText || "No call lists."}</p></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {lists.map(list => (
            <CallListCard
              key={list.id}
              list={list}
              sessions={sessionsByList?.[list.id] || []}
              activeSession={activeSessionByList?.[list.id]}
              stats={readStats(list.id)}
              onListSelect={onListSelect}
              onListDelete={onListDelete}
              onViewStats={onViewStats}
              onEdit={onEdit}
            />
          ))}
        </div>
      )}
    </div>
  );
}