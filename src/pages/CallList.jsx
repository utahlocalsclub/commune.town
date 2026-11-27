import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { base44 } from "@/api/base44Client";
import { CheckCircle2, Loader2, Mic } from "lucide-react";
import AddLead from "./AddLead";
import MeetingBookingModal from "../components/CallList/MeetingBookingModal";
import CallSessionBar from "../components/CallList/CallSessionBar";
import CallListManager from "../components/CallList/CallListManager";
import CallListStatistics from "../components/CallList/CallListStatistics";
import DuplicateResolveModal from "../components/CallList/DuplicateResolveModal";
import CreateFromCRMModal from "../components/CallList/CreateFromCRMModal";
import PasteImportModal from "../components/PasteImportModal";
import ContactImportModal from "../components/ContactImportModal";
import NewListMenu from "../components/CallList/NewListMenu";
import CallReport from "../components/CallList/CallReport";
import CallRecordingModal from "../components/CallList/CallRecordingModal";
import CallListStatsModal from "../components/CallList/CallListStatsModal";
import ListEditModal from "../components/CallList/ListEditModal";
import CallListReports from "../components/CallList/CallListReports";
import StartSessionModal from "../components/CallList/StartSessionModal";
import { dedupeByPhone } from "../components/CallList/dedupe";
import { fetchAllContacts, contactPhones } from "@/lib/allContacts";
import { fetchContactsByIds } from "@/lib/fetchContactsByIds";
import { retryOn429 } from "@/lib/entityRetry";
import { fetchRelatedContacts, fetchLostDealContactIds } from "@/lib/callListExclusions";
import { isDoNotContact, isBlockedByCompany, buildBlockedCompanyIds } from "@/lib/doNotContact";
import { openGoogleSearch } from "@/lib/businessSettings";
import { runCallNoAnswerAutomations, runCallVoicemailAutomations, runCallSpokeToAutomations } from "@/lib/triggerAutomations";

const loadStats = (key) => { try { return JSON.parse(localStorage.getItem(key)) || { calls: 0, totalSeconds: 0 }; } catch { return { calls: 0, totalSeconds: 0 }; } };
const saveStats = (key, stats) => localStorage.setItem(key, JSON.stringify(stats));

export default function CallList() {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [view, setView] = useState("lists");
  const [listTab, setListTab] = useState("lists");
  const [callLists, setCallLists] = useState([]);
  const [completedLists, setCompletedLists] = useState([]);
  const [deletedLists, setDeletedLists] = useState([]);
  const [listFilter, setListFilter] = useState("active");
  const [currentList, setCurrentList] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [showNewListMenu, setShowNewListMenu] = useState(false);
  const [showPasteImport, setShowPasteImport] = useState(null);
  const [showFileImport, setShowFileImport] = useState(false);
  const [todayStats, setTodayStats] = useState(null);
  const [showDuplicates, setShowDuplicates] = useState(null);
  const [duplicates, setDuplicates] = useState([]);
  const [showCreateFromCRM, setShowCreateFromCRM] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [templates, setTemplates] = useState([]);

  const [liveContact, setLiveContact] = useState(null);
  const [todoCountMap, setTodoCountMap] = useState({});

  const [sessionLog, setSessionLog] = useState([]);
  const [currentCallLog, setCurrentCallLog] = useState(null);
  const [showReport, setShowReport] = useState(false);
  const [showRecording, setShowRecording] = useState(false);
  const [listStats, setListStats] = useState({ calls: 0, totalSeconds: 0 });
  const [overallStats, setOverallStats] = useState({ calls: 0, totalSeconds: 0 });
  const [reportData, setReportData] = useState(null);
  const [sessionsByList, setSessionsByList] = useState({});
  const [activeSessionByList, setActiveSessionByList] = useState({});
  const [viewStatsList, setViewStatsList] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [editList, setEditList] = useState(null);
  const [speedRun, setSpeedRun] = useState(null);
  const [showStartModal, setShowStartModal] = useState(false);
  const [startModalList, setStartModalList] = useState(null);
  const [startModalRunCount, setStartModalRunCount] = useState(0);
  const [startModalContactCount, setStartModalContactCount] = useState(0);
  const dbPersistRef = useRef(null);
  // Guard: once a list run completes, block further session writes — the
  // debounced autosave used to fire AFTER completion and resurrect the session
  // as "active", leaving the list forever unfinished.
  const finishedRef = useRef(false);
  // Ref mirror of currentCallLog for synchronous reads in advanceToNext.
  // Without this, an action button + advance in the same tick reads stale
  // state and the session log records no activity (the inline flow's bug).
  const currentCallLogRef = useRef(null);

  const currentContact = contacts[currentIndex];

  useEffect(() => {
    loadCallLists();
    loadTemplates();
    setOverallStats(loadStats("callListStats_overall"));
    loadTodayStats();
  }, [ws.isTeamMode]);

  // Listen for popup call-session window messages
  useEffect(() => {
    const handler = (event) => {
      if (event.data?.type === "call_session_done") {
        if (event.data.listId) setListStats(loadStats(`callListStats_${event.data.listId}`));
        setOverallStats(loadStats("callListStats_overall"));
        if (event.data.log) setReportData({ listName: event.data.listName || "Call List", log: event.data.log });
        setShowReport(true);
        loadCallLists();
      } else if (event.data?.type === "call_session_navigate") {
        const url = event.data.url;
        if (!url) return;
        if (url.startsWith("http")) window.open(url, "_blank");
        else navigate(url);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  // Call timer
  useEffect(() => {
    if (view !== "calling" || !currentContact || !sessionStarted) return;
    const interval = setInterval(() => setCallSeconds(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, [view, currentContact, sessionStarted]);

  // Reset per-call log + live contact when contact changes
  useEffect(() => {
    if (currentContact) {
      setLiveContact(currentContact);
      const newLog = {
        contactId: currentContact.id, contactName: currentContact.name,
        phaseBefore: currentContact.pipeline_phase, phaseAfter: currentContact.pipeline_phase,
        tagsAdded: [], templatesUsed: [], automations: [], meetingBooked: false, todoAdded: false, callLater: null
      };
      currentCallLogRef.current = newLog;
      setCurrentCallLog(newLog);
    }
  }, [currentContact?.id]);

  // Autosave to localStorage + debounced DB persist
  useEffect(() => {
    if (view !== "calling" || !currentList || !sessionStarted || finishedRef.current) return;
    const progressKey = "callSessionProgress_" + currentList.id;
    const progress = { sessionLog, currentIndex, callSeconds, speedRun, activeSessionId: activeSession?.id, savedAt: new Date().toISOString() };
    localStorage.setItem(progressKey, JSON.stringify(progress));

    // Debounced DB persist — save every change but at most once per 3 seconds
    if (dbPersistRef.current) clearTimeout(dbPersistRef.current);
    dbPersistRef.current = setTimeout(() => {
      persistSessionToDB();
    }, 3000);
  }, [sessionLog, currentIndex, callSeconds, speedRun, view, currentList, sessionStarted]);

  // Save on unmount / tab close
  useEffect(() => {
    const h = () => {
      if (view === "calling" && currentList) {
        const progressKey = "callSessionProgress_" + currentList.id;
        const progress = { sessionLog, currentIndex, callSeconds, speedRun, activeSessionId: activeSession?.id, savedAt: new Date().toISOString() };
        localStorage.setItem(progressKey, JSON.stringify(progress));
        persistSessionToDB();
      }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sessionLog, currentIndex, callSeconds, speedRun, currentList, activeSession, view]);

  const loadCallLists = async () => {
    try {
      const [lists, sessions] = await retryOn429(() => Promise.all([
        ws.filter("CallListGroup", {}, "-updated_date", 200),
        ws.list("CallSession", "-completed_at", 200)
      ]));
      const allLists = lists || [];

      // Group sessions by list
      const byList = {};
      (sessions || []).forEach(s => {
        const k = s.list_id || "";
        (byList[k] = byList[k] || []).push(s);
      });

      // Cleanup: a list should have at most ONE active session — the newest.
      // Older sessions still marked active were abandoned when a newer run started/finished.
      const cleanups = [];
      Object.entries(byList).forEach(([listId, sessList]) => {
        const sorted = [...sessList].sort((a, b) => new Date(b.started_at || b.created_date || 0) - new Date(a.started_at || a.created_date || 0));
        sorted.forEach((s, i) => {
          if (i > 0 && s.is_active !== false && !s.completed_at) {
            s.is_active = false;
            s.completed_at = s.updated_date || new Date().toISOString();
            cleanups.push(ws.update("CallSession", s.id, { is_active: false, completed_at: s.completed_at }).catch(() => {}));
          }
        });
      });
      if (cleanups.length) await Promise.all(cleanups);

      // Active session per list = the newest session if it is still in progress
      const activeByList = {};
      Object.entries(byList).forEach(([listId, sessList]) => {
        const sorted = [...sessList].sort((a, b) => new Date(b.started_at || b.created_date || 0) - new Date(a.started_at || a.created_date || 0));
        const newest = sorted[0];
        if (newest && newest.is_active !== false && !newest.completed_at) activeByList[listId] = newest;
      });
      setSessionsByList(byList);
      setActiveSessionByList(activeByList);

      // Bucket lists: Active (in progress or not started) / Completed (finished a run, not in progress) / Deleted (trashed)
      const active = [], completed = [], deleted = [];
      allLists.forEach(l => {
        if (l.is_trashed) { deleted.push(l); return; }
        const sessList = byList[l.id] || [];
        const sorted = [...sessList].sort((a, b) => new Date(b.started_at || b.created_date || 0) - new Date(a.started_at || a.created_date || 0));
        const newest = sorted[0];
        const inProgress = newest && newest.is_active !== false && !newest.completed_at;
        if (newest && !inProgress && newest.completed_at) completed.push(l);
        else active.push(l);
      });
      setCallLists(active);
      setCompletedLists(completed);
      setDeletedLists(deleted);
    } catch (e) {
      // Still rate limited after retries — keep the lists on screen and try again shortly.
      console.warn("Call lists load deferred:", e?.message);
      setTimeout(() => loadCallLists(), 15000);
    } finally {
      setLoading(false);
    }
  };

  const loadTemplates = async () => {
    try {
      let tpls = await ws.list("EmailTemplate", "-updated_date", 100);
      if (!tpls.find(t => t.name === "Send Info")) {
        const created = await ws.create("EmailTemplate", { name: "Send Info", subject: "Information you requested", body: "Hi {{name}},\n\nAs discussed, here's the information you requested.\n\nBest,\n{{sender}}", category: "follow-up" });
        tpls = [created, ...(tpls || [])];
      }
      setTemplates(tpls || []);
    } catch (err) { console.error("Error loading templates:", err); }
  };

  const updateContact = async (updates) => {
    if (!currentContact) return;
    setLiveContact(prev => prev ? { ...prev, ...updates } : prev);
    setContacts(prev => prev.map((c, i) => i === currentIndex ? { ...c, ...updates } : c));
    await ws.update("Contact", currentContact.id, updates);
    // Update list last_active_date
    if (currentList) {
      const now = new Date().toISOString();
      ws.update("CallListGroup", currentList.id, { last_active_date: now }).catch(() => {});
    }
  };

  const persistSessionToDB = async () => {
    if (!currentList || !sessionStarted || finishedRef.current) return;
    try {
      const totalSeconds = sessionLog.reduce((a, c) => a + (c.timeOnPage || 0), 0) + callSeconds;
      const callsMade = sessionLog.filter(e => e.callMade).length;
      const record = {
        list_id: currentList.id, list_name: currentList.name,
        contacts_total: contacts.length, contacts_called: callsMade,
        total_seconds: totalSeconds, session_log: sessionLog,
        current_index: currentIndex, call_seconds: callSeconds,
        is_active: true, completed_at: null,
        started_at: activeSession?.started_at || new Date().toISOString(),
        completion_number: (currentList.completion_count || 0) + 1
      };
      if (activeSession?.id) {
        await ws.update("CallSession", activeSession.id, record);
      } else {
        const s = await ws.create("CallSession", record);
        if (s?.id) setActiveSession(s);
      }
      // Touch the list
      const now = new Date().toISOString();
      await ws.update("CallListGroup", currentList.id, { contacts_called: sessionLog.length, last_active_date: now }).catch(() => {});
    } catch (e) { console.error("Error persisting session:", e); }
  };

  const startInlineSession = async (list, options) => {
    setLoading(true);
    try {
      // Fetch ONLY this list's members by id — a bulk list() capped at 2000
      // silently dropped members once the workspace passed 2000 contacts,
      // so lists "pulled up" short (or empty).
      const allContacts = await fetchContactsByIds(ws, list.contact_ids || []);
      const contactMap = new Map((allContacts || []).map(c => [c.id, c]));
      let listContacts = (list.contact_ids || []).map(id => contactMap.get(id)).filter(Boolean);
      if (options?.excludePeople) {
        listContacts = listContacts.filter(c => c.is_company !== false);
      }
      if (options?.excludeDNC) {
        // Excluded businesses block their associated people too — fetch the
        // related contacts once and filter against the blocked-company set.
        const related = await fetchRelatedContacts(ws, listContacts);
        const blockedCompanyIds = buildBlockedCompanyIds([...listContacts, ...related]);
        const lostDealIds = await fetchLostDealContactIds(ws).catch(() => new Set());
        listContacts = listContacts.filter(c => !isDoNotContact(c, lostDealIds) && !isBlockedByCompany(c, blockedCompanyIds));
      }
      if (options?.excludeCommErrors) {
        listContacts = listContacts.filter(c => (c.comm_errors_count || 0) === 0);
      }
      if (options?.excludeExcessiveVM) {
        listContacts = listContacts.filter(c => (c.left_vm_count || 0) <= 3 && (c.left_message_count || 0) <= 3);
      }
      setContacts(listContacts);
      setCurrentList(list);
      setSpeedRun(options?.speedRun ? { autoCall: options.autoCall, autoGoogleSearch: options.autoGoogleSearch } : null);

      // Find or create the active session for this list
      const existingSessions = await ws.filter("CallSession", { list_id: list.id }, "-completed_at", 50);
      const existing = (existingSessions || []).find(s => s.is_active !== false && !s.completed_at);

      // Check localStorage FIRST (most recent progress — never loses position)
      const progressKey = "callSessionProgress_" + list.id;
      const hasFilters = options?.excludePeople || options?.excludeDNC || options?.excludeCommErrors || options?.excludeExcessiveVM;
      const saved = !hasFilters ? JSON.parse(localStorage.getItem(progressKey) || "null") : null;

      if (saved && saved.savedAt && (saved.sessionLog?.length > 0 || saved.currentIndex > 0)) {
        // Restore from localStorage (most recent)
        setSessionLog(saved.sessionLog || []);
        let restoredIndex = saved.currentIndex || 0;
        if (restoredIndex >= listContacts.length) restoredIndex = 0;
        setCurrentIndex(restoredIndex);
        setCallSeconds(saved.callSeconds || 0);
        if (saved.speedRun) setSpeedRun(saved.speedRun);
        if (existing) setActiveSession(existing);
        else if (saved.activeSessionId) {
          const sessionById = (existingSessions || []).find(s => s.id === saved.activeSessionId);
          if (sessionById) setActiveSession(sessionById);
        }
      } else if (existing) {
        // Resume from DB
        setActiveSession(existing);
        setSessionLog(existing.session_log || []);
        let restoredIndex = existing.current_index || 0;
        if (restoredIndex >= listContacts.length) restoredIndex = 0;
        setCurrentIndex(restoredIndex);
        setCallSeconds(existing.call_seconds || 0);
      } else if (list.last_contact_id || list.current_index) {
        // No live session — resume from the LIST's own saved position rather
        // than restarting the run at the first contact.
        const wanted = (list.contact_ids || []).indexOf(list.last_contact_id);
        const idx = wanted >= 0 ? wanted : Math.min(list.current_index || 0, Math.max(0, listContacts.length - 1));
        setCurrentIndex(idx);
        setCallSeconds(0);
        setSessionLog([]);
        setActiveSession(null);
      } else {
        setCurrentIndex(0);
        setCallSeconds(0);
        setSessionLog([]);
        setActiveSession(null);
      }

      setView("calling");
      setSessionStarted(true);
      setShowReport(false);
      setListStats(loadStats("callListStats_" + list.id));
      loadTodayStats();
      const todos = await ws.list("TodoItem", "-updated_date", 500);
      const map = {};
      (todos || []).forEach(t => { if (t.contact_id) map[t.contact_id] = (map[t.contact_id] || 0) + 1; });
      setTodoCountMap(map);

      if (options?.speedRun && options?.autoCall && listContacts[0]?.phone) {
        setTimeout(() => triggerCall(listContacts[0].phone), 500);
      }
      if (options?.speedRun && options?.autoGoogleSearch && listContacts[0]) {
        setTimeout(() => openGoogleSearch(listContacts[0]), 500);
      }
    } finally {
      setLoading(false);
    }
  };

  const triggerCall = (phone) => {
    const cleaned = (phone || "").replace(/[^\d+]/g, "");
    const w = window.open("tel:" + cleaned, "_blank");
    if (!w) {
      try { navigator.clipboard?.writeText(cleaned); } catch (e) {}
    }
  };

  const handleSelectList = async (list) => {
    const isMobile = typeof window !== "undefined" && (window.innerWidth < 1024 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    if (!isMobile) {
      const w = window.open(`/call-session/${list.id}`, `callsession_${list.id}`, "width=1280,height=820,menubar=no,toolbar=no,location=no,status=no");
      if (w) return;
    }
    // On mobile/tablet/Tesla: navigate to the dedicated CallSession page
    // which has the StartSessionModal (device picker) and compact layouts.
    // Previously this started an inline session that skipped device selection
    // when saved progress existed, so the user never got asked which device.
    navigate(`/call-session/${list.id}`);
  };

  const handleDeleteList = async (list) => {
    if (!confirm(`Trash "${list.name}"? It will be moved to the Completed section with its current progress saved.`)) return;
    try {
      const contactsCalled = list.contacts_called || activeSessionByList[list.id]?.contacts_called || 0;
      const stage = `${contactsCalled}/${list.total_contacts || 0} contacts called`;
      // Persist current session if active
      const active = activeSessionByList[list.id];
      if (active) {
        await ws.update("CallSession", active.id, { is_active: false, completed_at: new Date().toISOString() }).catch(() => {});
      }
      await ws.update("CallListGroup", list.id, {
        status: "completed",
        is_trashed: true,
        trashed_stage: stage,
        completed_at: new Date().toISOString()
      });
      loadCallLists();
    } catch (err) {
      console.error("Error trashing list:", err);
      alert("Error: " + (err?.message || "failed"));
    }
  };

  const loadTodayStats = async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      // Count today's calls from call-session logs (each session_log entry = one dial) — the
      // authoritative source, since button pushes write to activity_log/session_log, not Activity.
      const sessions = await retryOn429(() => ws.list("CallSession", "-completed_at", 500));
      let calls = 0;
      (sessions || []).forEach(s => (s.session_log || []).forEach(e => { if (e.callMade && e.timestamp?.startsWith(today)) calls++; }));
      const events = await ws.list("CalendarEvent", "-date", 500);
      const meetings = (events || []).filter(e => e.date === today && e.status !== "cancelled").length;
      setTodayStats({ callsMade: calls, meetingsScheduled: meetings, date: new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) });
    } catch (err) { console.error("Error loading stats:", err); }
  };

  const detectDuplicates = async (newContacts) => {
    // Every contact (not just the first 2,000), phones compared by digits only.
    const allExisting = ws.isTeamMode ? await ws.list("Contact", "-updated_date", 10000) : await fetchAllContacts();
    const newIds = new Set(newContacts.map(c => c.id));
    const pool = [...newContacts, ...allExisting.filter(c => !newIds.has(c.id))];
    const allPhones = new Map();
    pool.forEach(c => { [...new Set(contactPhones(c))].forEach(p => { if (!allPhones.has(p)) allPhones.set(p, new Set()); allPhones.get(p).add(c.id); }); });
    const seen = new Set();
    const dups = [];
    allPhones.forEach((ids) => {
      const arr = [...ids];
      if (arr.length < 2 || !arr.some(id => newIds.has(id))) return;
      const key = arr.sort().join(",");
      if (!seen.has(key)) { seen.add(key); dups.push(arr); }
    });
    return dups.length > 0 ? dups : null;
  };

  const handleImportComplete = async (newContacts, listName) => {
    try {
      const deduped = dedupeByPhone(newContacts);
      const dups = await detectDuplicates(deduped);
      if (dups) { setDuplicates(dups); setShowDuplicates(true); }
      const newList = await ws.create("CallListGroup", {
        name: listName, contact_ids: deduped.map(c => c.id),
        total_contacts: deduped.length, source: "import", import_file_name: "Imported",
        completion_count: 0, is_trashed: false
      });
      setCallLists([newList, ...callLists]);
      setShowPasteImport(null);
      if (!dups) handleSelectList(newList);
    } catch (err) { console.error("Error importing:", err); }
  };

  const updateAverages = (seconds) => {
    if (!currentList) return;
    const listKey = `callListStats_${currentList.id}`;
    const ls = loadStats(listKey);
    const newListStats = { calls: ls.calls + 1, totalSeconds: ls.totalSeconds + seconds };
    saveStats(listKey, newListStats);
    setListStats(newListStats);
    const os = loadStats("callListStats_overall");
    const newOverall = { calls: os.calls + 1, totalSeconds: os.totalSeconds + seconds };
    saveStats("callListStats_overall", newOverall);
    setOverallStats(newOverall);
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
      case "call_later": u.callLater = action.datetime; break;
      case "left_vm": u.leftVM = true; break;
      case "left_message": u.leftMessage = true; break;
      case "spoken_to": u.spokenTo = true; break;
      case "sent_text": u.sentText = true; break;
      case "comm_error": u.commError = true; break;
      case "call_initiated": u.callMade = true; break;
      default: break;
    }
    currentCallLogRef.current = u;
    setCurrentCallLog(u);
  };

  const completeListRun = async (log) => {
    if (!currentList) return;
    finishedRef.current = true;
    if (dbPersistRef.current) clearTimeout(dbPersistRef.current);
    try {
      const totalSeconds = log.reduce((a, c) => a + (c.timeOnPage || 0), 0);
      const callsMade = log.filter(e => e.callMade).length;
      // Mark active session as completed
      if (activeSession?.id) {
        await ws.update("CallSession", activeSession.id, {
          is_active: false, completed_at: new Date().toISOString(),
          contacts_called: callsMade, total_seconds: totalSeconds, session_log: log,
          current_index: currentIndex, call_seconds: 0
        });
      } else {
        await ws.create("CallSession", {
          list_id: currentList.id, list_name: currentList.name,
          contacts_total: contacts.length, contacts_called: callsMade,
          total_seconds: totalSeconds, session_log: log,
          started_at: new Date(Date.now() - totalSeconds * 1000).toISOString(),
          completed_at: new Date().toISOString(),
          is_active: false, completion_number: (currentList.completion_count || 0) + 1,
          current_index: 0, call_seconds: 0
        });
      }

      // Close any other active sessions for this list (abandoned runs)
      try {
        const allSess = await ws.filter("CallSession", { list_id: currentList.id }, "-completed_at", 50);
        await Promise.all((allSess || []).filter(s => s.is_active !== false && !s.completed_at && s.id !== activeSession?.id).map(s => ws.update("CallSession", s.id, { is_active: false, completed_at: new Date().toISOString() }).catch(() => {})));
      } catch (e) {}

      // Increment completion count on the list
      const newCompletionCount = (currentList.completion_count || 0) + 1;
      const now = new Date().toISOString();
      // Clear the position so the next round starts at the first contact.
      const listUpdates = { completion_count: newCompletionCount, last_active_date: now, contacts_called: log.length, last_contact_id: null, current_index: 0 };
      if (newCompletionCount >= 3) {
        listUpdates.status = "completed";
        listUpdates.completed_at = now;
      }
      await ws.update("CallListGroup", currentList.id, listUpdates);

      // Clear localStorage progress
      localStorage.removeItem("callSessionProgress_" + currentList.id);

      setSessionStarted(false);
      loadCallLists();
    } catch (e) { console.error("Error completing list:", e); }
  };

  const advanceToNext = () => {
    const live = currentCallLogRef.current || currentCallLog;
    const entry = { ...live, timeOnPage: callSeconds, spokenTo: live?.spokenTo || false, callMade: live?.callMade || false, timestamp: new Date().toISOString() };
    const newLog = [...sessionLog, entry];
    setSessionLog(newLog);
    // Only count stats for entries where a call was actually made
    if (entry.callMade) updateAverages(callSeconds);

    if (currentContact?.id && entry.callMade) {
      if (live?.spokenTo) runCallSpokeToAutomations(currentContact.id).catch(() => {});
      // Left VM already enrolled them the moment the button was pressed.
      else if (live?.leftVM) { /* handled at press */ }
      else if (live?.leftMessage) runCallVoicemailAutomations(currentContact.id).catch(() => {});
      else runCallNoAnswerAutomations(currentContact.id).catch(() => {});
    }

    if (currentIndex < contacts.length - 1) {
      const newIndex = currentIndex + 1;
      const nextContact = contacts[newIndex];
      if (currentList) {
        const pKey = "callSessionProgress_" + currentList.id;
        const progress = { sessionLog: newLog, currentIndex: newIndex, callSeconds: 0, speedRun, activeSessionId: activeSession?.id, savedAt: new Date().toISOString() };
        localStorage.setItem(pKey, JSON.stringify(progress));
      }
      setCurrentIndex(newIndex);
      setCallSeconds(0);
      if (speedRun?.autoCall && nextContact?.phone) setTimeout(() => triggerCall(nextContact.phone), 300);
      if (speedRun?.autoGoogleSearch && nextContact) setTimeout(() => openGoogleSearch(nextContact), 300);
      if (activeSession?.id) {
        const callsMade = newLog.filter(e => e.callMade).length;
        const totalSeconds = newLog.reduce((a, c) => a + (c.timeOnPage || 0), 0);
        ws.update("CallSession", activeSession.id, { current_index: newIndex, session_log: newLog, contacts_called: callsMade, total_seconds: totalSeconds, call_seconds: 0 }).catch(() => {});
        // Also stamp the position on the list so it survives the session being
        // closed out — the list remembers the last person dialed.
        ws.update("CallListGroup", currentList.id, { last_contact_id: contacts[newIndex]?.id || null, current_index: newIndex, last_active_date: new Date().toISOString() }).catch(() => {});
      }
    } else {
      completeListRun(newLog);
      setReportData({ listName: currentList?.name || "Call List", log: newLog });
      setShowReport(true);
    }
  };

  const handleEndSession = async () => {
    await persistSessionToDB();
    setSessionStarted(false);
    setView("lists");
    loadCallLists();
  };

  // Live "today's calls" = today's calls from every other session + this session's advances.
  const todayCallsLive = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    let n = 0;
    Object.values(sessionsByList).flat().forEach(s => {
      if (s.id === activeSession?.id) return;
      (s.session_log || []).forEach(e => { if (e.callMade && e.timestamp?.startsWith(today)) n++; });
    });
    return n + sessionLog.filter(e => e.callMade).length;
  }, [sessionsByList, activeSession?.id, sessionLog]);

  // Lists View
  if (view === "lists") {
    const totalContacts = callLists.reduce((a, l) => a + (l.total_contacts || 0), 0);
    const allSessionsFlat = Object.values(sessionsByList).flat();
    const totalCallsDB = allSessionsFlat.reduce((a, s) => a + (s.session_log?.filter(e => e.callMade).length || 0), 0);
    const stats = [
      { label: "Active Lists", value: callLists.length },
      { label: "Completed Lists", value: completedLists.length },
      { label: "Total Contacts", value: totalContacts },
      { label: "Total Calls", value: totalCallsDB },
      { label: "Today's Calls", value: todayStats?.callsMade || 0 },
    ];
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-2xl md:text-3xl font-syne font-bold">Call Lists</h1>
              <p className="text-muted-foreground text-sm mt-0.5">Create & manage your call lists</p>
            </div>
            <button onClick={() => setShowNewListMenu(true)} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90 shadow-lg shadow-primary/20">
              + New List
            </button>
          </div>

          <div className="flex gap-1 bg-muted rounded-xl p-1 w-fit">
            <button onClick={() => setListTab("lists")} className={`px-4 py-1.5 rounded-lg text-sm font-medium ${listTab === "lists" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Call Lists</button>
            <button onClick={() => setListTab("stats")} className={`px-4 py-1.5 rounded-lg text-sm font-medium ${listTab === "stats" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Statistics</button>
            <button onClick={() => setListTab("reports")} className={`px-4 py-1.5 rounded-lg text-sm font-medium ${listTab === "reports" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Reports</button>
          </div>

          {listTab === "lists" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {stats.map(s => (
                  <div key={s.label} className="bg-card border border-border rounded-xl p-3">
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="text-2xl font-syne font-bold">{s.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex gap-1 bg-muted rounded-xl p-1 w-fit">
                {[
                  { k: "active", label: "Active", count: callLists.length },
                  { k: "completed", label: "Completed", count: completedLists.length },
                  { k: "deleted", label: "Deleted", count: deletedLists.length },
                ].map(t => (
                  <button key={t.k} onClick={() => setListFilter(t.k)} className={`px-4 py-1.5 rounded-lg text-sm font-medium ${listFilter === t.k ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>{t.label} ({t.count})</button>
                ))}
              </div>

              {loading ? (
                <div className="text-center py-12"><Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" /></div>
              ) : (
                <CallListManager
                  lists={listFilter === "completed" ? completedLists : listFilter === "deleted" ? deletedLists : callLists}
                  sessionsByList={sessionsByList}
                  activeSessionByList={activeSessionByList}
                  onListSelect={handleSelectList}
                  onListDelete={handleDeleteList}
                  onViewStats={setViewStatsList}
                  onEdit={setEditList}
                  isLoading={loading}
                  emptyText={listFilter === "completed" ? "No completed call lists yet." : listFilter === "deleted" ? "No deleted call lists." : "No active call lists. Click \"+ New List\" to get started."}
                />
              )}
            </>
          )}
          {listTab === "stats" && <CallListStatistics />}
          {listTab === "reports" && <CallListReports />}

          {showNewListMenu && (
            <NewListMenu
              onClose={() => setShowNewListMenu(false)}
              onCreateEmpty={(list) => { setCallLists([list, ...callLists]); setShowNewListMenu(false); }}
              onImportCRM={() => { setShowNewListMenu(false); setShowCreateFromCRM(true); }}
              onPaste={() => { setShowNewListMenu(false); setShowPasteImport("paste"); }}
              onAI={() => { setShowNewListMenu(false); setShowPasteImport("ai"); }}
              onFile={() => { setShowNewListMenu(false); setShowFileImport(true); }}
            />
          )}
          {showPasteImport && <PasteImportModal initialTab={showPasteImport} onImported={() => loadCallLists()} onClose={() => setShowPasteImport(null)} />}
          {showFileImport && <ContactImportModal
            onImportComplete={async (createdContacts, sourceName) => {
              try {
                const newList = await ws.create("CallListGroup", {
                  name: sourceName || `Import ${new Date().toLocaleDateString()}`,
                  contact_ids: createdContacts.map(c => c.id),
                  total_contacts: createdContacts.length,
                  source: "import",
                  import_file_name: sourceName,
                  completion_count: 0,
                  is_trashed: false,
                });
                setCallLists([newList, ...callLists]);
              } catch (e) { console.error("Error creating list group:", e); }
            }}
            onClose={() => { setShowFileImport(false); loadCallLists(); }}
          />}
          {showCreateFromCRM && <CreateFromCRMModal onClose={() => setShowCreateFromCRM(false)} onCreate={(list) => { setCallLists([list, ...callLists]); setShowCreateFromCRM(false); handleSelectList(list); }} />}
          {showDuplicates && duplicates.length > 0 && <DuplicateResolveModal duplicates={duplicates} onClose={() => setShowDuplicates(false)} onResolved={() => { setShowDuplicates(false); setDuplicates([]); loadCallLists(); }} />}

          {viewStatsList && <CallListStatsModal list={viewStatsList} onClose={() => setViewStatsList(null)} />}
          {editList && <ListEditModal list={editList} onClose={() => setEditList(null)} onSaved={() => { setEditList(null); loadCallLists(); }} />}

          {showReport && reportData && (
            <CallReport log={reportData.log} listName={reportData.listName} listStats={listStats} overallStats={overallStats} contacts={contacts} onContactClick={(contactId) => navigate(`/add-lead?id=${contactId}`)} onClose={() => { setShowReport(false); setReportData(null); }} onRestart={() => { setShowReport(false); setReportData(null); }} />
          )}

          {showStartModal && startModalList && (
            <StartSessionModal
              listName={startModalList.name}
              runCount={startModalRunCount}
              contactCount={startModalContactCount}
              onConfirm={(options) => { setShowStartModal(false); setStartModalList(null); startInlineSession(startModalList, options); }}
              onCancel={() => { setShowStartModal(false); setStartModalList(null); }}
            />
          )}
        </div>
      </div>
    );
  }

  const listAvg = listStats.calls ? listStats.totalSeconds / listStats.calls : 0;
  const overallAvg = overallStats.calls ? overallStats.totalSeconds / overallStats.calls : 0;
  const sessionCallsDone = sessionLog.filter(e => e.callMade).length;
  const sessionTotalTime = sessionLog.filter(e => e.callMade).reduce((a, c) => a + (c.timeOnPage || 0), 0) + callSeconds;
  const goalProgress = Math.min((sessionCallsDone / 50) * 100, 100);

  // Calling View
  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <button onClick={handleEndSession} className="text-primary hover:underline text-sm font-medium mb-2">← Back to Lists</button>
            <h1 className="text-2xl md:text-3xl font-syne font-bold">{currentList?.name}</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {contacts.length} contacts · Run #{(currentList?.completion_count || 0) + 1}
              {activeSession && <span className="ml-2">· Resumed from {currentIndex}/{contacts.length}</span>}
            </p>
          </div>
          <button onClick={() => setShowRecording(true)} disabled={!currentContact} className="px-3 py-2 border border-border rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50 flex items-center gap-1"><Mic className="w-3.5 h-3.5" /> Upload Recording</button>
          <button onClick={handleEndSession} className="px-3 py-2 border border-border rounded-lg text-xs font-medium hover:bg-muted">End Session</button>
        </div>

        <CallSessionBar
          callsMade={todayCallsLive}
          daysGoal={50}
          callSeconds={callSeconds}
          listAvg={listAvg}
          overallAvg={overallAvg}
          sessionCallsDone={sessionCallsDone}
          sessionTotalTime={sessionTotalTime}
          goalProgress={goalProgress}
          sessionMeetings={sessionLog.filter(e => e.meetingBooked).length}
          currentIndex={currentIndex}
          contactsLength={contacts.length}
          onPrev={() => { if (currentIndex > 0) { setCurrentIndex(currentIndex - 1); setCallSeconds(0); } }}
          onNext={() => advanceToNext()}
          onSpokeTo={() => { handleLogAction({ type: "spoken_to" }); if (currentContact) { const now = new Date().toISOString(); const log = [...(currentContact.activity_log || []), { type: "call", timestamp: now, note: "Spoke to contact" }]; updateContact({ activity_log: log, spoken_to_count: (currentContact.spoken_to_count || 0) + 1, last_activity: now }); if (currentContact.email) base44.functions.invoke("postCallFollowUp", { contactId: currentContact.id, callNote: "Spoke to contact" }).catch(() => {}); } advanceToNext(); }}
        />

        <div>
          {currentContact ? (
            <AddLead
              embedded
              embeddedContactId={currentContact.id}
              embeddedCallSeconds={callSeconds}
              onEmbeddedLog={handleLogAction}
              onEmbeddedAdvance={advanceToNext}
            />
          ) : (
            <div className="bg-card rounded-2xl p-12 text-center border border-border">
              <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" />
              <h2 className="text-2xl font-syne font-bold mb-2">All Done! 🎉</h2>
              <p className="text-muted-foreground mb-4">You've completed all contacts in this list.</p>
              <button onClick={() => { setReportData({ listName: currentList?.name || "Call List", log: sessionLog }); setShowReport(true); }} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 mr-2">View Report</button>
              <button onClick={handleEndSession} className="px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Back to Lists</button>
            </div>
          )}
        </div>
      </div>

      {showMeetingModal && currentContact && (
        <MeetingBookingModal
          lead={currentContact}
          onClose={() => setShowMeetingModal(false)}
          onSave={() => {
            const now = new Date().toISOString();
            const log = [...(currentContact.activity_log || []), { type: "meeting", timestamp: now, note: "Meeting scheduled" }];
            const history = [...(currentContact.call_history || []), { timestamp: now, note: "Meeting scheduled", phase_before: currentContact.pipeline_phase, phase_after: "Meeting Set" }];
            updateContact({ activity_log: log, call_history: history, meetings_count: (currentContact.meetings_count || 0) + 1, pipeline_phase: "Meeting Set", last_activity: now });
            handleLogAction({ type: "meeting" });
            setShowMeetingModal(false);
            loadTodayStats();
          }}
        />
      )}

      {showDuplicates && duplicates.length > 0 && (
        <DuplicateResolveModal duplicates={duplicates} onClose={() => setShowDuplicates(false)} onResolved={() => { setShowDuplicates(false); setDuplicates([]); }} />
      )}

      {showReport && reportData && (
        <CallReport
          log={reportData.log || sessionLog}
          listName={currentList?.name || reportData?.listName || "Call List"}
          listStats={listStats}
          overallStats={overallStats}
          contacts={contacts}
          onContactClick={(contactId) => navigate(`/add-lead?id=${contactId}`)}
          onClose={() => { setShowReport(false); setReportData(null); }}
          onRestart={() => { setShowReport(false); setReportData(null); }}
        />
      )}

      {showRecording && currentContact && (
        <CallRecordingModal contact={currentContact} onClose={() => setShowRecording(false)} />
      )}

    </div>
  );
}