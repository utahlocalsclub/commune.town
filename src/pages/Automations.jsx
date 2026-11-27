import { useState, useEffect } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { useAuth } from "@/lib/AuthContext";
import { Plus, Search, List as ListIcon, Calendar as CalIcon, Workflow as WorkflowIcon, Clock, Loader2, Wand2 } from "lucide-react";
import WorkflowListCard from "@/components/workflows/WorkflowListCard";
import WorkflowContactsModal from "@/components/workflows/WorkflowContactsModal";
import SuggestedWorkflows, { SUGGESTIONS } from "@/components/workflows/SuggestedWorkflows";
import WorkflowCalendar from "@/components/workflows/WorkflowCalendar";
import CreateWorkflowScreen from "@/components/workflows/CreateWorkflowScreen";
import CreateWorkflowChooser from "@/components/workflows/CreateWorkflowChooser";
import EasyWorkflowWizard from "@/components/workflows/EasyWorkflowWizard";
import WorkflowEditor from "@/components/workflows/WorkflowEditor";
import AIWorkflowBuilder from "@/components/AIWorkflowBuilder";
import QueueProcessorBar from "@/components/workflows/QueueProcessorBar";
import { runAutomation } from "@/lib/runAutomation";
import EmailTemplates from "@/pages/EmailTemplates";
import AutomationMap from "@/components/workflows/AutomationMap";

export default function Automations() {
  const ws = useWorkspaceEntities();
  const { user } = useAuth();
  const [automations, setAutomations] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTabState] = useState(() => new URLSearchParams(window.location.search).get("tab") || "workflows");
  // Templates are edited in their own tab — refresh so workflow cards and the
  // map always show the current template names.
  const setTab = (t) => { if (t !== "templates" && tab === "templates") load(); setTabState(t); };
  const [view, setView] = useState("list"); // list | create | editor
  const [calView, setCalView] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [testing, setTesting] = useState(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [showChooser, setShowChooser] = useState(false);
  const [viewContactsFor, setViewContactsFor] = useState(null);
  // Per-workflow opened/replied counts, so the card shows whether people are
  // reading and answering without opening the contact list.
  const [enrollStats, setEnrollStats] = useState({});

  const load = async () => {
    try {
      const [autos, tpls, enrs] = await Promise.all([
        ws.list("Automation", "-updated_date", 200),
        ws.list("EmailTemplate", "-updated_date", 200),
        ws.list("WorkflowEnrollment", "-updated_date", 500).catch(() => []),
      ]);
      setAutomations(autos || []);
      setTemplates(tpls || []);
      const map = {};
      (enrs || []).forEach(e => {
        if (!e.automation_id) return;
        const s = map[e.automation_id] || (map[e.automation_id] = { opened: 0, replied: 0 });
        if ((e.opens || 0) > 0) s.opened++;
        if (e.last_reply_at) s.replied++;
      });
      setEnrollStats(map);
    } catch { /* silent */ }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [ws.isTeamMode]);

  const pending = automations.filter(a => a.review_status === "pending");

  // All workflows show in the main list — pending ones are marked with a badge
  // and can be edited directly. New workflows default to approved+paused so
  // they appear immediately without a separate approval step.
  const filtered = automations.filter(a => {
    if (search && !(a.name || "").toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter === "active" && a.status !== "active") return false;
    if (statusFilter === "paused" && a.status === "active") return false;
    return true;
  });

  // Split into Active and Inactive sections for the compact grid layout.
  const activeWorkflows = filtered.filter(a => a.status === "active" && a.review_status !== "pending");
  const inactiveWorkflows = filtered.filter(a => a.status !== "active" && a.review_status !== "pending");

  const handleSave = async (data) => {
    try {
      if (data.id) {
        const updated = await ws.update("Automation", data.id, data);
        setAutomations(prev => prev.map(a => a.id === data.id ? updated : a));
      } else {
        const created = await ws.create("Automation", data);
        setAutomations(prev => [created, ...prev]);
      }
      const emailStepTemplates = (data.steps || []).filter(s => s.type === "email" && s.template_id).map(s => ({ id: s.template_id, autoName: data.name }));
      for (const { id, autoName } of emailStepTemplates) {
        const tpl = templates.find(t => t.id === id);
        if (tpl) {
          const names = tpl.automation_names || [];
          if (!names.includes(autoName)) {
            const updated = await ws.update("EmailTemplate", id, { automation_names: [...names, autoName] });
            setTemplates(prev => prev.map(t => t.id === id ? updated : t));
          }
        }
      }
      setEditing(null);
      setView("list");
      load();
    } catch (e) { alert("Error: " + e.message); }
  };

  const handleToggle = async (auto) => {
    if (auto.review_status !== "approved") { alert("This workflow must be approved before it can be activated."); return; }
    const updated = await ws.update("Automation", auto.id, { status: auto.status === "active" ? "paused" : "active" });
    setAutomations(prev => prev.map(a => a.id === auto.id ? updated : a));
    setEditing(updated);
  };

  // Toggle whether this workflow's messages send immediately (auto) or land in
  // the Today review queue for manual approval + editing. Defaults to review.
  const handleToggleAuto = async (auto) => {
    const updated = await ws.update("Automation", auto.id, { auto_send: !auto.auto_send });
    setAutomations(prev => prev.map(a => a.id === auto.id ? updated : a));
  };

  const handleApprove = async (auto) => {
    const updated = await ws.update("Automation", auto.id, { review_status: "approved", status: "paused" });
    setAutomations(prev => prev.map(a => a.id === auto.id ? updated : a));
  };
  const handleReject = async (auto) => {
    if (!confirm("Reject this workflow? It will be permanently deleted.")) return;
    await ws.delete("Automation", auto.id);
    setAutomations(prev => prev.filter(a => a.id !== auto.id));
  };
  const handleDelete = async (auto) => {
    if (!confirm("Delete this workflow?")) return;
    await ws.delete("Automation", auto.id);
    setAutomations(prev => prev.filter(a => a.id !== auto.id));
  };

  const handleTest = async (auto) => {
    if (!user?.email) { alert("No user email found for testing"); return; }
    const name = window.prompt("Test against which contact? (Type a contact name so if/then gates evaluate. Leave blank to test with your user as the contact.)");
    let contact = null;
    if (name && name.trim()) {
      try {
        const all = await ws.list("Contact", "-updated_date", 10000);
        const q = name.trim().toLowerCase();
        contact = all.find(c => (c.name || "").toLowerCase() === q) || all.find(c => (c.name || "").toLowerCase().includes(q));
      } catch { /* ignore */ }
      if (!contact && !window.confirm("No matching contact found. Test with your user as the contact instead?")) return;
    }
    const testContact = contact || { name: user.full_name, email: user.email, tags: [], pipeline_phase: "New" };
    setTesting(auto.id);
    try {
      const { log, summary } = await runAutomation({ automation: auto, contact: testContact, user, templates, testMode: true, testEmail: user.email });
      await ws.update("Automation", auto.id, { last_sent: new Date().toISOString(), last_used_at: new Date().toISOString(), last_used_by: user.email, usage_count: (auto.usage_count || 0) + 1 });
      setAutomations(prev => prev.map(a => a.id === auto.id ? { ...a, last_sent: new Date().toISOString(), last_used_at: new Date().toISOString(), last_used_by: user.email, usage_count: (auto.usage_count || 0) + 1 } : a));
      const lines = log.map(l => { let x = ""; if (l.template) x += ` (${l.template})`; if (l.tag) x += ` [${l.tag}]`; if (l.hours) x += ` ${l.hours}h`; if (l.error) x += ` ⚠ ${l.error}`; return `${l.index + 1}. ${l.label} → ${l.result}${x}`; });
      alert(`Test run against: ${testContact.name || "you"}\n\n${lines.join("\n")}\n\nEmails sent: ${summary.emailsSent} · Failed: ${summary.emailFailures} · Gates passed: ${summary.ifPassed} · Gates blocked: ${summary.ifBlocked} · Tags: ${summary.tagsAdded}`);
    } catch (e) { alert("Test error: " + e.message); }
    finally { setTesting(null); }
  };

  const openEditor = (draft) => {
    setEditing(draft.id ? draft : { ...draft, steps: draft.steps || [] });
    setView("editor");
  };

  // --- Easy Mode wizard ---
  if (view === "easy") {
    return <EasyWorkflowWizard templates={templates} onSave={handleSave} onBack={() => setView("list")} onAdvanced={(draft) => openEditor({ ...draft, name: draft.name || "" })} />;
  }
  // --- Create flow (advanced trigger picker) ---
  if (view === "create") {
    return <CreateWorkflowScreen onBack={() => setView("list")} onPick={(draft) => openEditor({ ...draft, name: draft.name || draft._label || "" })} suggestions={SUGGESTIONS} />;
  }
  // --- Editor ---
  if (view === "editor" && editing) {
    return (
      <WorkflowEditor
        automation={editing}
        templates={templates}
        user={user}
        isApproved={editing.review_status === "approved"}
        onSave={handleSave}
        onBack={() => { setEditing(null); setView("list"); }}
        onRun={handleTest}
        onToggle={handleToggle}
      />
    );
  }

  // --- List view ---
  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold">Workflows</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Automated actions on a schedule or when a trigger happens.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowBuilder(true)} className="flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-lg font-medium text-sm hover:bg-primary/20">
              <Wand2 className="w-4 h-4" /> Build with AI
            </button>
            <button onClick={() => setShowChooser(true)} className="flex items-center gap-2 bg-foreground text-background px-4 py-2 rounded-lg font-medium text-sm hover:bg-foreground/90">
              <Plus className="w-4 h-4" /> Create workflow
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 border-b border-border">
          <button onClick={() => setTab("workflows")} className={`pb-2 text-sm font-medium ${tab === "workflows" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground"}`}>Workflows</button>
          <button onClick={() => setTab("templates")} className={`pb-2 text-sm font-medium ${tab === "templates" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground"}`}>Templates</button>
          <button onClick={() => setTab("map")} className={`pb-2 text-sm font-medium ${tab === "map" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground"}`}>Automation Map</button>
          <button onClick={() => setTab("activity")} className={`pb-2 text-sm font-medium ${tab === "activity" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground"}`}>Activity</button>
        </div>

        {tab === "templates" && <EmailTemplates embedded />}
        {tab === "map" && <AutomationMap automations={automations} templates={templates} onEdit={openEditor} />}

        {tab === "workflows" && (
          <>
            <QueueProcessorBar onRan={load} />
            <SuggestedWorkflows onUse={openEditor} />

            {/* Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search className="w-4 h-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name" className="w-full pl-8 pr-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none" />
              </div>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm">
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
              </select>
              <div className="flex items-center gap-1 bg-card border border-border rounded-lg p-0.5">
                <button onClick={() => setCalView(false)} className={`p-1.5 rounded ${!calView ? "bg-muted" : ""}`} title="List view"><ListIcon className="w-4 h-4" /></button>
                <button onClick={() => setCalView(true)} className={`p-1.5 rounded ${calView ? "bg-muted" : ""}`} title="Calendar view"><CalIcon className="w-4 h-4" /></button>
              </div>
            </div>

            {testing && (
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span className="text-sm text-primary">Testing workflow — sending emails to {user?.email}...</span>
              </div>
            )}

            {/* Pending review — shown inline with edit option */}
            {pending.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-2"><Clock className="w-4 h-4 text-amber-600" /><h2 className="text-sm font-semibold">Pending Review ({pending.length}) — click to edit</h2></div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {pending.map(a => <WorkflowListCard key={a.id} auto={a} templates={templates} isPending stats={enrollStats[a.id]} onApprove={handleApprove} onReject={handleReject} onEdit={openEditor} onDelete={handleDelete} onViewContacts={setViewContactsFor} />)}
                </div>
              </div>
            )}

            {/* List / Calendar */}
            {calView ? (
              <WorkflowCalendar automations={filtered} />
            ) : loading ? (
              <div className="text-center py-12"><Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" /></div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16">
                <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3"><WorkflowIcon className="w-8 h-8 text-primary" /></div>
                <h3 className="font-semibold mb-1">No workflows yet</h3>
                <p className="text-sm text-muted-foreground mb-4">Create your first workflow to automate a chain of actions.</p>
                <button onClick={() => setShowChooser(true)} className="inline-flex items-center gap-2 bg-foreground text-background px-5 py-2.5 rounded-xl font-medium text-sm"><Plus className="w-4 h-4" /> Create workflow</button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Active workflows */}
                {activeWorkflows.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <h2 className="text-sm font-semibold">Active Workflows ({activeWorkflows.length})</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                      {activeWorkflows.map(a => <WorkflowListCard key={a.id} auto={a} templates={templates} stats={enrollStats[a.id]} onToggle={handleToggle} onToggleAuto={handleToggleAuto} onTest={handleTest} onEdit={openEditor} onDelete={handleDelete} onViewContacts={setViewContactsFor} />)}
                    </div>
                  </div>
                )}
                {/* Inactive workflows */}
                {inactiveWorkflows.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-2 h-2 rounded-full bg-muted-foreground" />
                      <h2 className="text-sm font-semibold">Inactive Workflows ({inactiveWorkflows.length})</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                      {inactiveWorkflows.map(a => <WorkflowListCard key={a.id} auto={a} templates={templates} stats={enrollStats[a.id]} onToggle={handleToggle} onToggleAuto={handleToggleAuto} onTest={handleTest} onEdit={openEditor} onDelete={handleDelete} onViewContacts={setViewContactsFor} />)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === "activity" && (
          <div className="space-y-2">
            {automations.length === 0 ? <p className="text-sm text-muted-foreground text-center py-12">No activity yet.</p> : [...automations].sort((a, b) => new Date(b.last_sent || b.last_used_at || 0) - new Date(a.last_sent || a.last_used_at || 0)).map(a => (
              <div key={a.id} className="bg-card border border-border rounded-xl p-3 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><WorkflowIcon className="w-4 h-4 text-primary" /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{a.name}</p>
                  <p className="text-xs text-muted-foreground">{a.last_sent ? `Last run ${new Date(a.last_sent).toLocaleString()}` : "Never run"}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showBuilder && (
        <AIWorkflowBuilder
          onClose={() => setShowBuilder(false)}
          onSaved={(created) => { setShowBuilder(false); load(); openEditor(created); }}
        />
      )}

      {showChooser && (
        <CreateWorkflowChooser
          onClose={() => setShowChooser(false)}
          onEasy={() => { setShowChooser(false); setView("easy"); }}
          onAdvanced={() => { setShowChooser(false); setView("create"); }}
        />
      )}

      {viewContactsFor && (
        <WorkflowContactsModal
          automation={viewContactsFor}
          onClose={() => setViewContactsFor(null)}
        />
      )}
    </div>
  );
}