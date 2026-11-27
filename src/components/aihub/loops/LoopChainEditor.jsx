import { Plus, Trash2, ArrowDown } from "lucide-react";

// Ordered chain of AIs: each hands its findings to the next; the last writes the proposal.
export default function LoopChainEditor({ chain, agents, onChange }) {
  const add = () => {
    const a = (agents || [])[0];
    if (!a || chain.length >= 4) return;
    onChange([...chain, { agent_id: a.id, agent_name: a.name, role: "" }]);
  };
  const update = (i, patch) => onChange(chain.map((c, j) => j === i ? { ...c, ...patch } : c));
  const remove = (i) => onChange(chain.filter((_, j) => j !== i));

  return (
    <div>
      <p className="text-xs font-semibold mb-1">AI chain <span className="font-normal text-muted-foreground">(up to 4 — the last AI writes the proposal)</span></p>
      <div className="space-y-1.5">
        {chain.map((c, i) => (
          <div key={i}>
            {i > 0 && <ArrowDown className="w-3.5 h-3.5 mx-auto text-muted-foreground" />}
            <div className="flex gap-1.5 items-start border border-border rounded-lg p-2">
              <span className="text-xs font-bold text-muted-foreground mt-2">{i + 1}</span>
              <div className="flex-1 space-y-1">
                <select value={c.agent_id} onChange={e => { const a = agents.find(x => x.id === e.target.value); update(i, { agent_id: a.id, agent_name: a.name }); }} className="w-full px-2 py-1.5 bg-background border border-border rounded text-xs">
                  {agents.map(a => <option key={a.id} value={a.id}>{a.name}{a.job_title ? ` — ${a.job_title}` : ""}</option>)}
                </select>
                <input value={c.role} onChange={e => update(i, { role: e.target.value })} placeholder="Role in this loop, e.g. Analyze call results" className="w-full px-2 py-1.5 bg-background border border-border rounded text-xs" />
              </div>
              <button type="button" onClick={() => remove(i)} className="p-1 text-destructive mt-1"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
      {chain.length < 4 && (
        <button type="button" onClick={add} disabled={!agents?.length} className="mt-1.5 flex items-center gap-1 text-xs text-primary disabled:opacity-50"><Plus className="w-3.5 h-3.5" /> Add AI to chain</button>
      )}
    </div>
  );
}