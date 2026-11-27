import { useState } from "react";
import { CheckCircle2, Clock, Tag, Mail, Zap, Calendar, ListTodo, ListChecks, Phone, X, Voicemail, MessageSquare, ExternalLink, PhoneCall, Download, FileSpreadsheet, FileText, Share2, Loader2, MessageCircle, AlertTriangle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { jsPDF } from "jspdf";

const fmt = (s) => { const m = Math.floor(s / 60); const sec = Math.round(s % 60); return `${m}m ${sec}s`; };

// Session log entries are stored under EITHER camelCase (current) or snake_case
// (older runs). Normalize every entry to camelCase so the report shows real
// numbers regardless of which naming the stored data uses.
const norm = (c) => ({
  ...c,
  contactId: c.contactId ?? c.contact_id,
  contactName: c.contactName ?? c.contact_name,
  phaseBefore: c.phaseBefore ?? c.phase_before,
  phaseAfter: c.phaseAfter ?? c.phase_after,
  timeOnPage: c.timeOnPage ?? c.time_on_page,
  callMade: c.callMade ?? c.call_made,
  spokenTo: c.spokenTo ?? c.spoken_to,
  leftVM: c.leftVM ?? c.left_vm,
  leftMessage: c.leftMessage ?? c.left_message,
  sentText: c.sentText ?? c.sent_text,
  commError: c.commError ?? c.comm_error,
  meetingBooked: c.meetingBooked ?? c.meeting_booked,
  todoAdded: c.todoAdded ?? c.todo_added,
  callLater: c.callLater ?? c.call_later,
  templatesUsed: c.templatesUsed ?? c.templates_used,
  automations: c.automations,
  tagsAdded: c.tagsAdded ?? c.tags_added,
});

export default function CallReport({ log, listName, listStats, overallStats, onClose, onRestart, onContactClick, contacts, listId, sessionInfo }) {
  const [exporting, setExporting] = useState(null);
  const [shareLink, setShareLink] = useState(null);

  const L = (log || []).map(norm);
  const contactById = {};
  (contacts || []).forEach(c => { if (c.id) contactById[c.id] = c; });
  // Only count entries where a call was actually made (call button pushed)
  const totalCalls = L.filter(c => c.callMade).length;
  // Total activities = any action taken (except just notes)
  const totalActivities = L.filter(c => c.spokenTo || c.leftVM || c.leftMessage || c.sentText || c.commError || c.meetingBooked || c.todoAdded || c.callLater || (c.templatesUsed?.length > 0) || (c.automations?.length > 0) || (c.tagsAdded?.length > 0) || (c.phaseAfter !== c.phaseBefore)).length;
  const totalTime = L.reduce((a, c) => a + (c.timeOnPage || 0), 0);
  // Time split: accounts you actually CALLED vs accounts you skipped / researched
  // without dialing. The average only counts accounts where a call was made.
  const calledTime = L.filter(c => c.callMade).reduce((a, c) => a + (c.timeOnPage || 0), 0);
  const skippedTime = totalTime - calledTime;
  const avgTime = totalCalls ? calledTime / totalCalls : 0;

  const phaseDist = {};
  L.forEach(c => { if (c.phaseAfter) phaseDist[c.phaseAfter] = (phaseDist[c.phaseAfter] || 0) + 1; });

  const templateCount = {};
  L.forEach(c => c.templatesUsed?.forEach(t => templateCount[t] = (templateCount[t] || 0) + 1));

  const automationCount = {};
  L.forEach(c => c.automations?.forEach(a => automationCount[a] = (automationCount[a] || 0) + 1));

  const tagCount = {};
  L.forEach(c => c.tagsAdded?.forEach(t => tagCount[t] = (tagCount[t] || 0) + 1));

  const meetings = L.filter(c => c.meetingBooked).length;
  const todos = L.filter(c => c.todoAdded).length;
  const callLaters = L.filter(c => c.callLater).length;
  const leftVMs = L.filter(c => c.leftVM).length;
  const leftMessages = L.filter(c => c.leftMessage).length;
  const spokenTo = L.filter(c => c.spokenTo).length;
  const sentTexts = L.filter(c => c.sentText).length;
  const commErrors = L.filter(c => c.commError).length;

  const listAvg = listStats.calls ? listStats.totalSeconds / listStats.calls : 0;
  const overallAvg = overallStats.calls ? overallStats.totalSeconds / overallStats.calls : 0;

  const buildCSV = () => {
    const headers = ["Contact", "Time on Page", "Spoke To", "Phase Before", "Phase After", "Meeting Booked", "Task Added", "Call Later", "Left VM", "Left Message", "Sent Text", "Comm Error", "Templates Used", "Sequences", "Tags Added"];
    const rows = L.map(c => [
      c.contactName || "",
      fmt(c.timeOnPage || 0),
      c.spokenTo ? "Yes" : "No",
      c.phaseBefore || "",
      c.phaseAfter || "",
      c.meetingBooked ? "Yes" : "No",
      c.todoAdded ? "Yes" : "No",
      c.callLater ? "Yes" : "No",
      c.leftVM ? "Yes" : "No",
      c.leftMessage ? "Yes" : "No",
      c.sentText ? "Yes" : "No",
      c.commError ? "Yes" : "No",
      (c.templatesUsed || []).join("; "),
      (c.automations || []).join("; "),
      (c.tagsAdded || []).join("; "),
    ]);
    return [headers, ...rows].map(r => r.map(f => `"${String(f).replace(/"/g, '""')}"`).join(",")).join("\n");
  };

  const exportGoogleSheets = () => {
    setExporting("sheets");
    try {
      const csv = buildCSV();
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${listName.replace(/[^a-z0-9]/gi, "_")}_call_report.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally { setExporting(null); }
  };

  const exportPDF = () => {
    setExporting("pdf");
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      let y = 20;

      doc.setFontSize(18);
      doc.setFont(undefined, "bold");
      doc.text(`Call List Report: ${listName}`, 14, y);
      y += 8;
      doc.setFontSize(10);
      doc.setFont(undefined, "normal");
      doc.text(`Date: ${new Date().toLocaleDateString()} | ${totalCalls} calls | Total time: ${fmt(totalTime)}`, 14, y);
      y += 10;

      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text("Summary", 14, y);
      y += 6;
      doc.setFontSize(9);
      doc.setFont(undefined, "normal");
      const summaryItems = [
        `Spoken To: ${spokenTo} | Left VM: ${leftVMs} | Left Msg: ${leftMessages}`,
        `Sent Texts: ${sentTexts} | Comm Errors: ${commErrors}`,
        `Meetings: ${meetings} | Tasks: ${todos} | Call Laters: ${callLaters}`,
        `Emails Sent: ${Object.values(templateCount).reduce((a, b) => a + b, 0)} | Sequences: ${Object.values(automationCount).reduce((a, b) => a + b, 0)}`,
        `Avg time per call: ${fmt(avgTime)} | List avg: ${fmt(listAvg)} | Overall avg: ${fmt(overallAvg)}`,
      ];
      summaryItems.forEach(s => { doc.text(s, 14, y); y += 5; });
      y += 4;

      if (Object.keys(phaseDist).length > 0) {
        doc.setFontSize(12);
        doc.setFont(undefined, "bold");
        doc.text("Phase Distribution", 14, y);
        y += 6;
        doc.setFontSize(9);
        doc.setFont(undefined, "normal");
        Object.entries(phaseDist).forEach(([phase, count]) => { doc.text(`${phase}: ${count}`, 14, y); y += 5; });
        y += 4;
      }

      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text("Contact Details", 14, y);
      y += 6;

      L.forEach((c, i) => {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFontSize(10);
        doc.setFont(undefined, "bold");
        doc.text(`${i + 1}. ${c.contactName || "Unknown"}`, 14, y);
        y += 5;
        doc.setFontSize(8);
        doc.setFont(undefined, "normal");
        doc.text(`Time: ${fmt(c.timeOnPage || 0)} | Phase: ${c.phaseBefore || "—"} → ${c.phaseAfter || "—"}`, 14, y);
        y += 4;
        const actions = [];
        if (c.spokenTo) actions.push("Spoke To");
        if (c.leftVM) actions.push("Left VM");
        if (c.leftMessage) actions.push("Left Msg");
        if (c.sentText) actions.push("Sent Text");
        if (c.commError) actions.push("Comm Error");
        if (c.meetingBooked) actions.push("Meeting");
        if (c.todoAdded) actions.push("Task");
        if (c.callLater) actions.push("Call Later");
        if (c.templatesUsed?.length) actions.push(`Emails: ${c.templatesUsed.join(", ")}`);
        if (c.automations?.length) actions.push(`Sequences: ${c.automations.join(", ")}`);
        if (c.tagsAdded?.length) actions.push(`Tags: ${c.tagsAdded.join(", ")}`);
        if (actions.length > 0) {
          const actionsText = actions.join(" | ");
          const splitText = doc.splitTextToSize(actionsText, pageWidth - 28);
          doc.text(splitText, 14, y);
          y += splitText.length * 4 + 2;
        } else {
          doc.text("No changes made", 14, y);
          y += 4;
        }
        y += 3;
      });

      doc.save(`${listName.replace(/[^a-z0-9]/gi, "_")}_call_report.pdf`);
    } finally { setExporting(null); }
  };

  const shareViaLink = async () => {
    setExporting("link");
    try {
      const csv = buildCSV();
      const { file_url } = await base44.integrations.Core.UploadFile({ file: new Blob([csv], { type: "text/csv" }) });
      setShareLink(file_url);
    } catch (e) {
      alert("Failed to create share link: " + e.message);
    } finally { setExporting(null); }
  };

  const shareViaEmail = async () => {
    setExporting("email");
    try {
      const csv = buildCSV();
      const { file_url } = await base44.integrations.Core.UploadFile({ file: new Blob([csv], { type: "text/csv" }) });
      const subject = `Call List Report: ${listName}`;
      const body = `Call list report for "${listName}"\n\nTotal calls: ${totalCalls}\nTotal time: ${fmt(totalTime)}\nSpoken to: ${spokenTo}\nMeetings: ${meetings}\n\nFull report: ${file_url}`;
      window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    } finally { setExporting(null); }
  };

  const exportContactsExcel = () => {
    setExporting("contacts");
    try {
      const allContacts = contacts || [];
      if (allContacts.length === 0) return;
      const fieldSet = new Set();
      allContacts.forEach(c => Object.keys(c).forEach(k => fieldSet.add(k)));
      const headers = [...fieldSet];
      const rows = allContacts.map(c => headers.map(h => {
        const v = c[h];
        if (v === null || v === undefined) return "";
        if (Array.isArray(v)) return v.join("; ");
        if (typeof v === "object") return JSON.stringify(v);
        return String(v);
      }));
      const csv = [headers, ...rows].map(r => r.map(f => `"${String(f).replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${listName.replace(/[^a-z0-9]/gi, "_")}_contacts.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally { setExporting(null); }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-card rounded-2xl shadow-2xl max-w-3xl w-full border border-border my-8">
        <div className="flex items-center justify-between p-6 border-b border-border bg-gradient-to-r from-primary/10 to-transparent">
          <div>
            <h2 className="text-2xl font-syne font-bold flex items-center gap-2"><CheckCircle2 className="w-6 h-6 text-green-600" /> Call List Report</h2>
            <p className="text-sm text-muted-foreground">{listName} · {totalCalls} calls completed</p>
            {sessionInfo && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Run #{sessionInfo.runNumber || "—"} · {sessionInfo.startedAt ? new Date(sessionInfo.startedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : "—"}{sessionInfo.completedAt ? ` → ${new Date(sessionInfo.completedAt).toLocaleString('en-US', { hour: '2-digit', minute: '2-digit' })}` : ""} · {fmt(sessionInfo.totalTime || 0)}
              </p>
            )}
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto max-h-[60vh]">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat icon={Phone} label="Total Calls" value={totalCalls} color="text-primary" />
            <Stat icon={ListChecks} label="Total Activities" value={totalActivities} color="text-indigo-600" />
            <Stat icon={Clock} label="Total Session Time" value={fmt(totalTime)} color="text-blue-600" />
            <Stat icon={Clock} label="Avg / Call (called accts)" value={fmt(avgTime)} color="text-purple-600" />
            <Stat icon={PhoneCall} label="Time on Called Accts" value={fmt(calledTime)} color="text-emerald-600" />
            <Stat icon={Clock} label="Time on Skipped Accts" value={fmt(skippedTime)} color="text-muted-foreground" />
            <Stat icon={PhoneCall} label="Spoken To" value={spokenTo} color="text-emerald-600" />
            <Stat icon={Calendar} label="Meetings" value={meetings} color="text-green-600" />
            <Stat icon={Mail} label="Emails Sent" value={Object.values(templateCount).reduce((a, b) => a + b, 0)} color="text-indigo-600" />
            <Stat icon={Zap} label="Sequences" value={Object.values(automationCount).reduce((a, b) => a + b, 0)} color="text-pink-600" />
            <Stat icon={ListTodo} label="Tasks" value={todos} color="text-amber-600" />
            <Stat icon={Clock} label="Call Laters" value={callLaters} color="text-orange-600" />
            <Stat icon={Voicemail} label="Left VMs" value={leftVMs} color="text-slate-600" />
            <Stat icon={MessageSquare} label="Left Msgs" value={leftMessages} color="text-teal-600" />
            <Stat icon={MessageCircle} label="Sent Texts" value={sentTexts} color="text-cyan-600" />
            <Stat icon={AlertTriangle} label="Comm Errors" value={commErrors} color="text-red-500" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-muted/30 rounded-xl p-4 border border-border">
              <p className="text-xs text-muted-foreground uppercase">Session Total Time</p>
              <p className="text-xl font-syne font-bold text-primary">{fmt(totalTime)}</p>
              <p className="text-xs text-muted-foreground">{totalCalls} calls this session</p>
            </div>
            <div className="bg-muted/30 rounded-xl p-4 border border-border">
              <p className="text-xs text-muted-foreground uppercase">Time on Called Accts</p>
              <p className="text-xl font-syne font-bold text-emerald-600">{fmt(calledTime)}</p>
              <p className="text-xs text-muted-foreground">{totalCalls > 0 ? `${(calledTime / totalCalls).toFixed(0)}s avg` : "no calls yet"}</p>
            </div>
            <div className="bg-muted/30 rounded-xl p-4 border border-border">
              <p className="text-xs text-muted-foreground uppercase">Time on Skipped Accts</p>
              <p className="text-xl font-syne font-bold text-muted-foreground">{fmt(skippedTime)}</p>
              <p className="text-xs text-muted-foreground">{L.length - totalCalls} researched/skipped</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={exportGoogleSheets} disabled={exporting} className="flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700 disabled:opacity-50">
              {exporting === "sheets" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />} Call Report (CSV)
            </button>
            {contacts && contacts.length > 0 && (
              <button onClick={exportContactsExcel} disabled={exporting} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 disabled:opacity-50">
                {exporting === "contacts" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />} Export Contacts (Excel)
              </button>
            )}
            <button onClick={exportPDF} disabled={exporting} className="flex items-center gap-1.5 px-3 py-2 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 disabled:opacity-50">
              {exporting === "pdf" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />} Export PDF
            </button>
            <button onClick={shareViaLink} disabled={exporting} className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50">
              {exporting === "link" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />} Share Link
            </button>
            <button onClick={shareViaEmail} disabled={exporting} className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700 disabled:opacity-50">
              {exporting === "email" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />} Email
            </button>
            {shareLink && (
              <div className="w-full p-2 bg-muted/30 rounded-lg border border-border flex items-center gap-2">
                <input value={shareLink} readOnly className="flex-1 px-2 py-1 bg-background border border-border rounded text-xs" />
                <button onClick={() => { navigator.clipboard.writeText(shareLink); alert("Copied!"); }} className="px-2 py-1 bg-primary text-white rounded text-xs">Copy</button>
              </div>
            )}
          </div>

          {Object.keys(phaseDist).length > 0 && (
            <Section title="Phase Distribution">
              <div className="flex flex-wrap gap-2">
                {Object.entries(phaseDist).map(([phase, count]) => (
                  <span key={phase} className="px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-sm font-medium">{phase}: {count}</span>
                ))}
              </div>
            </Section>
          )}

          {Object.keys(automationCount).length > 0 && (
            <Section title="Sequences Enrolled">
              <div className="flex flex-wrap gap-2">
                {Object.entries(automationCount).map(([a, c]) => <span key={a} className="px-3 py-1.5 bg-pink-100 text-pink-700 rounded-lg text-sm">{a}: {c}</span>)}
              </div>
            </Section>
          )}

          {Object.keys(tagCount).length > 0 && (
            <Section title="Tags Added">
              <div className="flex flex-wrap gap-2">
                {Object.entries(tagCount).map(([t, c]) => <span key={t} className="px-3 py-1.5 bg-secondary text-secondary-foreground rounded-lg text-sm">#{t}: {c}</span>)}
              </div>
            </Section>
          )}

          <Section title={`Contact Breakdown — accounts with activity (${L.filter(c => c.callMade || c.spokenTo || c.leftVM || c.leftMessage || c.sentText || c.commError || c.meetingBooked || c.todoAdded || c.callLater || (c.templatesUsed?.length > 0) || (c.automations?.length > 0) || (c.tagsAdded?.length > 0) || (c.phaseAfter !== c.phaseBefore)).length})`}>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {L.filter(c => c.callMade || c.spokenTo || c.leftVM || c.leftMessage || c.sentText || c.commError || c.meetingBooked || c.todoAdded || c.callLater || (c.templatesUsed?.length > 0) || (c.automations?.length > 0) || (c.tagsAdded?.length > 0) || (c.phaseAfter !== c.phaseBefore)).map((c, i) => {
                const hasChanges = (c.phaseAfter !== c.phaseBefore) || c.meetingBooked || c.todoAdded || c.callLater || c.leftVM || c.leftMessage || c.spokenTo || c.sentText || c.commError || (c.templatesUsed?.length > 0) || (c.automations?.length > 0) || (c.tagsAdded?.length > 0);
                const contact = c.contactId ? contactById[c.contactId] : null;
                const notes = (contact?.activity_log || []).filter(e => !e.removed).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 4);
                return (
                  <div key={i} className="p-2.5 bg-muted/20 rounded-lg border border-border text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <button onClick={() => onContactClick?.(c.contactId)} disabled={!c.contactId} className="font-medium truncate text-left flex items-center gap-1 hover:text-primary disabled:cursor-default">
                        {c.contactName}
                        {c.contactId && <ExternalLink className="w-3 h-3 flex-shrink-0 opacity-50" />}
                      </button>
                      <span className="text-xs text-muted-foreground flex-shrink-0">{fmt(c.timeOnPage || 0)}</span>
                    </div>
                    {hasChanges ? (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {c.spokenTo && <span className="text-xs text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded">📞 Spoke</span>}
                        {c.phaseAfter !== c.phaseBefore && <span className="text-xs text-primary bg-primary/10 px-1.5 py-0.5 rounded">{c.phaseBefore} → {c.phaseAfter}</span>}
                        {c.meetingBooked && <span className="text-xs text-green-600 bg-green-50 dark:bg-green-950/30 px-1.5 py-0.5 rounded">📅 Meeting</span>}
                        {c.todoAdded && <span className="text-xs text-purple-600 bg-purple-50 dark:bg-purple-950/30 px-1.5 py-0.5 rounded">✓ Task</span>}
                        {c.callLater && <span className="text-xs text-orange-600 bg-orange-50 dark:bg-orange-950/30 px-1.5 py-0.5 rounded">⏰ Call Later</span>}
                        {c.leftVM && <span className="text-xs text-slate-600 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">📞 Left VM</span>}
                        {c.leftMessage && <span className="text-xs text-teal-600 bg-teal-50 dark:bg-teal-950/30 px-1.5 py-0.5 rounded">💬 Left Msg</span>}
                        {c.sentText && <span className="text-xs text-cyan-600 bg-cyan-50 dark:bg-cyan-950/30 px-1.5 py-0.5 rounded">📱 Sent Text</span>}
                        {c.commError && <span className="text-xs text-red-600 bg-red-50 dark:bg-red-950/30 px-1.5 py-0.5 rounded">⚠ Comm Error</span>}
                        {c.templatesUsed?.map(t => <span key={t} className="text-xs text-blue-600 bg-blue-50 dark:bg-blue-950/30 px-1.5 py-0.5 rounded">✉ {t}</span>)}
                        {c.automations?.map(a => <span key={a} className="text-xs text-pink-600 bg-pink-50 dark:bg-pink-950/30 px-1.5 py-0.5 rounded">⚡ {a}</span>)}
                        {c.tagsAdded?.map(t => <span key={t} className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">#{t}</span>)}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic mt-1">No changes made</p>
                    )}
                    {contact?.call_notes && (
                      <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded px-1.5 py-1 mt-1.5"><span className="font-semibold">Note: </span>{contact.call_notes}</p>
                    )}
                    {notes.length > 0 && (
                      <div className="mt-1.5 space-y-0.5">
                        {notes.map((n, ni) => (
                          <p key={ni} className="text-[11px] text-muted-foreground leading-snug"><span className="font-medium text-foreground">{(n.type || "note").replace(/_/g, " ")}</span> · {n.note || n.details || "—"} <span className="text-muted-foreground/70">— {new Date(n.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>
        </div>

        <div className="flex gap-3 p-6 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90">Done</button>
          {onRestart && <button onClick={onRestart} className="flex-1 px-4 py-2.5 border border-border rounded-xl font-medium hover:bg-muted">Restart List</button>}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-muted/20 rounded-xl p-3 border border-border">
      <Icon className={`w-4 h-4 ${color} mb-1`} />
      <p className="text-xl font-syne font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <h3 className="text-sm font-syne font-bold mb-2">{title}</h3>
      {children}
    </div>
  );
}