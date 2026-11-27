import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { X, Loader2, ArrowRight, Send, Sparkles, Mic } from "lucide-react";
import { logAction } from "@/lib/auditLog";
import VoiceInput from "@/components/VoiceInput";

export default function TaskDelegateModal({ agents, onClose, onSaved, preselectFrom, preselectTo }) {
  const [form, setForm] = useState({
    title: "",
    objective: "",
    requesting_agent_id: preselectFrom || "",
    assigned_agent_id: preselectTo || "",
    priority: "medium",
    context: "",
    required_output: "",
    deadline: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [voiceText, setVoiceText] = useState("");
  const [autofilling, setAutofilling] = useState(false);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.title?.trim() || !form.assigned_agent_id) { setError("Title and assigned agent are required."); return; }
    setSaving(true);
    setError("");
    try {
      const fromAgent = agents.find(a => a.builtin_id === form.requesting_agent_id);
      const toAgent = agents.find(a => a.builtin_id === form.assigned_agent_id);
      const payload = {
        title: form.title,
        objective: form.objective || form.title,
        status: "pending",
        priority: form.priority,
        requesting_agent_id: form.requesting_agent_id || null,
        requesting_agent_name: fromAgent?.name || null,
        assigned_agent_id: form.assigned_agent_id,
        assigned_agent_name: toAgent?.name || null,
        context: form.context || null,
        required_output: form.required_output || null,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        approval_status: "suggestion",
        log: [{
          timestamp: new Date().toISOString(),
          agent_id: form.requesting_agent_id || null,
          agent_name: fromAgent?.name || "User",
          action: "task_created",
          message: `Task delegated to ${toAgent?.name || "AI"}`,
          status: "pending",
        }],
      };
      await base44.entities.AITask.create(payload);
      logAction("ai_task_delegated", "AITask", null, form.title, `${fromAgent?.name || "User"} → ${toAgent?.name}`);
      onSaved();
    } catch (err) {
      setError(err?.message || "Failed to create task");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";
  const activeAgents = agents.filter(a => a.active !== false);

  // Voice delegation: the user explains what they want done (mic or typing),
  // and the AI drafts the whole form — title, objective, agent, priority —
  // ready to edit and submit.
  const autofill = async () => {
    if (!voiceText.trim()) return;
    setAutofilling(true);
    setError("");
    try {
      const roster = activeAgents.map(a => `${a.name} (${a.description || a.job_title || "AI employee"})`).join("; ");
      const res = await invokeAi({
        prompt: `You turn a spoken task description into a filled-out AI task-delegation form.\n\nAvailable AI employees: ${roster}\n\nUser description: "${voiceText}"\n\nPick the single best-suited AI employee by exact name. Return JSON.`,
        response_json_schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            objective: { type: "string" },
            priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
            required_output: { type: "string" },
            context: { type: "string" },
            assigned_agent: { type: "string" },
          },
        },
      });
      const d = res || {};
      if (d.title) set("title", String(d.title).slice(0, 200));
      if (d.objective) set("objective", String(d.objective).slice(0, 500));
      if (d.priority && ["low", "medium", "high", "urgent"].includes(d.priority)) set("priority", d.priority);
      if (d.required_output) set("required_output", String(d.required_output).slice(0, 300));
      if (d.context) set("context", String(d.context).slice(0, 1000));
      if (d.assigned_agent) {
        const q = String(d.assigned_agent).toLowerCase();
        const match = activeAgents.find(a => (a.name || "").toLowerCase() === q)
          || activeAgents.find(a => (a.name || "").toLowerCase().includes(q));
        if (match) set("assigned_agent_id", match.builtin_id);
      }
    } catch (err) {
      setError("Auto-fill didn't finish — you can still fill the form by hand.");
    } finally {
      setAutofilling(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">Delegate Task to AI</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {error && <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</div>}

          {/* Delegate by voice — describe it, the AI drafts the form */}
          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-primary uppercase flex items-center gap-1.5"><Mic className="w-3.5 h-3.5" /> Delegate by voice</label>
              <button onClick={autofill} disabled={autofilling || !voiceText.trim()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40 flex-shrink-0">
                {autofilling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {autofilling ? "Filling…" : "Auto-fill the form"}
              </button>
            </div>
            <div className="flex items-end gap-1.5">
              <textarea value={voiceText} onChange={e => setVoiceText(e.target.value)} rows={2}
                placeholder="Explain what you want done — tap the mic and talk, or type it here…"
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              <VoiceInput onTranscript={(t) => setVoiceText(p => (p ? p + " " : "") + t)} className="p-2.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 flex-shrink-0" title="Dictate the task" />
            </div>
            <p className="text-[10px] text-muted-foreground">The AI drafts the title, objective, best agent, and priority — edit anything before you submit.</p>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Task Title *</label>
            <input value={form.title} onChange={e => set("title", e.target.value)} className={inputCls} placeholder="e.g. Draft follow-up email for ACME Corp" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Objective</label>
            <textarea value={form.objective} onChange={e => set("objective", e.target.value)} rows={2} className={inputCls} placeholder="What should this task accomplish?" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">From (Delegator)</label>
              <select value={form.requesting_agent_id} onChange={e => set("requesting_agent_id", e.target.value)} className={inputCls}>
                <option value="">— User / Self —</option>
                {activeAgents.map(a => <option key={a.builtin_id || a.id} value={a.builtin_id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">To (Assignee) *</label>
              <select value={form.assigned_agent_id} onChange={e => set("assigned_agent_id", e.target.value)} className={inputCls}>
                <option value="">Select AI...</option>
                {activeAgents.map(a => <option key={a.builtin_id || a.id} value={a.builtin_id}>{a.name}</option>)}
              </select>
            </div>
          </div>

          {form.requesting_agent_id && form.assigned_agent_id && (
            <div className="flex items-center gap-2 p-2 bg-primary/5 rounded-lg border border-primary/20">
              <span className="text-xs font-medium">{agents.find(a => a.builtin_id === form.requesting_agent_id)?.name}</span>
              <ArrowRight className="w-3 h-3 text-primary" />
              <span className="text-xs font-medium text-primary">{agents.find(a => a.builtin_id === form.assigned_agent_id)?.name}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Priority</label>
              <div className="flex gap-1">
                {["low", "medium", "high", "urgent"].map(p => (
                  <button key={p} type="button" onClick={() => set("priority", p)} className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium capitalize ${form.priority === p ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>{p}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Deadline</label>
              <input type="datetime-local" value={form.deadline} onChange={e => set("deadline", e.target.value)} className={inputCls} />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Context</label>
            <textarea value={form.context} onChange={e => set("context", e.target.value)} rows={2} className={inputCls} placeholder="Background info for the assigned AI..." />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Required Output</label>
            <input value={form.required_output} onChange={e => set("required_output", e.target.value)} className={inputCls} placeholder="e.g. Email draft, JSON report, summary..." />
          </div>
        </div>

        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Delegate Task
          </button>
        </div>
      </div>
    </div>
  );
}