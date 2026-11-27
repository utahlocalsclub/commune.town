import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import {
  ArrowLeft, Mail, Phone, Globe, Building2, User, Tag, MapPin,
  X, Plus, Linkedin, Instagram, Facebook, Link, Twitter, Navigation,
  Camera, Trash2, MessageSquare, Calendar, CheckSquare,
  Zap, Search, ListTodo, Clock, Voicemail, MapPinIcon, Upload, Briefcase, PhoneCall, Settings, MessageCircle, AlertTriangle, PhoneOff, ChevronDown, CalendarClock
} from "lucide-react";
import PhoneTypeToggle from "../components/PhoneTypeToggle";

import TaskModal from "../components/ActivityModals/TaskModal";
import EmailTemplatePicker from "../components/AddLead/EmailTemplatePicker";
import SendMessageModal from "../components/SendMessageModal";
import CompanyResearchModal from "../components/CompanyResearchModal";
import SocialMediaDropdown from "../components/SocialMediaDropdown";
import GoogleMapsImportModal from "../components/GoogleMapsImportModal";
import SyncWithGoogleButton from "../components/AddLead/SyncWithGoogleButton";
import ContactCardActions from "../components/AddLead/ContactCardActions";
import AddressNavDropdown from "../components/AddLead/AddressNavDropdown";
import WebsiteScraperModal from "../components/WebsiteScraperModal";
import MeetingBookingModal from "../components/CallList/MeetingBookingModal";
import ContactMediaModal from "../components/AddLead/ContactMediaModal";
import ContactPhotoButton from "../components/AddLead/ContactPhotoButton";
import TaxSection from "../components/AddLead/TaxSection";
import ContactTypeDropdown from "../components/AddLead/ContactTypeDropdown";
import ActivitySidebar from "../components/AddLead/ActivitySidebar";
import ContactStatusCard from "../components/AddLead/ContactStatusCard";
import PipelineSection from "../components/AddLead/PipelineSection";
import ContactNotificationBar from "../components/AddLead/ContactNotificationBar";
import BadEmailNotice from "../components/AddLead/BadEmailNotice";

import AssociatedContacts from "../components/AddLead/AssociatedContacts";
import PreferredCallTimeButton from "../components/AddLead/PreferredCallTimeButton";
import ContactWorkflowHistory from "../components/AddLead/ContactWorkflowHistory";
import PipelineTimeline from "../components/AddLead/PipelineTimeline";
import AccountHistoryModal from "../components/AccountHistoryModal";
import ContactSettingsModal from "../components/contacts/ContactSettingsModal";
import MediaPlayer from "../components/MediaPlayer";
import ActivityDetailModal from "../components/ActivityDetailModal";
import CommErrorModal from "../components/CallList/CommErrorModal";
import { badInfoPatch } from "@/lib/badContactInfo";
import CallBackModal from "../components/CallList/CallBackModal";
import { buildCallMetadata } from "@/lib/callMetrics";
import { handleVoicemailFollowUp } from "@/lib/callListVmEmail";
import RichTextEditor from "../components/RichTextEditor";
import { runStageChangeAutomations, runNewContactAutomations, runManualTriggerAutomations } from "@/lib/triggerAutomations";
import { openHubTab } from "@/lib/hubControl";

import { getBoardColumns, DEFAULT_COLUMNS, BOARDS, loadColumns, loadColumnsFromDB, saveColumns } from "@/lib/kanbanColumns";
import { getGoogleVoiceCallUrl, openGoogleSearch } from "@/lib/businessSettings";
import { launchPreferredCall, formatDisplay } from "@/lib/phone";
import CommunicationActions from "@/components/comm/CommunicationActions";
import { getContactCardColors } from "@/lib/contactCardColors";
import { getDemoStatus } from "@/lib/demoStatus";
import CardColorLegend from "../components/AddLead/CardColorLegend";
import { METRIC_COUNTERS } from "../components/AddLead/ContactMetricsBar";
import ActionCounterButton from "../components/AddLead/ActionCounterButton";
import CounterHistoryModal from "../components/AddLead/CounterHistoryModal";
import TextOptionDropdown from "../components/AddLead/TextOptionDropdown";

const SOURCES = ["Website", "Referral", "LinkedIn", "Cold Outreach", "Event", "Partner", "Meta Ads", "Google Ads", "Odoo", "Other"];

const DEFAULT_SOCIALS = [
  { label: "LinkedIn", key: "linkedin", icon: Linkedin, placeholder: "linkedin.com/in/username" },
  { label: "X.com", key: "twitter", icon: Twitter, placeholder: "x.com/username" },
  { label: "Facebook", key: "social_facebook", icon: Facebook, placeholder: "facebook.com/username" },
  { label: "Instagram", key: "social_instagram", icon: Instagram, placeholder: "@handle or URL" },
];

const POPULAR_SOCIALS = ["X.com", "TikTok", "YouTube", "Pinterest", "Snapchat", "Reddit", "WhatsApp", "Telegram", "Discord", "Yelp", "Thumbtack", "Nextdoor", "Angi", "Twitch", "Custom"];

const BUSINESS_HOURS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

// Interaction-counter config lookup for the action buttons (count field + history key)
const COUNTER_CFG = Object.fromEntries(METRIC_COUNTERS.map(c => [c.key, c]));

const EMPTY = {
  is_company: true, company_location_type: "", name: "", email: "", email_secondary: "", phone: "", phone_type: "phone",
  phone_secondary: "", phone_secondary_type: "mobile", company: "", job_position: "", website: "",
  category: "", street: "", street2: "", city: "", state: "", zip: "", country: "", status: "new",
  pipeline_phase: "New", priority: "low", source: "", source_custom: "", followup_date: "",
  followup_notes: "", notes: "", tags: [],   linkedin: "", twitter: "", social_facebook: "", social_instagram: "",
  extra_socials: [], phone_numbers: [], expected_revenue: "", probability: "", pipeline_stage: "", assigned_to: "",
  medium: "", campaign: "", photo_url: "", business_hours: { monday: "", tuesday: "", wednesday: "", thursday: "", friday: "", saturday: "", sunday: "" },
  google_maps_url: "", google_business_url: "", business_description: "", star_rating: 0,
  relationship_types: [], business_logo_url: "", cover_photo_url: "", promo_video_url: "",
  gallery_photos: [], expected_value: "", deals_phase: "", projects_phase: "", events_phase: "", group_ids: [],
  industries: [], sub_industry: "", services: [],
};

export default function AddLead({ embedded = false, embeddedCompact = false, embeddedContactId, embeddedCallSeconds = 0, onEmbeddedLog, onEmbeddedAdvance, embeddedOppId, onOpenFullCard, onEmbeddedOppCreated, embeddedPatch }) {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  // Read the URL reactively — a mount-time snapshot goes stale when the user
  // navigates between contact cards, so edits/links land on the wrong record.
  const [searchParams] = useSearchParams();
  const editId = embedded ? embeddedContactId : searchParams.get("id");
  const [contactId, setContactId] = useState(editId);
  const oppId = embedded ? (embeddedOppId || null) : searchParams.get("opp");
  const activityId = embedded ? null : searchParams.get("activity");
  const showTaskParam = embedded ? false : searchParams.get("showTask") === "1";

  const [form, setForm] = useState(EMPTY);
  const [tagInput, setTagInput] = useState("");
  const [relInput, setRelInput] = useState("");
  const [customRelTypes, setCustomRelTypes] = useState(() => {
    try { return JSON.parse(localStorage.getItem("custom_rel_types")) || []; } catch { return []; }
  });
  const [loading, setLoading] = useState(!!editId);
  // Contact load failure (e.g. an API rate-limit blip) — shows a retry bar
  // instead of an eternal spinner, which used to freeze the call session.
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [newSocialLabel, setNewSocialLabel] = useState("");
  const [newSocialValue, setNewSocialValue] = useState("");
  const [addingSocial, setAddingSocial] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [hasTodo, setHasTodo] = useState(false);
  const [opportunities, setOpportunities] = useState([]);
  const [opp, setOpp] = useState(null);
  const [showMeeting, setShowMeeting] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showSeqDropdown, setShowSeqDropdown] = useState(false);
  const [showWorkflowMenu, setShowWorkflowMenu] = useState(false);
  const [manualWorkflows, setManualWorkflows] = useState([]);
  const [quickTag, setQuickTag] = useState("");
  const [sequences, setSequences] = useState(["Send Info"]);
  const [showSendMessage, setShowSendMessage] = useState(false);
  const [showEmailPicker, setShowEmailPicker] = useState(false);
  const [emailTemplate, setEmailTemplate] = useState(null);
  const [showCompanyResearch, setShowCompanyResearch] = useState(false);
  const [showGoogleMapsImport, setShowGoogleMapsImport] = useState(false);
  const [showWebsiteScraper, setShowWebsiteScraper] = useState(false);
  const [showUploadMedia, setShowUploadMedia] = useState(false);
  const [sources, setSources] = useState(() => {
    try { return JSON.parse(localStorage.getItem("contact_sources")) || SOURCES; } catch { return SOURCES; }
  });
  const [industryInput, setIndustryInput] = useState("");
  const [subIndustryInput, setSubIndustryInput] = useState("");
  const [serviceInput, setServiceInput] = useState("");
  const [relatedContacts, setRelatedContacts] = useState([]);
  const [allContacts, setAllContacts] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [demoState, setDemoState] = useState(null);
  const [nextUpcoming, setNextUpcoming] = useState(null);
  const [activityDetail, setActivityDetail] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showWonLost, setShowWonLost] = useState({ won: false, lost: false });
  const [showMediaPlayer, setShowMediaPlayer] = useState(null);
  const [showCommError, setShowCommError] = useState(false);
  const [showCallBack, setShowCallBack] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showEmbeddedDetails, setShowEmbeddedDetails] = useState(false);
  const [pipelineDropdown, setPipelineDropdown] = useState(false);
  const [pipelineBoard, setPipelineBoard] = useState("deals");
  const [newPhase, setNewPhase] = useState("");
  // Bumped to open the Create Activity modal from the Pipeline section
  const [createActivitySignal, setCreateActivitySignal] = useState(0);
  const [boardColumns, setBoardColumns] = useState(() => loadColumns());
  const [counterHistory, setCounterHistory] = useState(null);
  const createdIdRef = useRef(null);
  const prevNameRef = useRef(null);
  const pipelineDropdownRef = useRef(null);
  const formRef = useRef(form);
  const oppRef = useRef(opp);
  // Track when the current contact card was opened so we can record
  // "time on card" when the user initiates a call from this card.
  const cardOpenTimeRef = useRef(Date.now());

  useEffect(() => { formRef.current = form; }, [form]);
  useEffect(() => { oppRef.current = opp; }, [opp]);
  // Keep the working id in sync when the user navigates between contact cards.
  useEffect(() => { if (!embedded) setContactId(editId || null); }, [editId, embedded]);

  // When embedded and the contact changes, sync contactId + reset form state
  useEffect(() => {
    if (embedded && embeddedContactId) {
      setContactId(embeddedContactId);
      setForm({ ...EMPTY });
      setPhotoUrl("");
      setOpp(null);
      setLoading(true);
    }
  }, [embedded, embeddedContactId]);

  // Merge background auto-Google-sync results (from the call session) into the
  // form. Only fills fields that are still empty so nothing is overwritten.
  useEffect(() => {
    if (!embedded || !embeddedPatch?.updates) return;
    setForm(f => {
      const patch = {};
      Object.entries(embeddedPatch.updates).forEach(([k, v]) => {
        if (f[k] == null || f[k] === "" || f[k] === 0) patch[k] = v;
      });
      return Object.keys(patch).length ? { ...f, ...patch } : f;
    });
  }, [embeddedPatch?.key]);

  // Static reference lists — loaded ONCE per mount, NOT on every contact
  // change. The old version re-fetched all of these on every "Next" press;
  // combined with the contact queries that burst tripped the API rate limit
  // (429s) and left the embedded card frozen on its loading spinner.
  useEffect(() => {
    base44.entities.Account.list("-updated_date", 200).then(setAccounts).catch(() => {});
    base44.entities.EmailTemplate.list("-updated_date", 50).then(setTemplates).catch(() => {});
    ws.list("Contact", "-updated_date", 10000).then(all => setAllContacts((all || []).filter(c => c.is_company))).catch(() => {});
    base44.entities.Automation.list("-updated_date", 50).then(data => {
      setSequences(["Send Info", ...(data || []).map(a => a.name).filter(n => n && n !== "Send Info")]);
      setManualWorkflows((data || []).filter(a => a.trigger === "manual" && a.status === "active" && a.review_status === "approved"));
    }).catch(() => {});
  }, [ws.isTeamMode]);

  // Per-contact load: only the queries that actually depend on THIS contact.
  // The contact fetch retries on transient failures and never leaves the card
  // stuck on its spinner — a retry bar shows instead.
  useEffect(() => {
    if (!editId) {
      const draft = localStorage.getItem("contactDraft");
      if (draft) {
        try { const d = JSON.parse(draft); setForm(d); setPhotoUrl(d.photo_url || ""); setDraftRestored(true); } catch (e) {}
      }
      setLoading(false);
      return;
    }
    let active = true;
    let retries = 0;
    setLoadError(false);
    setLoading(true);
    ws.filter("TodoItem", { contact_id: editId }).then(todos => { if (active) setHasTodo((todos || []).length > 0); }).catch(() => {});
    // Server-side filtered (was: list 500 opportunities then filter in JS on
    // every contact change — a huge repeated payload).
    ws.filter("Opportunity", { $or: [{ contact_id: editId }, { lead_id: editId }] }).then(opps => { if (active) setOpportunities(opps || []); }).catch(() => {});
    const load = async () => {
      try {
        const lead = await ws.get("Contact", editId);
        if (!active) return; // a newer card was opened while this fetch was in flight
        if (lead) {
          setForm({ ...EMPTY, ...lead, extra_socials: lead.extra_socials || [] });
          setPhotoUrl(lead.photo_url || "");
          cardOpenTimeRef.current = Date.now();
        }
        setLoadError(false);
        setLoading(false);
      } catch (e) {
        if (active && retries < 2) { retries++; setTimeout(load, 1200 * retries); return; }
        if (active) { setLoadError(true); setLoading(false); }
      }
    };
    load();
    return () => { active = false; };
  }, [editId, ws.isTeamMode, loadAttempt]);

  // Sync board columns from the database so the pipeline dropdown reflects custom
  // phases added/renamed on the Kanban page. Subscribes to the saved config so
  // adding / renaming / removing / reordering phases on ANY page updates this
  // card instantly too — the saved config is the single source of truth.
  useEffect(() => {
    let active = true;
    const apply = dbCols => { if (active && dbCols) { setBoardColumns(dbCols); saveColumns(dbCols); } };
    loadColumnsFromDB().then(apply).catch(() => {});
    const unsub = base44.entities.KanbanConfig?.subscribe?.(() => { loadColumnsFromDB().then(apply).catch(() => {}); });
    return () => { active = false; if (unsub) unsub(); };
  }, []);

  // Deep link from calendar descriptions ("Notes" link) — once the card is
  // loaded, scroll straight to the notes section of the activity sidebar.
  useEffect(() => {
    if (loading || window.location.hash !== "#notes") return;
    const t = setTimeout(() => {
      document.getElementById("notes")?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (contactId) window.history.replaceState({}, "", `/add-lead?id=${contactId}`);
    }, 500);
    return () => clearTimeout(t);
  }, [loading, contactId]);

  // Load related contacts (for linked company navigation) — fetch by id so
  // older contacts (2,000+ records) aren't hidden by a capped list call.
  useEffect(() => {
    const ids = form.related_contact_ids || [];
    if (!ids.length) { setRelatedContacts([]); return; }
    let active = true;
    Promise.all(ids.map(id => ws.get("Contact", id).catch(() => null))).then(results => { if (active) setRelatedContacts(results.filter(Boolean)); }).catch(() => {});
    return () => { active = false; };
  }, [JSON.stringify(form.related_contact_ids)]);

  // Draft auto-save
  useEffect(() => {
    if (!editId && form.name?.trim()) {
      const timer = setTimeout(() => localStorage.setItem("contactDraft", JSON.stringify(form)), 1000);
      return () => clearTimeout(timer);
    }
  }, [form, editId]);

  // Autosave to DB
  useEffect(() => {
    const timer = setTimeout(async () => {
      const currentId = editId || createdIdRef.current;
      if (!currentId || !form.name?.trim()) return;
      const payload = {
        ...form,
        source: form.source === "Other" && form.source_custom ? form.source_custom : form.source,
        last_activity: new Date().toISOString(),
      };
      delete payload.source_custom; delete payload.extra_socials;
      delete payload.media_files;
      delete payload._newPipeline; delete payload._newPhase;
      if (currentId) {
        try {
          await ws.update("Contact", currentId, payload);
          // Propagate name changes to related entities
          if (prevNameRef.current !== null && prevNameRef.current !== form.name) {
            try {
              await base44.entities.Activity.updateMany({ contact_id: currentId }, { $set: { contact_name: form.name } });
              await base44.entities.TodoItem.updateMany({ contact_id: currentId }, { $set: { contact_name: form.name } });
              await base44.entities.Opportunity.updateMany({ contact_id: currentId }, { $set: { contact_name: form.name, contact_company: form.company || form.name } });
            } catch (e) { console.error("Name propagation error:", e); }
          }
          prevNameRef.current = form.name;
        } catch (err) { console.error("Autosave error:", err); }
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [form, editId]);

  // Count upcoming activities for calendar badge
  useEffect(() => {
    if (!editId) { setUpcomingCount(0); return; }
    let active = true;
    Promise.all([
      ws.filter("CalendarEvent", { contact_id: editId }).catch(() => []),
      ws.filter("TodoItem", { contact_id: editId }).catch(() => []),
    ]).then(([events, todos]) => {
      if (!active) return;
      setDemoState(getDemoStatus(events).state);
      const filterByOpp = (list) => opp?.id ? (list || []).filter(r => r.opportunity_id === opp.id) : (list || []);
      const fEvents = filterByOpp(events);
      const fTodos = filterByOpp(todos);
      const now = new Date();
      const upcomingEvents = fEvents.filter(e => e.status === "scheduled" && new Date(e.date) >= now);
      const upcomingTodos = fTodos.filter(t => t.status !== "completed" && t.due_date && new Date(t.due_date) >= now);
      const upcoming = upcomingEvents.length + upcomingTodos.length + (form.followup_date && new Date(form.followup_date) >= now ? 1 : 0);
      setUpcomingCount(upcoming);
      const allUpcoming = [
        ...upcomingEvents.map(e => ({ type: "meeting", title: e.title || "Meeting", date: e.time ? `${e.date}T${e.time}` : e.date })),
        ...upcomingTodos.map(t => ({ type: "task", title: t.title || "Task", date: t.due_date })),
      ];
      if (form.followup_date && new Date(form.followup_date) >= now) {
        allUpcoming.push({ type: "callback", title: "Call Back", date: form.followup_date });
      }
      allUpcoming.sort((a, b) => new Date(a.date) - new Date(b.date));
      setNextUpcoming(allUpcoming[0] || null);
    });
    return () => { active = false; };
  }, [editId, form.followup_date, form.activity_log, opp?.id]);

  // Load opportunity when opp param present (pipeline / opportunity list click)
  useEffect(() => {
    if (!oppId) { setOpp(null); return; }
    let active = true;
    ws.filter("Opportunity", { id: oppId }).then(r => { if (active && r?.[0]) setOpp(r[0]); });
    return () => { active = false; };
  }, [oppId]);

  // Load activity when activity param present (calendar click)
  useEffect(() => {
    if (!activityId) { setActivityDetail(null); return; }
    let active = true;
    ws.filter("Activity", { id: activityId }).then(r => { if (active && r?.[0]) setActivityDetail(r[0]); });
    return () => { active = false; };
  }, [activityId]);

  // Open TaskModal when redirected from completion flow (Complete & Create Task)
  useEffect(() => {
    if (showTaskParam) {
      setShowTaskModal(true);
      window.history.replaceState({}, "", `/add-lead?id=${editId}${oppId ? `&opp=${oppId}` : ""}`);
    }
  }, [showTaskParam, editId]);

  // Autosave opportunity (pipeline stage, status, notes, activity)
  useEffect(() => {
    if (!opp?.id) return;
    const t = setTimeout(() => {
      ws.update("Opportunity", opp.id, {
        pipeline_stage: opp.pipeline_stage, status: opp.status, notes: opp.notes, activity_log: opp.activity_log, probability: opp.probability,
        expected_revenue: opp.expected_revenue, expected_value: opp.expected_value, assigned_to: opp.assigned_to, medium: opp.medium, campaign: opp.campaign,
        call_count: opp.call_count, spoken_to_count: opp.spoken_to_count, left_vm_count: opp.left_vm_count, left_message_count: opp.left_message_count,
        texts_sent_count: opp.texts_sent_count, comm_errors_count: opp.comm_errors_count, meetings_count: opp.meetings_count, emails_count: opp.emails_count,
        tags: opp.tags, followup_date: opp.followup_date, followup_notes: opp.followup_notes, last_activity: opp.last_activity,
      }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [opp]);

  useEffect(() => {
    const h = (e) => { if (pipelineDropdownRef.current && !pipelineDropdownRef.current.contains(e.target)) setPipelineDropdown(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const updateOpp = (partial) => setOpp(o => o ? { ...o, ...partial } : o);
  const handleOppStageChange = (stage) => {
    const lower = stage.toLowerCase();
    const isWon = lower === "won"; const isLost = lower === "lost";
    const patch = { pipeline_stage: stage, status: isWon ? "won" : isLost ? "lost" : "opportunity", probability: isWon ? 100 : isLost ? 0 : (opp?.probability ?? null) };
    setOpp(o => o ? { ...o, ...patch } : o);
    if (opp) setOpportunities(prev => prev.map(o => o.id === opp.id ? { ...o, ...patch } : o));
    // Auto-fire review-request (and other) automations when the pipeline stage changes
    runStageChangeAutomations({ id: editId, name: form.name, email: form.email, phone: form.phone, company: form.company, team_id: form.team_id, tags: form.tags, pipeline_phase: form.pipeline_phase }, stage).catch(() => {});
  };
  const addOppActivity = ({ type, note }) => {
    const now = new Date().toISOString();
    setOpp(o => o ? { ...o, activity_log: [...(o.activity_log || []), { type, timestamp: now, note }] } : o);
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const addTag = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const tag = tagInput.trim().replace(/^#/, "");
      if (!(form.tags || []).includes(tag)) set("tags", [...(form.tags || []), tag]);
      setTagInput("");
    }
  };
  const removeTag = (t) => set("tags", (form.tags || []).filter(x => x !== t));

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setPhotoUrl(file_url);
      set("photo_url", file_url);
    } finally { setUploadingPhoto(false); }
  };
  const deletePhoto = () => { setPhotoUrl(""); set("photo_url", ""); };
  // Photo can also be changed from the media box (or a Google sync) — keep the card in step.
  useEffect(() => { setPhotoUrl(form.photo_url || ""); }, [form.photo_url]);

  const handleDeleteContact = async () => {
    if (!confirm("Delete this contact? This action cannot be undone.")) return;
    if (!contactId) { navigate("/crm"); return; }
    try {
      // Clean up related entities first
      const [opps, cards] = await Promise.all([
        base44.entities.Opportunity.filter({ contact_id: contactId }).catch(() => []),
        ws.filter("KanbanCard", { contact_id: contactId }).catch(() => []),
      ]);
      await Promise.all([
        ...opps.map(o => base44.entities.Opportunity.delete(o.id).catch(() => {})),
        ...cards.map(c => ws.delete("KanbanCard", c.id).catch(() => {})),
        base44.entities.Activity.deleteMany({ contact_id: contactId }).catch(() => {}),
        base44.entities.CalendarEvent.deleteMany({ contact_id: contactId }).catch(() => {}),
        base44.entities.TodoItem.deleteMany({ contact_id: contactId }).catch(() => {}),
      ]);
      await ws.delete("Contact", contactId);
    } catch (err) {
      console.error("Delete error:", err);
    }
    navigate("/crm");
  };

  const addExtraSocial = () => {
    if (!newSocialLabel.trim() || !newSocialValue.trim()) return;
    set("extra_socials", [...(form.extra_socials || []), { label: newSocialLabel.trim(), value: newSocialValue.trim() }]);
    setNewSocialLabel(""); setNewSocialValue(""); setAddingSocial(false);
  };
  const removeExtraSocial = (i) => set("extra_socials", (form.extra_socials || []).filter((_, idx) => idx !== i));

  const clearDraft = () => { localStorage.removeItem("contactDraft"); setForm({ ...EMPTY }); setPhotoUrl(""); setDraftRestored(false); };

  const canSave = form.name?.trim();
  const handleSave = async () => {
    if (!canSave) return;
    setIsSubmitting(true);
    const payload = { ...form };
    payload.source = form.source === "Other" ? (form.source_custom || "") : form.source;
    // Map social fields to schema names
    if (payload.social_facebook) payload.facebook = payload.social_facebook;
    if (payload.social_instagram) payload.instagram = payload.social_instagram;
    // Remove non-schema / internal fields that cause validation errors
    delete payload.source_custom; delete payload.extra_socials;
    delete payload.media_files;
    delete payload._newPipeline; delete payload._newPhase;
    delete payload.status; delete payload.medium; delete payload.campaign;
    delete payload.pipeline_stage; delete payload.expected_revenue;
    delete payload.social_facebook; delete payload.social_instagram;
    // Clean number fields — empty strings cause validation errors
    if (payload.expected_value === "" || payload.expected_value === undefined) delete payload.expected_value;
    if (payload.probability === "" || payload.probability === undefined) delete payload.probability;
    if (!payload.star_rating) delete payload.star_rating;
    payload.last_activity = new Date().toISOString();
    payload.created_method = "manual";
    try {
      const created = await ws.create("Contact", payload);
      runNewContactAutomations(created.id).catch(() => {});
      localStorage.removeItem("contactDraft");
      setContactId(created.id);
      createdIdRef.current = created.id;
      setForm({ ...EMPTY });
      setPhotoUrl("");
      navigate(`/add-lead?id=${created.id}`);
    } catch (err) {
      console.error("Create error:", err);
      alert("Failed to save contact: " + (err?.message || "Please check all fields and try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleMapsImport = (data) => {
    if (data.name) set("name", data.name);
    if (data.street) set("street", data.street);
    if (data.city) set("city", data.city);
    if (data.state) set("state", data.state);
    if (data.zip) set("zip", data.zip);
    if (data.country) set("country", data.country);
    if (data.phone) set("phone", data.phone);
    if (data.email) set("email", data.email);
    if (data.website) set("website", data.website);
    if (data.category) set("category", data.category);
    if (data.business_description) set("business_description", data.business_description);
    if (data.star_rating != null) set("star_rating", data.star_rating);
    if (data.google_maps_url) set("google_maps_url", data.google_maps_url);
    if (data.google_business_url) set("google_business_url", data.google_business_url);
    if (data.business_logo_url) set("business_logo_url", data.business_logo_url);
    if (data.cover_photo_url) set("cover_photo_url", data.cover_photo_url);
    if (data.industries) {
      const industries = typeof data.industries === "string" ? data.industries.split(",").map(s => s.trim()).filter(Boolean) : data.industries;
      set("industries", [...new Set([...(form.industries || []), ...industries])]);
    }
    if (data.businessHours) {
      set("business_hours", {
        monday: data.businessHours.monday || "", tuesday: data.businessHours.tuesday || "",
        wednesday: data.businessHours.wednesday || "", thursday: data.businessHours.thursday || "",
        friday: data.businessHours.friday || "", saturday: data.businessHours.saturday || "", sunday: data.businessHours.sunday || ""
      });
    }
    // Extra fields from the photo scan / Google sync
    if (data.google_rating_count != null) set("google_rating_count", data.google_rating_count);
    if (data.google_category) {
      set("google_category", data.google_category);
      set("industries", [...new Set([...(form.industries || []), data.google_category])]);
    }
    if (Array.isArray(data.services) && data.services.length) set("services", [...new Set([...(form.services || []), ...data.services])]);
    if (Array.isArray(data.sub_categories) && data.sub_categories.length) {
      const cur = (form.sub_industry || "").split(",").map(s => s.trim()).filter(Boolean);
      set("sub_industry", [...new Set([...cur, ...data.sub_categories])].join(", "));
    }
    if (data.linkedin) set("linkedin", data.linkedin);
    if (data.twitter) set("twitter", data.twitter);
    if (data.facebook) set("social_facebook", data.social_facebook || data.facebook);
    if (data.instagram) set("social_instagram", data.social_instagram || data.instagram);
  };

  const handleWebsiteScrape = (data) => {
    if (data.email && !form.email) set("email", data.email);
    if (data.phone && !form.phone) set("phone", data.phone);
    if (data.description) set("business_description", data.description);
    if (data.industries?.length) {
      const newTags = [...(form.tags || []), ...data.industries].filter((v, i, a) => a.indexOf(v) === i);
      set("tags", newTags);
    }
  };

  const addCustomSource = () => {
    const val = (form.source_custom || "").trim();
    if (!val) return;
    if (!sources.includes(val)) {
      const updated = [...sources, val];
      setSources(updated);
      localStorage.setItem("contact_sources", JSON.stringify(updated));
    }
    set("source", val);
    set("source_custom", "");
  };

  const addIndustry = (e) => {
    if ((e.key === "Enter" || e.key === ",") && industryInput.trim()) {
      e.preventDefault();
      const v = industryInput.trim();
      if (!(form.industries || []).includes(v)) set("industries", [...(form.industries || []), v]);
      setIndustryInput("");
    }
  };
  const removeIndustry = (i) => set("industries", (form.industries || []).filter((_, idx) => idx !== i));

  // Sub Industry — stored as a comma-separated string on the contact so plain
  // imports keep working; edited as chips here. Services is a true array.
  const subIndustryList = (form.sub_industry || "").split(",").map(s => s.trim()).filter(Boolean);
  const addSubIndustry = (e) => {
    if ((e.key === "Enter" || e.key === ",") && subIndustryInput.trim()) {
      e.preventDefault();
      const v = subIndustryInput.trim();
      if (!subIndustryList.includes(v)) set("sub_industry", [...subIndustryList, v].join(", "));
      setSubIndustryInput("");
    }
  };
  const removeSubIndustry = (i) => set("sub_industry", subIndustryList.filter((_, idx) => idx !== i).join(", "));
  const addService = (e) => {
    if ((e.key === "Enter" || e.key === ",") && serviceInput.trim()) {
      e.preventDefault();
      const v = serviceInput.trim();
      if (!(form.services || []).includes(v)) set("services", [...(form.services || []), v]);
      setServiceInput("");
    }
  };
  const removeService = (i) => set("services", (form.services || []).filter((_, idx) => idx !== i));

  const addCustomRelType = () => {
    const val = relInput.trim();
    if (!val) return;
    if (!customRelTypes.includes(val)) {
      const updated = [...customRelTypes, val];
      setCustomRelTypes(updated);
      localStorage.setItem("custom_rel_types", JSON.stringify(updated));
    }
    set("relationship_types", [...new Set([...(form.relationship_types || []), val])]);
    setRelInput("");
  };

  const allRelationshipTypes = ["Member", "Business", "Sponsor", "Partner", "Volunteer", "Vendor", "Photographer", "Media", "Other", ...customRelTypes];
  const allAvailableTags = [...new Set(allContacts.flatMap(c => c.tags || []))].sort();

  const logActivity = ({ type, note, extra = {}, countField, entity_id, entity_type, due_date, counter }) => {
    const now = new Date().toISOString();
    const entry = { type, timestamp: now, note, entity_id, entity_type, ...(counter ? { counter } : {}), ...(due_date ? { due_date } : {}) };
    if (oppRef.current) {
      // On opportunity card: save ONLY to this opportunity's activity_log + counts
      const o = oppRef.current;
      const oppExtra = { ...extra };
      delete oppExtra.pipeline_phase;
      if (oppExtra.tags) {
        const newTags = oppExtra.tags.filter(t => !(formRef.current.tags || []).includes(t));
        oppExtra.tags = [...new Set([...(o.tags || []), ...newTags])];
      }
      const update = {
        activity_log: [...(o.activity_log || []), entry],
        notes: o.notes ? `${o.notes}\n[${new Date().toLocaleString()}] ${note}` : `[${new Date().toLocaleString()}] ${note}`,
        last_activity: now,
        ...oppExtra,
        ...(countField ? { [countField]: (o[countField] || 0) + 1 } : {}),
      };
      const updated = { ...o, ...update };
      oppRef.current = updated;
      setOpp(updated);
      if (o.id) base44.entities.Opportunity.update(o.id, update).catch(() => {});
    } else {
      // On main contact card: save to contact's activity_log + counts
      const f = formRef.current;
      const update = {
        activity_log: [...(f.activity_log || []), entry],
        notes: f.notes ? `${f.notes}\n[${new Date().toLocaleString()}] ${note}` : `[${new Date().toLocaleString()}] ${note}`,
        last_activity: now,
        ...extra,
        ...(countField ? { [countField]: (f[countField] || 0) + 1 } : {}),
      };
      const updated = { ...f, ...update };
      formRef.current = updated;
      setForm(updated);
      if (editId) base44.entities.Contact.update(editId, update).catch(() => {});
    }
    // Notify parent (Call List session log) when embedded
    if (embedded && onEmbeddedLog) {
      // The "Called" counter mirrors what a real placed call logs.
      if (counter === "called") { onEmbeddedLog({ type: "call_initiated" }); return; }
      const tagMatch = note?.match(/Tagged: (.+)/);
      const seqMatch = note?.match(/Enrolled in sequence: (.+)/);
      const actionMap = {
        call: { type: "spoken_to" },
        left_vm: { type: "left_vm" },
        left_message: { type: "left_message" },
        text: { type: "sent_text" },
        comm_error: { type: "comm_error" },
        meeting: { type: "meeting" },
        todo: { type: "todo" },
        call_back: { type: "call_later", datetime: due_date || now },
        email: { type: "template", name: note?.replace(/^Email sent:\s*/, "") || "Email" },
        tag: { type: "tag", tag: tagMatch?.[1] || note },
        sequence: { type: "sequence", name: seqMatch?.[1] || note },
      };
      const action = actionMap[type];
      if (action) onEmbeddedLog(action);
    }
  };

  const COUNT_MAP = { meeting: "meetings_count", email: "emails_count", left_vm: "left_vm_count", left_message: "left_message_count", call: "call_count", no_answer: "no_answer_count" };
  const handleRemoveActivity = async (source, idx) => {
    const f = formRef.current;
    const entry = source === "log" ? (f.activity_log || [])[idx] : (f.call_history || [])[idx];
    const now = new Date().toISOString();
    let update;
    if (source === "log") {
      const log = (f.activity_log || []).map((e, i) => i === idx ? { ...e, removed: true } : e);
      const countField = entry && COUNT_MAP[entry.type];
      update = { activity_log: log, last_activity: now, ...(countField ? { [countField]: Math.max(0, (f[countField] || 0) - 1) } : {}) };
    } else {
      const ch = (f.call_history || []).map((e, i) => i === idx ? { ...e, removed: true } : e);
      update = { call_history: ch, call_count: Math.max(0, (f.call_count || 0) - 1), last_activity: now };
    }
    const updated = { ...f, ...update };
    formRef.current = updated;
    setForm(updated);
    if (editId) base44.entities.Contact.update(editId, update).catch(() => {});
    // Delete the corresponding entity
    if (entry && editId) {
      try {
        // Direct entity reference (new activities)
        if (entry.entity_id && entry.entity_type) {
          const gcEntity = await base44.entities[entry.entity_type].get(entry.entity_id).catch(() => null);
          await base44.entities[entry.entity_type].delete(entry.entity_id).catch(() => {});
          if (gcEntity?.google_event_id) base44.functions.invoke("googleCalendar", { action: entry.entity_type === "TodoItem" ? "delete_task" : "delete", eventId: gcEntity.google_event_id }).catch(() => {});
        }
        // Fallback: search by timestamp (old activities)
        else if (entry.type === "meeting" || entry.type === "call_back") {
          const events = await base44.entities.CalendarEvent.filter({ contact_id: editId });
          const match = events.find(e => Math.abs(new Date(e.created_date) - new Date(entry.timestamp)) < 300000);
          if (match) {
            await base44.entities.CalendarEvent.delete(match.id);
            if (match.google_event_id) base44.functions.invoke("googleCalendar", { action: "delete", eventId: match.google_event_id }).catch(() => {});
          }
        } else if (entry.type === "todo") {
          const todos = await base44.entities.TodoItem.filter({ contact_id: editId });
          const match = todos.find(t => Math.abs(new Date(t.created_date) - new Date(entry.timestamp)) < 300000);
          if (match) await base44.entities.TodoItem.delete(match.id);
        } else if (entry.type === "call" || entry.type === "email") {
          const activities = await base44.entities.Activity.filter({ contact_id: editId });
          const targetType = entry.type === "call" ? "call" : "email";
          const match = activities.find(a => a.type === targetType && Math.abs(new Date(a.created_date) - new Date(entry.timestamp)) < 300000);
          if (match) await base44.entities.Activity.delete(match.id);
        }
      } catch (e) { console.error("Entity deletion error:", e); }
    }
  };
  const refreshOpportunities = () => { if (editId) ws.list("Opportunity", "-updated_date", 500).then(opps => setOpportunities((opps || []).filter(o => o.contact_id === editId || o.lead_id === editId))).catch(() => {}); };
  const handleOpportunityCreated = (oppId) => { refreshOpportunities(); if (!oppId) return; if (embedded) onEmbeddedOppCreated?.(oppId); else navigate(`/add-lead?id=${editId}&opp=${oppId}`); };
  const handleAddToPipeline = async (phase) => {
    if (!editId) return;
    try {
      // Check if opportunity already exists for this contact on this board — update instead of duplicating
      const existingOpps = await base44.entities.Opportunity.filter({ contact_id: editId, board: pipelineBoard }).catch(() => []);
      const existingOpp = existingOpps?.[0];
      let opp;
      if (existingOpp) {
        await base44.entities.Opportunity.update(existingOpp.id, { pipeline_stage: phase, status: "opportunity" });
        opp = { ...existingOpp, pipeline_stage: phase };
      } else {
        opp = await base44.entities.Opportunity.create({ name: `${form.name || "Contact"} - ${phase}`, contact_id: editId, lead_id: editId, board: pipelineBoard, pipeline_stage: phase, status: "opportunity" });
      }

      // Also create/update KanbanCard so it shows in the Pipeline board
      const existingCards = await ws.filter("KanbanCard", { contact_id: editId, board: pipelineBoard }).catch(() => []);
      if (existingCards?.length > 0) {
        await ws.update("KanbanCard", existingCards[0].id, { column: phase, title: form.name || opp.name });
      } else {
        const card = await ws.create("KanbanCard", { board: pipelineBoard, column: phase, title: form.name || opp.name, contact_id: editId });
        await base44.entities.Opportunity.update(opp.id, { kanban_card_id: card.id });
      }

      refreshOpportunities();
      setPipelineDropdown(false);
      setOpp(opp);
      if (embedded) onEmbeddedOppCreated?.(opp.id);
      else navigate(`/add-lead?id=${editId}&opp=${opp.id}`);
    } catch (e) { console.error(e); }
  };
  const handleLeftVM = () => {
    logActivity({ type: "left_vm", note: "Left voicemail", countField: "left_vm_count", counter: "left_vm" });
    // Puts the contact into the Left Voicemail workflow(s); falls back to the
    // single "Call List: VM" email only when no such workflow is active.
    handleVoicemailFollowUp(formRef.current).catch(() => {});
  };
  const handleLeftMsg = () => logActivity({ type: "left_message", note: "Left message with person", countField: "left_message_count", counter: "left_message" });
  // After the call button fires — logCommunicationEvent already wrote to the DB
  // (activity_log + call_count). This refreshes local form state so the number
  // under the photo and the activity sidebar update instantly without a reload.
  const handleAfterCall = (channel, result) => {
    if (result) {
      const now = new Date().toISOString();
      setForm(f => {
        const updated = {
          ...f,
          activity_log: [...(f.activity_log || []), { ...result, counter: "called" }],
          call_count: (f.call_count || 0) + 1,
          last_comm_method: channel,
          last_activity: now,
          last_call_date: now,
        };
        formRef.current = updated;
        return updated;
      });
      cardOpenTimeRef.current = Date.now();
    }
    if (embedded && onEmbeddedLog) onEmbeddedLog({ type: "call_initiated" });
  };
  const handleCalled = () => logActivity({ type: "call", note: "Called", countField: "call_count", counter: "called" });
  const handleSpokeTo = () => logActivity({ type: "call", note: "Spoke to contact", countField: "spoken_to_count", counter: "spoke_to" });
  const handleSentText = () => logActivity({ type: "text", note: "Sent text message", countField: "texts_sent_count", counter: "sent_text" });

  const handleCounterAdjust = (cfg, delta) => {
    const cur = (opp ? opp[cfg.countField] : form[cfg.countField]) || 0;
    const next = Math.max(0, cur + delta);
    if (opp) updateOpp({ [cfg.countField]: next });
    else set(cfg.countField, next);
  };
  const handleCounterRemoveEntry = (cfg, idx) => {
    if (opp) {
      const logs = [...(opp.activity_log || [])];
      if (!logs[idx]) return;
      logs[idx] = { ...logs[idx], removed: true };
      updateOpp({ activity_log: logs, [cfg.countField]: Math.max(0, (opp[cfg.countField] || 0) - 1) });
    } else {
      const logs = [...(form.activity_log || [])];
      if (!logs[idx]) return;
      logs[idx] = { ...logs[idx], removed: true };
      set("activity_log", logs);
      set(cfg.countField, Math.max(0, (form[cfg.countField] || 0) - 1));
    }
  };
  const handleCommError = () => setShowCommError(true);
  const handleCommErrorSave = ({ reason, badNumber, clear, badInfo = [] }) => {
    const cleanTags = [...(form.tags || [])].filter(t => t !== "Comm Error" && t !== "Bad #");
    if (clear || !reason) {
      logActivity({ type: "comm_error", note: "Communication error cleared", extra: { tags: cleanTags } });
    } else {
      const updatedTags = [...cleanTags, "Comm Error", ...(badNumber ? ["Bad #"] : [])];
      const badNote = badInfo.length ? ` on ${badInfo.map(b => b.value).join(", ")}` : "";
      logActivity({ type: "comm_error", note: `Communication Error: ${reason}${badNote}${badNumber ? " (Bad #)" : ""}`, countField: "comm_errors_count", counter: "comm_error", extra: { tags: updatedTags, ...badInfoPatch(form, badInfo) } });
    }
    setShowCommError(false);
  };
  const handleNotInterested = () => logActivity({ type: "tag", note: "Tagged: Not Interested", extra: { tags: [...new Set([...(form.tags || []), "Not Interested"])], pipeline_phase: "Lost" } });
  const handleNotGoodFit = () => logActivity({ type: "tag", note: "Tagged: Not a Good Fit", extra: { tags: [...new Set([...(form.tags || []), "Not a Good Fit"])], pipeline_phase: "Lost" } });
  const handleSequence = (name) => { logActivity({ type: "sequence", note: `Enrolled in sequence: ${name}`, extra: { tags: [...new Set([...(form.tags || []), `sequence:${name}`])] } }); setShowSeqDropdown(false); };
  const handleAddTagQuick = (tag) => {
    const clean = tag.trim().replace(/^#/, "");
    if (!clean || (form.tags || []).includes(clean)) return;
    logActivity({ type: "tag", note: `Tagged: ${clean}`, extra: { tags: [...(form.tags || []), clean] } });
    setQuickTag("");
  };
  const handleMeetingBooked = (event) => {
    // The booking modal prefixes the description with an auto contact-details
    // block; everything after it is the user's own pre-meeting note — carry
    // it onto the contact's activity timeline so it's never lost.
    const userNotes = (event?.description || "").split("\n\n").slice(1).join("\n\n").trim();
    logActivity({ type: "meeting", note: `Meeting scheduled${userNotes ? ` — ${userNotes.slice(0, 300)}` : ""}`, countField: "meetings_count", extra: { pipeline_phase: "Meeting Set" }, entity_id: event?.id, entity_type: event ? "CalendarEvent" : undefined, due_date: event ? `${event.date}T${event.time || "10:00"}` : null });
    setShowMeeting(false);
  };
  const handleTaskSave = (result) => {
    const { calendarEventId, title, method, datetime, note } = result;
    if (datetime) {
      logActivity({ type: "call_back", note: `Task: ${title} (${method}) scheduled${note ? " — " + note : ""}`, extra: { followup_date: new Date(datetime).toISOString(), followup_notes: note }, entity_id: calendarEventId, entity_type: calendarEventId ? "TodoItem" : undefined, due_date: datetime });
    } else {
      logActivity({ type: "todo", note: `Task: ${title}${note ? " — " + note : ""}` });
    }
    setShowTaskModal(false);
  };

  // Quick "Call Back" action — schedules a callback activity + applies the
  // pipeline rule: only add to Qualified if the contact has NO pipeline
  // opportunity yet. If they're already in any pipeline, leave the phase alone.
  const handleCallBackConfirm = async ({ datetime, note, time_of_day }) => {
    setShowCallBack(false);
    if (!datetime) return;
    // 1. Log the callback activity (with call metadata so it's trackable)
    const meta = buildCallMetadata(formRef.current, datetime);
    logActivity({
      type: "call_back",
      note: `Call back scheduled${note ? " — " + note : ""}`,
      extra: { followup_date: datetime, followup_notes: note },
      due_date: datetime,
    });
    // 2. Pipeline rule — only if not already in a pipeline
    if (editId && opportunities.length === 0) {
      try {
        const existing = await base44.entities.Opportunity.filter({ contact_id: editId }).catch(() => []);
        if (!existing || existing.length === 0) {
          await handleAddToPipeline("Qualified");
        }
      } catch (e) { /* already in pipeline or error — leave as-is */ }
    }
  };

  const openNextActivity = async () => {
    if (!nextUpcoming || !editId) return;
    if (nextUpcoming.type === "callback") {
      setActivityDetail({ ...formRef.current, _type: "followup", _entity: "Contact" });
      return;
    }
    const entityType = nextUpcoming.type === "meeting" ? "CalendarEvent" : "TodoItem";
    const items = await ws.filter(entityType, { contact_id: editId }).catch(() => []);
    const match = items.find(i => (i.title || i.subject) === nextUpcoming.title) || items[0];
    if (match) setActivityDetail({ ...match, _type: nextUpcoming.type, _entity: entityType });
  };

  // Status summary now lives in ContactStatusCard at the top of the card.

  // Sequence tracking: current + old
  const currentSeqs = (form.tags || []).filter(t => t.startsWith("sequence:")).map(t => t.replace("sequence:", ""));
  const oldSeqs = [...new Set((form.activity_log || []).filter(e => e.type === "sequence").map(e => (e.note || "").replace("Enrolled in sequence: ", "")).filter(n => n && !currentSeqs.includes(n)))];
  const displayContact = relatedContacts.find(c => c.id === form.display_contact_id) || relatedContacts[0] || null;

  // Color codes for this contact card (outline + call button). Shared across Main/Opportunity/Call List.
  const cardColors = getContactCardColors({ contact: form, opportunities, demoState });
  // The current email bounced (returned to sender) — field shows red.
  const emailIsBad = !!form.email && (form.bounced_emails || []).map(e => e.toLowerCase()).includes(form.email.trim().toLowerCase());

  const formatCallTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (<div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>);
  }
  if (loadError) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">Couldn't load this contact — the app hit its request limit for a moment.</p>
        <button onClick={() => setLoadAttempt(a => a + 1)} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Try again</button>
      </div>
    );
  }

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className={`${embedded ? (embeddedCompact ? "bg-background flex flex-col rounded-2xl" : "bg-background flex flex-col rounded-2xl lg:overflow-hidden lg:h-[calc(100vh-200px)]") : "min-h-screen bg-background flex flex-col"} ${embeddedCompact ? "compact-stack" : ""}`} style={(embedded || demoState) && cardColors.outlineStyle ? cardColors.outlineStyle : undefined}>
      {/* Header — compact when embedded */}
      {embedded ? (
        <div className="flex flex-col gap-1.5 px-3 py-2 border-b border-border bg-card">
          {/* Row 1: badge + name (left) · time + settings + history + Next (right) */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full flex-shrink-0 ${opp ? "bg-primary/10 text-primary" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400"}`}>{opp ? "Opp" : "Main"}</span>
              <button onClick={() => { const url = `/add-lead?id=${contactId}${opp ? `&opp=${opp.id}` : ""}`; onOpenFullCard ? onOpenFullCard(url) : navigate(url); }} className="text-sm font-syne font-bold truncate hover:text-primary hover:underline" title="Open full page">{form.name || "Contact"}</button>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <span className="text-xs font-mono font-semibold text-primary bg-primary/10 px-2 py-1 rounded-lg">{formatCallTime(embeddedCallSeconds)}</span>
              <ContactCardActions form={form} set={set} onImport={() => setShowGoogleMapsImport(true)} compact />
              <button onClick={() => setShowSettings(true)} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg" title="Settings"><Settings className="w-3.5 h-3.5" /></button>
              <CardColorLegend />
              {onEmbeddedAdvance && <button onClick={onEmbeddedAdvance} title="Skip this contact — not counted as a call" className="px-3 py-1.5 border border-border bg-card text-muted-foreground rounded-lg text-xs font-medium hover:bg-muted">Skip →</button>}
            </div>
          </div>
        </div>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-y-2 px-4 sm:px-6 py-3 border-b border-border bg-card sticky top-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-3.5 h-3.5" /><span className="text-primary font-medium">Back</span>
          </button>
          <span className="text-muted-foreground text-xs">/</span>
          <span className="text-xs font-medium truncate">{form.name || (editId ? "Edit" : "New")}</span>
          <span className={`ml-2 hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${opp ? "bg-primary/10 text-primary" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400"}`}>{opp ? "Opportunity Contact Card" : "NEW MAIN CONTACT CARD"}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <div className="hidden sm:block"><CardColorLegend /></div>
          {contactId && <button onClick={() => setShowSettings(true)} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg" title="Contact Settings"><Settings className="w-3.5 h-3.5" /></button>}
          <ContactCardActions form={form} set={set} onImport={() => setShowGoogleMapsImport(true)} />
          {contactId && <button onClick={handleDeleteContact} className="p-1 text-destructive hover:bg-destructive/10 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>}
          <button onClick={() => navigate(-1)} className="p-1 text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
          {contactId && <span className="text-xs text-muted-foreground hidden sm:inline">Auto-saving...</span>}
          {!contactId && (
            <button onClick={handleSave} disabled={!canSave || isSubmitting} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5">
              {isSubmitting ? "Saving..." : "Save Contact"}
            </button>
          )}
          {draftRestored && <button onClick={clearDraft} className="text-xs text-amber-600 hover:text-amber-700 underline">Clear Draft</button>}
        </div>
      </div>
      )}

      <div className={`flex ${embeddedCompact ? "flex-col" : embedded ? "flex-1 flex-col lg:overflow-hidden lg:flex-row" : "flex-1 flex-col md:overflow-hidden md:flex-row"}`}>
        {/* Main content — mobile is one long continuous page (the browser
            scrolls the whole document); tablet/PC give the columns their own
            scroll areas as before. */}
        <div className={`${embeddedCompact ? "overflow-x-hidden contact-form" : embedded ? "flex-1 min-w-0 contact-form overflow-x-hidden lg:overflow-y-auto" : "flex-1 contact-form overflow-x-hidden md:overflow-y-auto"}`}>
          {opp && (
            <div className="px-6 py-3 border-b border-border bg-card sticky top-0 z-[5]">
              <PipelineTimeline board={opp.board || "deals"} currentStage={opp.pipeline_stage} status={opp.status} onStageChange={handleOppStageChange} columns={boardColumns} />
            </div>
          )}
          {/* Hero */}
          <div className="px-4 sm:px-6 py-3 border-b border-border bg-card/50">
            <div className={`flex flex-col ${embeddedCompact ? "" : embedded ? "2xl:flex-row" : "lg:flex-row"} items-start gap-4`}>
              <div className="flex-1 min-w-0 w-full space-y-2">
                {/* Company name — full width above the photo */}
                <input value={form.name} onChange={e => set("name", e.target.value)} placeholder={form.is_company ? "Company Name..." : "Full Name..."} className="w-full text-lg font-syne font-bold bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-none pb-0.5" />

                {/* Photo (opens media) · type, history, to-dos · socials · sequence info */}
                <div className="flex items-start gap-3">
                  <ContactPhotoButton photoUrl={photoUrl} isCompany={form.is_company} name={form.name} mediaCount={form.media_files?.length || 0} onOpen={() => setShowUploadMedia(true)} onDelete={deletePhoto} />
                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <ContactTypeDropdown form={form} set={set} />
                      {editId && (
                        <button onClick={() => setShowHistory(true)} className="relative h-7 px-2 bg-indigo-100 text-indigo-700 rounded-lg text-xs font-medium flex items-center gap-1 hover:bg-indigo-200" title="Account History">
                          <Briefcase className="w-3.5 h-3.5" />{opportunities.length > 0 && opportunities.length}
                          {upcomingCount > 0 && <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-amber-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">{upcomingCount}</span>}
                        </button>
                      )}
                      {hasTodo && <span className="h-7 px-2 bg-purple-100 text-purple-700 rounded-lg text-xs font-medium flex items-center gap-1" title="Has open to-dos"><ListTodo className="w-3.5 h-3.5" /> To-Do</span>}
                    </div>
                    {editId && <div className="flex items-center gap-1.5"><SocialMediaDropdown contact={form} /></div>}
                    {opp && contactId && (
                      <button onClick={() => navigate(`/add-lead?id=${contactId}`)} className="text-xs text-primary flex items-center gap-1 hover:underline self-start">
                        <Building2 className="w-3 h-3" /> Main Contact Card →
                      </button>
                    )}
                    {!opp && opportunities.length > 0 && contactId && (
                      <div className="flex flex-wrap gap-1">
                        {opportunities.map(o => (
                          <button key={o.id} onClick={() => navigate(`/add-lead?id=${contactId}&opp=${o.id}`)} className="text-xs text-primary flex items-center gap-1 hover:underline">
                            <Briefcase className="w-3 h-3" /> {o.name} →
                          </button>
                        ))}
                      </div>
                    )}
                    {displayContact && (
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <button onClick={() => navigate(`/add-lead?id=${displayContact.id}`)} className="text-primary hover:underline flex items-center gap-1 font-medium" title="Open this contact's card">
                          {displayContact.is_company ? <Building2 className="w-3 h-3" /> : <User className="w-3 h-3" />}
                          <span className="truncate max-w-[160px]">{displayContact.name}</span>
                        </button>
                        {displayContact.phone && <CommunicationActions contact={displayContact} size="xs" sourcePage="ContactCard" />}
                        {displayContact.email && (
                          <button onClick={() => openHubTab("email", displayContact.id)} className="text-muted-foreground hover:text-primary flex items-center gap-0.5" title="Email this contact in the Communication Hub">
                            <Mail className="w-2.5 h-2.5" /> {displayContact.email}
                          </button>
                        )}
                      </div>
                    )}
                    {/* Sequence info + tags */}
                    <div className="flex flex-wrap gap-1.5">
                      {currentSeqs.map(s => <button key={s} onClick={() => navigate("/automations")} className="text-xs px-1.5 py-0.5 bg-pink-100 text-pink-700 rounded-lg flex items-center gap-0.5 hover:bg-pink-200"><Zap className="w-2.5 h-2.5" /> {s}</button>)}
                      {oldSeqs.map(s => <button key={s} onClick={() => navigate("/automations")} className="text-xs px-1.5 py-0.5 bg-gray-200 text-gray-600 rounded-lg flex items-center gap-0.5 line-through"><Zap className="w-2.5 h-2.5" /> {s}</button>)}
                      {(form.tags || []).map(t => (
                        <span key={t} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">#{t}<button onClick={() => removeTag(t)} className="hover:text-destructive">×</button></span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Phone | call time · call button | Google · email */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 flex items-center min-w-0 h-9 bg-background border border-border rounded-lg focus-within:ring-2 focus-within:ring-primary/20">
                      <div className="pl-0.5 flex-shrink-0"><PhoneTypeToggle value={form.phone_type || "phone"} onChange={v => set("phone_type", v)} /></div>
                      <input value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="Phone..." className="flex-1 min-w-0 px-2 py-1 bg-transparent border-0 text-sm focus:outline-none" />
                      <TextOptionDropdown form={form} />
                    </div>
                    <PreferredCallTimeButton size="sm" value={form.preferred_call_time} note={form.preferred_call_time_note}
                      onChange={(p) => { set("preferred_call_time", p.preferred_call_time); set("preferred_call_time_note", p.preferred_call_time_note); }} />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 items-center">
                    <div className="min-w-0">
                      {form.phone && <CommunicationActions contact={form} size="md" sourcePage="ContactCard" className="w-full" timeOnCard={Math.floor((Date.now() - cardOpenTimeRef.current) / 1000)} onAfterAction={handleAfterCall} />}
                    </div>
                    <div className="min-w-0"><SyncWithGoogleButton form={{ ...form, id: contactId }} set={set} embedded={embedded} onSearch={() => openGoogleSearch(form)} /></div>
                  </div>
                  <div className={`flex items-center min-w-0 h-9 border rounded-lg focus-within:ring-2 focus-within:ring-primary/20 ${emailIsBad ? "bg-red-50 dark:bg-red-950/30 border-red-500 [&_input]:text-red-600 [&_input]:font-semibold" : "bg-background border-border"}`}>
                    <div className="pl-2 flex-shrink-0">
                      {form.email ? (
                        <button onClick={() => openHubTab("email", editId)} className="hover:scale-110 transition-transform" title="Open this contact's emails in the Communication Hub"><Mail className="w-3.5 h-3.5 text-primary" /></button>
                      ) : (
                        <Mail className="w-3.5 h-3.5 text-primary" />
                      )}
                    </div>
                    <input value={form.email} onChange={e => set("email", e.target.value)} type="email" placeholder="Email..." className="flex-1 min-w-0 px-2 py-1 bg-transparent border-0 text-sm focus:outline-none" />
                  </div>
                  <BadEmailNotice form={form} contactId={contactId} onUpdated={(c) => { const u = { email: c.email, email_bounced: c.email_bounced, email_fix_status: c.email_fix_status, bounced_emails: c.bounced_emails, tags: c.tags, activity_log: c.activity_log, comm_errors_count: c.comm_errors_count }; formRef.current = { ...formRef.current, ...u }; setForm(f => ({ ...f, ...u })); }} />
                </div>
              </div>
              {/* Right side: Create Activity + Pipeline + Contact Status */}
              <div className={`w-full ${embeddedCompact ? "" : embedded ? "2xl:w-[360px]" : "lg:w-[360px]"} flex-shrink-0 border border-border rounded-xl bg-card overflow-hidden`}>
                <div className="p-3">
                  <PipelineSection opportunities={opportunities} opp={opp} editId={editId} pipelineBoard={pipelineBoard} onSetPipelineBoard={setPipelineBoard} newPhase={newPhase} onSetNewPhase={setNewPhase} onAddToPipeline={handleAddToPipeline} onCreateActivity={() => setCreateActivitySignal(n => n + 1)} />
                </div>
                <div className="border-t border-border">
                  <ContactStatusCard form={form} set={set} nextUpcoming={nextUpcoming} upcomingCount={upcomingCount} onNextActivity={openNextActivity} />
                </div>
              </div>
            </div>
            {/* Log Activity — stretched across the card above the contacts */}
            <div className="mt-3 pt-3 border-t border-border">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Log Activity</h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1.5 items-stretch [&>*]:w-full [&>*>button]:w-full [&>*>button]:h-full [&>button]:justify-center [&>button]:whitespace-nowrap">
                <ActionCounterButton icon={Phone} label="Called" cfg={COUNTER_CFG.called} source={opp || form} disabled={isSubmitting} onClick={handleCalled} onOpenHistory={setCounterHistory} buttonClass="border border-border text-muted-foreground hover:bg-primary/5 hover:text-primary" />
                <ActionCounterButton icon={PhoneCall} label="Spoke To" cfg={COUNTER_CFG.spoke_to} source={opp || form} disabled={isSubmitting} onClick={handleSpokeTo} onOpenHistory={setCounterHistory} buttonClass="border border-border text-muted-foreground hover:bg-emerald-50 hover:text-emerald-600" />
                <ActionCounterButton icon={Voicemail} label="Left VM" cfg={COUNTER_CFG.left_vm} source={opp || form} disabled={isSubmitting} onClick={handleLeftVM} onOpenHistory={setCounterHistory} buttonClass="border border-border text-muted-foreground hover:bg-muted" />
                <ActionCounterButton icon={MessageSquare} label="Left Msg" cfg={COUNTER_CFG.left_message} source={opp || form} disabled={isSubmitting} onClick={handleLeftMsg} onOpenHistory={setCounterHistory} buttonClass="border border-border text-muted-foreground hover:bg-muted" />
                <ActionCounterButton icon={MessageCircle} label="Sent Text" cfg={COUNTER_CFG.sent_text} source={opp || form} disabled={isSubmitting} onClick={handleSentText} onOpenHistory={setCounterHistory} buttonClass="border border-border text-muted-foreground hover:bg-cyan-50 hover:text-cyan-600" />
                <ActionCounterButton icon={AlertTriangle} label="Comm Error" cfg={COUNTER_CFG.comm_error} source={opp || form} disabled={isSubmitting} onClick={handleCommError} onOpenHistory={setCounterHistory} buttonClass={(form.tags || []).includes("Comm Error") ? "bg-red-600 text-white hover:bg-red-700" : "border border-border bg-transparent text-red-600 hover:bg-red-50"} />
                <button onClick={handleNotInterested} disabled={isSubmitting} className={"px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 " + ((form.tags || []).includes("Not Interested") ? "bg-red-100 text-red-700" : "border border-border text-muted-foreground hover:bg-muted")}>Not Interested</button>
                <button onClick={handleNotGoodFit} disabled={isSubmitting} className={"px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 " + ((form.tags || []).includes("Not a Good Fit") ? "bg-gray-800 text-white" : "border border-border text-muted-foreground hover:bg-muted")}>Not a Good Fit</button>
                <button onClick={() => setShowCallBack(true)} disabled={isSubmitting} className="px-3 py-1.5 border border-primary text-primary rounded-lg text-xs font-medium hover:bg-primary/10 disabled:opacity-50 flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" /> Call Back</button>
                {contactId && manualWorkflows.length > 0 && (
                  <div className="relative">
                    <button onClick={() => setShowWorkflowMenu(o => !o)} disabled={isSubmitting} className="w-full justify-center px-3 py-1.5 border border-primary text-primary rounded-lg text-xs font-medium hover:bg-primary/10 disabled:opacity-50 flex items-center gap-1"><Zap className="w-3.5 h-3.5" /> Run Workflow</button>
                    {showWorkflowMenu && (
                      <div className="absolute top-full left-0 mt-1 z-50 w-56 bg-card border border-border rounded-xl shadow-xl py-1">
                        {manualWorkflows.map(a => (
                          <button key={a.id} onClick={() => { runManualTriggerAutomations(contactId).then(r => { setShowWorkflowMenu(false); if (r.fired > 0 && embedded) onEmbeddedLog?.({ type: "sequence", name: a.name }); alert(r.fired > 0 ? `Started: ${a.name}` : "No matching workflow started"); }).catch(() => setShowWorkflowMenu(false)); }} className="w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-center gap-2">
                            <Zap className="w-3 h-3 text-primary" /> {a.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Pending items now pinned at top of All Activity feed in the sidebar */}

          {/* Associated contacts & businesses — ALWAYS visible in embedded
              (call session) mode, so they're reachable on tablets/phones
              without opening Full Contact Details. Dual-tabbed; the default
              tab flips by contact type. */}
          {embedded && contactId && (
            <div className="px-4 pt-3">
              <AssociatedContacts contact={form} set={set} editId={contactId} />
            </div>
          )}

          {/* Collapsible Full Details (embedded mode) */}
          {embedded && (
            <button onClick={() => setShowEmbeddedDetails(!showEmbeddedDetails)} className="flex items-center justify-between w-full px-4 py-2.5 mx-4 bg-muted/50 rounded-lg text-xs font-semibold text-muted-foreground uppercase hover:bg-muted transition-colors" style={{ width: "calc(100% - 2rem)" }}>
              <span>Full Contact Details</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showEmbeddedDetails ? "rotate-180" : ""}`} />
            </button>
          )}
          {(!embedded || showEmbeddedDetails) && (
          <div className="px-6 py-4">
            <div className="space-y-4 max-w-5xl xl:max-w-7xl mx-auto w-full">
              {/* Two-column layout — both columns flush at the top. The right
                  column starts with the Secondary Contact box (secondary phone
                  + email stacked, "+ Add" for third phones/emails). */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                <div className="border border-border rounded-xl p-3 space-y-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Address</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Street</label>
                      <div className="flex gap-1.5">
                        <input value={form.street} onChange={e => set("street", e.target.value)} placeholder="Street address" className={inputCls} />
                        <AddressNavDropdown street={form.street} city={form.city} state={form.state} zip={form.zip} country={form.country} googleMapsUrl={form.google_maps_url} googleBusinessUrl={form.google_business_url} />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Street 2</label>
                      <input value={form.street2} onChange={e => set("street2", e.target.value)} placeholder="Street 2 / Suite" className={inputCls} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[["City", "city"], ["State", "state"], ["ZIP", "zip"], ["Country", "country"]].map(([l, k]) => (
                      <div key={k}>
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">{l}</label>
                        <input value={form[k] || ""} onChange={e => set(k, e.target.value)} placeholder={l} className={inputCls} />
                      </div>
                    ))}
                  </div>

                  {/* Google business info — under the address */}
                  <div className="pt-3 border-t border-border space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Google Business</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Star Rating</label>
                        <div className="flex items-center gap-2">
                          <input type="number" min="0" max="5" step="0.1" value={form.star_rating ?? ""} onChange={e => set("star_rating", e.target.value === "" ? "" : parseFloat(e.target.value))} placeholder="Star rating (0-5)..." className={inputCls} />
                          <span className="text-sm flex-shrink-0">{form.star_rating ? "⭐".repeat(Math.floor(form.star_rating)) : "—"}</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Review Count</label>
                        <input type="number" min="0" value={form.google_rating_count ?? ""} onChange={e => set("google_rating_count", e.target.value === "" ? "" : parseInt(e.target.value) || 0)} placeholder="Review count..." className={inputCls} />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Google Business Profile</label>
                      <div className="flex gap-1.5">
                        <input value={form.google_business_url || ""} onChange={e => set("google_business_url", e.target.value)} placeholder="Google Business Profile URL..." className={inputCls} />
                        {form.google_business_url && (
                          <a href={form.google_business_url} target="_blank" rel="noreferrer" className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center flex-shrink-0" title="Open Business Profile"><Globe className="w-3.5 h-3.5" /></a>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Google Maps Link</label>
                      <div className="flex gap-1.5">
                        <input value={form.google_maps_url || ""} onChange={e => set("google_maps_url", e.target.value)} placeholder="Google Maps link..." className={inputCls} />
                        {form.google_maps_url && (
                          <a href={form.google_maps_url} target="_blank" rel="noreferrer" className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center flex-shrink-0" title="Open in Google Maps"><MapPin className="w-3.5 h-3.5" /></a>
                        )}
                      </div>
                    </div>
                    {form.is_company && (
                      <div>
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Business Hours</label>
                        <div className="grid grid-cols-2 gap-2">
                          {BUSINESS_HOURS.map(day => (
                            <div key={day}>
                              <label className="text-xs text-muted-foreground capitalize block mb-0.5">{day}</label>
                              <input value={form.business_hours?.[day] || ""} onChange={e => set("business_hours", { ...form.business_hours, [day]: e.target.value })} placeholder="9am-5pm" className={inputCls} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Industry & Services — sits at the bottom of the Address
                      box, so it rides up automatically when company-only
                      fields (Business Hours) are hidden on person cards. */}
                  <div className="pt-3 border-t border-border space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Industry & Services</h3>
                    <div>
                      <p className="text-[11px] font-medium text-foreground mb-1">Industry — what the company does</p>
                      <div className="flex flex-wrap gap-1 mb-1">
                        {(form.industries || []).map((ind, i) => (
                          <span key={ind} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">{ind}<button onClick={() => removeIndustry(i)} className="hover:text-destructive">×</button></span>
                        ))}
                        {!(form.industries || []).length && <span className="text-xs text-muted-foreground italic">e.g. Construction</span>}
                      </div>
                      <input value={industryInput} onChange={e => setIndustryInput(e.target.value)} onKeyDown={addIndustry} placeholder="Add industry (Enter)..." className={inputCls} />
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-foreground mb-1">Sub Industry — specialties under the industry</p>
                      <div className="flex flex-wrap gap-1 mb-1">
                        {subIndustryList.map((s, i) => (
                          <span key={s} className="text-xs px-2 py-0.5 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 rounded-full flex items-center gap-1">{s}<button onClick={() => removeSubIndustry(i)} className="hover:text-destructive">×</button></span>
                        ))}
                        {!subIndustryList.length && <span className="text-xs text-muted-foreground italic">e.g. Decks, Siding, Framing, Remodels</span>}
                      </div>
                      <input value={subIndustryInput} onChange={e => setSubIndustryInput(e.target.value)} onKeyDown={addSubIndustry} placeholder="Add sub industry (Enter)..." className={inputCls} />
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-foreground mb-1">Services — what they offer</p>
                      <div className="flex flex-wrap gap-1 mb-1">
                        {(form.services || []).map((s, i) => (
                          <span key={s} className="text-xs px-2 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 rounded-full flex items-center gap-1">{s}<button onClick={() => removeService(i)} className="hover:text-destructive">×</button></span>
                        ))}
                        {!(form.services || []).length && <span className="text-xs text-muted-foreground italic">Type a service, hit Enter</span>}
                      </div>
                      <input value={serviceInput} onChange={e => setServiceInput(e.target.value)} onKeyDown={addService} placeholder="Add service (Enter)..." className={inputCls} />
                    </div>
                  </div>
                </div>

                {/* Associated Contacts + Website & Social — right of the address section */}
                <div className="space-y-3">
                  {/* Secondary Contact — phone + email stacked in the right column,
                      styled like the boxes up top. "+ Add" adds a third phone/email;
                      the email icon opens this contact's emails in the Hub. */}
                  <div className="border border-border rounded-xl p-3 space-y-2">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Secondary Contact Info</h3>
                    <div className="flex items-center gap-1.5">
                      <div className="flex items-center flex-1 min-w-0 h-8 bg-background border border-border rounded-lg focus-within:ring-2 focus-within:ring-primary/20">
                        <div className="pl-0.5 flex-shrink-0"><PhoneTypeToggle value={form.phone_secondary_type || "mobile"} onChange={v => set("phone_secondary_type", v)} /></div>
                        <input value={form.phone_secondary} onChange={e => set("phone_secondary", e.target.value)} placeholder="Secondary Phone..." className="flex-1 min-w-0 px-2 py-1 bg-transparent border-0 text-xs focus:outline-none" />
                        <TextOptionDropdown form={form} numsOverride={form.phone_secondary ? [{ number: form.phone_secondary, type: form.phone_secondary_type || "mobile", label: "Secondary" }] : []} />
                      </div>
                      <button onClick={() => set("phone_numbers", [...(form.phone_numbers || []), { number: "", type: "mobile" }])} className="text-[10px] text-primary hover:text-primary/80 font-medium whitespace-nowrap flex items-center gap-0.5 flex-shrink-0" title="Add another phone number"><Plus className="w-3 h-3" /> Add</button>
                    </div>
                    {(form.phone_numbers || []).map((p, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <div className="flex items-center flex-1 min-w-0 h-8 bg-background border border-border rounded-lg focus-within:ring-2 focus-within:ring-primary/20">
                          <div className="pl-0.5 flex-shrink-0"><PhoneTypeToggle value={p.type || "phone"} onChange={v => { const arr = [...(form.phone_numbers || [])]; arr[i] = { ...arr[i], type: v }; set("phone_numbers", arr); }} /></div>
                          <input value={p.number || ""} onChange={e => { const arr = [...(form.phone_numbers || [])]; arr[i] = { ...arr[i], number: e.target.value }; set("phone_numbers", arr); }} placeholder={`Phone ${i + 2}...`} className="flex-1 min-w-0 px-2 py-1 bg-transparent border-0 text-xs focus:outline-none" />
                        </div>
                        <button onClick={() => set("phone_numbers", (form.phone_numbers || []).filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove phone"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                    <div className="flex items-center gap-1.5">
                      <div className="flex items-center flex-1 min-w-0 h-8 bg-background border border-border rounded-lg focus-within:ring-2 focus-within:ring-primary/20">
                        <div className="pl-1.5 flex-shrink-0">
                          {form.email_secondary && contactId ? (
                            <button onClick={() => openHubTab("email", contactId)} className="hover:scale-110 transition-transform" title="Open this contact's emails in the Communication Hub"><Mail className="w-3.5 h-3.5 text-primary" /></button>
                          ) : (
                            <Mail className="w-3.5 h-3.5 text-primary" />
                          )}
                        </div>
                        <input value={form.email_secondary} onChange={e => set("email_secondary", e.target.value)} type="email" placeholder="Secondary Email..." className="flex-1 min-w-0 px-2 py-1 bg-transparent border-0 text-xs focus:outline-none" />
                      </div>
                      <button onClick={() => set("additional_emails", [...(form.additional_emails || []), ""])} className="text-[10px] text-primary hover:text-primary/80 font-medium whitespace-nowrap flex items-center gap-0.5 flex-shrink-0" title="Add another email"><Plus className="w-3 h-3" /> Add</button>
                    </div>
                    {(form.additional_emails || []).map((em, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <div className="flex items-center flex-1 min-w-0 h-8 bg-background border border-border rounded-lg focus-within:ring-2 focus-within:ring-primary/20">
                          <div className="pl-1.5 flex-shrink-0"><Mail className="w-3.5 h-3.5 text-primary" /></div>
                          <input value={em} onChange={e => { const arr = [...(form.additional_emails || [])]; arr[i] = e.target.value; set("additional_emails", arr); }} type="email" placeholder={`Email ${i + 2}...`} className="flex-1 min-w-0 px-2 py-1 bg-transparent border-0 text-xs focus:outline-none" />
                        </div>
                        <button onClick={() => set("additional_emails", (form.additional_emails || []).filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove email"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                  </div>

                  {/* Contact Source — dropdown with the custom field right
                      beside it on the same line, above the Associated Contacts. */}
                  <div className="border border-border rounded-xl p-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Contact Source</h3>
                    <div className="flex items-center gap-1.5">
                      <select value={form.source} onChange={e => set("source", e.target.value)} className={inputCls + " flex-1 min-w-0"}>
                        <option value="">Select...</option>
                        {sources.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      {form.source === "Other" && (
                        <input value={form.source_custom || ""} onChange={e => set("source_custom", e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomSource(); } }} placeholder="Type source, hit Enter..." className={inputCls + " flex-1 min-w-0"} />
                      )}
                    </div>
                  </div>

                  {/* Job Title — person contacts, by the Secondary Contact Info */}
                  {!form.is_company && (
                    <div className="border border-border rounded-xl p-3">
                      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Job Title</h3>
                      <input value={form.job_position} onChange={e => set("job_position", e.target.value)} placeholder="e.g. VP of Sales..." className={inputCls} />
                    </div>
                  )}
                  {!embedded && <AssociatedContacts contact={form} set={set} editId={contactId} />}

                  {/* Website & Social — website above the social fields, in columns */}
                  <div className="border border-border rounded-xl p-3 space-y-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Website & Social</h3>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Website</label>
                      <div className="flex gap-1.5">
                        <input value={form.website} onChange={e => set("website", e.target.value)} placeholder="Website URL..." className={inputCls} />
                        {form.website && <button onClick={() => setShowWebsiteScraper(true)} className="px-3 py-2 bg-muted border border-border rounded-lg hover:bg-muted/80 flex-shrink-0" title="Scrape"><Search className="w-3.5 h-3.5" /></button>}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {DEFAULT_SOCIALS.map(({ label, key, icon: Icon }) => (
                        <div key={key}>
                          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">{label}</label>
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center flex-shrink-0"><Icon className="w-3 h-3 text-muted-foreground" /></div>
                            <input value={form[key] || ""} onChange={e => set(key, e.target.value)} placeholder={`${label}...`} className={inputCls + " text-xs"} />
                          </div>
                        </div>
                      ))}
                    </div>
                    {(form.extra_socials || []).map((s, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center flex-shrink-0"><Link className="w-3 h-3 text-muted-foreground" /></div>
                        <input value={s.value} onChange={e => { const u = [...(form.extra_socials || [])]; u[i] = { ...u[i], value: e.target.value }; set("extra_socials", u); }} placeholder={`${s.label}...`} className={inputCls + " text-xs"} />
                        <button onClick={() => removeExtraSocial(i)} className="p-1 text-muted-foreground hover:text-destructive"><X className="w-3 h-3" /></button>
                      </div>
                    ))}
                    {addingSocial ? (
                      <div className="flex gap-2 items-end">
                        <input list="social-platforms" value={newSocialLabel} onChange={e => setNewSocialLabel(e.target.value)} placeholder="Platform..." className={inputCls + " text-xs"} />
                        <datalist id="social-platforms">{POPULAR_SOCIALS.map(s => <option key={s} value={s} />)}</datalist>
                        <input value={newSocialValue} onChange={e => setNewSocialValue(e.target.value)} placeholder="URL..." className={inputCls + " text-xs"} />
                        <button onClick={addExtraSocial} className="px-2 py-2 bg-primary text-white rounded-lg text-xs font-medium">Add</button>
                        <button onClick={() => setAddingSocial(false)} className="px-2 py-2 border border-border rounded-lg text-xs">Cancel</button>
                      </div>
                    ) : <button onClick={() => setAddingSocial(true)} className="text-xs text-primary hover:text-primary/80 font-medium">+ Add Social</button>}
                  </div>

                  {/* Contact Tags — under Website & Social on the right side of the card */}
                  <div className="border border-border rounded-xl p-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Contact Tags</h3>
                    <div className="flex flex-wrap gap-1 mb-2">
                      {(form.tags || []).filter(t => !["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) && !t.startsWith("sequence:")).length === 0 && <span className="text-xs text-muted-foreground italic">No tags</span>}
                      {(form.tags || []).filter(t => !["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) && !t.startsWith("sequence:")).map(t => (
                        <span key={t} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">#{t}<button onClick={() => removeTag(t)} className="hover:text-destructive">×</button></span>
                      ))}
                    </div>
                    <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={addTag} placeholder="Type tag..." className={inputCls + " text-xs"} />
                    {allAvailableTags.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-border">
                        <p className="text-[10px] text-muted-foreground mb-1">All tags in use (click to add):</p>
                        <div className="flex flex-wrap gap-1 md:max-h-20 md:overflow-y-auto">
                          {allAvailableTags.filter(t => !(form.tags || []).includes(t) && !t.startsWith("sequence:")).slice(0, 30).map(t => (
                            <button key={t} onClick={() => { if (!(form.tags || []).includes(t)) set("tags", [...(form.tags || []), t]); }} className="text-[10px] px-1.5 py-0.5 bg-muted text-muted-foreground rounded-full hover:bg-primary/10 hover:text-primary">#{t}</button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Relationship Tags — under Contact Tags */}
                  <div className="border border-border rounded-xl p-3">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Relationship Tags</h3>
                    <div className="flex flex-wrap gap-1">
                      {allRelationshipTypes.map(type => (
                        <button key={type} onClick={() => {
                          const updated = form.relationship_types?.includes(type) ? form.relationship_types.filter(t => t !== type) : [...(form.relationship_types || []), type];
                          set("relationship_types", updated);
                        }} className={`px-1.5 py-0.5 rounded text-xs font-medium border ${form.relationship_types?.includes(type) ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>{type}</button>
                      ))}
                    </div>
                    <div className="flex gap-1.5 mt-2">
                      <input value={relInput} onChange={e => setRelInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomRelType(); } }} placeholder="Add relationship type..." className={inputCls + " text-xs"} />
                      <button onClick={addCustomRelType} className="px-2 py-1 bg-primary text-white rounded-lg text-xs font-medium">Add</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Workflow History — shows all workflows this contact has been enrolled in */}
              {contactId && <ContactWorkflowHistory contactId={contactId} />}

              {/* Source + Job Title moved up beside the Secondary Contact Info;
                  the Company field was removed — associated businesses now show
                  the company instead. */}

              {/* Social fields moved up into the Website & Social box next to Associated Contacts */}

              {/* Company-only fields */}
              {form.is_company && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Business Description</label>
                    <RichTextEditor value={form.business_description || ""} onChange={html => set("business_description", html)} placeholder="Describe the business..." minHeight={80} className="border border-border rounded-lg overflow-hidden" aiContext={form} aiKind="business description" />
                  </div>
                  {/* Business hours + Google rating/reviews/profile moved up to the Address block */}
                </>
              )}

              {/* Deal & Revenue — only on Opportunity Contact Card */}
              {opp && (
              <div className="pt-3 border-t border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Deal & Revenue</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Revenue ($)</label>
                    <input type="number" value={opp.expected_revenue || ""} onChange={e => updateOpp({ expected_revenue: e.target.value })} placeholder="0" className={inputCls} />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Expected Value ($)</label>
                    <input type="number" value={opp.expected_value || ""} onChange={e => updateOpp({ expected_value: e.target.value })} placeholder="0" className={inputCls} />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Probability %</label>
                    <input type="number" min="0" max="100" value={opp.probability || ""} onChange={e => updateOpp({ probability: e.target.value })} placeholder="0–100" className={inputCls} />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Assigned To</label>
                    <input value={opp.assigned_to || form.assigned_to || ""} onChange={e => updateOpp({ assigned_to: e.target.value })} placeholder="Name" className={inputCls} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Medium</label>
                    <input value={opp.medium || form.medium || ""} onChange={e => updateOpp({ medium: e.target.value })} placeholder="email" className={inputCls} />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-0.5">Campaign</label>
                    <input value={opp.campaign || form.campaign || ""} onChange={e => updateOpp({ campaign: e.target.value })} placeholder="Q3" className={inputCls} />
                  </div>
                </div>
              </div>
              )}

              {/* Taxes — at the very bottom of the full contact details */}
              {contactId && <TaxSection contactId={contactId} contactName={form.name} contactAddress={`${form.street || ""} ${form.city || ""} ${form.state || ""} ${form.zip || ""}`.trim()} />}
            </div>
          </div>
          )}
        </div>

        {/* Right sidebar — Activity & Notes feed */}
        <ActivitySidebar
          statusSlot={null}
          form={form}
          set={set}
          logActivity={logActivity}
          editId={contactId}
          hasTodo={hasTodo}
          contactName={form.name}
          opportunities={opportunities}
          oppId={opp?.id}
          opp={opp}
          onMeeting={() => setShowMeeting(true)}
          onEmail={() => setShowEmailPicker(true)}
          onCallLater={() => setShowTaskModal(true)}
          onSequence={() => setShowSeqDropdown(true)}
          onRemoveActivity={handleRemoveActivity}
          onOpportunityCreated={handleOpportunityCreated}
          onUpdateOpp={updateOpp}
          compact={embeddedCompact}
          collapsible={embeddedCompact}
          wideAtLg={embedded && !embeddedCompact}
          createSignal={createActivitySignal}
        />
      </div>

      {/* Modals */}
      {showEmailPicker && <EmailTemplatePicker onClose={() => setShowEmailPicker(false)} onPick={(tpl) => { setEmailTemplate(tpl); setShowEmailPicker(false); setShowSendMessage(true); }} />}
      {showSendMessage && form.name && <SendMessageModal contact={form} onClose={() => { setShowSendMessage(false); setEmailTemplate(null); }} onSent={(subj) => logActivity({ type: "email", note: `Email sent: ${subj || emailTemplate?.subject || ""}`, countField: "emails_count" })} initialSubject={emailTemplate?.subject} initialBody={emailTemplate?.body} associatedContacts={[]} />}
      {showTaskModal && contactId && <TaskModal contact={{ ...form, id: contactId }} opportunityId={opp?.id} onClose={() => setShowTaskModal(false)} onSave={handleTaskSave} />}
      {showCompanyResearch && form.is_company && <CompanyResearchModal contact={form} onClose={() => setShowCompanyResearch(false)} />}
      {showGoogleMapsImport && <GoogleMapsImportModal onImport={handleGoogleMapsImport} onClose={() => setShowGoogleMapsImport(false)} />}
      {showWebsiteScraper && form.website && <WebsiteScraperModal website={form.website} onImport={handleWebsiteScrape} onClose={() => setShowWebsiteScraper(false)} />}
      {showUploadMedia && <ContactMediaModal form={form} set={set} contactId={contactId} onClose={() => setShowUploadMedia(false)} />}
      {showMeeting && contactId && <MeetingBookingModal lead={{ ...form, id: contactId }} opportunityId={opp?.id} onClose={() => setShowMeeting(false)} onSave={handleMeetingBooked} />}

      {showHistory && contactId && <AccountHistoryModal contact={{ ...form, id: contactId }} onClose={() => setShowHistory(false)} />}
      {activityDetail && <ActivityDetailModal activity={activityDetail} contactId={contactId} contactName={form.name} onClose={() => { setActivityDetail(null); if (contactId) window.history.replaceState({}, "", `/add-lead?id=${contactId}`); }} onUpdated={async () => { setActivityDetail(null); if (contactId) { window.history.replaceState({}, "", `/add-lead?id=${contactId}`); const c = await base44.entities.Contact.get(contactId).catch(() => null); if (c) { const u = { activity_log: c.activity_log, followup_date: c.followup_date, call_history: c.call_history }; setForm(f => ({ ...f, ...u })); formRef.current = { ...formRef.current, ...u }; } } }} />}
      {showSettings && contactId && <ContactSettingsModal contact={{ ...form, id: contactId }} onUpdate={(updates) => setForm(f => ({ ...f, ...updates }))} onClose={() => setShowSettings(false)} />}
      {showCommError && <CommErrorModal contact={form} onClose={() => setShowCommError(false)} onSave={handleCommErrorSave} />}
      {showCallBack && <CallBackModal contactName={form.name} onClose={() => setShowCallBack(false)} onConfirm={handleCallBackConfirm} />}
      {counterHistory && (() => {
        const cfg = counterHistory;
        const log = (opp ? opp.activity_log : form.activity_log) || [];
        const entries = log.map((e, i) => (e && !e.removed && e.counter === cfg.key) ? { ...e, _idx: i } : null).filter(Boolean).reverse();
        return (
          <CounterHistoryModal
            cfg={cfg}
            count={(opp ? opp[cfg.countField] : form[cfg.countField]) || 0}
            entries={entries}
            onAdjust={d => handleCounterAdjust(cfg, d)}
            onRemoveEntry={idx => handleCounterRemoveEntry(cfg, idx)}
            onClose={() => setCounterHistory(null)}
          />
        );
      })()}
      {showMediaPlayer && form.media_files?.length > 0 && (
        <MediaPlayer
          files={form.media_files}
          initialIndex={showMediaPlayer.index || 0}
          onClose={() => setShowMediaPlayer(null)}
          onUpdateFile={async (idx, updatedFile) => {
            const media = [...(form.media_files || [])];
            media[idx] = updatedFile;
            set("media_files", media);
            if (contactId) base44.entities.Contact.update(contactId, { media_files: media }).catch(() => {});
          }}
          onDeleteFile={async (idx) => {
            const removed = (form.media_files || [])[idx];
            const media = (form.media_files || []).filter((_, i) => i !== idx);
            const gallery = (form.gallery_photos || []).filter(u => u !== removed?.url);
            set("media_files", media);
            set("gallery_photos", gallery);
            if (contactId) base44.entities.Contact.update(contactId, { media_files: media, gallery_photos: gallery }).catch(() => {});
          }}
          contextLabel={`${form.name} media`}
        />
      )}
    </div>
  );
}