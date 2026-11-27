import { useEffect, useState } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { useToast } from "@/components/ui/use-toast";
import {
  subscribeCallNextSteps, pushScheduledCalls, markCallOutcome,
  businessDaysFromNow, tomorrowMorning, daysFromNow,
} from "@/lib/scheduledCalls";
import CallNextStepsModal from "./CallNextStepsModal";

// Single mount point for the "call logged — what's next?" prompt, so a call
// placed from a call list, a contact card, or the phone home screen all get
// the same behaviour.
export default function CallNextStepsHost() {
  const ws = useWorkspaceEntities();
  const { toast } = useToast();
  const [payload, setPayload] = useState(null);

  useEffect(() => subscribeCallNextSteps(p => setPayload(p)), []);

  const handleChoose = async (choice) => {
    const contact = payload?.contact;
    setPayload(null);
    if (!contact?.id) return;

    if (choice === "not_interested" || choice === "not_good_fit") {
      await markCallOutcome(ws, contact, choice);
      toast({ title: choice === "not_good_fit" ? "Marked Not a Good Fit" : "Marked Not Interested", description: `${contact.name || "Contact"} removed from your call lists.` });
      return;
    }
    if (choice === "done") {
      toast({ title: "Call closed out", description: `${contact.name || "Contact"} — no callback scheduled.` });
      return;
    }

    const when = choice === "tomorrow" ? tomorrowMorning()
      : choice === "week" ? daysFromNow(7)
        : businessDaysFromNow(3);
    const count = await pushScheduledCalls(contact.id, contact.name, when, "Call back");
    const label = when.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    toast({
      title: choice === "three_days" ? "Call back in 3 business days" : "Callback scheduled",
      description: `${contact.name || "Contact"} — ${count > 1 ? `${count} activities moved to` : "scheduled for"} ${label}.`,
    });
  };

  if (!payload) return null;
  return (
    <CallNextStepsModal
      contact={payload.contact}
      completedCount={payload.completedCount || 0}
      onChoose={handleChoose}
    />
  );
}