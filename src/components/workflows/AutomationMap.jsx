import { Link } from "react-router-dom";
import { Zap, AlertTriangle, Mail, Server } from "lucide-react";
import { triggerInfo, templatesUsedBy, SYSTEM_AUTOMATIONS } from "@/lib/automationMap";
import AutomationMapRow from "@/components/workflows/AutomationMapRow";

// Master map: every workflow, how it starts, and which areas of the site
// start it — plus the always-on background automations.
export default function AutomationMap({ automations, templates, onEdit }) {
  const sorted = [...(automations || [])].sort((a, b) => triggerInfo(a.trigger).label.localeCompare(triggerInfo(b.trigger).label));
  const broken = sorted.filter(a => a.status === "active" && !triggerInfo(a.trigger).connected);

  return (
    <div className="space-y-5">
      {broken.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/20 text-sm">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
          <p><b>{broken.length} active workflow{broken.length > 1 ? "s use" : " uses"} a trigger nothing on the site fires yet:</b> {broken.map(b => b.name).join(", ")}</p>
        </div>
      )}

      <section>
        <h2 className="text-sm font-semibold flex items-center gap-1.5 mb-2"><Zap className="w-4 h-4 text-primary" /> Your workflows ({sorted.length})</h2>
        <div className="space-y-2">
          {sorted.map(a => (
            <AutomationMapRow key={a.id} auto={a} info={triggerInfo(a.trigger)} templateNames={templatesUsedBy(a, templates)} onEdit={onEdit} />
          ))}
          {sorted.length === 0 && <p className="text-sm text-muted-foreground">No workflows yet.</p>}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold flex items-center gap-1.5 mb-2"><Server className="w-4 h-4 text-primary" /> Always-on site automations</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {SYSTEM_AUTOMATIONS.map(s => (
            <div key={s.name} className="bg-card border border-border rounded-xl p-3">
              <p className="text-sm font-semibold">{s.name}</p>
              <p className="text-xs text-primary font-medium mt-0.5">{s.how}</p>
              <p className="text-xs text-muted-foreground mt-1">{s.what}</p>
              <Link to={s.path} className="text-[11px] text-primary hover:underline mt-1 inline-block">Open related page</Link>
            </div>
          ))}
        </div>
      </section>

      <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> Templates listed on each workflow are the emails it sends.</p>
    </div>
  );
}