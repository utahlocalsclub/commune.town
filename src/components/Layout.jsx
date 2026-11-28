import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  LayoutDashboard, Presentation, Users, Zap, Workflow, BarChart3, Globe,
  LogOut, Menu, X, ChevronLeft, ChevronRight, Bot, Shield, Link2,
  Building2, Contact, CalendarDays, Activity, Mail, Sparkles, Phone,
  MessageCircle, ChevronUp, User as UserIcon, Folder, Check, Image as ImageIcon, Database, Calculator, Facebook, FileText, Megaphone, UserPlus, Star, GraduationCap, Pencil, Settings as SettingsIcon, Crown, Search, Share2, Newspaper
} from "lucide-react";
import { PLAN_DISPLAY_NAMES } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import CommunicationHub from "./CommunicationHub";
import FloatingChat from "./hub/FloatingChat";
import FloatingChatLauncher from "./hub/FloatingChatLauncher";
import GlobalNotificationBar from "./GlobalNotificationBar";
import CallNextStepsHost from "./comm/CallNextStepsHost";
import TutorialBot from "./hub/TutorialBot";
import Onboarding from "./Onboarding";
import CreateTeamModal from "./team/CreateTeamModal";
import CallLauncherBar from "./CallLauncherBar";
import GlobalOnAirButton from "./GlobalOnAirButton";
import MicMasterSwitch from "./MicMasterSwitch";
import { startAmbientListener, subscribeAmbientState, getAmbientState } from "@/lib/ambientListener";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { isRouteLocked } from "@/lib/accessControl";
import { subscribeVoiceOnAir } from "@/lib/voiceSessionStore";
import { loadTierConfig } from "@/lib/tierConfig";
import { getDeviceId } from "@/lib/crossDevice";
import { initTutorialMode, useTutorialMode } from "@/lib/tutorialMode";
import TutorialModeToggle from "@/components/tutorial/TutorialModeToggle";
import HoverHelp from "@/components/tutorial/HoverHelp";
import FirstClickHelper from "@/components/tutorial/FirstClickHelper";
import ActionExplainer from "@/components/tutorial/ActionExplainer";

const navSections = [
  { items: [
    { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard" },
    { icon: Activity, label: "My Daily Tasks", path: "/activities" },
  ]},
  { section: "Presentation Decks", items: [
    { icon: Presentation, label: "My Decks", path: "/decks" },
    { icon: Link2, label: "Shared Links", path: "/slide-links" },
    { icon: Globe, label: "Landing Pages", path: "/landing-pages" },
    { icon: BarChart3, label: "Analytics", path: "/analytics" },
  ]},
  { section: "CRM & Outreach", items: [
    { icon: Building2, label: "Accounts", path: "/accounts" },
    { icon: Contact, label: "Contacts", path: "/contacts" },
    { icon: Users, label: "Pipeline", path: "/crm" },
    { icon: Phone, label: "Call List", path: "/call-list" },
    { icon: CalendarDays, label: "Calendar", path: "/calendar" },
    { icon: Workflow, label: "Workflows & Templates", path: "/automations" },
  ]},
  { section: "Tools & Resources", items: [
    { icon: Sparkles, label: "AI Tools", path: "/ai" },
    { icon: FileText, label: "Google Forms", path: "/forms" },
    { icon: FileText, label: "Documents", path: "/documents" },
    { icon: Bot, label: "Discord", path: "/discord" },
  ]},
  { section: "Ads, Listings & Reviews", items: [
    { icon: Star, label: "Listings & Reviews", path: "/listings" },
    { icon: Facebook, label: "Social Media", path: "/social" },
    { icon: Megaphone, label: "Meta Ads", path: "/meta-ads" },
  ]},
  { section: "Publishing", items: [
    { icon: Share2, label: "Social", path: "/stack/social" },
    { icon: Newspaper, label: "Newsletters", path: "/stack/newsletters" },
  ]},
];

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("sidebar_collapsed") === "1");
  const toggleCollapse = () => setCollapsed(c => { const n = !c; localStorage.setItem("sidebar_collapsed", n ? "1" : "0"); return n; });
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTarget, setHubTarget] = useState({ tab: null, contactId: null });
  const [hubWidth, setHubWidth] = useState(() => Number(localStorage.getItem("hub_width")) || 420);
  const [hubHeight, setHubHeight] = useState(() => Number(localStorage.getItem("hub_height")) || 360);
  const [hubDock, setHubDock] = useState(() => localStorage.getItem("hub_dock") === "bottom" ? "bottom" : "right");
  // 1024 (lg) — the SAME breakpoint the sidebar uses. Below lg the sidebar is a
  // drawer, so the hub must not reserve desktop spacing for it; matching the
  // breakpoints keeps the hub and content aligned on tablets.
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== "undefined" ? window.innerWidth >= 1024 : true);
  // Narrow desktop (a tablet-width window): the full sidebar + the hub don't
  // fit side by side — when the hub opens, the sidebar auto-collapses to an
  // icon rail so the page content keeps its room.
  const [isNarrowDesktop, setIsNarrowDesktop] = useState(() => typeof window !== "undefined" ? window.innerWidth < 1440 : false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const { workspace, team: userTeam, switchWorkspace, renameTeam } = useWorkspace();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [floatingAgentId, setFloatingAgentId] = useState("naomi");
  const [floatingVoice, setFloatingVoice] = useState(false);
  // Minimized phone: a live voice session keeps running with the phone hidden —
  // the launcher stays visible so the user can bring the phone back.
  const [phoneMinimized, setPhoneMinimized] = useState(false);
  // Cross-device sync — a call placed on another synced device (same login)
  // pops a banner here with that business's Google search.
  const [crossDeviceAlert, setCrossDeviceAlert] = useState(null);

  // A call placed anywhere (the call bar's "Call now" button) opens the phone
  // into notes mode for that contact — the AI listens to the whole call and
  // writes the notes. The phone's own listener switches it to the notes tab.
  useEffect(() => {
    const h = () => { setFloatingAgentId("naomi"); setFloatingVoice(false); setFloatingOpen(true); };
    window.addEventListener("open-call-notes", h);
    return () => window.removeEventListener("open-call-notes", h);
  }, []);
  useEffect(() => {
    const h = (e) => setPhoneMinimized(!!e.detail);
    window.addEventListener("phone-minimized", h);
    return () => window.removeEventListener("phone-minimized", h);
  }, []);
  // ON AIR follows the REAL mic state (voice session store) — not just the
  // phone being open. ON AIR = the mic is listening; OFF = the mic is stopped.
  const [voiceOnAir, setVoiceOnAir] = useState(false);
  useEffect(() => subscribeVoiceOnAir(setVoiceOnAir), []);

  // Scribe — the restricted passive listener (notes only). The mic dot ON now
  // starts Scribe instead of a full-power AI: it can ONLY take notes, and it
  // summons the requested AI ("grab Naomi") when the user explicitly asks.
  const [ambient, setAmbient] = useState(getAmbientState);
  useEffect(() => subscribeAmbientState(setAmbient), []);
  // Scribe (passive listening) is strictly OPT-IN — it only runs when the user
  // explicitly chose it in Settings. The old "on unless disabled" default kept
  // resurrecting the mic on its own and burned the month's transcription credits.
  const ambientEnabled = () => { try { return localStorage.getItem("ambient_listening") === "1"; } catch { return false; } };
  const summonAgent = (agentId) => {
    setFloatingAgentId(agentId === "jarvis" ? "jarvis" : "naomi");
    setFloatingVoice(true);
    setFloatingOpen(true);
    setPhoneMinimized(false);
    window.dispatchEvent(new CustomEvent("phone-minimized", { detail: false }));
    window.dispatchEvent(new CustomEvent("phone-start-live", { detail: { minimize: false } }));
  };

  // Master mic controls — shared by the sidebar Voice Phone badge and the
  // pulsating dot in the top bar. ON AIR means the mic is live.
  const goOnAir = () => {
    // Safety architecture: the mic goes to SCRIBE first — a restricted
    // listener that can ONLY take notes. The full-power AI (Naomi) is summoned
    // on an explicit ask ("grab Naomi"). Turning passive listening OFF in
    // Settings restores the old direct-to-Naomi behavior.
    // Either way, pressing ON AIR opens (or focuses) Naomi's video chat
    // session — the mic work is never invisible.
    const focusNaomiSession = () => {
      setFloatingAgentId("naomi"); setFloatingVoice(true); setFloatingOpen(true);
      setPhoneMinimized(false);
      window.dispatchEvent(new CustomEvent("phone-minimized", { detail: false }));
      window.dispatchEvent(new CustomEvent("phone-start-live", { detail: { minimize: false } }));
    };
    if (ambientEnabled() && ambient.status !== "listening") {
      startAmbientListener({ onSummon: summonAgent });
      focusNaomiSession();
      setSidebarOpen(false);
      return;
    }
    focusNaomiSession();
    setSidebarOpen(false);
  };
  const stopAllMic = () => {
    // The hard kill also clears Auto ON AIR so no reload can ever re-arm the
    // mic after the user stopped it — "off" stays off.
    try { localStorage.setItem("voice_auto_on_air", "0"); } catch {}
    window.dispatchEvent(new CustomEvent("ambient-stop")); // Scribe stops too — this is the hard kill
    window.dispatchEvent(new CustomEvent("voice-end-session"));
    window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: "global-stop" } }));
  };
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [failedCount, setFailedCount] = useState(0);
  const [editingWsName, setEditingWsName] = useState(false);
  const [wsNameInput, setWsNameInput] = useState("");
  const [showAddProfile, setShowAddProfile] = useState(false);
  const userMenuRef = useRef(null);
  const workspaceRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    // Show onboarding for new users who haven't completed it
    if (user && !user.onboarded && !user.team_id) {
      const urlParams = new URLSearchParams(window.location.search);
      if (!urlParams.get("ref") || user) {
        setShowOnboarding(true);
      }
    }
  }, [user]);

  // Guided-tour mode: users who kept the tutorial ON get the tour popped up
  // automatically on every NEW page they visit.
  const lastTutorialPathRef = useRef(null);
  const tutorialMode = useTutorialMode();
  useEffect(() => { initTutorialMode(user); }, [user?.id]);
  useEffect(() => {
    if (tutorialMode && lastTutorialPathRef.current !== location.pathname) {
      lastTutorialPathRef.current = location.pathname;
      setTutorialOpen(true);
    }
  }, [tutorialMode, location.pathname]);

  useEffect(() => {
    const handler = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false);
      if (workspaceRef.current && !workspaceRef.current.contains(e.target)) setWorkspaceMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Tier configuration (route access + pricing set in Tier Management)
  // applies to this session right away.
  useEffect(() => { loadTierConfig(); }, []);

  // REMOVED: the app-load "Auto ON AIR" auto-start. The mic must never turn
  // itself on — it only ever starts from an explicit user action (the ON AIR
  // button or opening the voice phone). Auto-starting here is what silently
  // recorded all day and drained the month's integration credits.

  useEffect(() => {
    const onResize = () => { setIsDesktop(window.innerWidth >= 1024); setIsNarrowDesktop(window.innerWidth < 1440); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Auto-collapse to the icon rail when the hub opens on a narrow desktop.
  useEffect(() => {
    if (hubOpen && isDesktop && isNarrowDesktop && !collapsed) {
      setCollapsed(true);
      try { localStorage.setItem("sidebar_collapsed", "1"); } catch {}
    }
  }, [hubOpen, isDesktop, isNarrowDesktop]);

  // Cross-device: another synced device placed a call — try to pop the Google
  // search directly; if the browser blocks popups, show a one-tap banner.
  useEffect(() => {
    const myDevice = getDeviceId();
    const unsub = base44.entities.DeviceCommand.subscribe((event) => {
      if (event.type !== "create") return;
      const d = event.data || {};
      if (d.command !== "call_started" || d.origin_device_id === myDevice) return;
      const w = window.open(d.search_url, "saleshq_google_search");
      if (!w) setCrossDeviceAlert({ name: d.contact_name, url: d.search_url, key: Date.now() });
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);
  useEffect(() => {
    if (!crossDeviceAlert) return;
    const t = setTimeout(() => setCrossDeviceAlert(null), 45000);
    return () => clearTimeout(t);
  }, [crossDeviceAlert?.key]);

  useEffect(() => {
    const onOpenHub = (e) => {
      const { tab, contactId, composeDraft } = e.detail || {};
      if (tab) setHubTarget({ tab, contactId: contactId || null, composeDraft: composeDraft || null });
      // Emails always open the hub docked at the bottom (user can still re-dock manually)
      if (tab === "email") { setHubDock("bottom"); localStorage.setItem("hub_dock", "bottom"); }
      setHubOpen(true);
    };
    window.addEventListener("open-hub", onOpenHub);
    return () => window.removeEventListener("open-hub", onOpenHub);
  }, []);

  // Naomi can also CLOSE the Communication Hub by voice ("close the hub").
  useEffect(() => {
    const onCloseHub = () => setHubOpen(false);
    window.addEventListener("close-hub", onCloseHub);
    return () => window.removeEventListener("close-hub", onCloseHub);
  }, []);

  useEffect(() => {
    const onFloating = (e) => {
      const { agentId, voice } = e.detail || {};
      if (agentId) setFloatingAgentId(agentId);
      setFloatingVoice(!!voice);
      setFloatingOpen(true);
      setPhoneMinimized(false);
      // Never leave the phone stuck minimized — opening always shows it.
      window.dispatchEvent(new CustomEvent("phone-restore"));
    };
    window.addEventListener("open-floating-chat", onFloating);
    return () => window.removeEventListener("open-floating-chat", onFloating);
  }, []);

  // Agent voice/chat directives — Naomi opens pages, contact cards, etc. by
  // emitting a directive; the chat surfaces run it through agentDirectives,
  // which dispatches this event and we perform the SPA navigation here.
  useEffect(() => {
    const onAgentNav = (e) => { const path = e.detail?.path; if (path) navigate(path); };
    window.addEventListener("agent-navigate", onAgentNav);
    return () => window.removeEventListener("agent-navigate", onAgentNav);
  }, [navigate]);

  // Every 15 minutes, complete "reply to email" tasks for contacts the user
  // has already replied to in Gmail — hub, compose, or Gmail itself — so the
  // to-do list stays clean without manual deleting.
  useEffect(() => {
    const run = () => base44.functions.invoke("gmailSentCleanup", { maxResults: 50 }).catch(() => {});
    const first = setTimeout(run, 60000);
    const iv = setInterval(run, 15 * 60 * 1000);
    return () => { clearTimeout(first); clearInterval(iv); };
  }, []);

  // Red badge on Today/Activities for failed communications
  useEffect(() => {
    let active = true;
    // A count, not a 500-record read — this runs on every navigation and on
    // every Activity change, so loading records here burned the read quota.
    const loadCount = () => base44.entities.Activity.count({ delivery_status: "failed" })
      .then(n => { if (active) setFailedCount(n || 0); })
      .catch(() => {});
    loadCount();
    const unsub = base44.entities.Activity.subscribe(() => loadCount());
    return () => { active = false; if (typeof unsub === "function") unsub(); };
  }, [location.pathname]);

  const isActive = (path) => {
    if (path === "/dashboard") return location.pathname === "/dashboard" || location.pathname === "/";
    return location.pathname.startsWith(path);
  };



  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar flex flex-col overflow-x-hidden transition-all duration-300 ease-in-out",
        "lg:relative lg:translate-x-0",
        sidebarOpen ? "translate-x-0" : "-translate-x-full",
        collapsed && "lg:w-16"
      )}>
        {/* Logo + collapse toggle */}
        <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
          <Link to="/dashboard" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2 min-w-0" title="Dashboard">
            <img src="/logo.svg" alt="Commune.town" className="w-8 h-8 rounded-lg object-cover flex-shrink-0" />
            <span className={cn("font-syne font-extrabold text-xl text-white", collapsed && "lg:hidden")}>Commune.town</span>
          </Link>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleCollapse}
              className="hidden lg:flex items-center justify-center text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent p-1.5 rounded-lg transition-colors"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-sidebar-foreground">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Account switcher — hidden for users with no team: they never see
            workspace/team options at all (the site is fully personal for them). */}
        <div className={cn("px-3 py-2 relative", !userTeam && "hidden")} ref={workspaceRef}>
          <button
            onClick={() => setWorkspaceMenuOpen(!workspaceMenuOpen)}
            className={cn("w-full bg-sidebar-accent rounded-lg px-2.5 py-2 flex items-center justify-between hover:bg-sidebar-accent/80 transition-colors", collapsed && "lg:justify-center", workspace === "team" && userTeam && "bg-primary/25 ring-1 ring-primary/40")}
          >
            <div className="flex items-center gap-2 min-w-0">
              {workspace === "team" && userTeam
                ? <Building2 className="w-4 h-4 text-primary flex-shrink-0" />
                : <UserIcon className="w-4 h-4 text-primary flex-shrink-0" />}
              <span className={cn("text-xs font-semibold text-sidebar-foreground truncate", collapsed && "lg:hidden")}>{workspace === "team" && userTeam ? userTeam.name : "Personal"}</span>
              {workspace === "team" && userTeam && !collapsed && <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-primary text-primary-foreground rounded-full flex-shrink-0">Team</span>}
            </div>
            <ChevronUp className={cn("w-3.5 h-3.5 text-sidebar-foreground/50 transition-transform", workspaceMenuOpen && "rotate-180", collapsed && "lg:hidden")} />
          </button>
          {workspaceMenuOpen && (
            <div className={cn("absolute top-full mt-1 bg-card border border-border rounded-xl shadow-2xl overflow-hidden z-50", collapsed ? "left-full ml-2 w-60" : "left-3 right-3")}>
              {/* Personal workspace */}
              <button
                onClick={() => { switchWorkspace("personal"); setWorkspaceMenuOpen(false); navigate("/dashboard"); }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm hover:bg-muted transition-colors border-b border-border text-left"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <UserIcon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  <span className="min-w-0">
                    <span className="block font-medium leading-tight">Personal Workspace</span>
                    <span className="block text-[10px] text-muted-foreground truncate leading-tight">{user?.email}</span>
                  </span>
                </span>
                {workspace === "personal" && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
              </button>

              {/* Team workspace */}
              {userTeam ? (
                <>
                  {editingWsName ? (
                    <div className="flex items-center gap-1 px-3 py-2 border-b border-border">
                      <input
                        value={wsNameInput}
                        onChange={(e) => setWsNameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { renameTeam(wsNameInput); setEditingWsName(false); }
                          if (e.key === "Escape") setEditingWsName(false);
                        }}
                        className="flex-1 px-2 py-1 bg-background border border-border rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                        autoFocus
                      />
                      <button onClick={() => { renameTeam(wsNameInput); setEditingWsName(false); }} className="p-1 bg-primary text-white rounded" title="Save"><Check className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setEditingWsName(false)} className="p-1 text-muted-foreground hover:text-foreground" title="Cancel"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1 px-3 py-2.5 hover:bg-muted transition-colors border-b border-border">
                      <button onClick={() => { switchWorkspace("team"); setWorkspaceMenuOpen(false); navigate("/dashboard"); }} className="flex items-center gap-2 flex-1 min-w-0 text-sm text-left">
                        <Building2 className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                        <span className="min-w-0">
                          <span className="block font-medium leading-tight truncate">{userTeam.name}</span>
                          <span className="block text-[10px] text-muted-foreground leading-tight">Team Workspace · separate data</span>
                        </span>
                      </button>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button onClick={() => { setWsNameInput(userTeam.name); setEditingWsName(true); }} className="p-1 text-muted-foreground hover:text-primary" title="Rename workspace"><Pencil className="w-3.5 h-3.5" /></button>
                        {workspace === "team" && <Check className="w-3.5 h-3.5 text-primary" />}
                      </div>
                    </div>
                  )}
                  <Link to="/team" onClick={() => setWorkspaceMenuOpen(false)} className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted transition-colors border-b border-border pl-8">
                    <UserPlus className="w-3.5 h-3.5" /> Team settings & members
                  </Link>
                </>
              ) : (
                <Link to="/team" onClick={() => setWorkspaceMenuOpen(false)} className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-muted transition-colors border-b border-border">
                  <Building2 className="w-3.5 h-3.5 text-primary" /> Create a Team Workspace
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {navSections.map((sec, si) => (
            <div key={si} className="space-y-1">
              {sec.section && <p className={cn("px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40", collapsed && "lg:hidden")}>{sec.section}</p>}
              {sec.items.map((item) => {
                const Icon = item.icon;
                const locked = isRouteLocked(user, item.path);
                return (
                  <Link
                    key={item.path}
                    to={locked ? "/pricing" : item.path}
                    onClick={() => setSidebarOpen(false)}
                    title={collapsed ? (locked ? `${item.label} (Upgrade)` : item.label) : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                      collapsed && "lg:justify-center lg:px-0",
                      !locked && isActive(item.path)
                        ? "bg-black/30 shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)] text-white"
                        : locked
                        ? "text-sidebar-foreground/40 hover:bg-sidebar-accent/50 cursor-pointer"
                        : "text-sidebar-foreground hover:bg-sidebar-accent"
                    )}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className={collapsed ? "lg:hidden" : ""}>{item.label}</span>
                    {locked && !collapsed && <Lock className="w-3 h-3 ml-auto text-sidebar-foreground/30" />}
                    {failedCount > 0 && item.path === "/activities" && (
                      <span className="ml-auto flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full bg-red-500 text-white">{failedCount > 99 ? "99+" : failedCount}</span>
                    )}
                    {!locked && isActive(item.path) && !collapsed && !(failedCount > 0 && item.path === "/activities") && <ChevronRight className="w-3 h-3 ml-auto" />}
                  </Link>
                );
              })}
            </div>
          ))}

          {(user?.role === "admin" || user?.role === "super_admin" || user?.email === "owner@example.com") && (
            <div className="space-y-1">
              <p className={cn("px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-yellow-500/40", collapsed && "lg:hidden")}>Admin</p>
              <Link
                to="/admin"
                onClick={() => setSidebarOpen(false)}
                title={collapsed ? "Admin Panel" : undefined}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all border border-yellow-500/30",
                  collapsed && "lg:justify-center lg:px-0",
                  isActive("/admin")
                    ? "bg-black/30 shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)] text-yellow-400"
                    : "text-yellow-500/70 hover:bg-yellow-500/10"
                )}
              >
                <Shield className="w-4 h-4 flex-shrink-0" />
                <span className={collapsed ? "lg:hidden" : ""}>Admin Panel</span>
              </Link>
              <Link
                to="/admin/tiers"
                onClick={() => setSidebarOpen(false)}
                title={collapsed ? "Tier Management" : undefined}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all border border-yellow-500/20",
                  collapsed && "lg:justify-center lg:px-0",
                  isActive("/admin/tiers")
                    ? "bg-black/30 shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)] text-yellow-400"
                    : "text-yellow-500/50 hover:bg-yellow-500/10"
                )}
              >
                <Lock className="w-4 h-4 flex-shrink-0" />
                <span className={collapsed ? "lg:hidden" : ""}>Tier Management</span>
              </Link>
            </div>
          )}
        </nav>



        {/* User footer with popup menu */}
        <div className="p-3 border-t border-sidebar-border relative" ref={userMenuRef}>
          {userMenuOpen && (
            <div className={cn("absolute bottom-full mb-2 bg-card border border-border rounded-xl shadow-2xl overflow-hidden z-50", collapsed ? "left-full ml-2 w-56" : "left-3 right-3")}>
              <button
                onClick={() => { setUserMenuOpen(false); setSidebarOpen(false); navigate("/profile?tab=about"); }}
                className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-foreground hover:bg-muted transition-colors border-b border-border w-full text-left"
              >
                <div className="w-9 h-9 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  {user?.photo_url ? (
                    <img src={user.photo_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-primary font-semibold text-xs">{user?.full_name?.charAt(0) || "U"}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{user?.full_name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              </button>
              {/* Add Profile — small, right under the profile row */}
              <button
                onClick={() => { setUserMenuOpen(false); setSidebarOpen(false); setShowAddProfile(true); }}
                className="flex items-center gap-2 px-4 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-primary hover:bg-muted transition-colors w-full text-left"
              >
                <UserPlus className="w-3 h-3" /> Add Profile
              </button>
              {/* Your plan — click straight through to Plans & Pricing */}
              <button
                onClick={() => { setUserMenuOpen(false); setSidebarOpen(false); navigate("/pricing"); }}
                className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors border-t border-border w-full text-left"
              >
                <Crown className="w-4 h-4 text-primary flex-shrink-0" />
                <span>{PLAN_DISPLAY_NAMES[user?.plan] || "Free"} plan</span>
                <span className="ml-auto text-[10px] text-muted-foreground font-normal flex-shrink-0">Plans & pricing →</span>
              </button>
              <div className="h-2 bg-muted/50 border-b border-border" />
              <button
                onClick={() => { setUserMenuOpen(false); setSidebarOpen(false); navigate("/settings"); }}
                className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-foreground hover:bg-muted transition-colors w-full text-left"
              >
                <SettingsIcon className="w-4 h-4 text-muted-foreground" />
                Account Settings
              </button>
              <button
                onClick={() => { setUserMenuOpen(false); setSidebarOpen(false); setTutorialOpen(true); }}
                className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-foreground hover:bg-muted transition-colors border-b border-border w-full text-left"
              >
                <GraduationCap className="w-4 h-4 text-muted-foreground" />
                Tutorial
              </button>
              <TutorialModeToggle />
              <button
                onClick={() => base44.auth.logout()}
                className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors w-full text-left"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          )}

          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-sidebar-accent transition-colors"
          >
            <div className="w-9 h-9 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0 overflow-hidden">
              {user?.photo_url ? (
                <img src={user.photo_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-primary font-semibold text-sm">
                  {user?.full_name?.charAt(0) || "U"}
                </span>
              )}
            </div>
            <div className={cn("flex-1 min-w-0 text-left", collapsed && "lg:hidden")}>
              <p className="text-sm font-medium text-sidebar-foreground truncate">{user?.full_name}</p>
              <p className="text-xs text-sidebar-foreground/50 truncate">{user?.email}</p>
            </div>
            <ChevronUp className={`w-4 h-4 text-sidebar-foreground/50 transition-transform ${userMenuOpen ? "rotate-180" : ""} ${collapsed ? "lg:hidden" : ""}`} />
          </button>

          {/* Voice Phone — ABOVE the Communication Hub. The badge follows the
              REAL mic state: ON AIR means the mic is actually listening.
              Click ON AIR to stop the mic; click OFF to go live instantly. */}
          {/* Two-part control: the phone itself opens the live voice view; the
              ON/OFF badge only flips the mic — the phone stays closed with the
              small launcher showing LIVE. */}
          <div className={`w-full mt-2 flex items-stretch rounded-xl overflow-hidden transition-colors ${voiceOnAir ? "bg-red-500/30 ring-1 ring-red-500 animate-pulse" : "bg-primary/10"}`}>
            <button
              onClick={() => { setFloatingAgentId("naomi"); setFloatingVoice(true); setFloatingOpen(true); window.dispatchEvent(new CustomEvent("phone-open-voice")); setSidebarOpen(false); }}
              className={`flex-1 flex items-center gap-2 p-2 transition-colors min-w-0 ${voiceOnAir ? "hover:bg-red-500/20" : "hover:bg-primary/20"}`}
              title="Open the Voice Phone — live voice chat with Naomi in the larger phone view"
            >
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${voiceOnAir ? "bg-red-500" : "bg-primary"}`}>
                <Phone className="w-4 h-4 text-white" />
              </div>
              <span className={`text-sm font-medium text-sidebar-foreground truncate ${collapsed ? "lg:hidden" : ""}`}>Voice Phone</span>
            </button>
            <button
              onClick={() => { if (voiceOnAir) stopAllMic(); else goOnAir(); }}
              className={`px-2 text-[10px] font-bold text-white flex items-center justify-center ${voiceOnAir ? "bg-red-500 hover:bg-red-600" : "bg-primary hover:bg-primary/90"}`}
              title={voiceOnAir ? "ON AIR — click to stop the mic" : "Go ON AIR — the mic starts listening and the phone opens on Naomi's video chat"}
            >
              {voiceOnAir ? "ON AIR" : "OFF"}
            </button>
          </div>

          {/* Communication Hub toggle — below the Voice Phone */}
          <button
            onClick={() => { const wasOpenBottom = hubOpen && hubDock === "bottom"; setHubDock("bottom"); localStorage.setItem("hub_dock", "bottom"); setHubOpen(!wasOpenBottom); setSidebarOpen(false); }}
            className={`w-full mt-1 flex items-center justify-between p-2 rounded-xl transition-colors ${hubOpen ? "bg-primary/15" : "hover:bg-sidebar-accent"}`}
          >
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${hubOpen ? "bg-primary" : "bg-primary/20"}`}>
                <MessageCircle className={`w-4 h-4 ${hubOpen ? "text-white" : "text-primary"}`} />
              </div>
              <span className={`text-sm font-medium text-sidebar-foreground ${collapsed ? "lg:hidden" : ""}`}>Communication Hub</span>
            </div>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${hubOpen ? "bg-primary text-white" : "bg-primary/15 text-primary"} ${collapsed ? "lg:hidden" : ""}`}>AI</span>
          </button>
        </div>
      </aside>

      {/* Main content — reflows (shrinks) when the hub opens on desktop, centered between sidebar and hub */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden" style={{
        paddingRight: (hubOpen && isDesktop && hubDock === "right") ? `${hubWidth}px` : "0px",
        paddingBottom: `calc(36px + ${(hubOpen && isDesktop && hubDock === "bottom") ? hubHeight : 0}px)`,
      }}>
        {/* Top bar */}
        <header className="h-16 bg-card border-b border-border flex items-center gap-4 px-4 sm:px-6 flex-shrink-0">
          {/* Master mic switch — the pulsating red dot, very left of the top bar */}
          <MicMasterSwitch onAir={voiceOnAir} passive={ambient.status === "listening"} onTurnOn={goOnAir} onTurnOff={stopAllMic} />
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-muted-foreground hover:text-foreground"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1" />
          <div className="text-sm text-muted-foreground hidden sm:block">
            Welcome back, <span className="text-foreground font-medium">{user?.full_name?.split(" ")[0]}</span> 👋
          </div>
          <button onClick={() => setTutorialOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors" title="Page tutorial">
            <GraduationCap className="w-4 h-4" /> <span className="hidden sm:inline">Tutorial</span>
          </button>
        </header>

        {/* Team Workspace banner — unmistakable visual state while the app is
            switched to the team, so personal and team data never get confused. */}
        {workspace === "team" && userTeam && (
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2 bg-primary/10 border-b border-primary/30 flex-shrink-0">
            <p className="text-xs font-semibold text-primary flex items-center gap-1.5 min-w-0">
              <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">Team Workspace · {userTeam.name} — you're seeing team data only, separate from your personal account.</span>
            </p>
            <button onClick={() => { switchWorkspace("personal"); navigate("/dashboard"); }} className="text-[11px] font-semibold px-2.5 py-1 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 flex-shrink-0">Back to Personal</button>
          </div>
        )}

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          {children ?? <Outlet />}
        </main>

        <GlobalNotificationBar />

        <CallNextStepsHost />

        <CommunicationHub open={hubOpen} onToggle={() => setHubOpen(!hubOpen)} initialTab={hubTarget.tab} contactFilter={hubTarget.contactId} composeDraft={hubTarget.composeDraft} onLayoutChange={({ dock, width, height }) => { setHubWidth(width); setHubHeight(height); setHubDock(dock); }} dock={hubDock} onDockChange={setHubDock} sidebarOffset={isDesktop ? (collapsed ? 64 : 256) : 0} />
        <FloatingChatLauncher hidden={hubOpen || (floatingOpen && !phoneMinimized)} onOpen={() => { setFloatingAgentId("naomi"); setFloatingOpen(true); window.dispatchEvent(new CustomEvent("phone-restore")); }} />
        <FloatingChat open={floatingOpen} onClose={() => setFloatingOpen(false)} initialAgentId={floatingAgentId} initialVoice={floatingVoice} />
        <CallLauncherBar />
        {/* The fixed ON AIR pill hides while the phone window is open — the
            voice call screen has its own small ON AIR icon next to the video
            toggle, so nothing covers the notes and call buttons. */}
        {!(floatingOpen && !phoneMinimized) && <GlobalOnAirButton />}
        {crossDeviceAlert && (
          <div className="fixed bottom-4 left-4 z-[80] max-w-xs bg-card border border-border rounded-xl shadow-2xl p-3 flex items-start gap-3">
            <Search className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">Call started{crossDeviceAlert.name ? ` — ${crossDeviceAlert.name}` : ""}</p>
              <p className="text-[10px] text-muted-foreground">on your other device. Pull up their Google search here:</p>
              <button onClick={() => { window.open(crossDeviceAlert.url, "saleshq_google_search"); setCrossDeviceAlert(null); }}
                className="mt-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-[11px] font-semibold hover:bg-primary/90">Open Google Search</button>
            </div>
            <button onClick={() => setCrossDeviceAlert(null)} className="p-1 text-muted-foreground hover:text-foreground flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}
        <TutorialBot open={tutorialOpen} onClose={() => setTutorialOpen(false)} auto={tutorialMode} />
        <HoverHelp />
        <FirstClickHelper />
        <ActionExplainer />
      </div>

      {showOnboarding && <Onboarding onComplete={() => setShowOnboarding(false)} />}

      {showAddProfile && (
        <CreateTeamModal
          onClose={() => setShowAddProfile(false)}
          onCreate={async (name, workspaceType) => {
            try {
              const res = await base44.functions.invoke("teamManagement", { action: "create_team", team_name: name, workspace_type: workspaceType });
              if (res.data?.team) {
                setShowAddProfile(false);
                navigate("/team");
              }
            } catch (err) {
              alert(err?.response?.data?.error || "Failed to create profile");
            }
          }}
        />
      )}
    </div>
  );
}