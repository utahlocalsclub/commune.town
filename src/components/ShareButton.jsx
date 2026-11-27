import { useState } from "react";
import { Users } from "lucide-react";
import SendToTeamModal from "@/components/AddLead/SendToTeamModal";
import { useWorkspace } from "@/lib/WorkspaceContext";

// Reusable "Send to Team" button — opens the share-as-copy modal for any record
// type the teamShareCopy backend supports (contact, emailtemplate, automation,
// landingpage). Recipients get their own editable copy; the original never changes.
export default function ShareButton({ type, recordId, recordName, onOpen, className, label = "Send to Team" }) {
  const [open, setOpen] = useState(false);
  // No team = no team features anywhere. This button renders nothing at all
  // for users who aren't in a team.
  const { team } = useWorkspace();
  if (!team) return null;
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); onOpen?.(); }}
        className={className || "flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"}
        title="Send a copy to a teammate">
        <Users className="w-3.5 h-3.5" /> {label}
      </button>
      {open && <SendToTeamModal type={type} recordId={recordId} recordName={recordName} onClose={() => setOpen(false)} />}
    </>
  );
}