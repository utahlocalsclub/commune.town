import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Trash2, Loader2, RotateCcw, MessageSquare, Clock, AlertTriangle } from "lucide-react";

export default function TrashTab() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const all = await base44.entities.Conversation.filter({}, "-updated_date", 200);
      const trashed = (all || []).filter(c => c.deleted_at);
      // Auto-delete conversations older than 30 days
      const now = Date.now();
      const expired = trashed.filter(c => {
        const deleted = new Date(c.deleted_at).getTime();
        return (now - deleted) > 30 * 24 * 60 * 60 * 1000;
      });
      if (expired.length > 0) {
        await Promise.all(expired.map(c => base44.entities.Conversation.delete(c.id).catch(() => {})));
      }
      setItems(trashed.filter(c => !expired.includes(c)));
    } catch (err) {
      console.error("Error loading trash:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id) => {
    if (!confirm("Permanently delete this conversation? This cannot be undone.")) return;
    setDeleting(id);
    try {
      await base44.entities.Conversation.delete(id);
      setItems(prev => prev.filter(c => c.id !== id));
    } catch (err) {
      console.error("Error deleting:", err);
    } finally {
      setDeleting("");
    }
  };

  const handleRestore = async (conv) => {
    setDeleting(conv.id);
    try {
      await base44.entities.Conversation.update(conv.id, { deleted_at: null });
      setItems(prev => prev.filter(c => c.id !== conv.id));
    } catch (err) {
      console.error("Error restoring:", err);
    } finally {
      setDeleting("");
    }
  };

  const getDaysLeft = (deletedAt) => {
    const deleted = new Date(deletedAt).getTime();
    const expiry = deleted + 30 * 24 * 60 * 60 * 1000;
    const days = Math.ceil((expiry - Date.now()) / (24 * 60 * 60 * 1000));
    return days;
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="bg-card rounded-md border border-border p-6">
      <div className="flex items-center gap-2 mb-1">
        <Trash2 className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-syne font-bold">Trash</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">Deleted conversations are permanently removed after 30 days. Restore or delete immediately below.</p>

      {items.length === 0 ? (
        <div className="text-center py-12">
          <Trash2 className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">Trash is empty</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map(c => {
            const daysLeft = getDaysLeft(c.deleted_at);
            const msgCount = (c.messages || []).filter(m => m.role !== "system").length;
            return (
              <div key={c.id} className="flex items-center gap-3 p-3 border border-border rounded-md hover:bg-muted/30 transition-colors">
                <div className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0 bg-muted">
                  <MessageSquare className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{c.title || c.agent_name || "Conversation"}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{msgCount} messages</span>
                    <span>·</span>
                    <span className="flex items-center gap-0.5">
                      <Clock className="w-3 h-3" />
                      {daysLeft > 0 ? `${daysLeft} day${daysLeft !== 1 ? "s" : ""} left` : "Expires today"}
                    </span>
                    {daysLeft <= 3 && <AlertTriangle className="w-3 h-3 text-amber-500" />}
                  </div>
                </div>
                <button onClick={() => handleRestore(c)} disabled={deleting === c.id} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50">
                  <RotateCcw className="w-3 h-3" /> Restore
                </button>
                <button onClick={() => handleDelete(c.id)} disabled={deleting === c.id} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border border-destructive/30 text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50">
                  {deleting === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />} Delete
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}