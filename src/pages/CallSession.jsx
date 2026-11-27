import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { fetchContactsByIds } from "@/lib/fetchContactsByIds";
import { CheckCircle2, Loader2, X, Pause, Play, Mic, ArrowRight, ArrowLeft, ListChecks, Monitor, Tablet, Smartphone } from "lucide-react";
import AddLead from "../pages/AddLead";
import MeetingBookingModal from "../components/CallList/MeetingBookingModal";
import CallSessionBar from "../components/CallList/CallSessionBar";
// NotesPanel removed — AddLead embedded has its own ActivitySidebar
import StartSessionModal from "../components/CallList/StartSessionModal";
import NextCallOutcomeModal from "../components/CallList/NextCallOutcomeModal";
import { openGoogleSearch } from "@/lib/businessSettings";
import CallRecordingModal from "../components/CallList/CallRecordingModal";
import CallBackModal from "../components/CallList/CallBackModal";
import WorkflowEnrollModal from "../components/AddLead/WorkflowEnrollModal";
import SendEmailModal from "../components/CallList/SendEmailModal";
import SkippedReviewModal from "../components/CallList/SkippedReviewModal";
import { buildCallMetadata, buildCallRecordUpdates } from "@/lib/callMetrics";
import { base44 } from "@/api/base44Client";
import { runCallNoAnswerAutomations, runCallVoicemailAutomations, runCallSpokeToAutomations, runCallMadeAutomations } from "@/lib/triggerAutomations";
import { scheduleNextRound } from "@/lib/callListRounds";
import { explainAction } from "@/lib/tutorialMode";
import { handleVoicemailFollowUp } from "@/lib/callListVmEmail";
import { shouldAutoSync, autoSyncContact } from "@/lib/autoGoogleSync";
import { isDoNotContact, isBlockedByCompany } from "@/lib/doNotContact";
import { pruneCallList, removeContactFromCallLists } from "@/lib/callListExclusions";
import { resolveCallListPosition, nextVisibleIndex } from "@/lib/callListPosition";
import { retryOn429 } from "@/lib/entityRetry";
import { completeScheduledCalls, pushScheduledCalls, businessDaysFromNow } from "@/lib/scheduledCalls";
import { useToast } from "@/components/ui/use-toast";

const loadStats = (key) => { try { return JSON.parse(localStorage.getItem(key)) || { calls: 0, totalSeconds: 0 }; } catch { return { calls: 0, totalSeconds: 0 }; } };
const saveStats = (key, stats) => localStorage.setItem(key, JSON.stringify(stats));
const fmt = (s) => `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;

const OUTCOME_NOTES = {
  spoken_to: "Spoke to contact",
  left_vm: "Left voicemail",
  left_message: "Left message with person",
  sent_text: "Sent text message",
  comm_error: "Communication error",
  not_interested: "Tagged: Not Interested",
  not_good_fit: "Tagged: Not a Good Fit",
  workflow: "Manual workflow triggered",
  meeting: "Meeting booked",
  callback: "Call back scheduled",
  template: "Email template sent",
};

// Position anchor: resolve where the user is on the list by PERSON, never by
// number. Indexes shift the moment the list is filtered or a member goes
// missing — the saved contact id always points at the exact same person.
const resolveIndex = (list, wantedId, log, fallbackIndex) => {
  if (wantedId) {
    const i = (list || []).findIndex(c => c.id === wantedId);
    if (i >= 0) return i;
  }
  const lastDone = [...(log || [])].reverse().find(e => e.contactId);
  if (lastDone) {
    const i = (list || []).findIndex(c => c.id === lastDone.contactId);
    if (i >= 0) return Math.min(i + 1, Math.max(0, (list || []).length - 1));
  }
  if (typeof fallbackIndex === "number" && fallbackIndex > 0)
    return Math.min(fallbackIndex, Math.max(0, (list || []).length - 1));
  return 0;
};

export default function CallSession() {
  const { listId } = useParams();
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const { toast } = useToast();
  const [list, setList] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [liveContact, setLiveContact] = useState(null);
  const [todoCountMap, setTodoCountMap] = useState({});
  const [sessionLog, setSessionLog] = useState([]);
  const [currentCallLog, setCurrentCallLog] = useState(null);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [createActivityTrigger, setCreateActivityTrigger] = useState(0);
  const [contactOpps, setContactOpps] = useState([]);
  const [activeOppId, setActiveOppId] = useState(null);
  const [listStats, setListStats] = useState({ calls: 0, totalSeconds: 0 });
  const [overallStats, setOverallStats] = useState({ calls: 0, totalSeconds: 0 });
  const [todayCalls, setTodayCalls] = useState(0);

  const [paused, setPaused] = useState(false);
  const [pauseReason, setPauseReason] = useState("");
  const [pauseStart, setPauseStart] = useState(null);
  const [pauses, setPauses] = useState([]);

  const [sessionId, setSessionId] = useState(null);
  const [startedAt, setStartedAt] = useState(new Date().toISOString());
  const restoredRef = useRef(false);
  const dbPersistRef = useRef(null);
  // Guard: once the list run is completed, block any further session writes —
  // the debounced autosave used to fire AFTER completion and resurrect the
  // session as "active", leaving the list forever unfinished.
  const finishedRef = useRef(false);

  const [speedRun, setSpeedRun] = useState(null);
  const [autoGoogleSync, setAutoGoogleSync] = useState(true);
  const [showStartModal, setShowStartModal] = useState(false);
  const [showRecording, setShowRecording] = useState(false);
  const [showCallBack, setShowCallBack] = useState(false);
  // Outcome popup: toggles survive opening an action (meeting, call back,
  // workflow, template) from its ▼ button; the popup reopens afterwards.
  const [outcomeSel, setOutcomeSel] = useState([]);
  const [showWorkflowEnroll, setShowWorkflowEnroll] = useState(false);
  const [showTemplateSend, setShowTemplateSend] = useState(false);
  const [emailTemplates, setEmailTemplates] = useState(null);
  const returnToOutcomeRef = useRef(false);
  // Fields found by the background Google auto-sync, pushed into the embedded
  // contact card so the user sees the update without leaving the session.
  const [syncPatch, setSyncPatch] = useState(null);
  const [startRunCount, setStartRunCount] = useState(0);
  const [startContactCount, setStartContactCount] = useState(0);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [device, setDevice] = useState("computer");
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  // Skipped contacts shown for review once the list run finishes.
  const [skippedReview, setSkippedReview] = useState(null);
  const isCompact = device === "tablet" || device === "phone";
  // Tesla mode was identical to Tablet — anyone resuming an old session that
  // stored it lands on the tablet layout instead.
  useEffect(() => { if (device === "tesla") setDevice("tablet"); }, [device]);

  // Ref mirror of currentCallLog for synchronous reads in advanceToNext
  const currentCallLogRef = useRef(null);
  // Track whether the current device is the one driving the session (made the
  // last advance). Used by multi-device sync so the follower device doesn't
  // fight the leader when both are open on the same session.
  const isLeaderRef = useRef(true);
  // The PERSON the user is currently on (position anchor). Resume lands on
  // this exact contact even if the list order or membership changed since.
  const resumeContactIdRef = useRef(null);
  // Fresh mirror of the list for the multi-device subscription callback.
  const contactsRef = useRef([]);
  // Excluded BUSINESSES (DNC companies) — their associated people are kept
  // off the session too, unless the user deliberately turns the filter off.
  const blockedCompanyIdsRef = useRef(new Set());
  useEffect(() => { contactsRef.current = contacts; }, [contacts]);

  const progressKey = `callSessionProgress_${listId}`;
  const currentContact = contacts[currentIndex];
  const pausedSeconds = pauses.reduce((a, p) => a + (p.seconds || 0), 0);

  // Load opportunities for current contact to check pipeline status
  useEffect(() => {
    if (!currentContact?.id) { setContactOpps([]); return; }
    let active = true;
    ws.filter("Opportunity", { contact_id: currentContact.id }).then(opps => { if (active) { setContactOpps(opps || []); setActiveOppId((opps || [])[0]?.id || null); } }).catch(() => { setContactOpps([]); setActiveOppId(null); });
    return () => { active = false; };
  }, [currentContact?.id]);

  // Auto-sync Google data for contacts not synced in 6 months — starts as soon
  // as each contact loads (no need to wait for the session to formally start)
  // so the data (especially the email) is ready before you dial.
  useEffect(() => {
    if (!autoGoogleSync || !currentContact?.id) return;
    if (!shouldAutoSync(currentContact)) return;
    let active = true;
    autoSyncContact(currentContact.id, currentContact).then(updates => {
      if (!active) return;
      if (!updates) {
        toast({ title: "Google auto-sync failed", description: `Couldn't sync ${currentContact.name} — it will retry next session.`, variant: "destructive" });
        return;
      }
      setContacts(prev => prev.map((c, i) => i === currentIndex ? { ...c, ...updates } : c));
      setLiveContact(prev => prev ? { ...prev, ...updates } : prev);
      setSyncPatch({ key: Date.now(), updates });
      const found = Object.keys(updates).filter(k => k !== "last_google_sync");
      toast({
        title: found.length > 0 ? `Google sync — ${found.length} new field${found.length > 1 ? "s" : ""} filled` : "Google sync complete",
        description: `${currentContact.name}${found.includes("email") ? " · email found" : found.length === 0 ? " · no new data found" : ""}`,
      });
    });
    return () => { active = false; };
  }, [currentContact?.id, autoGoogleSync, sessionStarted]);

  useEffect(() => {
    let active = true;
    (async () => {
      // 1. Load list + contacts from DB
      try {
        const lists = await retryOn429(() => ws.filter("CallListGroup", {}, "-updated_date", 200));
        const l = (lists || []).find(x => x.id === listId);
        if (!active) return;
        setList(l);
        if (l) {
          const all = await fetchContactsByIds(ws, l.contact_ids || []);
          if (!active) return;
          const contactMap = new Map((all || []).map(c => [c.id, c]));
          let listContacts = (l.contact_ids || []).map(id => contactMap.get(id)).filter(Boolean);

          // Prune excluded members (Not Interested / Not a Good Fit / Do Not
          // Call / Lost) from the list itself — not just this view — so they
          // can never reappear in this or a future run. Their records stay on
          // the master contact list with status and history intact.
          const pruned = await pruneCallList(ws, l, listContacts);
          if (!active) return;
          listContacts = pruned.contacts;
          blockedCompanyIdsRef.current = pruned.blockedCompanyIds;

          // 2. Find active DB session — this is the authoritative source for
          //    cross-device resume. localStorage is device-local and can be
          //    stale (e.g. from a previous device or session).
          const sessions = await ws.filter("CallSession", { list_id: l.id }, "-updated_date", 200);
          if (!active) return;
          // Resume from the NEWEST in-progress session. Sorting by completed_at
          // put every in-progress session (null completed_at) at the bottom with
          // NO order among them, so the old .find() could grab a weeks-old run
          // and throw the user back dozens of calls. updated_date = whoever
          // touched the session last.
          const activeSess = [...(sessions || [])].filter(s => s.is_active !== false && !s.completed_at)
            .sort((a, b) => new Date(b.updated_date || b.started_at || b.created_date || 0) - new Date(a.updated_date || a.started_at || a.created_date || 0));
          const activeDbSession = activeSess[0] || null;
          const completedCount = (sessions || []).filter(s => s.completed_at).length;

          // 3. Take the FRESHEST saved position — the list's own record, the
          //    newest live session, or this device's local progress, whichever
          //    was written last. A stale session (it stops being written when a
          //    run saves only to the list) used to win and drop the user back
          //    to the top of a list they'd half worked. The person is always
          //    resolved by ID, never by raw number.
          let lsData = null;
          try { lsData = JSON.parse(localStorage.getItem(progressKey)); } catch (e) {}
          const where = resolveCallListPosition({ list: l, contacts: listContacts, sessions, progress: lsData });

          resumeContactIdRef.current = where.contactId || null;
          setCurrentIndex(where.index);
          // Keep the run's full log and live session — the position above is
          // already the furthest point reached, never an earlier one.
          setSessionLog(where.log || []);
          setCallSeconds(0);
          setSessionId(where.sessionId || activeDbSession?.id || null);
          if (where.startedAt) setStartedAt(where.startedAt);
          if (lsData?.speedRun) setSpeedRun(lsData.speedRun);

          setStartContactCount(listContacts.length);
          setStartRunCount(completedCount);
          // ALWAYS show the device selection modal — never assume the device
          setShowStartModal(true);

          setContacts(listContacts);
          setListStats(loadStats("callListStats_" + l.id));
          const todos = await ws.list("TodoItem", "-updated_date", 500);
          if (!active) return;
          const map = {};
          (todos || []).forEach(t => { if (t.contact_id) map[t.contact_id] = (map[t.contact_id] || 0) + 1; });
          setTodoCountMap(map);
        }
        let tpls = await ws.list("EmailTemplate", "-updated_date", 100);
        if (!active) return;
        if (!tpls.find(t => t.name === "Send Info")) {
          const created = await ws.create("EmailTemplate", { name: "Send Info", subject: "Information you requested", body: "Hi {{name}},\n\nAs discussed, here's the information you requested.\n\nBest,\n{{sender}}", category: "follow-up" });
          tpls = [created, ...(tpls || [])];
        }
        setTemplates(tpls || []);
        setOverallStats(loadStats("callListStats_overall"));
      } finally { if (active) setLoading(false); }
    })();
    restoredRef.current = true;
    return () => { active = false; };
  }, [listId]);

  // Timer
  useEffect(() => {
    if (!currentContact || paused || !sessionStarted) return;
    const interval = setInterval(() => setCallSeconds(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, [currentContact, paused, sessionStarted]);

  // Multi-device sync: subscribe to CallSession entity updates so that when
  // another device (phone, Tesla) advances the session, this device follows.
  // Both devices open the same /call-session/:listId URL; whichever advances
  // first becomes the leader and writes current_index to the DB. The other
  // device's subscription fires and syncs its position.
  useEffect(() => {
    if (!sessionId) return;
    const unsubscribe = base44.entities.CallSession.subscribe((event) => {
      if (event.type !== "update") return;
      const updated = event.data;
      if (!updated || updated.id !== sessionId) return;
      // Follow the leader's PERSON first (saved id), index as fallback — an
      // id never shifts, so a stale index from another device can't drag the
      // session back to someone already called.
      const arr = contactsRef.current || [];
      let newIndex = updated.current_index;
      if (updated.current_contact_id) {
        const i = arr.findIndex(c => c.id === updated.current_contact_id);
        if (i >= 0) newIndex = i;
      }
      if (newIndex == null) return;
      // Follow another device FORWARD only — a stale tab or device can never
      // drag this run back to people already called.
      if (newIndex > currentIndex && !isLeaderRef.current) {
        setCurrentIndex(newIndex);
        setCallSeconds(updated.call_seconds || 0);
        if (updated.session_log) setSessionLog(updated.session_log);
        resumeContactIdRef.current = arr[newIndex]?.id || null;
      }
      // Release leadership after a short delay so the other device can take over
      isLeaderRef.current = false;
      setTimeout(() => { isLeaderRef.current = true; }, 2000);
    });
    return unsubscribe;
  }, [sessionId, currentIndex]);

  useEffect(() => {
    if (currentContact) {
      setLiveContact(currentContact);
      const newLog = { contactId: currentContact.id, contactName: currentContact.name, phaseBefore: currentContact.pipeline_phase, phaseAfter: currentContact.pipeline_phase, tagsAdded: [], templatesUsed: [], automations: [], meetingBooked: false, todoAdded: false, callLater: null };
      currentCallLogRef.current = newLog;
      setCurrentCallLog(newLog);
      setOutcomeSel([]);
    }
  }, [currentContact?.id]);

  // Autosave to localStorage + debounced DB persist
  useEffect(() => {
    if (!list || !restoredRef.current || !sessionStarted || finishedRef.current) return;
    const progress = { sessionLog, currentIndex, currentContactId: contacts[currentIndex]?.id || null, callSeconds, pauses, sessionId, startedAt, speedRun, sessionStarted, device, round: (list?.completion_count || 0) + 1, savedAt: new Date().toISOString() };
    localStorage.setItem(progressKey, JSON.stringify(progress));

    // Debounced DB persist
    if (dbPersistRef.current) clearTimeout(dbPersistRef.current);
    dbPersistRef.current = setTimeout(() => { persistSessionToDB(); }, 3000);
  }, [sessionLog, currentIndex, callSeconds, pauses, sessionId, startedAt, speedRun, list, progressKey, sessionStarted]);

  // Save on tab/window close
  useEffect(() => {
    const h = () => {
      // A finished round must not leave its last person behind as "progress".
      if (finishedRef.current) return;
      try {
        const progress = { sessionLog, currentIndex, currentContactId: contacts[currentIndex]?.id || null, callSeconds, pauses, sessionId, startedAt, speedRun, sessionStarted, device, round: (list?.completion_count || 0) + 1, savedAt: new Date().toISOString() };
        localStorage.setItem(progressKey, JSON.stringify(progress));
      } catch (e) {}
      // Synchronous-ish DB save via sendBeacon won't work for SDK calls, but the debounced persist should have already saved
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sessionLog, currentIndex, callSeconds, pauses, sessionId, startedAt, speedRun, progressKey]);

  const updateContact = async (updates) => {
    if (!currentContact) return;
    setLiveContact(prev => prev ? { ...prev, ...updates } : prev);
    setContacts(prev => prev.map((c, i) => i === currentIndex ? { ...c, ...updates } : c));
    await ws.update("Contact", currentContact.id, updates);
    if (list) {
      const now = new Date().toISOString();
      ws.update("CallListGroup", list.id, { last_active_date: now }).catch(() => {});
    }
  };

  const updateAverages = (seconds) => {
    if (!list) return;
    const listKey = `callListStats_${list.id}`;
    const ls = loadStats(listKey);
    const nls = { calls: ls.calls + 1, totalSeconds: ls.totalSeconds + seconds };
    saveStats(listKey, nls); setListStats(nls);
    const os = loadStats("callListStats_overall");
    const no = { calls: os.calls + 1, totalSeconds: os.totalSeconds + seconds };
    saveStats("callListStats_overall", no); setOverallStats(no);
  };

  const handleLogAction = (action) => {
    // Update the ref SYNCHRONOUSLY so advanceToNext (called in the same tick as
    // the action button, e.g. handleSpokeTo) sees the boolean. The old version
    // set the ref inside a deferred setState updater, so quick action+advance
    // dropped the flag and the session log recorded no activity.
    const prev = currentCallLogRef.current;
    if (!prev) return;
    const u = { ...prev };
    switch (action.type) {
      case "phase": u.phaseAfter = action.to; break;
      case "tag": u.tagsAdded = [...new Set([...(prev.tagsAdded || []), action.tag])]; break;
      case "tag_removed": u.tagsRemoved = [...new Set([...(prev.tagsRemoved || []), action.tag])]; break;
      case "template": u.templatesUsed = [...new Set([...(prev.templatesUsed || []), action.name])]; break;
      case "sequence": u.automations = [...new Set([...(prev.automations || []), action.name])]; break;
      case "meeting": u.meetingBooked = true; break;
      case "todo": u.todoAdded = true; break;
      case "call_later": u.callLater = action.datetime; u.callMade = true; break;
      case "left_vm": u.leftVM = true; u.callMade = true; break;
      case "left_message": u.leftMessage = true; u.callMade = true; break;
      case "spoken_to": u.spokenTo = true; u.callMade = true; break;
      case "sent_text": u.sentText = true; u.callMade = true; break;
      case "comm_error": u.commError = true; u.callMade = true; break;
      case "call_initiated": u.callMade = true; break;
      default: break;
    }
    currentCallLogRef.current = u;
    setCurrentCallLog(u);
  };

  const handleEmbeddedOppCreated = (oppId) => {
    if (!oppId) return;
    ws.filter("Opportunity", { id: oppId }).then(r => { if (r?.[0]) setContactOpps(prev => [...prev.filter(o => o.id !== oppId), r[0]]); }).catch(() => {});
    setActiveOppId(oppId);
  };

  const persistSessionToDB = async () => {
    if (!list || !sessionStarted || finishedRef.current) return;
    try {
      const totalSeconds = sessionLog.reduce((a, c) => a + (c.timeOnPage || 0), 0) + callSeconds;
      const callsMade = sessionLog.filter(e => e.callMade).length;
      const record = {
        list_id: list.id, list_name: list.name,
        contacts_total: contacts.length, contacts_called: callsMade,
        total_seconds: totalSeconds, session_log: sessionLog,
        current_index: currentIndex, current_contact_id: contacts[currentIndex]?.id || null, call_seconds: callSeconds,
        is_active: true, completed_at: null,
        started_at: startedAt,
        completion_number: (list.completion_count || 0) + 1
      };
      if (sessionId) {
        await ws.update("CallSession", sessionId, record);
      } else {
        const s = await ws.create("CallSession", record);
        if (s?.id) setSessionId(s.id);
      }
      const now = new Date().toISOString();
      await ws.update("CallListGroup", list.id, { contacts_called: sessionLog.length, current_index: currentIndex, last_active_date: now }).catch(() => {});
    } catch (e) { console.error("Error persisting session:", e); }
  };

  // Save the position on EVERY advance — to the list itself as well as the
  // session. Sessions get closed out (a re-open, a cleanup pass, a crash), and
  // when they do the run used to fall back to contact #1. The list record is
  // permanent, so whoever opens the list next lands on the last person dialed.
  const persistPosition = async (newIndex, log = sessionLog) => {
    if (!list?.id || finishedRef.current) return;
    const contactId = contacts[newIndex]?.id || null;
    const now = new Date().toISOString();
    ws.update("CallListGroup", list.id, {
      last_contact_id: contactId,
      current_index: newIndex,
      contacts_called: log.length,
      last_active_date: now,
    }).catch(() => {});
    const record = {
      current_index: newIndex,
      current_contact_id: contactId,
      session_log: log,
      contacts_called: log.filter(e => e.callMade).length,
      total_seconds: log.reduce((a, c) => a + (c.timeOnPage || 0), 0),
      call_seconds: 0,
      is_active: true,
      completed_at: null,
    };
    try {
      if (sessionId) {
        // A session id left in local storage can point at a record that no
        // longer exists — that update fails and the run silently stops being
        // recorded in the DB. Fall back to creating a live session so the
        // session record can never rot.
        try {
          await ws.update("CallSession", sessionId, record);
        } catch (updateErr) {
          const s = await ws.create("CallSession", {
            ...record,
            list_id: list.id,
            list_name: list.name,
            contacts_total: contacts.length,
            started_at: startedAt,
            completion_number: (list.completion_count || 0) + 1,
          });
          if (s?.id) setSessionId(s.id);
        }
      } else {
        const s = await ws.create("CallSession", {
          ...record,
          list_id: list.id,
          list_name: list.name,
          contacts_total: contacts.length,
          started_at: startedAt,
          completion_number: (list.completion_count || 0) + 1,
        });
        if (s?.id) setSessionId(s.id);
      }
    } catch (e) { console.error("Position save error:", e); }
  };

  const handlePause = () => { setPaused(true); setPauseStart(Date.now()); };
  const handleResume = () => {
    if (pauseStart) {
      const secs = Math.round((Date.now() - pauseStart) / 1000);
      setPauses(p => [...p, { start: new Date(pauseStart).toISOString(), end: new Date().toISOString(), reason: pauseReason || "No reason", seconds: secs }]);
    }
    setPaused(false); setPauseReason(""); setPauseStart(null);
  };

  const triggerCall = (phone) => {
    // On Tesla/tablet browsers, a tel: link click navigates AWAY from the
    // current page, kicking the user out of the call list entirely.
    // window.open with _blank launches the dialer in a separate browsing
    // context so the call session page stays alive. If the popup is blocked,
    // we copy the number to clipboard as a fallback so the user can paste
    // it into their dialer manually without losing the page.
    const cleaned = (phone || "").replace(/[^\d+]/g, "");
    const w = window.open("tel:" + cleaned, "_blank");
    if (!w) {
      // Popup blocked — copy to clipboard so user can paste into dialer
      try { navigator.clipboard?.writeText(cleaned); } catch (e) {}
    }
  };

  const handleStartFromModal = (options) => {
    setShowStartModal(false);
    if (options.device) setDevice(options.device);
    setSpeedRun(options.speedRun ? { autoCall: options.autoCall, autoGoogleSearch: options.autoGoogleSearch } : null);
    setAutoGoogleSync(options.autoGoogleSync !== false);
    setSessionStarted(true);
    // Exclude filters change WHO is on the list — re-anchor the position on
    // the PERSON the session is on (saved id), never on the raw number.
    // Defaults (all ON): people you added yourself, Lost / Not Interested /
    // Not a Good Fit, contacts with comm errors, and (3rd+ run) excessive VMs.
    let activeList = contacts;
    if (options.excludePeople || options.excludeDNC || options.excludeCommErrors || options.excludeExcessiveVM) {
      activeList = contacts.filter(c => {
        if (options.excludePeople && c.is_company === false) return false;
        if (options.excludeDNC && (isDoNotContact(c) || isBlockedByCompany(c, blockedCompanyIdsRef.current))) return false;
        if (options.excludeCommErrors && (c.comm_errors_count || 0) > 0) return false;
        if (options.excludeExcessiveVM && ((c.left_vm_count || 0) > 3 || (c.left_message_count || 0) > 3)) return false;
        return true;
      });
      setContacts(activeList);
    }
    // Filters can hide the person the run was on — move to the next visible
    // person AFTER them in list order, never back to the top.
    const resumeId = resumeContactIdRef.current || contacts[currentIndex]?.id;
    const activeIdx = activeList === contacts ? Math.max(0, contacts.findIndex(c => c.id === resumeId)) : nextVisibleIndex(contacts, activeList, resumeId);
    setCurrentIndex(activeIdx);
    resumeContactIdRef.current = activeList[activeIdx]?.id || resumeContactIdRef.current;
    const startContact = activeList[activeIdx];
    // Speed Run dials the contact the session is ON — on a resume that's the
    // user's saved position, not the first name on the list (which re-dialed
    // people already called).
    if (options.speedRun && options.autoCall && startContact?.phone) {
      setTimeout(() => triggerCall(startContact.phone), 500);
    }
    if (options.speedRun && options.autoGoogleSearch && startContact) {
      setTimeout(() => openGoogleSearch(startContact), 500);
    }
    // Immediate DB persist so the session exists right away (not debounced)
    persistSessionToDB();
  };

  const completeListRun = async (log) => {
    if (!list) return;
    finishedRef.current = true;
    if (dbPersistRef.current) clearTimeout(dbPersistRef.current);
    try {
      const totalSeconds = log.reduce((a, c) => a + (c.timeOnPage || 0), 0);
      const callsMade = log.filter(e => e.callMade).length;
      if (sessionId) {
        await ws.update("CallSession", sessionId, {
          is_active: false, completed_at: new Date().toISOString(),
          contacts_called: callsMade, total_seconds: totalSeconds, session_log: log,
          current_index: 0, call_seconds: 0
        });
      } else {
        const s = await ws.create("CallSession", {
          list_id: list.id, list_name: list.name,
          contacts_total: contacts.length, contacts_called: callsMade,
          total_seconds: totalSeconds, session_log: log,
          started_at: startedAt, completed_at: new Date().toISOString(),
          is_active: false, completion_number: (list.completion_count || 0) + 1,
          current_index: 0, call_seconds: 0
        });
        if (s?.id) setSessionId(s.id);
      }

      // Close any other active sessions for this list (abandoned runs)
      try {
        const allSess = await ws.filter("CallSession", { list_id: list.id }, "-completed_at", 50);
        await Promise.all((allSess || []).filter(s => s.is_active !== false && !s.completed_at && s.id !== sessionId).map(s => ws.update("CallSession", s.id, { is_active: false, completed_at: new Date().toISOString() }).catch(() => {})));
      } catch (e) {}

      // Increment completion count
      const newCount = (list.completion_count || 0) + 1;
      const now = new Date().toISOString();
      const rounds = await scheduleNextRound(list, newCount);
      // Clear the position anchor so the NEXT round starts at the top instead
      // of reopening on the last person of the finished round.
      const listUpdates = { completion_count: newCount, last_active_date: now, contacts_called: log.length, last_contact_id: null, current_index: 0, ...rounds };
      if (newCount >= 3) {
        listUpdates.status = "completed";
        listUpdates.completed_at = now;
      }
      await ws.update("CallListGroup", list.id, listUpdates);
      localStorage.removeItem(progressKey);
      // Stop the timer + autosave so nothing re-marks the session active
      setSessionStarted(false);
    } catch (e) { console.error("Error completing list:", e); }
  };

  // skip = the small Skip button: this person is passed over and never counts
  // as a call, no matter what was clicked on their card.
  const advanceToNext = ({ skip = false } = {}) => {
    isLeaderRef.current = true;
    const live = currentCallLogRef.current || currentCallLog;
    const meta = currentContact ? buildCallMetadata(currentContact) : {};
    const entry = { ...live, timeOnPage: callSeconds, spokenTo: live?.spokenTo || false, callMade: skip ? false : (live?.callMade || false), skipped: skip, timestamp: new Date().toISOString(), time_of_day: meta.time_of_day, industry: meta.industry, called_at: meta.called_at };
    const newLog = [...sessionLog, entry];
    setSessionLog(newLog);
    // Only count stats for entries where a call was actually made
    if (entry.callMade) updateAverages(callSeconds);

    // Fire call-based workflow triggers (only if a call was made)
    if (currentContact?.id && entry.callMade) {
      // "Any call made" workflows — e.g. the after-call email (toggle on/off in Workflows).
      runCallMadeAutomations(currentContact.id).catch(() => {});
      explainAction({
        id: "next_call", title: "Next Call — here's what happened",
        what: `${currentContact.name} was counted as called, any call tasks on their card were completed, and a callback was set 3 business days out.`,
        why: "The big Next Call button always means you called this person. Workflows set to 'Any Call Made' (like the after-call email) fire now.",
        trigger: "call_made", createName: "Call List — After Call Email", createLabel: "Create an after-call email workflow",
        where: "Workflows → trigger 'Call Session — Any Call Made'", wherePath: "/automations",
      });
      if (live?.spokenTo) runCallSpokeToAutomations(currentContact.id).catch(() => {});
      // Left VM already enrolled them the moment the button was pressed.
      else if (live?.leftVM) { /* handled at press */ }
      else if (live?.leftMessage) runCallVoicemailAutomations(currentContact.id).catch(() => {});
      else runCallNoAnswerAutomations(currentContact.id).catch(() => {});
      // The call happened — any "call this person" activity on their card is
      // done, and the callback moves 3 business days out (the default) with no
      // question: the Next outcome box already offers a call-back task.
      completeScheduledCalls(currentContact.id)
        .then(done => { if (done > 0) pushScheduledCalls(currentContact.id, currentContact.name, businessDaysFromNow(3), "Call back"); })
        .catch(() => {});
    }

    if (currentIndex < contacts.length - 1) {
      const newIndex = currentIndex + 1;
      const nextContact = contacts[newIndex];
      const progress = { sessionLog: newLog, currentIndex: newIndex, currentContactId: nextContact?.id || null, callSeconds: 0, pauses, sessionId, startedAt, speedRun, sessionStarted: true, device, round: (list?.completion_count || 0) + 1, savedAt: new Date().toISOString() };
      localStorage.setItem(progressKey, JSON.stringify(progress));
      setCurrentIndex(newIndex); setCallSeconds(0);
      // Start the next person at the top of their card, never part-way down it.
      window.scrollTo({ top: 0, behavior: "auto" });
      resumeContactIdRef.current = nextContact?.id || null;
      if (speedRun?.autoCall && nextContact?.phone) setTimeout(() => triggerCall(nextContact.phone), 300);
      if (speedRun?.autoGoogleSearch && nextContact) setTimeout(() => openGoogleSearch(nextContact), 300);
      persistPosition(newIndex, newLog);
    } else {
      // Finishing a round resets the list for the next round — never do that
      // without the user saying so.
      if (!window.confirm(`That was the last contact on "${list?.name}". Finish this round? (Cancel keeps you right here.)`)) {
        persistPosition(currentIndex, newLog);
        return;
      }
      completeListRun(newLog).then(() => {
        window.opener?.postMessage({ type: "call_session_done", sessionId, listId: list?.id, listName: list?.name, log: newLog }, "*");
        // Anyone whose LAST entry this run was a skip gets reviewed before round two.
        const lastById = new Map();
        newLog.forEach(e => { if (e.contactId) lastById.set(e.contactId, e); });
        const skipped = [...lastById.values()].filter(e => e.skipped);
        if (skipped.length > 0) setSkippedReview(skipped);
        else setTimeout(() => closeOrBack(), 600);
      });
    }
  };

  const handlePrev = () => { if (currentIndex > 0) { resumeContactIdRef.current = contacts[currentIndex - 1]?.id || null; setCurrentIndex(currentIndex - 1); setCallSeconds(0); window.scrollTo({ top: 0, behavior: "auto" }); persistPosition(currentIndex - 1, sessionLog); } };

  // Phone/tablet: Next asks what happened FIRST — the outcome buttons (spoke
  // to, left VM, left msg, comm error…) live in that box, exactly like the
  // computer. Once an outcome is recorded for this call, Next simply moves on.
  const handleNextAsk = () => {
    // The big Next Call button ALWAYS means this contact was called.
    handleLogAction({ type: "call_initiated" });
    const live = currentCallLogRef.current || currentCallLog;
    const hasOutcome = live && (live.spokenTo || live.leftVM || live.leftMessage || live.sentText || live.commError);
    if (hasOutcome) advanceToNext();
    else setShowOutcomeModal(true);
  };

  // Next Call advances straight away — nothing pops open in the way. A call
  // placed without pressing an outcome button still counts as a made call;
  // the outcome box only opens when the user asks for it.
  const handleNextCall = () => {
    const live = currentCallLogRef.current || currentCallLog;
    const hasOutcome = live && (live.spokenTo || live.leftVM || live.leftMessage || live.sentText || live.commError);
    if (!hasOutcome) handleLogAction({ type: "call_initiated" });
    advanceToNext();
  };

  // Next Call confirm — receives EVERY toggled outcome (multi-select) and
  // always records that the call took place, since the user often dials on
  // another device and the site can't infer it from tel: clicks.
  const handleOutcomeConfirm = async (selectedIds = []) => {
    setShowOutcomeModal(false);
    // Outcomes already recorded on the card this call are shown highlighted
    // but are NOT recorded a second time.
    const ids = (Array.isArray(selectedIds) ? selectedIds : []).filter(id => !outcomeDoneIds.includes(id));
    handleLogAction({ type: "call_initiated" });
    if (!ids.length) { setTimeout(() => advanceToNext(), 100); return; }
    const actions = {
      spoken_to: { type: "spoken_to" },
      left_vm: { type: "left_vm" },
      left_message: { type: "left_message" },
      sent_text: { type: "sent_text" },
      comm_error: { type: "comm_error" },
      not_interested: { type: "tag", tag: "Not Interested" },
      not_good_fit: { type: "tag", tag: "Not a Good Fit" },
      workflow: { type: "sequence", name: "Manual workflow" },
      meeting: { type: "meeting" },
      callback: { type: "call_later" },
      template: { type: "template", name: "Manual template" },
    };
    if (currentContact) {
      const now = new Date();
      const meta = buildCallMetadata(currentContact, now);
      const notes = ids.map(id => OUTCOME_NOTES[id] || actions[id]?.tag || "Call outcome");
      // call_count + call_history are deduped: a re-dial within 3 minutes for
      // the same contact counts as ONE call (handles dialer errors / re-dials).
      const callRecord = buildCallRecordUpdates(currentContact, {
        note: notes.join(" + "),
        outcome: ids.join("+"),
        meta,
      });
      const log = [...(currentContact.activity_log || [])];
      ids.forEach(id => log.push({ type: "call", timestamp: now.toISOString(), note: OUTCOME_NOTES[id] || actions[id]?.tag || "Call outcome", time_of_day: meta.time_of_day, industry: meta.industry }));
      const updates = { activity_log: log, last_activity: now.toISOString(), ...(callRecord.updates || {}) };
      let vmSelected = false;
      for (const id of ids) {
        const action = actions[id];
        if (action) handleLogAction(action);
        if (id === "spoken_to") updates.spoken_to_count = (currentContact.spoken_to_count || 0) + 1;
        else if (id === "left_vm") { updates.left_vm_count = (currentContact.left_vm_count || 0) + 1; vmSelected = true; }
        else if (id === "left_message") updates.left_message_count = (currentContact.left_message_count || 0) + 1;
        else if (id === "sent_text") updates.texts_sent_count = (currentContact.texts_sent_count || 0) + 1;
        else if (id === "comm_error") {
          updates.comm_errors_count = (currentContact.comm_errors_count || 0) + 1;
          updates.tags = [...new Set([...(currentContact.tags || []), "Comm Error"])];
        }
        else if (id === "not_interested") {
          updates.tags = [...new Set([...(currentContact.tags || []), "Not Interested"])];
          updates.pipeline_phase = "Lost";
        }
        else if (id === "not_good_fit") {
          updates.tags = [...new Set([...(currentContact.tags || []), "Not a Good Fit"])];
          updates.pipeline_phase = "Lost";
        }
      }
      updateContact(updates);
      // Marked Not Interested / Not a Good Fit — drop them from every active
      // call list so they never reappear. Reactivation only happens by
      // deliberately clearing the exclusion on the contact card.
      if (ids.includes("not_interested") || ids.includes("not_good_fit")) {
        removeContactFromCallLists(ws, currentContact.id).catch(() => {});
      }
      // VM auto-email: when a voicemail is left, automatically send the
      // "Call List: VM" template so the follow-up goes out with no extra
      // clicks. Awaits before advancing so the email badge lands on THIS
      // entry in the session log.
      if (vmSelected) {
        const r = await handleVoicemailFollowUp(currentContact);
        if (r.enrolled > 0) (r.names || []).forEach(name => handleLogAction({ type: "sequence", name }));
        else if (r.emailSent) handleLogAction({ type: "template", name: r.templateName });
      }
    }
    setTimeout(() => advanceToNext(), 100);
  };

  // What this call already did (on the card or via ▼) — highlighted in the popup.
  const cl = currentCallLog || {};
  const outcomeDoneIds = [
    cl.spokenTo && "spoken_to", cl.leftVM && "left_vm", cl.leftMessage && "left_message",
    cl.sentText && "sent_text", cl.commError && "comm_error",
    (cl.tagsAdded || []).includes("Not Interested") && "not_interested",
    (cl.tagsAdded || []).includes("Not a Good Fit") && "not_good_fit",
    cl.meetingBooked && "meeting", cl.callLater && "callback",
    (cl.automations || []).length > 0 && "workflow",
    (cl.templatesUsed || []).length > 0 && "template",
  ].filter(Boolean);
  const outcomeSelected = [...new Set([...outcomeDoneIds, ...outcomeSel])];

  const handleOutcomeInitiate = (kind) => {
    returnToOutcomeRef.current = true;
    setShowOutcomeModal(false);
    if (kind === "meeting") setShowMeetingModal(true);
    else if (kind === "callback") setShowCallBack(true);
    else if (kind === "workflow") setShowWorkflowEnroll(true);
    else if (kind === "template") {
      if (!emailTemplates) ws.list("EmailTemplate", "-updated_date", 100).then(t => setEmailTemplates(t || [])).catch(() => setEmailTemplates([]));
      setShowTemplateSend(true);
    }
  };
  const reopenOutcome = () => {
    if (returnToOutcomeRef.current) { returnToOutcomeRef.current = false; setShowOutcomeModal(true); }
  };

  // Call Back quick action — schedules a callback activity. Pipeline rule:
  // only add to Qualified if the contact has no opportunity yet.
  const handleCallBackConfirm = ({ datetime, note, time_of_day }) => {
    setShowCallBack(false);
    reopenOutcome();
    if (!datetime || !currentContact) return;
    const now = new Date();
    const meta = buildCallMetadata(currentContact, now);
    handleLogAction({ type: "call_later", datetime });
    const log = [...(currentContact.activity_log || []), { type: "call_back", timestamp: now.toISOString(), note: `Call back scheduled${note ? " — " + note : ""}`, time_of_day: meta.time_of_day, industry: meta.industry }];
    const updates = { activity_log: log, followup_date: datetime, followup_notes: note || "", last_activity: now.toISOString() };
    updateContact(updates);
    // Pipeline rule — only if not already in a pipeline
    if (contactOpps.length === 0) {
      ws.filter("Opportunity", { contact_id: currentContact.id }).then(existing => {
        if (!existing || existing.length === 0) {
          ws.create("Opportunity", { name: `${currentContact.name || "Contact"} - Qualified`, contact_id: currentContact.id, lead_id: currentContact.id, board: "deals", pipeline_stage: "Qualified", status: "opportunity" }).catch(() => {});
        }
      }).catch(() => {});
    }
  };

  const handleRemoveSkipped = async (ids) => {
    const remove = new Set(ids);
    const remaining = (list.contact_ids || []).filter(id => !remove.has(id));
    await ws.update("CallListGroup", list.id, { contact_ids: remaining, total_contacts: remaining.length });
    toast({ title: `Removed ${ids.length} skipped ${ids.length === 1 ? "contact" : "contacts"}`, description: "They won't come up in the next round." });
    setSkippedReview(null);
    closeOrBack();
  };

  const handleSkipNext = () => {
    setShowOutcomeModal(false);
    advanceToNext();
  };

  // Close the session window if it was opened as a popup; otherwise navigate
  // back to the call list so the user is never stuck on a finished session.
  const closeOrBack = () => {
    if (window.opener && !window.opener.closed) { try { window.close(); } catch (e) {} }
    else navigate("/call-list");
  };

  const handleEndSession = async () => {
    try {
      const progress = { sessionLog, currentIndex, currentContactId: contacts[currentIndex]?.id || null, callSeconds, pauses, sessionId, startedAt, speedRun, sessionStarted, device, round: (list?.completion_count || 0) + 1, savedAt: new Date().toISOString() };
      localStorage.setItem(progressKey, JSON.stringify(progress));
      } catch (e) {}
      await persistSessionToDB();
    window.opener?.postMessage({ type: "call_session_done", sessionId, listId: list?.id, listName: list?.name, log: sessionLog }, "*");
    setTimeout(() => closeOrBack(), 300);
  };

  const openInOpener = (url) => {
    if (window.opener && !window.opener.closed) window.opener.postMessage({ type: "call_session_navigate", url }, "*");
    else window.open(url, "_blank");
  };

  const handleSpokeTo = () => {
    handleLogAction({ type: "spoken_to" });
    if (currentContact) {
      const now = new Date().toISOString();
      const log = [...(currentContact.activity_log || []), { type: "call", timestamp: now, note: "Spoke to contact" }];
      updateContact({ activity_log: log, spoken_to_count: (currentContact.spoken_to_count || 0) + 1, last_activity: now });
      if (currentContact.email) {
        base44.functions.invoke("postCallFollowUp", { contactId: currentContact.id, callNote: "Spoke to contact" }).catch(() => {});
      }
    }
    advanceToNext();
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!list) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Call list not found.</div>;

  const listAvg = listStats.calls ? listStats.totalSeconds / listStats.calls : 0;
  const overallAvg = overallStats.calls ? overallStats.totalSeconds / overallStats.calls : 0;
  const sessionCallsDone = sessionLog.filter(e => e.callMade).length;
  const sessionTotalTime = sessionLog.filter(e => e.callMade).reduce((a, c) => a + (c.timeOnPage || 0), 0) + callSeconds;
  const goalProgress = Math.min((sessionCallsDone / 50) * 100, 100);

  const sessionMeetings = sessionLog.filter(e => e.meetingBooked).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 overflow-x-hidden pb-28">
      {isCompact ? (
        <CallSessionBar
           callsMade={sessionCallsDone} daysGoal={50} callSeconds={callSeconds}
           listAvg={listAvg} overallAvg={overallAvg}
           sessionCallsDone={sessionCallsDone} sessionTotalTime={sessionTotalTime}
           goalProgress={goalProgress}
           sessionMeetings={sessionMeetings}
           currentIndex={currentIndex} contactsLength={contacts.length}
           device={device} listName={list.name}
           onEndSession={handleEndSession} onUploadRecording={() => setShowRecording(true)}
           onPause={handlePause} onResume={handleResume}
           paused={paused} pausedSeconds={pausedSeconds}
           onSwitchDevice={(d) => setDevice(d)}
           onBack={() => navigate("/call-list")} onPrev={handlePrev}
         />
      ) : (
        <>
          <div className="sticky top-0 z-10 bg-card/90 backdrop-blur border-b border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <button onClick={() => navigate("/call-list")} className="p-2 border border-border rounded-lg hover:bg-muted flex-shrink-0" title="Back to call lists">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-syne font-bold truncate">{list.name}</h1>
              <p className="text-xs text-muted-foreground">
                {contacts.length} contacts · Run #{(list.completion_count || 0) + 1} · {currentIndex + 1}/{contacts.length}
                {paused ? " · Paused" : ""}{pausedSeconds > 0 ? ` · Paused ${fmt(pausedSeconds)}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Device selector — always visible so user can switch modes on the fly */}
              <div className="flex items-center gap-0.5 bg-muted rounded-lg p-0.5">
                {[
                  { id: "computer", icon: Monitor, label: "Computer" },
                  { id: "tablet", icon: Tablet, label: "Tablet" },
                  { id: "phone", icon: Smartphone, label: "Phone" },
                ].map(d => {
                  const Icon = d.icon;
                  return (
                    <button key={d.id} onClick={() => setDevice(d.id)} title={d.label}
                      className={`p-1.5 rounded-md transition-colors ${device === d.id ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
              {paused ? (
                <button onClick={handleResume} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700"><Play className="w-3.5 h-3.5" /> Resume</button>
              ) : (
                <button onClick={handlePause} className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted"><Pause className="w-3.5 h-3.5" /> Pause</button>
              )}
              <button onClick={() => setShowOutcomeModal(true)} disabled={!currentContact} title="Record what happened on this call" className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50"><ListChecks className="w-3.5 h-3.5" /> Outcome</button>
              <button onClick={() => setShowRecording(true)} disabled={!currentContact} className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50"><Mic className="w-3.5 h-3.5" /> Upload Recording</button>
              <button onClick={handleEndSession} className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted"><X className="w-3.5 h-3.5" /> End Session</button>
            </div>
          </div>

          {paused && (
            <div className="bg-amber-50 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-900 px-4 py-2 flex items-center gap-2">
              <Pause className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <input value={pauseReason} onChange={e => setPauseReason(e.target.value)} placeholder="Reason for pause..." className="flex-1 px-2 py-1 bg-white dark:bg-background border border-amber-200 dark:border-amber-900 rounded text-xs focus:outline-none" />
              <button onClick={handleResume} className="px-3 py-1 bg-green-600 text-white rounded text-xs font-medium hover:bg-green-700">Resume</button>
            </div>
          )}
        </>
      )}

      {paused && isCompact && (
        <div className="bg-amber-50 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-900 px-3 py-1.5 flex items-center gap-2">
          <Pause className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
          <input value={pauseReason} onChange={e => setPauseReason(e.target.value)} placeholder="Pause reason..." className="flex-1 px-2 py-1 bg-white dark:bg-background border border-amber-200 dark:border-amber-900 rounded text-xs focus:outline-none" />
          <button onClick={handleResume} className="px-2 py-1 bg-green-600 text-white rounded text-xs font-medium">Resume</button>
        </div>
      )}

      {/* Quick search + address navigation toolbar removed per user request */}

      <div className={`${isCompact ? "p-2" : "p-3 md:p-4"} max-w-7xl mx-auto space-y-3`}>
        {!isCompact && (
          <CallSessionBar callsMade={sessionCallsDone} daysGoal={50} callSeconds={callSeconds} listAvg={listAvg} overallAvg={overallAvg} sessionCallsDone={sessionCallsDone} sessionTotalTime={sessionTotalTime} goalProgress={goalProgress} sessionMeetings={sessionMeetings} currentIndex={currentIndex} contactsLength={contacts.length} onPrev={handlePrev} onNext={handleNextAsk} onSpokeTo={handleSpokeTo} />
        )}

        {/* Compact: Next Call across the top — it opens the outcome buttons first */}
        {isCompact && currentContact && (
          <div className="flex gap-2">
            <button onClick={handlePrev} disabled={currentIndex === 0} title="Previous contact"
              className="px-3 flex items-center justify-center border border-border bg-card rounded-xl text-muted-foreground hover:bg-muted disabled:opacity-40">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button onClick={handleNextAsk}
              className="flex-1 flex items-center justify-center gap-2 py-3 bg-primary text-white rounded-xl text-base font-bold hover:bg-primary/90 transition-colors shadow-lg">
              Next Call <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        <div>
            {currentContact ? (
              <AddLead
                embedded
                embeddedCompact={isCompact}
                embeddedContactId={currentContact.id}
                embeddedOppId={activeOppId}
                embeddedCallSeconds={callSeconds}
                onEmbeddedLog={handleLogAction}
                onEmbeddedAdvance={() => advanceToNext({ skip: true })}
                onOpenFullCard={openInOpener}
                onEmbeddedOppCreated={handleEmbeddedOppCreated}
                embeddedPatch={syncPatch}
              />
            ) : (
              <div className="bg-card rounded-2xl p-12 text-center border border-border">
                <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" />
                <h2 className="text-2xl font-syne font-bold mb-2">All Done! 🎉</h2>
                <p className="text-muted-foreground mb-4">You've completed all contacts in this list.</p>
                <button onClick={handleEndSession} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Finish & Save</button>
              </div>
            )}
        </div>
      </div>

      {showMeetingModal && currentContact && (
        <MeetingBookingModal lead={currentContact} onClose={() => { setShowMeetingModal(false); reopenOutcome(); }} onSave={() => {
          const now = new Date().toISOString();
          const log = [...(currentContact.activity_log || []), { type: "meeting", timestamp: now, note: "Meeting scheduled" }];
          const history = [...(currentContact.call_history || []), { timestamp: now, note: "Meeting scheduled", phase_before: currentContact.pipeline_phase, phase_after: "Meeting Set" }];
          updateContact({ activity_log: log, call_history: history, meetings_count: (currentContact.meetings_count || 0) + 1, pipeline_phase: "Meeting Set", last_activity: now });
          handleLogAction({ type: "meeting" });
          setShowMeetingModal(false);
          reopenOutcome();
        }} />
      )}

      {showStartModal && list && (
        <StartSessionModal
          listName={list.name}
          runCount={startRunCount}
          contactCount={startContactCount}
          isResume={sessionLog.length > 0 || sessionId}
          onConfirm={handleStartFromModal}
          onCancel={() => { setShowStartModal(false); setSessionStarted(true); }}
        />
      )}

      {showRecording && currentContact && (
        <CallRecordingModal contact={currentContact} onClose={() => setShowRecording(false)} />
      )}

      {showOutcomeModal && currentContact && (
        <NextCallOutcomeModal
          contactName={currentContact.name}
          selected={outcomeSelected}
          onSelectedChange={(next) => setOutcomeSel(next.filter(id => !outcomeDoneIds.includes(id)))}
          onConfirm={handleOutcomeConfirm}
          onSkip={handleSkipNext}
          onInitiate={handleOutcomeInitiate}
          onClose={() => setShowOutcomeModal(false)}
        />
      )}

      {skippedReview && (
        <SkippedReviewModal skipped={skippedReview} onConfirm={handleRemoveSkipped} onKeepAll={() => { setSkippedReview(null); closeOrBack(); }} />
      )}

      {showCallBack && currentContact && (
        <CallBackModal contactName={currentContact.name} onClose={() => { setShowCallBack(false); reopenOutcome(); }} onConfirm={handleCallBackConfirm} />
      )}

      {showWorkflowEnroll && currentContact && (
        <WorkflowEnrollModal contactId={currentContact.id} onEnrolled={(name) => handleLogAction({ type: "sequence", name })} onClose={() => { setShowWorkflowEnroll(false); reopenOutcome(); }} />
      )}

      {showTemplateSend && currentContact && emailTemplates && (
        <SendEmailModal contact={currentContact} templates={emailTemplates} onSent={(name) => handleLogAction({ type: "template", name })} onClose={() => { setShowTemplateSend(false); reopenOutcome(); }} />
      )}

    </div>
  );
}