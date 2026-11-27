import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Plus, Search, Filter, Eye, Trash2, Users, CopyX, X, Upload, RefreshCw, Phone, MapPin, Voicemail, MessageSquare, PhoneCall, LayoutGrid, List, Building2, User as UserIcon, Mail, Globe, Calendar, ListTodo, CheckSquare, Square, Edit3, Tag, Star, Clock, Phone as PhoneIcon, Download, Ban, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from "lucide-react";
import ContactImportModal from "../components/ContactImportModal";
import OdooSyncModal from "../components/OdooSyncModal";
import SyncPreviewModal from "../components/SyncPreviewModal";
import SortableHeader from "../components/contacts/SortableHeader";
import BatchEditModal from "../components/contacts/BatchEditModal";
import CheckboxFilter from "../components/contacts/CheckboxFilter";
import ColumnManager from "../components/contacts/ColumnManager";
import SavedFilters, { getDefaultPreset } from "../components/contacts/SavedFilters";
import DuplicatesModal from "../components/contacts/DuplicatesModal";
import { logAction } from "@/lib/auditLog";
import { getGoogleVoiceCallUrl } from "@/lib/businessSettings";
import CommunicationActions from "@/components/comm/CommunicationActions";
import { fetchAllContacts, normPhone } from "@/lib/allContacts";
import { mergeContacts } from "@/lib/contactMerge";
import { ALL_COLUMNS, DEFAULT_VIEW, getViewConfig, saveViewConfig, getActiveView, setActiveView, saveCurrentLayout, getCurrentLayout } from "@/lib/contactColumns";

const PRIORITIES = ["low", "medium", "high", "decision_maker"];
const STATUSES = ["New", "Called", "Interested", "Meeting Set", "Proposal", "Negotiation", "Won", "Lost"];
const RELATIONSHIPS = ["Member", "Business", "Sponsor", "Partner", "Volunteer", "Vendor", "Photographer", "Media", "Other"];
const SOURCES = ["odoo", "import", "referral", "linkedin", "ads", "manual"];
const ACTIVITIES = ["meetings", "emails", "todo", "callback", "sequence", "left_vm", "left_message", "not_interested", "not_good_fit"];
const ACTIVITY_LABELS = { meetings: "Has Meetings", emails: "Has Emails", todo: "On To-Do", callback: "Has Call-Back", sequence: "In Sequence", left_vm: "Left Voicemail", left_message: "Left Message", not_interested: "Not Interested", not_good_fit: "Not a Good Fit" };
const SOURCE_LABELS = { odoo: "From Odoo", import: "Imported", referral: "Referral", linkedin: "LinkedIn", ads: "Ads (Meta/Google)", manual: "Manual / None" };
const EDITED_FILTERS = ["today", "week", "month", "older", "never"];
const EDITED_LABELS = { today: "Today", week: "This Week", month: "This Month", older: "30+ Days Ago", never: "Never" };
const toArray = v => Array.isArray(v) ? v : (v ? [v] : []);

const DUE_ACTIVITIES = [
  "upcoming_calls", "due_today_calls", "past_due_calls",
  "upcoming_texts", "past_due_texts",
  "upcoming_meetings", "due_today_meetings", "past_due_meetings",
  "upcoming_tasks", "due_today_tasks", "past_due_tasks",
  "past_due_other",
];
const DUE_ACTIVITY_LABELS = {
  upcoming_calls: "📅 Upcoming Calls", due_today_calls: "📌 Due Today: Calls", past_due_calls: "⚠️ Past Due Calls",
  upcoming_texts: "📅 Upcoming Texts", past_due_texts: "⚠️ Past Due Texts",
  upcoming_meetings: "📅 Upcoming Meetings", due_today_meetings: "📌 Due Today: Meetings", past_due_meetings: "⚠️ Past Due Meetings",
  upcoming_tasks: "📅 Upcoming Tasks", due_today_tasks: "📌 Due Today: Tasks", past_due_tasks: "⚠️ Past Due Tasks",
  past_due_other: "⚠️ Past Due Other",
};

export default function Contacts() {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [contacts, setContacts] = useState([]);
  const [filteredContacts, setFilteredContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gmailSyncing, setGmailSyncing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Multi-select filter state (Sets)
  const [priorityFilters, setPriorityFilters] = useState(new Set());
  const [statusFilters, setStatusFilters] = useState(new Set());
  const [groupFilters, setGroupFilters] = useState(new Set());
  const [activityFilters, setActivityFilters] = useState(new Set());
  const [relationshipFilters, setRelationshipFilters] = useState(new Set());
  const [categoryFilters, setCategoryFilters] = useState(new Set());
  const [sourceFilters, setSourceFilters] = useState(new Set());
  const [callListFilters, setCallListFilters] = useState(new Set());
  const [editedFilters, setEditedFilters] = useState(new Set());
  const [tagFilters, setTagFilters] = useState(new Set());
  const [industryFilters, setIndustryFilters] = useState(new Set());
  const [subIndustryFilters, setSubIndustryFilters] = useState(new Set());
  const [serviceFilters, setServiceFilters] = useState(new Set());
  const [callStatusFilters, setCallStatusFilters] = useState(new Set());
  const [dncFilters, setDncFilters] = useState(new Set());
  const [locationTypeFilters, setLocationTypeFilters] = useState(new Set());
  const [dueActivityFilters, setDueActivityFilters] = useState(new Set());

  const [groups, setGroups] = useState([]);
  const [todoContactIds, setTodoContactIds] = useState(new Set());
  const [callListContactIds, setCallListContactIds] = useState(new Set());
  const [contactsMap, setContactsMap] = useState({});
  const [lostContactIds, setLostContactIds] = useState(new Set());
  const [dueActivityMap, setDueActivityMap] = useState({});

  const [showDuplicates, setShowDuplicates] = useState(false);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [selectedDupIds, setSelectedDupIds] = useState(new Set());
  const [viewMode, setViewMode] = useState("list");
  const [showImport, setShowImport] = useState(false);
  const [stretched, setStretched] = useState(false);
  const [syncPreview, setSyncPreview] = useState(null);
  const [showOdoo, setShowOdoo] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState("");

  // Sorting — default: newest contacts first (chronological)
  const [sortField, setSortField] = useState("created_date");
  const [sortDir, setSortDir] = useState("desc");

  // Batch selection
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBatchEdit, setShowBatchEdit] = useState(false);

  // Column management — the saved Default layout wins; fall back to the
  // auto-persisted layout, then the saved view
  const [activeViewName, setActiveViewName] = useState(getActiveView());
  const _defaultPreset = getDefaultPreset();
  const _initialLayout = (_defaultPreset?._columns?.length ? { columns: _defaultPreset._columns, widths: _defaultPreset._widths || {} } : null) || getCurrentLayout();
  const [columns, setColumns] = useState(_initialLayout?.columns || getViewConfig(activeViewName).columns);
  const [colWidths, setColWidths] = useState(_initialLayout?.widths || getViewConfig(activeViewName).widths || {});
  const [dragCol, setDragCol] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [density, setDensity] = useState("md");
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const tableScrollRef = useRef(null);

  // Pagination — render only a subset to keep the DOM fast
  const totalPages = Math.ceil(filteredContacts.length / pageSize);
  const safePage = Math.min(currentPage, totalPages || 1);
  const paginatedContacts = filteredContacts.slice((safePage - 1) * pageSize, safePage * pageSize);

  // Auto-persist column layout (visibility + widths) so adjustments survive reloads
  useEffect(() => {
    saveCurrentLayout(columns, colWidths);
  }, [columns, colWidths]);

  // Reset to page 1 when filters or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, priorityFilters, statusFilters, groupFilters, activityFilters, dueActivityFilters, relationshipFilters, categoryFilters, sourceFilters, callListFilters, editedFilters, tagFilters, industryFilters, subIndustryFilters, serviceFilters, callStatusFilters, dncFilters, locationTypeFilters, sortField, sortDir]);

  // Helper to toggle a value in a Set
  const toggleInSet = (setter) => (value) => {
    setter(prev => { const n = new Set(prev); n.has(value) ? n.delete(value) : n.add(value); return n; });
  };

  // Checks EVERY contact (the page list stops at 2,000, which hid older duplicates).
  const findDuplicates = async () => {
    const all = ws.isTeamMode ? contacts : await fetchAllContacts();
    setDuplicateGroups(findRemainingDuplicates(all));
    setSelectedDupIds(new Set());
    setShowDuplicates(true);
  };

  const findRemainingDuplicates = (allContacts) => {
    const phoneMap = new Map();
    const nameMap = new Map();
    allContacts.forEach(c => {
      [c.phone, c.mobile, c.phone_secondary].filter(Boolean).forEach(p => {
        const norm = normPhone(p);
        if (norm.length < 7) return;
        if (!phoneMap.has(norm)) phoneMap.set(norm, []);
        if (!phoneMap.get(norm).find(x => x.id === c.id)) phoneMap.get(norm).push(c);
      });
      const name = (c.name || "").trim().toLowerCase();
      if (name.length < 2) return;
      if (!nameMap.has(name)) nameMap.set(name, []);
      if (!nameMap.get(name).find(x => x.id === c.id)) nameMap.get(name).push(c);
    });
    const areRelated = (a, b) => (a.related_contact_ids || []).includes(b.id) || (b.related_contact_ids || []).includes(a.id);
    const groups = [];
    phoneMap.forEach((cs, p) => {
      if (cs.length < 2) return;
      const filtered = cs.filter(c => cs.some(o => o.id !== c.id && !areRelated(c, o)));
      if (filtered.length >= 2) groups.push({ matchType: "phone", matchValue: p, contacts: filtered });
    });
    nameMap.forEach((cs, n) => {
      if (cs.length < 2) return;
      const filtered = cs.filter(c => cs.some(o => o.id !== c.id && !areRelated(c, o)));
      if (filtered.length >= 2) groups.push({ matchType: "name", matchValue: cs[0].name, contacts: filtered });
    });
    return groups;
  };

  const mergeAllDuplicates = async () => {
    if (!duplicateGroups.length || !confirm(`Merge all ${duplicateGroups.length} duplicate groups? Each group will be combined into one contact.`)) return;
    setMerging(true);
    try {
      // A contact can sit in a phone group AND a name group — once merged away
      // it's skipped so a later group never touches a deleted record.
      const gone = new Set();
      for (let i = 0; i < duplicateGroups.length; i++) {
        const group = duplicateGroups[i];
        setMergeProgress(`Merging group ${i + 1} of ${duplicateGroups.length}...`);
        const toMerge = group.contacts.filter(c => !gone.has(c.id));
        if (toMerge.length < 2) continue;
        const keepId = await mergeContacts(toMerge);
        toMerge.forEach(c => { if (c.id !== keepId) gone.add(c.id); });
      }
      setMergeProgress("Reloading contacts...");
      let allContacts = ws.isTeamMode ? await ws.list("Contact", "-last_activity", 5000) : await fetchAllContacts();
      setContacts(allContacts || []);
      setMergeProgress("Checking for remaining duplicates...");
      const remaining = findRemainingDuplicates(allContacts);
      setDuplicateGroups(remaining);
      setSelectedDupIds(new Set());
      setMergeProgress("");
      setMerging(false);
      if (remaining.length === 0) setShowDuplicates(false);
    } catch (err) {
      console.error("Error merging all:", err);
      setMergeProgress("Error: " + (err?.message || "failed to merge"));
      setMerging(false);
    }
  };

  const toggleDup = (id) => setSelectedDupIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const bulkDeleteDuplicates = async () => {
    const ids = [...selectedDupIds];
    if (!ids.length || !confirm(`Delete ${ids.length} contacts?`)) return;
    try {
      await Promise.all(ids.map(id => base44.entities.Contact.delete(id)));
      setContacts(prev => prev.filter(c => !ids.includes(c.id)));
      setDuplicateGroups(prev => prev.map(g => ({ ...g, contacts: g.contacts.filter(c => !ids.includes(c.id)) })).filter(g => g.contacts.length > 1));
      setSelectedDupIds(new Set());
    } catch (err) { console.error("Error deleting:", err); }
  };

  const mergeDuplicates = async () => {
    const ids = [...selectedDupIds];
    if (ids.length < 2 || !confirm(`Merge ${ids.length} contacts into one? The others will be deleted.`)) return;
    const pool = duplicateGroups.flatMap(g => g.contacts);
    const toMerge = ids.map(id => pool.find(c => c.id === id) || contacts.find(c => c.id === id)).filter(Boolean);
    try {
      await mergeContacts(toMerge);
      setSelectedDupIds(new Set());
      setShowDuplicates(false);
      await reload();
    } catch (err) { console.error("Error merging:", err); }
  };

  const deleteSingleDuplicate = async (id) => {
    if (!confirm("Delete this contact?")) return;
    try {
      await base44.entities.Contact.delete(id);
      setContacts(prev => prev.filter(c => c.id !== id));
      setDuplicateGroups(prev => prev.map(g => ({ ...g, contacts: g.contacts.filter(c => c.id !== id) })).filter(g => g.contacts.length > 1));
    } catch (err) { console.error("Error deleting:", err); }
  };

  const mergeGroup = async (group) => {
    const toMerge = group.contacts;
    if (toMerge.length < 2) return;
    if (!confirm(`Merge ${toMerge.length} contacts in this group into one?`)) return;
    setMerging(true);
    setMergeProgress("Merging group...");
    try {
      const keepId = await mergeContacts(toMerge);
      const goneIds = toMerge.map(c => c.id).filter(id => id !== keepId);
      setDuplicateGroups(prev => prev.filter(g => g !== group).map(g => ({ ...g, contacts: g.contacts.filter(c => !goneIds.includes(c.id)) })).filter(g => g.contacts.length > 1));
      await reload();
    } catch (err) { console.error("Error merging group:", err); }
    finally { setMerging(false); setMergeProgress(""); }
  };

  const mergeAsBranches = async (group) => {
    const hqContact = group.contacts.find(c => c.company_location_type === "hq") || group.contacts.find(c => c.is_company) || group.contacts[0];
    const branchContacts = group.contacts.filter(c => c.id !== hqContact.id);
    if (!branchContacts.length) return;
    if (!confirm(`Link ${branchContacts.length} contacts as branches of "${hqContact.name}" (HQ)? They will remain as separate contacts linked to the HQ.`)) return;
    setMerging(true);
    setMergeProgress("Linking branches...");
    try {
      const newRelatedIds = [...new Set([...(hqContact.related_contact_ids || []), ...branchContacts.map(c => c.id)])];
      await base44.entities.Contact.update(hqContact.id, { related_contact_ids: newRelatedIds, company_location_type: "hq" });
      await Promise.all(branchContacts.map(c =>
        base44.entities.Contact.update(c.id, {
          company_location_type: "branch",
          related_contact_ids: [...new Set([...(c.related_contact_ids || []), hqContact.id])],
        })
      ));
      setDuplicateGroups(prev => prev.filter(g => g !== group));
      await reload();
    } catch (err) { console.error("Error merging as branches:", err); }
    finally { setMerging(false); setMergeProgress(""); }
  };

  const setLocationType = async (contactId, type) => {
    const contact = contacts.find(c => c.id === contactId);
    if (!contact) return;
    const newType = contact.company_location_type === type ? "" : type;
    try {
      await base44.entities.Contact.update(contactId, { company_location_type: newType });
      setContacts(prev => prev.map(c => c.id === contactId ? { ...c, company_location_type: newType } : c));
      setDuplicateGroups(prev => prev.map(g => ({
        ...g,
        contacts: g.contacts.map(c => c.id === contactId ? { ...c, company_location_type: newType } : c),
      })));
    } catch (err) { console.error("Error setting location type:", err); }
  };

  const skipGroup = (group) => {
    setDuplicateGroups(prev => prev.filter(g => g !== group));
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        let allContacts = await ws.list("Contact", "-last_activity", 5000);
        const [groupsData, todosData, callListsData, oppsData, eventsData, activitiesData] = await Promise.all([
          ws.list("ContactGroup", "-updated_date", 100),
          ws.list("TodoItem", "-updated_date", 2000),
          ws.list("CallListGroup", "-updated_date", 200),
          ws.list("Opportunity", "-updated_date", 2000),
          ws.list("CalendarEvent", "-updated_date", 2000).catch(() => []),
          ws.list("Activity", "-updated_date", 10000).catch(() => []),
        ]);
        setContacts(allContacts);
        setContactsMap(Object.fromEntries(allContacts.map(c => [c.id, c])));
        setGroups(groupsData || []);
        setTodoContactIds(new Set((todosData || []).map(t => t.contact_id).filter(Boolean)));
        const clIds = new Set();
        (callListsData || []).forEach(cl => (cl.contact_ids || []).forEach(id => clIds.add(id)));
        setCallListContactIds(clIds);

        // Build due-activity map for filtering by upcoming/due today/past due
        const nowDate = new Date();
        const todayStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}-${String(nowDate.getDate()).padStart(2, "0")}`;
        const fmtLocal = (iso) => { if (!iso) return ""; const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
        const dueMap = {};
        const addDue = (cid, type, dateStr) => {
          if (!cid || !dateStr) return;
          if (!dueMap[cid]) dueMap[cid] = {};
          const dateOnly = fmtLocal(dateStr);
          const dt = new Date(dateStr);
          if (dateOnly === todayStr) dueMap[cid][`due_today_${type}`] = true;
          else if (dt > nowDate) dueMap[cid][`upcoming_${type}`] = true;
          else dueMap[cid][`past_due_${type}`] = true;
        };
        (eventsData || []).forEach(e => {
          if (e.status === "cancelled" || e.status === "completed") return;
          const dateStr = e.date ? `${e.date}T${e.time || "09:00"}` : null;
          const type = (e.type === "Call") ? "calls" : (e.type === "Meeting" || e.type === "Demo") ? "meetings" : (e.type === "Task") ? "tasks" : "other";
          addDue(e.contact_id, type, dateStr);
        });
        (todosData || []).forEach(t => {
          if (t.status === "completed" || t.status === "cancelled") return;
          addDue(t.contact_id, "tasks", t.due_date);
        });
        (activitiesData || []).forEach(a => {
          if (a.status === "completed" || a.status === "cancelled") return;
          const type = a.type === "call" ? "calls" : a.type === "whatsapp" ? "texts" : a.type === "meeting" ? "meetings" : a.type === "task" ? "tasks" : "other";
          addDue(a.contact_id, type, a.due_date);
        });
        (allContacts || []).forEach(c => {
          if (c.followup_date) addDue(c.id, "calls", c.followup_date);
        });
        setDueActivityMap(dueMap);
        // Find contacts that have ANY opportunity in Lost status — used to show phone in red
        const lostIds = new Set();
        (oppsData || []).forEach(o => {
          if (o.status === "lost" || (o.pipeline_stage || "").toLowerCase() === "lost") {
            if (o.contact_id) lostIds.add(o.contact_id);
            if (o.lead_id) lostIds.add(o.lead_id);
          }
        });
        setLostContactIds(lostIds);
      } catch (err) {
        console.error("Error loading contacts:", err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [ws.isTeamMode]);

  // Filter & search & sort
  useEffect(() => {
    let filtered = contacts;

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      // Search every field on the contact card — strings, numbers, tag arrays,
      // and nested objects (business hours). Heavy activity feeds are skipped.
      const SKIP_SEARCH = ["id", "created_by_id", "odoo_id", "activity_log", "call_history", "media_files"];
      const matches = (v) => {
        if (v == null) return false;
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v).toLowerCase().includes(term);
        if (Array.isArray(v)) return v.some(x => matches(x));
        if (typeof v === "object") return Object.values(v).some(x => matches(x));
        return false;
      };
      filtered = filtered.filter(c => Object.entries(c).some(([k, v]) => !SKIP_SEARCH.includes(k) && matches(v)));
    }

    if (tagFilters.size > 0) {
      filtered = filtered.filter(c => (c.tags || []).some(t => [...tagFilters].some(tf => t.toLowerCase().includes(tf.toLowerCase()))));
    }

    if (industryFilters.size > 0) {
      filtered = filtered.filter(c => (c.industries || []).some(i => industryFilters.has(i)));
    }

    if (subIndustryFilters.size > 0) {
      filtered = filtered.filter(c => toArray(c.sub_industry).some(s => subIndustryFilters.has(s)));
    }

    if (serviceFilters.size > 0) {
      filtered = filtered.filter(c => (c.services || []).some(s => serviceFilters.has(s)));
    }

    if (callStatusFilters.size > 0) {
      filtered = filtered.filter(c => callStatusFilters.has(c.call_list_status || "pending"));
    }

    if (dncFilters.size > 0) {
      filtered = filtered.filter(c => (dncFilters.has("dnc") ? !!c.do_not_call : !c.do_not_call));
    }

    if (relationshipFilters.size > 0) {
      filtered = filtered.filter(c => (c.relationship_types || []).some(r => relationshipFilters.has(r)));
    }

    if (priorityFilters.size > 0) {
      filtered = filtered.filter(c => priorityFilters.has(c.priority));
    }

    if (statusFilters.size > 0) {
      filtered = filtered.filter(c => statusFilters.has(c.pipeline_phase));
    }

    if (groupFilters.size > 0) {
      filtered = filtered.filter(c => c.group_ids?.some(gid => groupFilters.has(gid)));
    }

    if (categoryFilters.size > 0) {
      filtered = filtered.filter(c => categoryFilters.has((c.category || "").toLowerCase()));
    }

    if (sourceFilters.size > 0) {
      filtered = filtered.filter(c => {
        return [...sourceFilters].some(sf => {
          switch (sf) {
            case "odoo": return !!c.odoo_id;
            case "import": return (c.source || "").toLowerCase().includes("import") || c.source === "Website";
            case "referral": return (c.source || "").toLowerCase().includes("referral");
            case "manual": return !c.source || c.source === "manual";
            case "linkedin": return (c.source || "").toLowerCase().includes("linkedin");
            case "ads": return ["Meta Ads", "Google Ads"].includes(c.source);
            default: return false;
          }
        });
      });
    }

    if (callListFilters.size > 0) {
      filtered = filtered.filter(c => {
        const inList = callListContactIds.has(c.id);
        return (callListFilters.has("in_list") && inList) || (callListFilters.has("not_in_list") && !inList);
      });
    }

    if (editedFilters.size > 0) {
      const now = new Date();
      filtered = filtered.filter(c => {
        if (!c.updated_date) return editedFilters.has("never");
        const d = new Date(c.updated_date);
        const diffDays = (now - d) / (1000 * 60 * 60 * 24);
        return [...editedFilters].some(ef => {
          switch (ef) {
            case "today": return diffDays < 1;
            case "week": return diffDays < 7;
            case "month": return diffDays < 30;
            case "older": return diffDays >= 30;
            case "never": return false;
            default: return false;
          }
        });
      });
    }

    if (activityFilters.size > 0) {
      filtered = filtered.filter(c => {
        return [...activityFilters].some(af => {
          switch (af) {
            case "meetings": return (c.meetings_count || 0) > 0;
            case "emails": return (c.emails_count || 0) > 0;
            case "todo": return todoContactIds.has(c.id);
            case "callback": return !!c.followup_date;
            case "sequence": return (c.tags || []).some(t => t.startsWith("sequence:"));
            case "left_vm": return (c.left_vm_count || 0) > 0;
            case "left_message": return (c.left_message_count || 0) > 0;
            case "not_interested": return (c.tags || []).includes("Not Interested");
            case "not_good_fit": return (c.tags || []).includes("Not a Good Fit");
            default: return false;
          }
        });
      });
    }

    if (locationTypeFilters.size > 0) {
      filtered = filtered.filter(c => {
        return [...locationTypeFilters].some(lt => {
          if (lt === "hq") return c.company_location_type === "hq";
          if (lt === "branch") return c.company_location_type === "branch";
          if (lt === "none") return !c.company_location_type;
          return false;
        });
      });
    }

    if (dueActivityFilters.size > 0) {
      filtered = filtered.filter(c => {
        const due = dueActivityMap[c.id] || {};
        return [...dueActivityFilters].some(f => due[f]);
      });
    }

    // Sort
    const getSortVal = (c) => {
      switch (sortField) {
        case "name": return (c.name || "").toLowerCase();
        case "type": return c.is_company ? "company" : "person";
        case "phone": return c.phone || c.mobile || "";
        case "email": return c.email || "";
        case "location": return [c.city, c.state].filter(Boolean).join(", ").toLowerCase();
        case "industry": return (c.call_list_industry || (c.industries || []).join(", ") || "").toLowerCase();
        case "last_activity": return c.last_activity || c.updated_date || "";
        case "created_date": return c.created_date || "";
        case "created_method": return c.created_method || "manual";
        case "pipeline_phase": return c.pipeline_phase || "";
        case "company_location_type": return c.company_location_type || "";
        default: { const v = c[sortField]; return typeof v === "number" ? v : Array.isArray(v) ? v.join(", ").toLowerCase() : String(v ?? "").toLowerCase(); }
      }
    };
    filtered = [...filtered].sort((a, b) => {
      const va = getSortVal(a);
      const vb = getSortVal(b);
      if (!va && !vb) return 0;
      if (!va) return 1;
      if (!vb) return -1;
      return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
    });

    setFilteredContacts(filtered);
  }, [contacts, searchTerm, priorityFilters, statusFilters, groupFilters, activityFilters, dueActivityFilters, dueActivityMap, todoContactIds, tagFilters, industryFilters, subIndustryFilters, serviceFilters, callStatusFilters, dncFilters, relationshipFilters, categoryFilters, sourceFilters, callListFilters, editedFilters, callListContactIds, locationTypeFilters, sortField, sortDir]);

  const reload = async () => {
    const allContacts = ws.isTeamMode ? await ws.list("Contact", "-last_activity", 5000) : await fetchAllContacts();
    setContacts(allContacts || []);
    setContactsMap(Object.fromEntries((allContacts || []).map(c => [c.id, c])));
  };

  const getStatusColor = (phase) => {
    const colors = {
      "New": "bg-gray-100 text-gray-800",
      "Called": "bg-blue-100 text-blue-800",
      "Interested": "bg-purple-100 text-purple-800",
      "Meeting Set": "bg-green-100 text-green-800",
      "Proposal": "bg-orange-100 text-orange-800",
      "Negotiation": "bg-pink-100 text-pink-800",
      "Won": "bg-emerald-100 text-emerald-800",
      "Lost": "bg-red-100 text-red-800"
    };
    return colors[phase] || "bg-gray-100 text-gray-800";
  };

  const handleDelete = async (id) => {
    if (confirm("Delete this contact?")) {
      try {
        const contact = contacts.find(c => c.id === id);
        await base44.entities.Contact.delete(id);
        setContacts(contacts.filter(c => c.id !== id));
        logAction("contact_delete", "Contact", id, contact?.name, `Deleted contact: ${contact?.name || id}`);
      } catch (err) {
        console.error("Error deleting:", err);
      }
    }
  };

  const handleSort = (field) => {
    if (sortField === field) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
  };

  const toggleSelect = (id) => setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleSelectAll = () => {
    if (paginatedContacts.length > 0 && paginatedContacts.every(c => selectedIds.has(c.id))) {
      setSelectedIds(prev => { const n = new Set(prev); paginatedContacts.forEach(c => n.delete(c.id)); return n; });
    } else {
      setSelectedIds(prev => { const n = new Set(prev); paginatedContacts.forEach(c => n.add(c.id)); return n; });
    }
  };
  const clearSelection = () => setSelectedIds(new Set());

  const handleBatchDelete = async () => {
    const ids = [...selectedIds];
    if (!ids.length || !confirm(`Permanently delete ${ids.length} contact${ids.length > 1 ? "s" : ""}? This cannot be undone.`)) return;
    try {
      for (let i = 0; i < ids.length; i += 100) {
        await base44.entities.Contact.deleteMany({ id: { $in: ids.slice(i, i + 100) } });
      }
      setContacts(prev => prev.filter(c => !selectedIds.has(c.id)));
      logAction("batch_delete", "Contact", null, `${ids.length} contacts`, `Batch deleted ${ids.length} contacts`);
      setSelectedIds(new Set());
    } catch (err) { alert("Error: " + (err?.message || "failed")); }
  };

  const handleExportCSV = () => {
    const exportCols = columns.map(k => ALL_COLUMNS.find(c => c.key === k)).filter(c => c && c.key !== "select" && c.key !== "actions");
    const headers = exportCols.map(c => c.label);
    const rows = filteredContacts.map(contact =>
      exportCols.map(col => {
        switch (col.key) {
          case "type": return contact.is_company ? "Company" : "Person";
          case "company_location_type": return contact.company_location_type === "hq" ? "HQ" : contact.company_location_type === "branch" ? "Branch" : "";
          case "name": return contact.name || "";
          case "phone": return contact.phone || "";
          case "email": return contact.email || "";
          case "location": return [contact.city, contact.state].filter(Boolean).join(", ");
          case "industry": return contact.call_list_industry || (contact.industries || []).join(", ");
          case "source": return contact.source || "";
          case "website": return contact.website || "";
          case "priority": return contact.priority || "";
          case "pipeline_phase": return contact.pipeline_phase || "";
          case "tags": return (contact.tags || []).join("; ");
          case "stats": return `Meetings:${contact.meetings_count || 0} Emails:${contact.emails_count || 0} Calls:${contact.call_count || 0} VMs:${contact.left_vm_count || 0}`;
          case "relationship": return (contact.relationship_types || []).join("; ");
          case "company": return contact.company || "";
          case "last_activity": return contact.last_activity ? new Date(contact.last_activity).toLocaleDateString() : "";
          default: { const v = contact[col.key]; return Array.isArray(v) ? v.join("; ") : (v ?? ""); }
        }
      })
    );
    const csv = [headers, ...rows].map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contacts_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const syncGmail = async () => {
    setGmailSyncing(true);
    try {
      // Preview mode: fetch what WOULD be synced so the user can review before importing
      const res = await base44.functions.invoke("gmailSync", { maxResults: 25, preview: true });
      if (res.data?.preview) {
        setSyncPreview({ type: "gmail", data: res.data });
      } else if (res.data?.message) {
        alert(res.data.message);
      } else {
        alert("No inbox messages matched your contacts.");
      }
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || "Gmail sync failed — connect Gmail in Settings → Connected Accounts.");
    } finally { setGmailSyncing(false); }
  };

  const handleBatchEdit = async (payload) => {
    const ids = [...selectedIds];
    try {
      for (const id of ids) {
        const contact = contacts.find(c => c.id === id);
        if (!contact) continue;
        const update = {};
        if (payload.is_company !== undefined) update.is_company = payload.is_company;
        if (payload.priority) update.priority = payload.priority;
        if (payload.pipeline_phase) update.pipeline_phase = payload.pipeline_phase;
        if (payload.category) update.category = payload.category;
        if (payload.source) update.source = payload.source;
        if (payload.city) update.city = payload.city;
        if (payload.state) update.state = payload.state;
        if (payload.zip) update.zip = payload.zip;
        if (payload.phone) update.phone = payload.phone;
        if (payload.email) update.email = payload.email;
        if (payload.website) update.website = payload.website;
        if (payload.job_position) update.job_position = payload.job_position;
        if (payload.company) update.company = payload.company;
        if (payload.assigned_to) update.assigned_to = payload.assigned_to;
        if (payload.do_not_call !== undefined) update.do_not_call = payload.do_not_call;
        let relTypes = contact.relationship_types || [];
        if (payload.addRelationship) relTypes = [...new Set([...relTypes, payload.addRelationship])];
        if (payload.removeRelationship) relTypes = relTypes.filter(r => r !== payload.removeRelationship);
        if (payload.addRelationship || payload.removeRelationship) update.relationship_types = relTypes;
        let tags = contact.tags || [];
        if (payload.addTags?.length) tags = [...new Set([...tags, ...payload.addTags])];
        if (payload.removeTags?.length) tags = tags.filter(t => !payload.removeTags.includes(t));
        if (payload.addTags?.length || payload.removeTags?.length) update.tags = tags;
        await base44.entities.Contact.update(id, update);
      }
      await reload();
      logAction("batch_edit", "Contact", null, `${ids.length} contacts`, `Batch edited ${ids.length} contacts`);
      setSelectedIds(new Set());
      setShowBatchEdit(false);
    } catch (err) { alert("Error: " + (err?.message || "failed")); }
  };

  // Column management
  const toggleColumn = (key) => {
    setColumns(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };

  const handleResetToStandard = () => {
    setColumns([...DEFAULT_VIEW.columns]);
    setColWidths({});
    setActiveViewName("Standard");
    setActiveView("Standard");
  };

  const handleSaveCurrentView = (name) => {
    const filters = {
      searchTerm, sortField, sortDir,
      priorityFilters: [...priorityFilters],
      statusFilters: [...statusFilters],
      groupFilters: [...groupFilters],
      activityFilters: [...activityFilters],
      relationshipFilters: [...relationshipFilters],
      categoryFilters: [...categoryFilters],
      sourceFilters: [...sourceFilters],
      callListFilters: [...callListFilters],
      editedFilters: [...editedFilters],
      tagFilters: [...tagFilters],
      dueActivityFilters: [...dueActivityFilters],
      locationTypeFilters: [...locationTypeFilters],
    };
    saveViewConfig(name, { columns: [...columns], widths: { ...colWidths }, filters });
    setActiveViewName(name);
    setActiveView(name);
  };

  // Column resize — guard prevents the click (sort) from firing after a drag
  const resizingRef = useRef(false);
  const startResize = (e, colKey) => {
    e.preventDefault();
    e.stopPropagation();
    resizingRef.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const startX = e.clientX;
    const startWidth = colWidths[colKey] || ALL_COLUMNS.find(c => c.key === colKey)?.defaultWidth || 120;
    const onMove = (ev) => {
      ev.preventDefault();
      const clientX = ev.clientX ?? ev.touches?.[0]?.clientX ?? 0;
      const newWidth = Math.max(20, startWidth + (clientX - startX));
      setColWidths(prev => ({ ...prev, [colKey]: newWidth }));
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setTimeout(() => { resizingRef.current = false; }, 100);
    };
    // Listen on document for BOTH mouse and pointer events to cover all browsers/devices
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  };

  // Double-click resize handle → auto-fit column to widest content (Google Sheets style)
  const autoFitColumn = (colKey) => {
    const th = document.querySelector(`th[data-col="${colKey}"]`);
    if (!th) return;
    const table = th.closest("table");
    const columnIndex = Array.from(th.parentNode.children).indexOf(th);
    const cells = [th, ...document.querySelectorAll(`tbody tr td:nth-child(${columnIndex + 1})`)];
    // Temporarily switch to auto layout so scrollWidth reflects true content width
    const origLayout = table.style.tableLayout;
    table.style.tableLayout = "auto";
    let maxWidth = 0;
    cells.forEach(cell => {
      const oW = cell.style.whiteSpace;
      const oO = cell.style.overflow;
      const oWid = cell.style.width;
      cell.style.whiteSpace = "nowrap";
      cell.style.overflow = "visible";
      cell.style.width = "auto";
      const w = cell.scrollWidth;
      cell.style.whiteSpace = oW;
      cell.style.overflow = oO;
      cell.style.width = oWid;
      if (w > maxWidth) maxWidth = w;
    });
    table.style.tableLayout = origLayout;
    setColWidths(prev => ({ ...prev, [colKey]: Math.min(Math.max(maxWidth + 16, 40), 600) }));
  };

  // Column reorder via HTML5 drag-and-drop
  const handleDragStart = (e, colKey) => {
    setDragCol(colKey);
    e.dataTransfer.effectAllowed = "move";
  };
  const handleDragOver = (e, colKey) => {
    e.preventDefault();
    if (dragCol && dragCol !== colKey) setDragOverCol(colKey);
  };
  const handleDrop = (e, targetCol) => {
    e.preventDefault();
    if (!dragCol || dragCol === targetCol) { setDragCol(null); setDragOverCol(null); return; }
    setColumns(prev => {
      const arr = [...prev];
      const fromIdx = arr.indexOf(dragCol);
      const toIdx = arr.indexOf(targetCol);
      arr.splice(fromIdx, 1);
      arr.splice(toIdx, 0, dragCol);
      return arr;
    });
    setDragCol(null);
    setDragOverCol(null);
  };

  // Get associated contact name
  const getAssociatedContactName = (contact) => {
    if (contact.display_contact_id && contactsMap[contact.display_contact_id]) {
      return contactsMap[contact.display_contact_id].name;
    }
    if (contact.related_contact_ids?.length > 0) {
      const firstId = contact.related_contact_ids[0];
      if (contactsMap[firstId]) return contactsMap[firstId].name;
    }
    if (contact.account_id && contactsMap[contact.account_id]) {
      return contactsMap[contact.account_id].name;
    }
    return null;
  };

  // Filter option builders
  const allTags = [...new Set(contacts.flatMap(c => c.tags || []))].sort();
  const allCategories = [...new Set(contacts.map(c => c.category).filter(Boolean))].sort();
  const allIndustries = [...new Set(contacts.flatMap(c => c.industries || []).filter(Boolean))].sort();
  const allSubIndustries = [...new Set(contacts.flatMap(c => (c.sub_industry || "").split(",").map(s => s.trim()).filter(Boolean)))].sort();
  const allServices = [...new Set(contacts.flatMap(c => c.services || []).filter(Boolean))].sort();

  const totalActiveFilters = priorityFilters.size + statusFilters.size + groupFilters.size + activityFilters.size + dueActivityFilters.size + relationshipFilters.size + categoryFilters.size + sourceFilters.size + callListFilters.size + editedFilters.size + tagFilters.size + industryFilters.size + subIndustryFilters.size + serviceFilters.size + callStatusFilters.size + dncFilters.size + locationTypeFilters.size;

  const clearAllFilters = () => {
    setPriorityFilters(new Set());
    setStatusFilters(new Set());
    setGroupFilters(new Set());
    setActivityFilters(new Set());
    setDueActivityFilters(new Set());
    setRelationshipFilters(new Set());
    setCategoryFilters(new Set());
    setSourceFilters(new Set());
    setCallListFilters(new Set());
    setEditedFilters(new Set());
    setTagFilters(new Set());
    setLocationTypeFilters(new Set());
    setIndustryFilters(new Set());
    setSubIndustryFilters(new Set());
    setServiceFilters(new Set());
    setCallStatusFilters(new Set());
    setDncFilters(new Set());
  };

  const currentFilters = {
    searchTerm, sortField, sortDir,
    priorityFilters: [...priorityFilters],
    statusFilters: [...statusFilters],
    groupFilters: [...groupFilters],
    activityFilters: [...activityFilters],
    dueActivityFilters: [...dueActivityFilters],
    relationshipFilters: [...relationshipFilters],
    categoryFilters: [...categoryFilters],
    sourceFilters: [...sourceFilters],
    callListFilters: [...callListFilters],
    editedFilters: [...editedFilters],
    tagFilters: [...tagFilters],
    industryFilters: [...industryFilters],
    subIndustryFilters: [...subIndustryFilters],
    serviceFilters: [...serviceFilters],
    callStatusFilters: [...callStatusFilters],
    dncFilters: [...dncFilters],
    locationTypeFilters: [...locationTypeFilters],
  };

  const applyFilters = (filters) => {
    if (!filters) return;
    setSearchTerm(filters.searchTerm || "");
    setSortField(filters.sortField || "created_date");
    setSortDir(filters.sortDir || "desc");
    setPriorityFilters(new Set(filters.priorityFilters || []));
    setStatusFilters(new Set(filters.statusFilters || []));
    setGroupFilters(new Set(filters.groupFilters || []));
    setActivityFilters(new Set(filters.activityFilters || []));
    setDueActivityFilters(new Set(filters.dueActivityFilters || []));
    setRelationshipFilters(new Set(filters.relationshipFilters || []));
    setCategoryFilters(new Set(filters.categoryFilters || []));
    setSourceFilters(new Set(filters.sourceFilters || []));
    setCallListFilters(new Set(filters.callListFilters || []));
    setEditedFilters(new Set(filters.editedFilters || []));
    setTagFilters(new Set(filters.tagFilters || []));
    setIndustryFilters(new Set(filters.industryFilters || []));
    setSubIndustryFilters(new Set(filters.subIndustryFilters || []));
    setServiceFilters(new Set(filters.serviceFilters || []));
    setCallStatusFilters(new Set(filters.callStatusFilters || []));
    setDncFilters(new Set(filters.dncFilters || []));
    setLocationTypeFilters(new Set(filters.locationTypeFilters || []));
  };

  // Column renderer
  const renderCell = (contact, colKey) => {
    switch (colKey) {
      case "select":
        return (
          <button onClick={() => toggleSelect(contact.id)} className="flex items-center">
            {selectedIds.has(contact.id) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4 text-muted-foreground/50" />}
          </button>
        );
      case "type":
        return <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${contact.is_company ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"}`}>{contact.is_company ? "Company" : "Person"}</span>;
      case "company_location_type":
        return <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${contact.company_location_type === "hq" ? "bg-indigo-600 text-white" : contact.company_location_type === "branch" ? "bg-blue-100 text-blue-700" : "text-muted-foreground"}`}>{contact.company_location_type === "hq" ? "HQ" : contact.company_location_type === "branch" ? "Branch" : "—"}</span>;
      case "name":
        return (
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
              {contact.photo_url ? <img src={contact.photo_url} alt={contact.name} className="w-full h-full object-cover" /> : contact.is_company ? <Building2 className="w-4 h-4 text-muted-foreground" /> : <UserIcon className="w-4 h-4 text-muted-foreground" />}
            </div>
            <div className="min-w-0">
              <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="font-medium text-foreground hover:text-primary text-left block break-words">{contact.name}</button>
              {(() => {
                const associated = getAssociatedContactName(contact);
                if (associated) return <p className="text-xs text-primary cursor-pointer hover:underline break-words" onClick={() => navigate(`/add-lead?id=${contact.display_contact_id || contact.account_id || contact.related_contact_ids?.[0]}`)}>{associated}</p>;
                if (contact.company && !contact.is_company) return <p className="text-xs text-muted-foreground break-words">{contact.company}</p>;
                if (contact.job_position) return <p className="text-xs text-muted-foreground break-words">{contact.job_position}</p>;
                return null;
              })()}
            </div>
          </div>
        );
      case "phone":
        return contact.phone ? <CommunicationActions size="xs" contact={contact} sourcePage="Contacts" /> : <span className="text-muted-foreground">—</span>;
      case "email":
        return contact.email ? <a href={`mailto:${contact.email}`} className="text-primary hover:underline block break-words"><Mail className="w-3 h-3 inline mr-1" />{contact.email}</a> : <span className="text-muted-foreground">—</span>;
      case "location":
        return <span className="text-xs text-muted-foreground">{[contact.city, contact.state].filter(Boolean).join(", ") || "—"}</span>;
      case "industry":
        return <span className="text-xs text-muted-foreground">{contact.call_list_industry || (contact.industries && contact.industries.length > 0 ? contact.industries.join(", ") : "—")}{contact.sub_industry ? <span className="block text-[10px] text-muted-foreground/70">{contact.sub_industry}</span> : ""}</span>;
      case "source":
        return <span className="text-xs text-muted-foreground">{contact.source || "—"}</span>;
      case "website":
        return contact.website ? <a href={contact.website} target="_blank" rel="noreferrer" className="text-primary hover:underline flex items-center gap-1"><Globe className="w-3 h-3" />Link</a> : <span className="text-muted-foreground">—</span>;
      case "priority":
        return <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary capitalize">{contact.priority || "—"}</span>;
      case "pipeline_phase":
        return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(contact.pipeline_phase)}`}>{contact.pipeline_phase || "New"}</span>;
      case "tags":
        return (
          <div className="flex flex-wrap gap-0.5">
            {(contact.tags || []).slice(0, 5).map(t => <span key={t} className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">#{t}</span>)}
            {(contact.tags || []).length > 5 && <span className="text-[10px] text-muted-foreground">+{contact.tags.length - 5}</span>}
            {!contact.tags?.length && <span className="text-muted-foreground">—</span>}
          </div>
        );
      case "stats":
        return (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
            {contact.meetings_count > 0 && <span className="flex items-center gap-0.5"><Calendar className="w-3 h-3 text-green-600" />{contact.meetings_count}</span>}
            {contact.emails_count > 0 && <span className="flex items-center gap-0.5"><Mail className="w-3 h-3 text-blue-600" />{contact.emails_count}</span>}
            {todoContactIds.has(contact.id) && <span className="flex items-center gap-0.5"><ListTodo className="w-3 h-3 text-purple-600" />✓</span>}
            {contact.spoken_to_count > 0 && <span className="flex items-center gap-0.5"><PhoneCall className="w-3 h-3 text-emerald-600" />{contact.spoken_to_count}</span>}
            {contact.call_count > 0 && <span className="flex items-center gap-0.5"><Phone className="w-3 h-3 text-primary" />{contact.call_count}</span>}
            {contact.left_vm_count > 0 && <span className="flex items-center gap-0.5"><Voicemail className="w-3 h-3 text-slate-600" />{contact.left_vm_count}</span>}
            {contact.left_message_count > 0 && <span className="flex items-center gap-0.5"><MessageSquare className="w-3 h-3 text-teal-600" />{contact.left_message_count}</span>}
            {!contact.meetings_count && !contact.emails_count && !todoContactIds.has(contact.id) && !contact.spoken_to_count && !contact.call_count && !contact.left_vm_count && !contact.left_message_count && <span className="text-muted-foreground">—</span>}
          </div>
        );
      case "relationship":
        return (
          <div className="flex flex-wrap gap-0.5">
            {(contact.relationship_types || []).slice(0, 5).map(r => <span key={r} className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded-full">{r}</span>)}
            {(contact.relationship_types || []).length > 5 && <span className="text-[10px] text-muted-foreground">+{contact.relationship_types.length - 5}</span>}
            {!contact.relationship_types?.length && <span className="text-muted-foreground">—</span>}
          </div>
        );
      case "company":
        return <span className="text-xs text-muted-foreground block break-words">{contact.company || "—"}</span>;
      case "last_activity":
        return <span className="text-xs text-muted-foreground">{contact.last_activity ? new Date(contact.last_activity).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : "—"}</span>;
      case "created_date":
        return <span className="text-xs text-muted-foreground">{contact.created_date ? new Date(contact.created_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : "—"}</span>;
      case "created_method": {
        const methodLabels = { manual: "Manual", excel_import: "Excel", paste_import: "Paste", ai_extract: "AI", call_list_import: "Call List", google_maps: "Maps", odoo_sync: "Odoo", crm_selection: "CRM" };
        const label = methodLabels[contact.created_method] || "Manual";
        return <span className="text-xs px-1.5 py-0.5 bg-muted/50 rounded text-muted-foreground">{label}</span>;
      }
      case "star_rating":
        return contact.star_rating ? <span className="text-xs text-muted-foreground flex items-center gap-1"><Star className="w-3 h-3 text-amber-500" />{contact.star_rating}</span> : <span className="text-muted-foreground">—</span>;
      case "linkedin": case "twitter": case "social_facebook": case "social_instagram":
        return contact[colKey] ? <a href={contact[colKey]} target="_blank" rel="noreferrer" className="text-primary hover:underline text-xs break-all">{contact[colKey]}</a> : <span className="text-muted-foreground">—</span>;
      case "google_maps_url": case "google_business_url":
        return contact[colKey] ? <a href={contact[colKey]} target="_blank" rel="noreferrer" className="text-primary hover:underline text-xs">Open</a> : <span className="text-muted-foreground">—</span>;
      case "followup_date": case "last_call_date":
        return <span className="text-xs text-muted-foreground">{contact[colKey] ? new Date(contact[colKey]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : "—"}</span>;
      case "notes": case "business_description":
        return <span className="text-xs text-muted-foreground block max-w-[240px] truncate" title={String(contact[colKey] || "")}>{(String(contact[colKey] || "").replace(/<[^>]*>/g, " ").slice(0, 120)) || "—"}</span>;
      case "do_not_call":
        return contact.do_not_call ? <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">DNC</span> : <span className="text-muted-foreground">—</span>;
      case "is_poc":
        return contact.is_poc ? <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">POC</span> : <span className="text-muted-foreground">—</span>;
      case "actions":
        return (
          <div className="flex gap-1 justify-end">
            <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded" title="View/Edit"><Eye className="w-4 h-4" /></button>
            <button onClick={() => handleDelete(contact.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded" title="Delete"><Trash2 className="w-4 h-4" /></button>
          </div>
        );
      default: {
        const v = contact[colKey];
        if (Array.isArray(v)) return v.length ? <span className="text-xs text-muted-foreground block break-words">{v.join(", ")}</span> : <span className="text-muted-foreground">—</span>;
        if (v === true) return <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">Yes</span>;
        if (v === false || v == null || v === "") return <span className="text-muted-foreground">—</span>;
        return <span className="text-xs text-muted-foreground block break-words">{String(v)}</span>;
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const visibleCols = columns.map(k => ALL_COLUMNS.find(c => c.key === k)).filter(Boolean);
  const totalColWidth = visibleCols.reduce((sum, col) => sum + (colWidths[col.key] || col.defaultWidth), 0);
  const rowPad = density === "sm" ? "py-1" : density === "lg" ? "py-3.5" : "py-2";

  return (
    <div className={`min-h-screen bg-background ${stretched ? "p-2" : "p-6"}`}>
      <div className={stretched ? "w-full space-y-4" : "max-w-7xl mx-auto space-y-4"}>
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-syne font-bold">Contacts</h1>
            <p className="text-muted-foreground text-sm mt-1">{filteredContacts.length} of {contacts.length} contacts{totalActiveFilters > 0 && ` · ${totalActiveFilters} filter${totalActiveFilters > 1 ? "s" : ""} active`}</p>
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <button onClick={handleExportCSV} className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted"><Download className="w-4 h-4" /> <span className="hidden sm:inline">Export CSV</span></button>
            <button onClick={findDuplicates} className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted"><CopyX className="w-4 h-4" /> <span className="hidden sm:inline">Duplicates</span></button>
            <button onClick={() => navigate("/groups")} className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted"><Users className="w-4 h-4" /> <span className="hidden sm:inline">Groups</span></button>
            <button onClick={() => setShowImport(true)} className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted"><Upload className="w-4 h-4" /> <span className="hidden sm:inline">Import</span></button>
            <button onClick={() => navigate("/add-lead")} className="flex items-center gap-2 px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90"><Plus className="w-4 h-4" /> <span className="hidden sm:inline">New Contact</span></button>
          </div>
        </div>

        {/* Search + Filters */}
        <div className="bg-card p-4 rounded-xl border border-border space-y-3">
          <div className="flex gap-2 items-center">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search any field — name, phone, email, address, notes, tags, industry..."
                className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <SavedFilters currentFilters={currentFilters} currentColumns={columns} currentWidths={colWidths} onLoadFilters={applyFilters} onLoadColumns={(cols, widths) => { setColumns([...cols]); setColWidths(widths || {}); }} />
            {viewMode === "list" && (
              <ColumnManager
                activeView={activeViewName}
                columns={columns}
                colWidths={colWidths}
                onSetWidth={(key, width) => setColWidths(prev => ({ ...prev, [key]: width }))}
                onAutoFit={autoFitColumn}
                onChangeView={(name) => { setActiveViewName(name); setActiveView(name); }}
                onToggleColumn={toggleColumn}
                onLoadView={(cols, widths, filters) => {
                  setColumns([...cols]);
                  setColWidths(widths || {});
                  applyFilters(filters);
                }}
                onSaveView={handleSaveCurrentView}
                onResetToStandard={handleResetToStandard}
              />
            )}
            {totalActiveFilters > 0 && (
              <button onClick={clearAllFilters} className="flex items-center gap-1 px-3 py-2 bg-destructive/10 text-destructive rounded-lg text-xs font-medium hover:bg-destructive/20 whitespace-nowrap">
                <X className="w-3.5 h-3.5" /> Clear All ({totalActiveFilters})
              </button>
            )}
          </div>

          {/* Checkbox filters grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            <CheckboxFilter
              label="Priority"
              icon={Star}
              options={PRIORITIES.map(p => ({ value: p, label: p, count: contacts.filter(c => c.priority === p).length }))}
              selected={priorityFilters}
              onToggle={toggleInSet(setPriorityFilters)}
              onClear={() => setPriorityFilters(new Set())}
            />
            <CheckboxFilter
              label="Pipeline Status"
              icon={Filter}
              options={STATUSES.map(s => ({ value: s, label: s, count: contacts.filter(c => c.pipeline_phase === s).length }))}
              selected={statusFilters}
              onToggle={toggleInSet(setStatusFilters)}
              onClear={() => setStatusFilters(new Set())}
            />
            <CheckboxFilter
              label="Groups"
              icon={Users}
              options={groups.map(g => ({ value: g.id, label: g.name, count: contacts.filter(c => c.group_ids?.includes(g.id)).length }))}
              selected={groupFilters}
              onToggle={toggleInSet(setGroupFilters)}
              onClear={() => setGroupFilters(new Set())}
            />
            <CheckboxFilter
              label="Activity"
              icon={Clock}
              options={ACTIVITIES.map(a => ({ value: a, label: ACTIVITY_LABELS[a], count: contacts.filter(c => {
                switch (a) {
                  case "meetings": return (c.meetings_count || 0) > 0;
                  case "emails": return (c.emails_count || 0) > 0;
                  case "todo": return todoContactIds.has(c.id);
                  case "callback": return !!c.followup_date;
                  case "sequence": return (c.tags || []).some(t => t.startsWith("sequence:"));
                  case "left_vm": return (c.left_vm_count || 0) > 0;
                  case "left_message": return (c.left_message_count || 0) > 0;
                  case "not_interested": return (c.tags || []).includes("Not Interested");
                  case "not_good_fit": return (c.tags || []).includes("Not a Good Fit");
                  default: return false;
                }
              }).length }))}
              selected={activityFilters}
              onToggle={toggleInSet(setActivityFilters)}
              onClear={() => setActivityFilters(new Set())}
            />
            <CheckboxFilter
              label="Due Activities"
              icon={Clock}
              options={DUE_ACTIVITIES.map(a => ({ value: a, label: DUE_ACTIVITY_LABELS[a], count: contacts.filter(c => (dueActivityMap[c.id] || {})[a]).length }))}
              selected={dueActivityFilters}
              onToggle={toggleInSet(setDueActivityFilters)}
              onClear={() => setDueActivityFilters(new Set())}
            />
            <CheckboxFilter
              label="Relationships"
              icon={Users}
              options={RELATIONSHIPS.map(r => ({ value: r, label: r, count: contacts.filter(c => (c.relationship_types || []).includes(r)).length }))}
              selected={relationshipFilters}
              onToggle={toggleInSet(setRelationshipFilters)}
              onClear={() => setRelationshipFilters(new Set())}
            />
            <CheckboxFilter
              label="Categories"
              icon={Tag}
              options={allCategories.map(c => ({ value: c.toLowerCase(), label: c, count: contacts.filter(con => (con.category || "").toLowerCase() === c.toLowerCase()).length }))}
              selected={categoryFilters}
              onToggle={toggleInSet(setCategoryFilters)}
              onClear={() => setCategoryFilters(new Set())}
            />
            <CheckboxFilter
              label="Sources"
              icon={Tag}
              options={SOURCES.map(s => ({ value: s, label: SOURCE_LABELS[s], count: contacts.filter(c => {
                switch (s) {
                  case "odoo": return !!c.odoo_id;
                  case "import": return (c.source || "").toLowerCase().includes("import") || c.source === "Website";
                  case "referral": return (c.source || "").toLowerCase().includes("referral");
                  case "manual": return !c.source || c.source === "manual";
                  case "linkedin": return (c.source || "").toLowerCase().includes("linkedin");
                  case "ads": return ["Meta Ads", "Google Ads"].includes(c.source);
                  default: return false;
                }
              }).length }))}
              selected={sourceFilters}
              onToggle={toggleInSet(setSourceFilters)}
              onClear={() => setSourceFilters(new Set())}
            />
            <CheckboxFilter
              label="Call List"
              icon={PhoneIcon}
              options={[{ value: "in_list", label: "In a Call List", count: contacts.filter(c => callListContactIds.has(c.id)).length }, { value: "not_in_list", label: "Not in Call List", count: contacts.filter(c => !callListContactIds.has(c.id)).length }]}
              selected={callListFilters}
              onToggle={toggleInSet(setCallListFilters)}
              onClear={() => setCallListFilters(new Set())}
            />
            <CheckboxFilter
              label="Last Edited"
              icon={Clock}
              options={EDITED_FILTERS.map(e => ({ value: e, label: EDITED_LABELS[e], count: contacts.filter(c => {
                if (!c.updated_date) return e === "never";
                const diffDays = (new Date() - new Date(c.updated_date)) / (1000 * 60 * 60 * 24);
                switch (e) {
                  case "today": return diffDays < 1;
                  case "week": return diffDays < 7;
                  case "month": return diffDays < 30;
                  case "older": return diffDays >= 30;
                  case "never": return false;
                  default: return false;
                }
              }).length }))}
              selected={editedFilters}
              onToggle={toggleInSet(setEditedFilters)}
              onClear={() => setEditedFilters(new Set())}
            />
            <CheckboxFilter
              label="Tags"
              icon={Tag}
              options={allTags.map(t => ({ value: t, label: t, count: contacts.filter(c => (c.tags || []).includes(t)).length }))}
              selected={tagFilters}
              onToggle={toggleInSet(setTagFilters)}
              onClear={() => setTagFilters(new Set())}
            />
            <CheckboxFilter
              label="Industries"
              icon={Tag}
              options={allIndustries.map(i => ({ value: i, label: i, count: contacts.filter(c => (c.industries || []).includes(i)).length }))}
              selected={industryFilters}
              onToggle={toggleInSet(setIndustryFilters)}
              onClear={() => setIndustryFilters(new Set())}
            />
            <CheckboxFilter
              label="Sub Industry"
              icon={Tag}
              options={allSubIndustries.map(s => ({ value: s, label: s, count: contacts.filter(c => (c.sub_industry || "").split(",").map(x => x.trim()).includes(s)).length }))}
              selected={subIndustryFilters}
              onToggle={toggleInSet(setSubIndustryFilters)}
              onClear={() => setSubIndustryFilters(new Set())}
            />
            <CheckboxFilter
              label="Services"
              icon={Tag}
              options={allServices.map(s => ({ value: s, label: s, count: contacts.filter(c => (c.services || []).includes(s)).length }))}
              selected={serviceFilters}
              onToggle={toggleInSet(setServiceFilters)}
              onClear={() => setServiceFilters(new Set())}
            />
            <CheckboxFilter
              label="Call Status"
              icon={PhoneIcon}
              options={[
                { value: "pending", label: "Pending" },
                { value: "called", label: "Called" },
                { value: "not_fit", label: "Not a Fit" },
                { value: "said_no", label: "Said No" },
                { value: "follow_up_3days", label: "Follow-Up: 3 Days" },
                { value: "follow_up_2nd", label: "2nd Follow-Up" },
                { value: "follow_up_12months", label: "Follow-Up: 12 Mo" },
              ]}
              selected={callStatusFilters}
              onToggle={toggleInSet(setCallStatusFilters)}
              onClear={() => setCallStatusFilters(new Set())}
            />
            <CheckboxFilter
              label="Do Not Call"
              icon={Ban}
              options={[{ value: "dnc", label: "Do Not Call", count: contacts.filter(c => c.do_not_call).length }, { value: "ok", label: "Callable", count: contacts.filter(c => !c.do_not_call).length }]}
              selected={dncFilters}
              onToggle={toggleInSet(setDncFilters)}
              onClear={() => setDncFilters(new Set())}
            />
            <CheckboxFilter
              label="HQ / Branch"
              icon={Building2}
              options={[
                { value: "hq", label: "HQ", count: contacts.filter(c => c.company_location_type === "hq").length },
                { value: "branch", label: "Branch", count: contacts.filter(c => c.company_location_type === "branch").length },
                { value: "none", label: "Unassigned", count: contacts.filter(c => !c.company_location_type).length },
              ]}
              selected={locationTypeFilters}
              onToggle={toggleInSet(setLocationTypeFilters)}
              onClear={() => setLocationTypeFilters(new Set())}
            />
          </div>
        </div>

        {/* Contacts - Mobile Cards */}
        <div className="md:hidden space-y-3">
           {paginatedContacts.map(contact => (
            <div key={contact.id} className="bg-card border border-border rounded-xl p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {contact.photo_url ? <img src={contact.photo_url} alt={contact.name} className="w-full h-full object-cover" /> : contact.is_company ? <Building2 className="w-5 h-5 text-muted-foreground" /> : <UserIcon className="w-5 h-5 text-muted-foreground" />}
                  </div>
                  <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="text-left min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-medium text-foreground truncate">{contact.name}</p>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0 ${contact.is_company ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"}`}>{contact.is_company ? "Co" : "👤"}</span>
                    </div>
                    {(() => {
                      const associated = getAssociatedContactName(contact);
                      if (associated) return <p className="text-xs text-primary truncate">{associated}</p>;
                      if (contact.company && !contact.is_company) return <p className="text-xs text-muted-foreground truncate">{contact.company}</p>;
                      return null;
                    })()}
                  </button>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="p-1.5 text-muted-foreground hover:bg-muted rounded"><Eye className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(contact.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                {contact.phone && <CommunicationActions size="xs" contact={contact} sourcePage="Contacts" />}
                {contact.city && <span className="text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{contact.city}</span>}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">{contact.priority || "—"}</span>
                <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(contact.pipeline_phase)}`}>{contact.pipeline_phase || "New"}</span>
              </div>
            </div>
          ))}
          {filteredContacts.length === 0 && <p className="text-center text-muted-foreground py-12">No contacts found</p>}
        </div>

        {/* Batch Action Bar */}
        {selectedIds.size > 0 && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-card border border-border rounded-xl shadow-2xl px-4 py-3 flex items-center gap-3">
            <span className="text-sm font-medium">{selectedIds.size} selected</span>
            {selectedIds.size < filteredContacts.length && (
              <button onClick={() => setSelectedIds(new Set(filteredContacts.map(c => c.id)))} className="text-xs text-primary hover:underline whitespace-nowrap">Select all {filteredContacts.length}</button>
            )}
            <div className="w-px h-6 bg-border" />
            <button onClick={() => setShowBatchEdit(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-sm font-medium hover:bg-primary/20">
              <Edit3 className="w-4 h-4" /> Batch Edit
            </button>
            <button onClick={handleBatchDelete} className="flex items-center gap-1.5 px-3 py-1.5 bg-destructive/10 text-destructive rounded-lg text-sm font-medium hover:bg-destructive/20">
              <Trash2 className="w-4 h-4" /> Delete
            </button>
            <div className="w-px h-6 bg-border" />
            <button onClick={clearSelection} className="text-sm text-muted-foreground hover:text-foreground">Clear</button>
          </div>
        )}

        {/* Desktop List View with resizable/reorderable columns */}
        {viewMode === "list" && (
          <div className="hidden md:block">
            <div className="flex items-center justify-between mb-1 px-1 gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="flex gap-0.5 bg-muted rounded-lg p-0.5">
                  <button onClick={() => setViewMode("list")} className={`p-1.5 rounded-md transition-all ${viewMode === "list" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`} title="List view"><List className="w-4 h-4" /></button>
                  <button onClick={() => setViewMode("grid")} className={`p-1.5 rounded-md transition-all ${viewMode === "grid" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`} title="Card grid view"><LayoutGrid className="w-4 h-4" /></button>
                </div>
                <div className="flex gap-0.5 bg-muted rounded-lg p-0.5" title="Row density">
                  <button onClick={() => setDensity("sm")} className={`px-2 py-1 rounded-md text-xs font-bold transition-all ${density === "sm" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`}>S</button>
                  <button onClick={() => setDensity("md")} className={`px-2 py-1 rounded-md text-xs font-bold transition-all ${density === "md" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`}>M</button>
                  <button onClick={() => setDensity("lg")} className={`px-2 py-1 rounded-md text-xs font-bold transition-all ${density === "lg" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`}>L</button>
                </div>
                <span className="text-xs text-muted-foreground hidden lg:inline">{filteredContacts.length} contacts · drag ⠿ to reorder</span>
              </div>
              <div className="flex gap-1">
                <button onClick={() => tableScrollRef.current?.scrollBy({ left: -300, behavior: "smooth" })} className="p-1 rounded-lg border border-border hover:bg-muted text-muted-foreground" title="Scroll left"><ChevronLeft className="w-4 h-4" /></button>
                <button onClick={() => setStretched(s => !s)} className={`p-1 rounded-lg border border-border hover:bg-muted ${stretched ? "text-primary bg-primary/10" : "text-muted-foreground"}`} title={stretched ? "Constrain width" : "Stretch edge-to-edge"}>{stretched ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
                <button onClick={() => tableScrollRef.current?.scrollBy({ left: 300, behavior: "smooth" })} className="p-1 rounded-lg border border-border hover:bg-muted text-muted-foreground" title="Scroll right"><ChevronRight className="w-4 h-4" /></button>
              </div>
            </div>
            <div ref={tableScrollRef} className="bg-card rounded-xl border border-border overflow-x-auto" style={{ scrollbarWidth: "auto" }}>
            <table className="text-sm border-collapse table-fixed" style={{ tableLayout: "fixed", width: totalColWidth }}>
              <thead className="bg-muted/50 border-b border-border">
                <tr className="text-left text-xs text-muted-foreground uppercase">
                  {visibleCols.map(col => {
                    const width = colWidths[col.key] || col.defaultWidth;
                    const isDragOver = dragOverCol === col.key;
                    return (
                      <th
                        key={col.key}
                        data-col={col.key}
                        className={`px-3 ${rowPad} font-semibold relative select-none ${col.sortable ? "cursor-pointer" : ""} ${isDragOver ? "bg-primary/10" : ""} ${dragCol === col.key ? "opacity-50" : ""}`}
                        style={{ width, minWidth: 20 }}
                        onDragOver={(e) => handleDragOver(e, col.key)}
                        onDrop={(e) => handleDrop(e, col.key)}
                        onClick={() => { if (!resizingRef.current && col.sortable) handleSort(col.key === "pipeline_phase" ? "pipeline_phase" : col.key); }}
                      >
                        <div className="flex items-center gap-1 pr-3">
                          {col.key !== "select" && (
                            <span
                              draggable
                              onDragStart={(e) => handleDragStart(e, col.key)}
                              onDragEnd={() => { setDragCol(null); setDragOverCol(null); }}
                              className="cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-foreground flex-shrink-0 text-sm"
                              title="Drag to reorder"
                              onClick={(e) => e.stopPropagation()}
                            >⠿</span>
                          )}
                          {col.sortable ? <SortableHeader label={col.label} field={col.key === "pipeline_phase" ? "pipeline_phase" : col.key} sortField={sortField} sortDir={sortDir} onSort={handleSort} /> : <span>{col.label}</span>}
                        </div>
                        {col.key !== "select" && (
                          <div
                            className="absolute top-0 bottom-0 cursor-col-resize z-[60] touch-none flex items-center justify-center group/resizer"
                            style={{ right: "-8px", width: "16px" }}
                            onMouseDown={(e) => startResize(e, col.key)}
                            onDoubleClick={(e) => { e.stopPropagation(); autoFitColumn(col.key); }}
                            onClick={(e) => e.stopPropagation()}
                            title="Drag to resize · Double-click to auto-fit"
                          >
                            <div className="w-1 h-full rounded-full bg-transparent group-hover/resizer:bg-primary group-hover/resizer:h-full transition-colors pointer-events-none" />
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {paginatedContacts.map(contact => (
                  <tr key={contact.id} className={`border-b border-border hover:bg-muted/30 transition-colors ${selectedIds.has(contact.id) ? "bg-primary/5" : ""}`}>
                    {visibleCols.map(col => (
                      <td key={col.key} className={`px-3 ${rowPad} align-top whitespace-normal break-words`} style={{ width: colWidths[col.key] || col.defaultWidth, minWidth: 20 }}>
                        {renderCell(contact, col.key)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredContacts.length === 0 && (
              <div className="text-center py-12">
                <p className="text-muted-foreground">No contacts found</p>
              </div>
            )}
            </div>
          </div>
        )}

        {/* Desktop Card Grid View */}
        {viewMode === "grid" && (
          <div className="hidden md:block">
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="flex gap-0.5 bg-muted rounded-lg p-0.5">
                <button onClick={() => setViewMode("list")} className={`p-1.5 rounded-md transition-all ${viewMode === "list" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`} title="List view"><List className="w-4 h-4" /></button>
                <button onClick={() => setViewMode("grid")} className={`p-1.5 rounded-md transition-all ${viewMode === "grid" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`} title="Card grid view"><LayoutGrid className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {paginatedContacts.map(contact => (
                <div key={contact.id} className={`bg-card border rounded-xl overflow-hidden hover:shadow-lg transition-shadow flex flex-col relative ${selectedIds.has(contact.id) ? "border-primary ring-1 ring-primary/30" : "border-border"}`}>
                  <button onClick={() => toggleSelect(contact.id)} className="absolute top-2 right-2 z-10">
                    {selectedIds.has(contact.id) ? <CheckSquare className="w-5 h-5 text-primary" /> : <Square className="w-5 h-5 text-muted-foreground/40 hover:text-muted-foreground" />}
                  </button>
                  <div className="flex justify-center pt-4">
                    <div className="w-24 h-24 rounded-xl bg-muted border border-border flex items-center justify-center overflow-hidden">
                      {contact.photo_url ? <img src={contact.photo_url} alt={contact.name} className="w-full h-full object-cover" /> : contact.is_company ? <Building2 className="w-10 h-10 text-muted-foreground" /> : <UserIcon className="w-10 h-10 text-muted-foreground" />}
                    </div>
                  </div>
                  <div className="p-3 space-y-1.5 flex-1">
                    <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="block text-center w-full">
                      <div className="flex items-center justify-center gap-1.5">
                        <p className="font-medium text-foreground hover:text-primary truncate">{contact.name}</p>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0 ${contact.is_company ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"}`}>{contact.is_company ? "Co" : "👤"}</span>
                      </div>
                      {(() => {
                        const associated = getAssociatedContactName(contact);
                        if (associated) return <p className="text-xs text-primary truncate">{associated}</p>;
                        if (contact.company && !contact.is_company) return <p className="text-xs text-muted-foreground truncate">{contact.company}</p>;
                        return null;
                      })()}
                    </button>
                    <div className="space-y-1 text-xs text-muted-foreground">
                      {contact.phone && <CommunicationActions size="xs" contact={contact} sourcePage="Contacts" />}
                      {contact.email && <a href={`mailto:${contact.email}`} className="flex items-center gap-1.5 hover:text-primary"><Mail className="w-3 h-3 flex-shrink-0" /> <span className="truncate">{contact.email}</span></a>}
                      {contact.city && <p className="flex items-center gap-1.5"><MapPin className="w-3 h-3 flex-shrink-0" /> <span className="truncate">{contact.city}{contact.state ? `, ${contact.state}` : ""}</span></p>}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">{contact.priority || "—"}</span>
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(contact.pipeline_phase)}`}>{contact.pipeline_phase || "New"}</span>
                    </div>
                  </div>
                  <div className="flex gap-1 p-2 border-t border-border bg-muted/30">
                    <button onClick={() => navigate(`/add-lead?id=${contact.id}`)} className="flex-1 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 rounded-lg flex items-center justify-center gap-1"><Eye className="w-3.5 h-3.5" /> View</button>
                    <button onClick={() => handleDelete(contact.id)} className="py-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
            {filteredContacts.length === 0 && <p className="text-center text-muted-foreground py-12">No contacts found</p>}
          </div>
        )}

        {/* Pagination */}
        {filteredContacts.length > 0 && (
          <div className="flex items-center justify-between flex-wrap gap-3 px-1 pt-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Rows per page:</span>
              <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="px-2 py-1 bg-card border border-border rounded-lg text-xs">
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="text-xs text-muted-foreground hidden sm:inline">· {filteredContacts.length} total</span>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={safePage === 1} className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-30"><ChevronLeft className="w-3.5 h-3.5" /></button>
                <span className="text-xs px-2">Page {safePage} of {totalPages}</span>
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={safePage === totalPages} className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-30"><ChevronRight className="w-3.5 h-3.5" /></button>
              </div>
            )}
          </div>
        )}
      </div>

      {showDuplicates && (
        <DuplicatesModal
          duplicateGroups={duplicateGroups}
          selectedDupIds={selectedDupIds}
          onToggleDup={toggleDup}
          onMergeAll={mergeAllDuplicates}
          onMergeSelected={mergeDuplicates}
          onMergeGroup={mergeGroup}
          onMergeAsBranches={mergeAsBranches}
          onSetLocationType={setLocationType}
          onSkipGroup={skipGroup}
          onBulkDelete={bulkDeleteDuplicates}
          onDeleteSingle={deleteSingleDuplicate}
          onClose={() => setShowDuplicates(false)}
          merging={merging}
          mergeProgress={mergeProgress}
        />
      )}

      {showImport && <ContactImportModal onImported={reload} onClose={() => setShowImport(false)} onOdooSync={() => { setShowImport(false); setShowOdoo(true); }} onGmailSync={() => { setShowImport(false); syncGmail(); }} />}
      {syncPreview && <SyncPreviewModal type={syncPreview.type} data={syncPreview.data} onClose={() => setSyncPreview(null)} onDone={async () => { setSyncPreview(null); await reload(); }} />}
      {showOdoo && <OdooSyncModal onClose={() => setShowOdoo(false)} onDone={reload} />}
      {showBatchEdit && <BatchEditModal selectedCount={selectedIds.size} onSave={handleBatchEdit} onClose={() => setShowBatchEdit(false)} />}
    </div>
  );
}