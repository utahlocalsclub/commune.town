import { useState } from "react";
import { Import, Film, Send } from "lucide-react";
import SendToTeamModal from "./SendToTeamModal";
import { useWorkspace } from "@/lib/WorkspaceContext";

/**
 * Shared action buttons for all contact card variants.
 * Renders: Import | Sync with Google | Media (when onMedia given).
 */
export default function ContactCardActions({ form, set, onImport, onMedia, mediaCount = 0, compact = false }) {
  const [sendOpen, setSendOpen] = useState(false);
  // Only teammates ever see the Send to Team button — users without a team
  // never encounter team features anywhere in the app.
  const { team } = useWorkspace();
  const icon = compact ? "w-3.5 h-3.5" : "w-4 h-4";
  const pad = compact ? "px-2 py-1.5" : "px-3 py-1.5";
  const gap = compact ? "gap-1" : "gap-1.5";

  return (
    <>
      {/* Import */}
      <button
        onClick={onImport}
        className={`flex items-center ${gap} ${pad} bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20`}
        title="Import data into this contact"
      >
        <Import className={icon} /> Import
      </button>


      {/* Send a copy to a teammate — becomes theirs, never syncs back */}
      {form?.id && team && (
        <button
          onClick={() => setSendOpen(true)}
          className={`flex items-center ${gap} ${pad} bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 rounded-lg text-xs font-medium hover:bg-emerald-600/20`}
          title="Send a copy of this contact to a teammate"
        >
          <Send className={icon} /> Send to Team
        </button>
      )}

      {/* Media */}
      {onMedia && (
        <button
          onClick={onMedia}
          className={`flex items-center ${gap} ${pad} bg-purple-600 text-white rounded-lg text-xs font-medium hover:bg-purple-700`}
          title="View all media for this contact"
        >
          <Film className={icon} /> {compact ? "Media" : `Media${mediaCount ? ` (${mediaCount})` : ""}`}
        </button>
      )}

      {sendOpen && (
        <SendToTeamModal recordId={form.id} recordName={form.name} type="contact" onClose={() => setSendOpen(false)} />
      )}
    </>
  );
}