import { useState, useEffect, useMemo } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { useNavigate } from "react-router-dom";
import {
  Phone, PhoneCall, Calendar, Clock, TrendingUp, Target, BarChart3,
  Loader2, Building2, ExternalLink, ChevronDown, ChevronRight, Award, Zap, Mail, ListTodo
} from "lucide-react";

const fmt = (s) => {
  if (!s || s < 1) return "0s";
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
};
const fmtNum = (n, d = 1) => (n == null || !isFinite(n) ? "—" : Number(n).toFixed(d));
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");

export default function CallListReports() {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [lists, setLists] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedList, setExpandedList] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [l, s, c] = await Promise.all([
          ws.filter("CallListGroup", {}, "-updated_date", 200),
          ws.list("CallSession", "-completed_at", 500),
          ws.list("Contact", "-updated_date", 10000),
        ]);
        setLists(l || []);
        setSessions(s || []);
        setContacts(c || []);
      } catch (e) { console.error("Reports load error:", e); }
      finally { setLoading(false); }
    })();
  }, [ws.isTeamMode]);

  const contactMap = useMemo(() => new Map((contacts || []).map(c => [c.id, c])), [contacts]);
  const sessionsByList = useMemo(() => {
    const m = {};
    (sessions || []).forEach(s => { (m[s.list_id] = m[s.list_id] || []).push(s); });
    return m;
  }, [sessions]);

  // Aggregate per-list computed data
  const listRows = useMemo(() => {
    return (lists || []).map(list => {
      const ids = list.contact_ids || [];
      const listContacts = ids.map(id => contactMap.get(id)).filter(Boolean);
      const listSessions = sessionsByList[list.id] || [];

      // From session logs (button pushes + timing)
      let sessionCalls = 0, sessionSeconds = 0, spokenTo = 0, meetings = 0, leftVM = 0, leftMsg = 0, sentText = 0, commErrors = 0, todos = 0, emails = 0, sequences = 0;
      listSessions.forEach(s => {
        sessionCalls += s.contacts_called || 0;
        sessionSeconds += s.total_seconds || 0;
        (s.session_log || []).forEach(e => {
          if (e.spokenTo || e.spoken_to) spokenTo++;
          if (e.meetingBooked || e.meeting_booked) meetings++;
          if (e.leftVM || e.left_vm) leftVM++;
          if (e.leftMessage || e.left_message) leftMsg++;
          if (e.sentText || e.sent_text) sentText++;
          if (e.commError || e.comm_error) commErrors++;
          if (e.todoAdded || e.todo_added) todos++;
          if (e.templatesUsed?.length || e.templates_used?.length) emails += (e.templatesUsed || e.templates_used || []).length;
          if (e.automations?.length) sequences += e.automations.length;
        });
      });

      // From contact records (cumulative, authoritative)
      let cCalls = 0, cSpoken = 0, cMeetings = 0, cVM = 0, cMsg = 0, cText = 0, cErr = 0, cEmails = 0;
      const answeredContacts = [];
      const meetingContacts = [];
      listContacts.forEach(c => {
        cCalls += c.call_count || 0;
        cSpoken += c.spoken_to_count || 0;
        cMeetings += c.meetings_count || 0;
        cVM += c.left_vm_count || 0;
        cMsg += c.left_message_count || 0;
        cText += c.texts_sent_count || 0;
        cErr += c.comm_errors_count || 0;
        cEmails += c.emails_count || 0;
        if ((c.spoken_to_count || 0) > 0) answeredContacts.push(c);
        if ((c.meetings_count || 0) > 0) meetingContacts.push(c);
      });

      const totalCalls = Math.max(sessionCalls, cCalls);
      const totalSeconds = sessionSeconds;
      const avgCall = totalCalls ? totalSeconds / totalCalls : 0;
      const answerRate = totalCalls ? (cSpoken / totalCalls) : 0;
      const meetingRate = totalCalls ? (cMeetings / totalCalls) : 0;
      // Avg calls before somebody answers = total calls / contacts who answered
      const callsToAnswer = answeredContacts.length ? totalCalls / answeredContacts.length : 0;
      const callsToMeeting = meetingContacts.length ? totalCalls / meetingContacts.length : 0;

      return {
        list, listContacts, listSessions,
        totalCalls, totalSeconds, avgCall, answerRate, meetingRate,
        callsToAnswer, callsToMeeting,
        spokenTo: cSpoken, meetings: cMeetings, leftVM: cVM, leftMsg: cMsg, sentText: cText,
        commErrors: cErr, emails: cEmails, todos, sequences,
        contactsCount: listContacts.length,
      };
    });
  }, [lists, contactMap, sessionsByList]);

  // Cross-list totals
  const totals = useMemo(() => {
    const t = { totalCalls: 0, totalSeconds: 0, spokenTo: 0, meetings: 0, leftVM: 0, leftMsg: 0, sentText: 0, commErrors: 0, emails: 0, todos: 0, sequences: 0, contacts: 0, answeredContacts: 0, meetingContacts: 0 };
    listRows.forEach(r => {
      t.totalCalls += r.totalCalls; t.totalSeconds += r.totalSeconds; t.spokenTo += r.spokenTo; t.meetings += r.meetings;
      t.leftVM += r.leftVM; t.leftMsg += r.leftMsg; t.sentText += r.sentText; t.commErrors += r.commErrors;
      t.emails += r.emails; t.todos += r.todos; t.sequences += r.sequences; t.contacts += r.contactsCount;
      t.answeredContacts += r.listContacts.filter(c => (c.spoken_to_count || 0) > 0).length;
      t.meetingContacts += r.listContacts.filter(c => (c.meetings_count || 0) > 0).length;
    });
    t.avgCall = t.totalCalls ? t.totalSeconds / t.totalCalls : 0;
    t.callsToAnswer = t.answeredContacts ? t.totalCalls / t.answeredContacts : 0;
    t.callsToMeeting = t.meetingContacts ? t.totalCalls / t.meetingContacts : 0;
    t.answerRate = t.totalCalls ? t.spokenTo / t.totalCalls : 0;
    t.meetingRate = t.totalCalls ? t.meetings / t.totalCalls : 0;
    return t;
  }, [listRows]);

  // Success by industry
  const byIndustry = useMemo(() => {
    const m = {};
    (contacts || []).forEach(c => {
      const inds = (c.industries && c.industries.length ? c.industries : (c.category ? [c.category] : []));
      if (!inds.length) return;
      inds.forEach(ind => {
        const key = ind.trim();
        if (!key) return;
        if (!m[key]) m[key] = { industry: key, contacts: 0, calls: 0, spoken: 0, meetings: 0, vm: 0, msg: 0, text: 0, err: 0, emails: 0 };
        const r = m[key];
        r.contacts++;
        r.calls += c.call_count || 0;
        r.spoken += c.spoken_to_count || 0;
        r.meetings += c.meetings_count || 0;
        r.vm += c.left_vm_count || 0;
        r.msg += c.left_message_count || 0;
        r.text += c.texts_sent_count || 0;
        r.err += c.comm_errors_count || 0;
        r.emails += c.emails_count || 0;
      });
    });
    return Object.values(m).filter(r => r.calls > 0).sort((a, b) => b.meetings / Math.max(b.calls, 1) - a.meetings / Math.max(a.calls, 1) || b.calls - a.calls);
  }, [contacts]);

  if (loading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-7 h-7 animate-spin text-primary" /></div>;
  }

  if ((lists || []).length === 0) {
    return <div className="text-center py-16 text-muted-foreground border border-dashed border-border rounded-xl">No call lists yet. Create one to see reports.</div>;
  }

  return (
    <div className="space-y-6">
      {/* Headline averages */}
      <div>
        <h3 className="text-sm font-syne font-bold mb-3 flex items-center gap-1.5"><TrendingUp className="w-4 h-4 text-primary" /> Performance Averages (All Lists)</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <BigStat icon={PhoneCall} label="Calls to Answer" value={fmtNum(totals.callsToAnswer, 1)} sub={`${totals.answeredContacts} answered of ${totals.totalCalls} calls`} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/20" />
          <BigStat icon={Calendar} label="Calls to Meeting" value={fmtNum(totals.callsToMeeting, 1)} sub={`${totals.meetingContacts} booked a meeting`} color="text-green-600" bg="bg-green-50 dark:bg-green-950/20" />
          <BigStat icon={Clock} label="Avg Call Length" value={fmt(totals.avgCall)} sub={`${fmt(totals.totalSeconds)} total`} color="text-blue-600" bg="bg-blue-50 dark:bg-blue-950/20" />
          <BigStat icon={Target} label="Answer Rate" value={pct(totals.spokenTo, totals.totalCalls)} sub={`${totals.spokenTo} spoken to`} color="text-purple-600" bg="bg-purple-50 dark:bg-purple-950/20" />
          <BigStat icon={Phone} label="Total Calls" value={totals.totalCalls} sub={`${totals.contacts} contacts`} color="text-primary" bg="bg-primary/5" />
          <BigStat icon={Calendar} label="Meetings" value={totals.meetings} sub={`${pct(totals.meetings, totals.totalCalls)} of calls`} color="text-green-600" bg="bg-green-50 dark:bg-green-950/20" />
          <BigStat icon={Mail} label="Emails Sent" value={totals.emails} sub={`${totals.sequences} sequences`} color="text-indigo-600" bg="bg-indigo-50 dark:bg-indigo-950/20" />
          <BigStat icon={BarChart3} label="Meeting Rate" value={pct(totals.meetings, totals.totalCalls)} sub="calls → meeting" color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/20" />
        </div>
      </div>

      {/* Success by industry */}
      {byIndustry.length > 0 && (
        <div>
          <h3 className="text-sm font-syne font-bold mb-3 flex items-center gap-1.5"><Award className="w-4 h-4 text-primary" /> Success Rate by Industry</h3>
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-xs uppercase text-muted-foreground">
                    <th className="px-3 py-2.5 text-left font-semibold">Industry</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Contacts</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Calls</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Spoken To</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Meetings</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Answer Rate</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Meeting Rate</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Calls/Meeting</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Emails</th>
                  </tr>
                </thead>
                <tbody>
                  {byIndustry.map(r => (
                    <tr key={r.industry} className="border-b border-border hover:bg-muted/20">
                      <td className="px-3 py-2 font-medium flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5 text-muted-foreground" />{r.industry}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{r.contacts}</td>
                      <td className="px-3 py-2 text-right">{r.calls}</td>
                      <td className="px-3 py-2 text-right text-emerald-600">{r.spoken}</td>
                      <td className="px-3 py-2 text-right text-green-600">{r.meetings}</td>
                      <td className="px-3 py-2 text-right">{pct(r.spoken, r.calls)}</td>
                      <td className="px-3 py-2 text-right font-medium">{pct(r.meetings, r.calls)}</td>
                      <td className="px-3 py-2 text-right text-amber-600 font-medium">{r.meetings ? fmtNum(r.calls / r.meetings, 1) : "—"}</td>
                      <td className="px-3 py-2 text-right text-indigo-600">{r.emails}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Per-list breakdown */}
      <div>
        <h3 className="text-sm font-syne font-bold mb-3 flex items-center gap-1.5"><BarChart3 className="w-4 h-4 text-primary" /> Per-List Breakdown</h3>
        <div className="space-y-2">
          {listRows.map(row => (
            <div key={row.list.id} className="bg-card rounded-xl border border-border overflow-hidden">
              <button onClick={() => setExpandedList(expandedList === row.list.id ? null : row.list.id)} className="w-full flex items-center justify-between p-3 hover:bg-muted/30">
                <div className="flex items-center gap-2 min-w-0">
                  {expandedList === row.list.id ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  <span className="text-sm font-medium truncate">{row.list.name}</span>
                  {row.list.is_trashed && <span className="text-[10px] px-1.5 py-0.5 bg-red-100 text-red-700 rounded">Trashed</span>}
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-shrink-0">
                  <span>{row.contactsCount} contacts</span>
                  <span className="text-primary">{row.totalCalls} calls</span>
                  <span className="text-emerald-600">{row.spokenTo} spoken</span>
                  <span className="text-green-600">{row.meetings} meetings</span>
                  <span>{fmt(row.avgCall)} avg</span>
                </div>
              </button>
              {expandedList === row.list.id && (
                <div className="p-3 bg-muted/20 border-t border-border space-y-3">
                  <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                    <MiniStat label="Calls to Answer" value={fmtNum(row.callsToAnswer, 1)} color="text-emerald-600" />
                    <MiniStat label="Calls to Meeting" value={fmtNum(row.callsToMeeting, 1)} color="text-green-600" />
                    <MiniStat label="Avg Call" value={fmt(row.avgCall)} color="text-blue-600" />
                    <MiniStat label="Answer Rate" value={pct(row.spokenTo, row.totalCalls)} color="text-purple-600" />
                    <MiniStat label="Meeting Rate" value={pct(row.meetings, row.totalCalls)} color="text-amber-600" />
                    <MiniStat label="Run-Throughs" value={row.list.completion_count || 0} color="text-indigo-600" />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                    <MiniStat label="Left VMs" value={row.leftVM} />
                    <MiniStat label="Left Msgs" value={row.leftMsg} />
                    <MiniStat label="Sent Texts" value={row.sentText} />
                    <MiniStat label="Comm Errors" value={row.commErrors} color="text-red-500" />
                    <MiniStat label="Emails" value={row.emails} />
                  </div>
                  {/* Contacts in this list with quick stats */}
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {row.listContacts.length === 0 ? <p className="text-xs text-muted-foreground italic">No contacts found.</p> : row.listContacts.map(c => {
                      const inds = (c.industries && c.industries.length ? c.industries : (c.category ? [c.category] : [])).join(", ");
                      return (
                        <button key={c.id} onClick={() => navigate(`/add-lead?id=${c.id}`)} className="w-full flex items-center justify-between p-2 bg-card rounded-lg border border-border hover:border-primary/40 text-left">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate flex items-center gap-1">{c.name}<ExternalLink className="w-2.5 h-2.5 opacity-40" /></p>
                            <p className="text-[10px] text-muted-foreground truncate">{inds || c.company || c.phone || "—"}</p>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] flex-shrink-0">
                            <span className="text-primary">{c.call_count || 0}c</span>
                            {(c.spoken_to_count || 0) > 0 && <span className="text-emerald-600">{c.spoken_to_count}🗣</span>}
                            {(c.meetings_count || 0) > 0 && <span className="text-green-600">{c.meetings_count}📅</span>}
                            {(c.comm_errors_count || 0) > 0 && <span className="text-red-500">{c.comm_errors_count}⚠</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BigStat({ icon: Icon, label, value, sub, color, bg }) {
  return (
    <div className={`rounded-xl p-3 border border-border ${bg}`}>
      <div className="flex items-center justify-between">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-[10px] uppercase text-muted-foreground">{label}</span>
      </div>
      <p className="text-xl font-syne font-bold mt-1">{value}</p>
      <p className="text-[10px] text-muted-foreground">{sub}</p>
    </div>
  );
}

function MiniStat({ label, value, color = "text-foreground" }) {
  return (
    <div className="bg-card rounded-lg p-2 border border-border text-center">
      <p className={`text-sm font-bold ${color}`}>{value}</p>
      <p className="text-[9px] text-muted-foreground uppercase">{label}</p>
    </div>
  );
}