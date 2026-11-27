import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  FileText, Loader2, Plus, ExternalLink, Users, Trash2, ArrowLeft,
  ChevronRight, X, Check, ListChecks
} from "lucide-react";

const QUESTION_KINDS = [
  { value: "TEXT", label: "Short Answer" },
  { value: "CHOICE", label: "Multiple Choice" },
  { value: "SCALE", label: "Rating Scale (1-5)" },
];

export default function GoogleForms() {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null); // form object
  const [view, setView] = useState("list"); // list | detail | create

  const loadForms = async () => {
    setLoading(true); setError("");
    try {
      const res = await base44.functions.invoke("googleForms", { action: "list" });
      setForms(res.data?.forms || []);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load forms");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadForms(); }, []);

  const handleDelete = async (id) => {
    if (!confirm("Delete this form? This cannot be undone.")) return;
    try {
      await base44.functions.invoke("googleForms", { action: "delete", formId: id });
      setForms(f => f.filter(x => x.id !== id));
      if (selected?.id === id) { setSelected(null); setView("list"); }
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Delete failed");
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          {view !== "list" && (
            <button onClick={() => { setView("list"); setSelected(null); }} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <h1 className="text-xl sm:text-2xl font-syne font-bold flex items-center gap-2">
            <FileText className="w-6 h-6 text-primary" /> Google Forms
          </h1>
        </div>
        {view === "list" && (
          <button onClick={() => setView("create")} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary/90">
            <Plus className="w-4 h-4" /> New Form
          </button>
        )}
      </div>

      {error && <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-xl">{error}</div>}

      {loading && view === "list" ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 text-muted-foreground animate-spin" /></div>
      ) : view === "list" ? (
        forms.length === 0 ? (
          <div className="text-center py-20">
            <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No forms yet. Create one to collect responses.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {forms.map(f => (
              <div key={f.id} className="bg-card rounded-2xl p-5 border border-border shadow-sm hover:shadow-md transition-all">
                <div className="flex items-start gap-3 mb-3">
                  <img src={f.iconLink || "https://ssl.gstatic.com/docs/doclist/images/mediatype/icon_1_forms_x128.png"} alt="" className="w-10 h-10 flex-shrink-0" onError={(e) => e.target.style.display = "none"} />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{f.name}</p>
                    <p className="text-xs text-muted-foreground">Modified {new Date(f.modifiedTime).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => { setSelected(f); setView("detail"); }} className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20">
                    <Users className="w-3.5 h-3.5" /> Responses <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <a href={f.webViewLink} target="_blank" rel="noreferrer" className="p-2 border border-border rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10" title="Open in Google Forms">
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button onClick={() => handleDelete(f.id)} className="p-2 border border-border rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : view === "create" ? (
        <CreateForm onCreated={(f) => { setForms(prev => [f, ...prev]); setView("list"); }} onCancel={() => setView("list")} />
      ) : (
        <FormDetail form={selected} />
      )}
    </div>
  );
}

function CreateForm({ onCreated, onCancel }) {
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState([{ title: "", kind: "TEXT", required: false, options: ["", ""] }]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const updateQ = (i, patch) => setQuestions(qs => qs.map((q, idx) => idx === i ? { ...q, ...patch } : q));
  const addQ = () => setQuestions(qs => [...qs, { title: "", kind: "TEXT", required: false, options: ["", ""] }]);
  const removeQ = (i) => setQuestions(qs => qs.filter((_, idx) => idx !== i));
  const updateOption = (qi, oi, val) => setQuestions(qs => qs.map((q, idx) => idx === qi ? { ...q, options: q.options.map((o, j) => j === oi ? val : o) } : q));

  const handleCreate = async () => {
    if (!title.trim()) { setError("Form title is required"); return; }
    setCreating(true); setError("");
    try {
      const res = await base44.functions.invoke("googleForms", { action: "create", title: title.trim() });
      const form = res.data?.form;
      if (!form?.formId) throw new Error("Failed to create form");
      // Add questions sequentially
      for (let i = questions.length - 1; i >= 0; i--) {
        const q = questions[i];
        if (!q.title.trim()) continue;
        const cleanOptions = (q.options || []).map(o => o.trim()).filter(Boolean);
        await base44.functions.invoke("googleForms", {
          action: "addQuestion", formId: form.formId,
          question: { title: q.title.trim(), kind: q.kind, required: q.required, options: cleanOptions, paragraph: false }
        });
      }
      onCreated({ id: form.formId, name: title.trim(), webViewLink: form.resolvedUri || `https://docs.google.com/forms/d/${form.formId}/edit`, modifiedTime: new Date().toISOString(), iconLink: "https://ssl.gstatic.com/docs/doclist/images/mediatype/icon_1_forms_x128.png" });
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to create form");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm max-w-2xl mx-auto space-y-5">
      <h2 className="font-syne font-bold text-lg">New Form</h2>
      <div>
        <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Form Title</label>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Customer Survey" className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" autoFocus />
      </div>

      <div className="space-y-3">
        {questions.map((q, i) => (
          <div key={i} className="border border-border rounded-xl p-4 space-y-3 bg-muted/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Question {i + 1}</span>
              {questions.length > 1 && <button onClick={() => removeQ(i)} className="p-1 text-muted-foreground hover:text-destructive"><X className="w-3.5 h-3.5" /></button>}
            </div>
            <input value={q.title} onChange={e => updateQ(i, { title: e.target.value })} placeholder="Question text..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm" />
            <div className="flex gap-2 items-center">
              <select value={q.kind} onChange={e => updateQ(i, { kind: e.target.value })} className="px-3 py-1.5 bg-background border border-border rounded-lg text-xs">
                {QUESTION_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={q.required} onChange={e => updateQ(i, { required: e.target.checked })} className="w-3.5 h-3.5" /> Required
              </label>
            </div>
            {q.kind === "CHOICE" && (
              <div className="space-y-1.5">
                {q.options.map((opt, oi) => (
                  <input key={oi} value={opt} onChange={e => updateOption(i, oi, e.target.value)} placeholder={`Option ${oi + 1}`} className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
                ))}
                <button onClick={() => updateQ(i, { options: [...q.options, ""] })} className="text-xs text-primary hover:underline">+ Add option</button>
              </div>
            )}
          </div>
        ))}
        <button onClick={addQ} className="flex items-center gap-1 text-sm text-primary hover:underline"><Plus className="w-4 h-4" /> Add question</button>
      </div>

      {error && <div className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</div>}

      <div className="flex gap-2">
        <button onClick={handleCreate} disabled={creating || !title.trim()} className="flex-1 flex items-center justify-center gap-2 bg-primary text-white py-2.5 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create Form
        </button>
        <button onClick={onCancel} className="px-4 border border-border rounded-xl text-sm hover:bg-muted">Cancel</button>
      </div>
    </div>
  );
}

function FormDetail({ form }) {
  const [formDef, setFormDef] = useState(null);
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!form?.id) return;
    setLoading(true);
    Promise.all([
      base44.functions.invoke("googleForms", { action: "get", formId: form.id }).catch(() => null),
      base44.functions.invoke("googleForms", { action: "responses", formId: form.id }).catch(() => null),
    ]).then(([d, r]) => {
      setFormDef(d?.data?.form || null);
      setResponses(r?.data?.responses || []);
    }).catch(err => setError(err?.message || "Failed to load")).finally(() => setLoading(false));
  }, [form?.id]);

  const items = formDef?.items || [];
  const answerFor = (resp, questionId) => {
    const a = resp.answers?.[questionId];
    if (!a) return "";
    const ta = a.textAnswers?.answers;
    if (ta?.length) return ta.map(x => x.value).join(", ");
    const fa = a.fileUploadAnswers?.answers;
    if (fa?.length) return `${fa.length} file(s)`;
    return "";
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 text-muted-foreground animate-spin" /></div>;

  return (
    <div className="space-y-5">
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-syne font-bold text-lg">{form?.name}</h2>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5"><Users className="w-4 h-4" /> {responses.length} responses</p>
          </div>
          <a href={form?.webViewLink} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-primary hover:underline">
            <ExternalLink className="w-3.5 h-3.5" /> Open in Google Forms
          </a>
        </div>
        {items.length > 0 && (
          <div className="mt-4 pt-4 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-2 flex items-center gap-1"><ListChecks className="w-3.5 h-3.5" /> Questions</p>
            <ol className="space-y-1.5 list-decimal list-inside text-sm text-muted-foreground">
              {items.map(it => <li key={it.itemId}>{it.title}</li>)}
            </ol>
          </div>
        )}
      </div>

      {error && <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-xl">{error}</div>}

      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
        <h3 className="font-syne font-bold text-base mb-3">Responses</h3>
        {responses.length === 0 ? (
          <div className="text-center py-10 text-sm text-muted-foreground">No responses yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase">
                  <th className="py-2 px-2 font-semibold">Submitted</th>
                  {items.map(it => <th key={it.itemId} className="py-2 px-2 font-semibold max-w-48 truncate" title={it.title}>{it.title}</th>)}
                </tr>
              </thead>
              <tbody>
                {responses.map(r => (
                  <tr key={r.responseId} className="border-b border-border/50 hover:bg-muted/30">
                    <td className="py-2 px-2 text-xs text-muted-foreground whitespace-nowrap">{r.createTime ? new Date(r.createTime).toLocaleString() : "—"}</td>
                    {items.map(it => <td key={it.itemId} className="py-2 px-2 max-w-48 truncate" title={answerFor(r, it.questionId)}>{answerFor(r, it.questionId) || "—"}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}