import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Mail, Plus, Search, Trash2, Edit3, Send, TestTube, Loader2, Zap, Paperclip, MessageCircle, ChevronDown, FolderOpen } from "lucide-react";
import ShareButton from "@/components/ShareButton";
import GmailComposeModal from "@/components/email/GmailComposeModal";
import ManualSendModal from "@/components/email/ManualSendModal";
import TextTemplateComposeModal from "@/components/email/TextTemplateComposeModal";
import { buildPlaceholders } from "@/lib/mergeTags";

function TemplateCard({ t, onEdit, onDelete, onTest, onSend, testing }) {
  const isText = (t.channel || "email") === "text";
  const Ic = isText ? MessageCircle : Mail;
  return (
    <div className="bg-card border border-border rounded-xl p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start gap-3">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${isText ? "bg-cyan-100 text-cyan-600 dark:bg-cyan-950/40 dark:text-cyan-400" : "bg-primary/10 text-primary"}`}>
          <Ic className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-sm">{t.name}</p>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${isText ? "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400" : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"}`}>{isText ? "Text" : "Email"}</span>
            {t.use_count > 0 && <span className="text-xs text-muted-foreground">Used {t.use_count}×</span>}
          </div>
          {isText ? (
            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.body}</p>
          ) : (
            <p className="text-xs text-muted-foreground mt-0.5 truncate">Subject: {t.subject}</p>
          )}
          <div className="flex items-center gap-1 flex-wrap mt-1">
            {!isText && (t.attachments || []).length > 0 && (
              <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full text-muted-foreground flex items-center gap-0.5" title={`${t.attachments.length} attachment${t.attachments.length > 1 ? "s" : ""}`}>
                <Paperclip className="w-2.5 h-2.5" /> {t.attachments.length}
              </span>
            )}
            {(t.tags || []).map(tag => (
              <span key={tag} className="text-xs bg-muted px-1.5 py-0.5 rounded-full text-muted-foreground">#{tag}</span>
            ))}
            {(t.automation_names || []).map(name => (
              <span key={name} className="text-xs bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                <Zap className="w-2.5 h-2.5" /> {name}
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {!isText && (
            <>
              <button onClick={() => onTest(t)} disabled={testing === t.id} className="flex items-center gap-1 px-2 py-1.5 text-xs border border-border rounded-lg hover:bg-muted disabled:opacity-50" title="Send test to my email">
                {testing === t.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <TestTube className="w-3.5 h-3.5" />} Test
              </button>
              <button onClick={() => onSend(t)} className="flex items-center gap-1 px-2 py-1.5 text-xs bg-primary/10 text-primary rounded-lg hover:bg-primary/20" title="Send to someone">
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </>
          )}
          {isText && <button onClick={() => navigator.clipboard?.writeText(t.body || "")} className="flex items-center gap-1 px-2 py-1.5 text-xs border border-border rounded-lg hover:bg-muted" title="Copy message"><Send className="w-3.5 h-3.5" /> Copy</button>}
          <ShareButton type="emailtemplate" recordId={t.id} recordName={t.name} className="flex items-center gap-1 px-2 py-1.5 text-xs border border-border rounded-lg hover:bg-muted" label="Share" />
          <button onClick={() => onEdit(t)} className="p-1.5 rounded-lg hover:bg-muted" title="Edit"><Edit3 className="w-4 h-4 text-muted-foreground" /></button>
          <button onClick={() => onDelete(t.id)} className="p-1.5 rounded-lg hover:bg-muted" title="Delete"><Trash2 className="w-4 h-4 text-muted-foreground hover:text-destructive" /></button>
        </div>
      </div>
    </div>
  );
}

export default function EmailTemplates({ embedded = false }) {
  const ws = useWorkspaceEntities();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [composeModal, setComposeModal] = useState(null);
  const [sendModal, setSendModal] = useState(null);
  const [testing, setTesting] = useState(null);
  const [channel, setChannel] = useState("all");
  const [textModal, setTextModal] = useState(null);
  const [expandedWorkflows, setExpandedWorkflows] = useState({});

  const load = () => ws.list("EmailTemplate", "-updated_date", 200).then(d => { setTemplates(d || []); setLoading(false); });
  useEffect(() => { load(); }, [ws.isTeamMode]);

  const filtered = templates.filter(t => {
    if (channel !== "all" && (t.channel || "email") !== channel) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return t.name?.toLowerCase().includes(q) || t.subject?.toLowerCase().includes(q) || t.body?.toLowerCase().includes(q);
  });

  // Group templates by workflow (automation_names) — collapsible dropdowns.
  const templatesWithWorkflows = filtered.filter(t => (t.automation_names || []).length > 0);
  const standaloneTemplates = filtered.filter(t => (t.automation_names || []).length === 0);
  const workflowMap = {};
  templatesWithWorkflows.forEach(t => {
    (t.automation_names || []).forEach(name => {
      if (!workflowMap[name]) workflowMap[name] = [];
      if (!workflowMap[name].find(x => x.id === t.id)) workflowMap[name].push(t);
    });
  });
  const workflowNames = Object.keys(workflowMap).sort((a, b) => a.localeCompare(b));
  const toggleWorkflow = (name) => setExpandedWorkflows(prev => ({ ...prev, [name]: !prev[name] }));

  const onSave = async (form) => {
    if (form.id) {
      const u = await ws.update("EmailTemplate", form.id, { name: form.name, subject: form.subject, body: form.body, tags: form.tags, attachments: form.attachments || [], automation_names: form.automation_names || [] });
      setTemplates(prev => prev.map(x => x.id === form.id ? u : x));
    } else {
      const c = await ws.create("EmailTemplate", { name: form.name, subject: form.subject, body: form.body, tags: form.tags || [], attachments: form.attachments || [], automation_names: [], use_count: 0 });
      setTemplates(prev => [c, ...prev]);
    }
    setComposeModal(null);
  };

  const onSaveText = async (form) => {
    if (form.id) {
      const u = await ws.update("EmailTemplate", form.id, { name: form.name, body: form.body, channel: "text", tags: form.tags, subject: "", attachments: [], automation_names: [] });
      setTemplates(prev => prev.map(x => x.id === form.id ? u : x));
    } else {
      const c = await ws.create("EmailTemplate", { name: form.name, body: form.body, channel: "text", subject: "", tags: form.tags || [], attachments: [], automation_names: [], use_count: 0 });
      setTemplates(prev => [c, ...prev]);
    }
    setTextModal(null);
  };

  const onDelete = async (id) => {
    if (!confirm("Delete this template?")) return;
    await ws.delete("EmailTemplate", id);
    setTemplates(prev => prev.filter(x => x.id !== id));
  };

  const handleTest = async (template) => {
    const user = await base44.auth.me();
    if (!user?.email) { alert("No user email found for testing"); return; }
    setTesting(template.id);
    try {
      const res = await base44.functions.invoke("sendGmail", {
        to: user.email,
        subject: template.subject,
        html: template.body,
        isTest: true,
        testUserEmail: user.email,
        placeholders: buildPlaceholders(null, user),
        templateId: template.id,
      });
      if (res.data?.success) alert(`Test email sent to ${user.email}`);
      else alert("Failed: " + (res.data?.error || "unknown"));
    } catch (e) { alert("Error: " + e.message); }
    finally { setTesting(null); }
  };

  const editTpl = (t) => (t.channel || "email") === "text" ? setTextModal(t) : setComposeModal(t);

  return (
    <div className={embedded ? "" : "min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6"}>
      <div className={embedded ? "space-y-5" : "max-w-5xl mx-auto space-y-5"}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-syne font-bold">Templates</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Email & text message templates for automations and manual sending</p>
          </div>
          <button onClick={() => channel === "text" ? setTextModal({}) : setComposeModal({})} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90 shadow-lg shadow-primary/20">
            <Plus className="w-4 h-4" /> New {channel === "text" ? "Text" : "Email"} Template
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search templates..." className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>

        <div className="flex gap-1 bg-muted p-1 rounded-xl w-fit">
          {[["all", "All"], ["email", "Email"], ["text", "Text"]].map(([v, l]) => (
            <button key={v} onClick={() => setChannel(v)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${channel === v ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>{l}</button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3"><Mail className="w-8 h-8 text-primary" /></div>
            <h3 className="font-semibold mb-1">No {channel === "text" ? "text" : "email"} templates yet</h3>
            <p className="text-sm text-muted-foreground mb-4">Create your first {channel === "text" ? "text message" : "Gmail-style email"} template.</p>
            <button onClick={() => channel === "text" ? setTextModal({}) : setComposeModal({})} className="inline-flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium text-sm hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Create Template
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Workflow groups — collapsible dropdowns showing templates per workflow */}
            {workflowNames.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <FolderOpen className="w-4 h-4 text-purple-600" />
                  <h2 className="text-sm font-semibold">Templates by Workflow</h2>
                  <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{workflowNames.length}</span>
                </div>
                {workflowNames.map(wfName => {
                  const wfTemplates = workflowMap[wfName];
                  const isOpen = !!expandedWorkflows[wfName];
                  return (
                    <div key={wfName} className="bg-card border border-border rounded-xl overflow-hidden">
                      <button onClick={() => toggleWorkflow(wfName)} className="w-full flex items-center gap-2 p-3 hover:bg-muted/40 transition-colors">
                        <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400 flex items-center justify-center flex-shrink-0"><Zap className="w-4 h-4" /></div>
                        <div className="flex-1 text-left min-w-0">
                          <p className="font-semibold text-sm truncate">{wfName}</p>
                          <p className="text-xs text-muted-foreground">{wfTemplates.length} template{wfTemplates.length !== 1 ? "s" : ""}</p>
                        </div>
                        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                      {isOpen && (
                        <div className="divide-y divide-border border-t border-border px-3 py-2 space-y-2">
                          {wfTemplates.map(t => (
                            <TemplateCard key={t.id} t={t} onEdit={editTpl} onDelete={onDelete} onTest={handleTest} onSend={setSendModal} testing={testing} />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Standalone templates (not linked to any workflow) */}
            {standaloneTemplates.length > 0 && (
              <div className="space-y-2">
                {workflowNames.length > 0 && <h2 className="text-sm font-semibold px-1">Other Templates</h2>}
                {standaloneTemplates.map(t => (
                  <TemplateCard key={t.id} t={t} onEdit={editTpl} onDelete={onDelete} onTest={handleTest} onSend={setSendModal} testing={testing} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {composeModal !== null && <GmailComposeModal template={composeModal?.id ? composeModal : null} onSave={onSave} onClose={() => setComposeModal(null)} />}
      {textModal !== null && <TextTemplateComposeModal template={textModal?.id ? textModal : null} onSave={onSaveText} onClose={() => setTextModal(null)} />}
      {sendModal && <ManualSendModal template={sendModal} onClose={() => setSendModal(null)} />}
    </div>
  );
}