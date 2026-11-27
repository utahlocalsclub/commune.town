import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { recordVisibleToUser } from "@/lib/teamDataLayer";
import { Mail, Send, FileText, Zap, Plus, Loader2, Inbox, Zap as ZapIcon, Sparkles, Tag, SquarePen } from "lucide-react";
import ComposeEmail from "./email/ComposeEmail";
import AutomationManager from "./email/AutomationManager";
import GmailInbox from "./email/GmailInbox";
import ContactEmailList from "./email/ContactEmailList";
import ReviewDrafts from "./email/ReviewDrafts";
import GmailLabelsTab from "./email/GmailLabelsTab";

const SUB_TABS = [
  { id: "review", label: "Review", icon: Sparkles },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "labels", label: "Labels", icon: Tag },
  { id: "sent", label: "Sent", icon: Send },
  { id: "templates", label: "Templates", icon: FileText },
  { id: "automations", label: "Automations", icon: Zap },
];

// When a contact is filtered, show a combined "All Emails" tab at the front
const CONTACT_SUB_TABS = [
  { id: "all_contact", label: "All Emails", icon: Mail },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "sent", label: "Sent", icon: Send },
  { id: "templates", label: "Templates", icon: FileText },
  { id: "automations", label: "Automations", icon: Zap },
];

export default function EmailTab({ contactFilter = null, draft = null, onDraftConsumed }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isTeamMode } = useWorkspace();
  const [subTab, setSubTab] = useState("review");
  const [templates, setTemplates] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedTpl, setSelectedTpl] = useState(null);
  const [contact, setContact] = useState(null);
  const [prefill, setPrefill] = useState(null);

  const tabs = contactFilter ? CONTACT_SUB_TABS : SUB_TABS;

  const loadData = () => {
    setLoading(true);
    Promise.all([
      base44.entities.EmailTemplate.list("-updated_date", 200).catch(() => []),
      base44.entities.PendingMessage.filter({ status: "pending", channel: "email" }, "-created_date", 200).catch(() => []),
    ]).then(([tpls, pending]) => {
      setTemplates(tpls || []);
      const mine = isTeamMode ? (pending || []) : (pending || []).filter((d) => recordVisibleToUser(d, user?.id, "PendingMessage"));
      setPendingCount(mine.filter(d => d.automation_name === "Email Triage").length);
    }).finally(() => setLoading(false));
  };

  const handleComposeSent = () => { loadData(); };

  useEffect(() => { loadData(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [contactFilter, user?.id, isTeamMode]);

  useEffect(() => {
    if (!contactFilter) { setContact(null); setSubTab("review"); return; }
    base44.entities.Contact.get(contactFilter).then(c => { setContact(c); setSubTab("all_contact"); }).catch(() => setContact(null));
  }, [contactFilter]);

  // Voice directive: Naomi shows an email draft on screen — open the composer
  // with it prefilled so the user can read, edit, and send it right there.
  useEffect(() => {
    if (!draft) return;
    setPrefill(draft);
    setSubTab("compose");
    onDraftConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // Viewing the Sent tab is proof of reply — complete any open "reply to
  // email" tasks for contacts the user has already emailed, whether from the
  // hub, compose, or Gmail itself.
  const sentCleanupDone = useRef(false);
  useEffect(() => {
    if (subTab !== "sent" || sentCleanupDone.current) return;
    sentCleanupDone.current = true;
    base44.functions.invoke("gmailSentCleanup", { maxResults: 25 }).catch(() => {});
  }, [subTab]);

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex items-center gap-1 px-3 py-1.5 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setSubTab(t.id)} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${subTab === t.id ? "bg-primary text-white" : "hover:bg-muted text-muted-foreground"}`}>
              <t.icon className="w-3.5 h-3.5" /> {t.label}
              {t.id === "review" && pendingCount > 0 && <span className={`ml-0.5 min-w-[16px] h-4 px-1 text-[9px] font-bold rounded-full flex items-center justify-center ${subTab === t.id ? "bg-white/25" : "bg-primary text-white"}`}>{pendingCount > 99 ? "99+" : pendingCount}</span>}
            </button>
          ))}
        </div>
        {/* Compose is PINNED and never hidden by the tab scroll — the composer
            is also where Reply / Reply All / Forward land, so it must be
            reachable at any panel width. */}
        <button
          onClick={() => { setSelectedTpl(null); setPrefill(null); setSubTab("compose"); }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex-shrink-0 ml-1 ${subTab === "compose" ? "bg-primary text-white" : "bg-primary/10 text-primary hover:bg-primary/20"}`}
        >
          <SquarePen className="w-3.5 h-3.5" /> Compose
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {contactFilter && (
          <div className="mb-2 px-3 py-2 bg-blue-50 dark:bg-blue-950/30 rounded-lg text-xs font-medium flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 text-blue-600" /> Showing emails for {contact?.name || "this contact"}
          </div>
        )}
        {loading ? (
          <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : subTab === "all_contact" ? (
          <ContactEmailList email={contact?.email} onCompose={(p) => { setPrefill(p); setSubTab("compose"); }} />
        ) : subTab === "review" ? (
          <ReviewDrafts />
        ) : subTab === "inbox" ? (
          <GmailInbox key={`inbox-${contact?.email || "all"}`} initialQuery={contact?.email || ""} onCompose={(p) => { setPrefill(p); setSubTab("compose"); }} />
        ) : subTab === "sent" ? (
          <GmailInbox key={`sent-${contact?.email || "all"}`} labelIds={["SENT"]} linkTasks initialQuery={contact?.email ? `to:${contact.email}` : ""} onCompose={(p) => { setPrefill(p); setSubTab("compose"); }} />
        ) : subTab === "labels" ? (
          <GmailLabelsTab />
        ) : subTab === "templates" ? (
          <div className="space-y-1.5">
            <button onClick={() => navigate("/email-templates")} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-dashed border-primary/40 text-primary hover:bg-primary/5 text-sm font-medium">
              <Plus className="w-4 h-4" /> Create New Template
            </button>
            {templates.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">No templates yet</p> : templates.map(t => (
              <button key={t.id} onClick={() => { setSelectedTpl(t.id); setSubTab("compose"); }} className="w-full flex items-start gap-2 p-2.5 rounded-lg border border-border hover:bg-muted/30 text-left">
                <Mail className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{t.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{t.subject}</p>
                  <div className="flex items-center gap-1 flex-wrap mt-0.5">
                    {t.category && <span className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">{t.category}</span>}
                    {(t.automation_names || []).map(a => <span key={a} className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 rounded-full flex items-center gap-0.5"><ZapIcon className="w-2.5 h-2.5" />{a}</span>)}
                  </div>
                </div>
                <span className="text-[10px] text-muted-foreground flex-shrink-0">{t.use_count || 0} uses</span>
              </button>
            ))}
          </div>
        ) : subTab === "compose" ? (
          <ComposeEmail templates={templates} onSent={handleComposeSent} initialTemplateId={selectedTpl} prefill={prefill} onPrefillConsumed={() => setPrefill(null)} />
        ) : (
          <AutomationManager />
        )}
      </div>
    </div>
  );
}