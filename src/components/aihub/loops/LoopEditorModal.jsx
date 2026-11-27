import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2 } from "lucide-react";
import { DATA_SOURCES, DAYS } from "@/lib/aiLoops";
import LoopChainEditor from "./LoopChainEditor";

export default function LoopEditorModal({ loop, agents, onClose, onSaved }) {
  const [f, setF] = useState({
    name: loop.name || "", goal: loop.goal || "", agent_chain: loop.agent_chain || [],
    data_sources: loop.data_sources || ["pipeline", "calls", "workflows", "tasks"],
    schedule: loop.schedule || "daily", run_hour: loop.run_hour ?? 7, run_day: loop.run_day ?? 1,
    mode: loop.mode || "suggest", status: loop.status || "active",
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const toggleSource = (id) => set("data_sources", f.data_sources.includes(id) ? f.data_sources.filter(x => x !== id) : [...f.data_sources, id]);

  const save = async () => {
    setSaving(true);
    try {
      const data = { ...f, tz_offset_minutes: new Date().getTimezoneOffset() };
      const saved = loop.id ? await base44.entities.AILoop.update(loop.id, data) : await base44.entities.AILoop.create(data);
      await base44.functions.invoke("aiLoops", { action: "schedule", loopId: saved.id || loop.id });
      onSaved();
    } finally { setSaving(false); }
  };

  const valid = f.name.trim() && f.goal.trim() && f.agent_chain.length > 0;
  const input = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl max-w-lg w-full border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-syne font-bold">{loop.id ? "Edit Loop" : "New AI Loop"}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3 overflow-y-auto text-sm">
          <input value={f.name} onChange={e => set("name", e.target.value)} placeholder="Loop name, e.g. Weekly pipeline review" className={input} />
          <textarea value={f.goal} onChange={e => set("goal", e.target.value)} rows={3} placeholder="Goal, e.g. Book more meetings from my call lists and figure out which workflows get replies" className={input} />
          <LoopChainEditor chain={f.agent_chain} agents={agents} onChange={v => set("agent_chain", v)} />
          <div>
            <p className="text-xs font-semibold mb-1">What the loop watches</p>
            <div className="flex flex-wrap gap-1.5">
              {DATA_SOURCES.map(s => (
                <button key={s.id} type="button" onClick={() => toggleSource(s.id)} className={`px-2.5 py-1 rounded-full text-xs border ${f.data_sources.includes(s.id) ? "bg-primary text-primary-foreground border-transparent" : "border-border"}`}>{s.label}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select value={f.schedule} onChange={e => set("schedule", e.target.value)} className={input}>
              <option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option><option value="manual">Manual only</option>
            </select>
            {f.schedule === "weekly" && (
              <select value={f.run_day} onChange={e => set("run_day", Number(e.target.value))} className={input}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
            )}
            {f.schedule !== "manual" && (
              <select value={f.run_hour} onChange={e => set("run_hour", Number(e.target.value))} className={input}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{((h + 11) % 12) + 1} {h < 12 ? "AM" : "PM"}</option>)}
              </select>
            )}
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold">When it has suggestions</p>
            {[["suggest", "Ask me first", "Proposals wait for your approval before any tasks are created."], ["autonomous", "Act on its own", "Tasks are created right away; you can rate each run so it learns."]].map(([id, t, d]) => (
              <label key={id} className={`flex gap-2 p-2.5 rounded-lg border cursor-pointer ${f.mode === id ? "border-primary bg-primary/5" : "border-border"}`}>
                <input type="radio" checked={f.mode === id} onChange={() => set("mode", id)} className="mt-0.5" />
                <span><b className="text-sm">{t}</b><span className="block text-xs text-muted-foreground">{d}</span></span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex gap-2 p-4 border-t border-border">
          <button onClick={onClose} className="flex-1 py-2 border border-border rounded-lg">Cancel</button>
          <button onClick={save} disabled={!valid || saving} className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg font-medium disabled:opacity-50 flex items-center justify-center gap-1.5">{saving && <Loader2 className="w-4 h-4 animate-spin" />} Save Loop</button>
        </div>
      </div>
    </div>
  );
}