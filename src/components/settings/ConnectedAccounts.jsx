import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import {
  Mail, Calendar, Facebook, Instagram, Megaphone, Table as TableIcon,
  HardDrive, FileText, Loader2, RefreshCw, AlertCircle, Check, Search, ChevronDown,
  Image as ImageIcon, Users, BarChart3, Video, Linkedin, Github,
  Building2, User as UserIcon, Headphones, Phone as PhoneIcon, HelpCircle, Activity as ActivityIcon,
} from "lucide-react";
import AccountRow from "./AccountRow";
import ActivityFeed from "./ActivityFeed";
import AccountActivityLog from "./AccountActivityLog";
import TelnyxPanel from "./TelnyxPanel";
import TwilioPanel from "./TwilioPanel";
import { Drawer, DrawerContent } from "@/components/ui/drawer";

// Services shown on the Connected Accounts page. Every service is per-user:
// each person connects their OWN account in their personal workspace, and the
// team lead connects accounts owned by the TEAM while in the team workspace.
const SERVICES = [
  { type: "gmail", label: "Gmail", description: "Send and read email from your own Gmail inbox.", icon: Mail, color: "text-red-500" },
  { type: "googlecalendar", label: "Google Calendar", description: "Create events and manage Google Tasks.", icon: Calendar, color: "text-blue-500" },
  { type: "googlesheets", label: "Google Sheets", description: "Read and write spreadsheet data.", icon: TableIcon, color: "text-green-600" },
  { type: "googledrive", label: "Google Drive", description: "Access and manage files across your Drive.", icon: HardDrive, color: "text-yellow-600" },
  { type: "googledocs", label: "Google Docs", description: "Draft contracts, meeting notes & reports, saved to a Drive folder.", icon: FileText, color: "text-blue-500" },
  { type: "googleforms", label: "Google Forms", description: "Create forms and read responses.", icon: FileText, color: "text-purple-600" },
  { type: "facebook_pages", label: "Facebook Pages", description: "Post to and manage inbox for your Pages.", icon: Facebook, color: "text-blue-600" },
  { type: "meta_ads", label: "Meta Ads", description: "Read campaign performance and manage ads.", icon: Megaphone, color: "text-indigo-600" },
  { type: "instagram", label: "Instagram", description: "Publish posts and manage comments & messages.", icon: Instagram, color: "text-pink-600" },
  { type: "google_contacts", label: "Google Contacts", description: "Import and export contacts between Google and your CRM.", icon: Users, color: "text-blue-500" },
  { type: "google_analytics", label: "Google Analytics", description: "Sync website analytics data for your clients' sites.", icon: BarChart3, color: "text-orange-600" },
  { type: "googlemeet", label: "Google Meet", description: "Create and manage Google Meet links.", icon: Video, color: "text-green-600" },
  { type: "google_photos", label: "Google Photos", description: "Pick and manage photos from your Google Photos library.", icon: ImageIcon, color: "text-rose-500" },
  { type: "linkedin", label: "LinkedIn", description: "Auto-post, manage comments, and manage your LinkedIn presence.", icon: Linkedin, color: "text-blue-700" },
  { type: "github", label: "GitHub", description: "Access repositories, issues, and commits.", icon: Github, color: "text-gray-700 dark:text-gray-300" },
];

// Per-user connector IDs — the workspace-registered "(Per-User)" OAuth apps.
// connectAppUser / disconnectAppUser REQUIRE this id; without it they fail
// with "Connector ID is required and must be a string".
const CONNECTOR_IDS = {
  gmail: "YOUR_GMAIL_CONNECTOR_ID",
  googlecalendar: "YOUR_GOOGLECALENDAR_CONNECTOR_ID",
  googlesheets: "YOUR_GOOGLESHEETS_CONNECTOR_ID",
  googledrive: "YOUR_GOOGLEDRIVE_CONNECTOR_ID",
  googledocs: "YOUR_GOOGLEDOCS_CONNECTOR_ID",
  googleforms: "YOUR_GOOGLEFORMS_CONNECTOR_ID",
  facebook_pages: "YOUR_FACEBOOK_PAGES_CONNECTOR_ID",
  meta_ads: "YOUR_META_ADS_CONNECTOR_ID",
  instagram: "YOUR_INSTAGRAM_CONNECTOR_ID",
  google_contacts: "YOUR_GOOGLE_CONTACTS_CONNECTOR_ID",
  google_analytics: "YOUR_GOOGLE_ANALYTICS_CONNECTOR_ID",
  googlemeet: "YOUR_GOOGLEMEET_CONNECTOR_ID",
  google_photos: "YOUR_GOOGLE_PHOTOS_CONNECTOR_ID",
  linkedin: "YOUR_LINKEDIN_CONNECTOR_ID",
  github: "YOUR_GITHUB_CONNECTOR_ID",
};

const CATEGORIES = [
  { label: "Communication", types: ["gmail", "google_contacts", "googlecalendar", "googlemeet"] },
  { label: "Social", types: ["facebook_pages", "instagram", "linkedin"] },
  { label: "Analytics & Ads", types: ["google_analytics", "meta_ads"] },
  { label: "Productivity & Files", types: ["googlesheets", "googledrive", "googledocs", "googleforms", "google_photos"] },
  { label: "Developer", types: ["github"] },
];

const HOW_TO = {
  gmail: { can: ["Read your inbox in the hub's Email tab and the review queue", "Send email as you from the hub or any contact", "Auto-file replies and clean up completed tasks"], how: ["Click Connect and sign in with Google — approve both permission screens", "New mail appears in the Email tab within minutes", "Disconnect anytime — nothing is deleted from your Gmail"] },
  googlecalendar: { can: ["Book meetings from any contact card", "Sync events both ways automatically", "Log meeting outcomes back to your calendar"], how: ["Click Connect and approve the calendar + tasks permissions", "Events you create here appear on your Google Calendar", "Reschedules and outcomes stay in sync"] },
  googlesheets: { can: ["Push call lists and reports to a spreadsheet", "Pull rows in as contacts"], how: ["Connect with the Google account that owns the sheet", "Use the export/import options on the Call List and Tracking pages"] },
  googledrive: { can: ["Attach files from Drive to contacts and decks", "Save AI-generated documents into a Drive folder"], how: ["Click Connect and approve", "Drive file pickers unlock wherever files attach"] },
  googledocs: { can: ["Generate contracts, notes, and reports as Google Docs", "Save them straight to your Drive"], how: ["Connect, then ask any AI: 'draft a proposal doc for ACME'"] },
  googleforms: { can: ["Create lead-capture forms", "Read responses as new leads in your CRM"], how: ["Connect with the account that owns the forms", "Form submissions flow in automatically"] },
  facebook_pages: { can: ["Post to your Pages from the Social tab", "Read and reply to Page messages and comments"], how: ["Click Connect and pick the Pages to allow", "Business assets can take a minute to appear — Reconnect refreshes them"] },
  meta_ads: { can: ["See campaign performance", "Manage and launch ads"], how: ["Connect with the Meta account that owns the ad account", "Data appears on the Meta Ads page"] },
  instagram: { can: ["Publish posts", "Manage comments and DMs"], how: ["Your Instagram must be a Business account linked to a Facebook Page", "Connect, approve both screens, then use the Social tab"] },
  google_contacts: { can: ["Import your Google contacts into the CRM", "Export CRM contacts back to Google"], how: ["Click Connect and approve the contacts permission"] },
  google_analytics: { can: ["Pull website analytics for your clients' sites"], how: ["Connect, then pick a property on the Tracking page"] },
  googlemeet: { can: ["Create Meet links when booking meetings"], how: ["Connect once — Meet links attach to new events automatically"] },
  google_photos: { can: ["Pick profile and media images straight from your library"], how: ["Connect, then use the Photos picker wherever media uploads"] },
  linkedin: { can: ["Auto-post updates", "Manage comments and your presence"], how: ["Connect with the LinkedIn profile you post from"] },
  github: { can: ["Read repos, issues, and commits"], how: ["Connect with the GitHub account you want the AI to read"] },
};

export default function ConnectedAccounts() {
  const { user } = useAuth();
  const { workspace, team: wsTeam, isTeamMode, switchWorkspace } = useWorkspace();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [wsMenu, setWsMenu] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const [phonePanel, setPhonePanel] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await base44.functions.invoke("userConnections", {});
      setData(res.data || {});
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load connections");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { setLoading(true); load(); }, [load, isTeamMode]);

  const team = data?.team || wsTeam;
  const isLead = !!data?.isTeamLead;
  const teamMode = isTeamMode && !!team;

  // OAuth popup runner: opens the consent window, waits for it to close.
  const runOAuth = async (service, after) => {
    setError("");
    setBusy(service.type);
    try {
      const url = await base44.connectors.connectAppUser(CONNECTOR_IDS[service.type] || service.connectorId);
      const popup = window.open(url, "_blank");
      if (!popup) { setError("Popup was blocked — allow popups for this site, then try again."); setBusy(""); return; }
      const timer = setInterval(() => {
        if (popup.closed) {
          clearInterval(timer);
          (async () => { await after(); setBusy(""); })();
        }
      }, 600);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Connect failed");
      setBusy("");
    }
  };

  // ── Personal connections ────────────────────────────────────────────────
  const connectPersonal = (s) => runOAuth(s, async () => {
    try {
      await base44.entities.AuditLog.create({
        user_email: user?.email || "", user_name: user?.full_name || "",
        action: "account_connect", entity_type: "Connector", entity_name: s.type,
        details: `Connected ${s.label} (personal)`,
      });
    } catch {}
    await load();
  });

  const disconnectPersonal = async (s) => {
    if (!confirm(`Disconnect your ${s.label} account? You'll need to reconnect to use this service.`)) return;
    setBusy(s.type); setError("");
    try {
      await base44.connectors.disconnectAppUser(CONNECTOR_IDS[s.type] || s.connectorId);
      try {
        await base44.entities.AuditLog.create({
          user_email: user?.email || "", user_name: user?.full_name || "",
          action: "account_disconnect", entity_type: "Connector", entity_name: s.type,
          details: `Disconnected ${s.label} (personal)`,
        });
      } catch {}
      await load();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Disconnect failed");
    } finally { setBusy(""); }
  };

  const switchPersonal = async (s) => {
    setBusy(s.type); setError("");
    try { await base44.connectors.disconnectAppUser(CONNECTOR_IDS[s.type] || s.connectorId); } catch {}
    runOAuth(s, load);
  };

  // ── Team-owned connections (lead only) ─────────────────────────────────
  const connectTeam = (s) => runOAuth(s, async () => {
    try {
      const res = await base44.functions.invoke("teamAccountSharing", { action: "team_connect", service: s.type });
      if (res.data?.team_connection?.account_label) {
        setError("");
      }
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not save the team connection");
    }
    await load();
  });

  const disconnectTeam = async (s) => {
    if (!confirm(`Disconnect the team's ${s.label} account? Members will stop seeing it in the team workspace.`)) return;
    setBusy(s.type); setError("");
    try {
      await base44.functions.invoke("teamAccountSharing", { action: "team_disconnect", service: s.type });
      await load();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not disconnect the team account");
    } finally { setBusy(""); }
  };

  // ── Rows (workspace-aware) ──────────────────────────────────────────────
  const rows = SERVICES.map((s) => {
    if (teamMode) {
      const tc = (data?.teamConnections || []).find((t) => t.service === s.type);
      const connected = !!tc;
      return {
        service: s, connected,
        handle: connected ? (tc.account_label || "Team account") : null,
        pill: connected ? { kind: "team", label: `${team.name} • Connected by ${tc.connected_by_name || tc.connected_by_email}` } : null,
        attribution: connected ? (user?.full_name || user?.email) : null,
        note: connected && !isLead
          ? "Managed by the team lead — actions you take are logged under your name."
          : (!isLead ? "Only the team lead can connect team accounts." : null),
        guide: HOW_TO[s.type],
        canManage: isLead,
        busy: busy === s.type,
        onConnect: () => connectTeam(s),
        onReconnect: () => connectTeam(s),
        onSwitch: () => connectTeam(s),
        onDisconnect: () => disconnectTeam(s),
      };
    }
    const conn = (data?.connections || []).find((c) => c.type === s.type);
    const connected = !!conn?.connected;
    const handle = connected ? (conn?.identity?.email || conn?.identity?.username || user?.email) : null;
    return {
      service: s, connected, handle,
      pill: connected ? { kind: "personal", label: "Personal" } : null,
      attribution: connected ? "You" : null,
      note: null,
      guide: HOW_TO[s.type],
      canManage: true,
      busy: busy === s.type,
      onConnect: () => connectPersonal(s),
      onReconnect: () => connectPersonal(s),
      onSwitch: () => switchPersonal(s),
      onDisconnect: () => disconnectPersonal(s),
    };
  });

  const q = query.trim().toLowerCase();
  const visible = rows.filter((r) =>
    !q || r.service.label.toLowerCase().includes(q) || (r.handle || "").toLowerCase().includes(q));
  const grouped = CATEGORIES
    .map((c) => ({ label: c.label, items: visible.filter((r) => c.types.includes(r.service.type)) }))
    .filter((g) => g.items.length > 0);

  const banner = teamMode
    ? { cls: "bg-ca-team/10 border-ca-team/25", title: `You're using ${team.name}'s connected accounts in this workspace`, sub: "Every action you take on a team account is logged under your name" }
    : { cls: "bg-ca-personal/10 border-ca-personal/25", title: "Personal workspace — your connections are private to you", sub: "Nobody else can see or use them" };

  const roleSummary = teamMode
    ? (isLead
      ? "You're the team lead: you connect, reconnect, switch and disconnect the team's accounts. Members use them automatically — every action they take is logged under their name."
      : "Team accounts are connected and managed by the team lead. While you're in the team workspace, your actions on them are logged under your name.")
    : "Connections here are private to you. A team workspace you lead keeps its own separate accounts.";

  const feedEntries = teamMode ? (data?.teamActivity || []) : (data?.activity || []);

  if (!data && loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4 pb-16 lg:pb-0">
      {/* Header rail — workspace selector, status pill, search */}
      <div className="bg-ca-card border border-ca-line rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-shrink-0">
          <button onClick={() => setWsMenu((m) => !m)} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-ca-line bg-ca-canvas text-sm font-medium font-ui hover:bg-muted transition-colors">
            {teamMode ? <Building2 className="w-4 h-4 text-ca-team" /> : <UserIcon className="w-4 h-4 text-ca-personal" />}
            {teamMode ? "Team Workspace" : "Personal Workspace"}
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          {wsMenu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setWsMenu(false)} />
              <div className="absolute top-full mt-1 left-0 z-40 w-72 bg-ca-card border border-ca-line rounded-lg shadow-lg overflow-hidden">
                <button onClick={() => { switchWorkspace("personal"); setWsMenu(false); }}
                  className={`w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-ca-canvas transition-colors ${!teamMode ? "bg-ca-canvas" : ""}`}>
                  <UserIcon className="w-4 h-4 text-ca-personal mt-0.5 flex-shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium font-ui">Personal Workspace</span>
                    <span className="block text-[11px] font-ui uppercase tracking-wide text-muted-foreground">Private to you</span>
                  </span>
                  {!teamMode && <Check className="w-4 h-4 text-ca-active flex-shrink-0" />}
                </button>
                {team && (
                  <button onClick={() => { switchWorkspace("team"); setWsMenu(false); }}
                    className={`w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-ca-canvas transition-colors border-t border-ca-line ${teamMode ? "bg-ca-canvas" : ""}`}>
                    <Building2 className="w-4 h-4 text-ca-team mt-0.5 flex-shrink-0" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium font-ui">Team Workspace</span>
                      <span className="block text-[11px] font-ui uppercase tracking-wide text-muted-foreground truncate">{team.name}</span>
                    </span>
                    {teamMode && <Check className="w-4 h-4 text-ca-active flex-shrink-0" />}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <span className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-ui uppercase tracking-wide flex-shrink-0 ${teamMode ? "bg-ca-team/10 text-ca-team border-ca-team/25" : "bg-ca-personal/10 text-ca-personal border-ca-personal/25"}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-ca-active" />
          {teamMode ? "Team scope" : "Personal scope"}
        </span>

        <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border border-ca-line bg-ca-canvas min-w-0">
          <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search accounts…"
            className="flex-1 min-w-0 bg-transparent text-[13px] font-ui outline-none" />
        </div>
      </div>

      {/* Sticky context banner — shifts with the active scope */}
      <div className={`sticky top-0 z-10 px-3 sm:px-4 py-2.5 border rounded-lg backdrop-blur ${banner.cls}`}>
        <p className="text-[13px] font-medium font-ui leading-snug">{banner.title}</p>
        <p className="hidden sm:block text-[11px] font-ui uppercase tracking-wide mt-0.5 opacity-80">{banner.sub}</p>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2.5 rounded-lg">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div className="break-words">{error}</div>
        </div>
      )}

      {/* Main stage — accounts (70%) + attribution rail (30%) */}
      <div className="grid lg:grid-cols-10 gap-4 items-start">
        <div className="lg:col-span-7 space-y-5">
          {grouped.map((g) => (
            <div key={g.label} className="space-y-2">
              <h3 className="text-sm font-semibold font-ui">{g.label}</h3>
              {g.items.map((r) => (
                <AccountRow key={r.service.type}
                  service={r.service} connected={r.connected} handle={r.handle} pill={r.pill}
                  attribution={r.attribution} note={r.note} guide={r.guide} busy={r.busy}
                  canManage={r.canManage} onConnect={r.onConnect} onReconnect={r.onReconnect}
                  onSwitch={r.onSwitch} onDisconnect={r.onDisconnect} />
              ))}
            </div>
          ))}
          {grouped.length === 0 && <p className="text-sm text-muted-foreground">No accounts match your search.</p>}

          {/* Phone / SMS providers */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold font-ui">Phone Lines</h3>
            {[
              { key: "twilio", label: "Twilio", icon: Headphones, color: "text-purple-500", blurb: "Calling & SMS over Twilio — numbers, webhooks, recordings, transcription." },
              { key: "telnyx", label: "Telnyx", icon: PhoneIcon, color: "text-cyan-500", blurb: "Calling, SMS & voicemail over Telnyx — API key, webhooks, automations." },
            ].map((p) => {
              const PIcon = p.icon;
              return (
                <div key={p.key} className="rounded-lg border border-ca-line overflow-hidden bg-ca-card">
                  <div className="flex items-center gap-3 p-4">
                    <div className="w-10 h-10 rounded-lg bg-ca-canvas border border-ca-line flex items-center justify-center flex-shrink-0">
                      <PIcon className={`w-5 h-5 ${p.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm font-ui">{p.label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{p.blurb}</p>
                    </div>
                    <button onClick={() => setPhonePanel(phonePanel === p.key ? "" : p.key)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium font-ui border border-ca-line text-muted-foreground hover:bg-ca-canvas transition-colors flex-shrink-0">
                      <HelpCircle className="w-3.5 h-3.5" />
                      {phonePanel === p.key ? "Hide setup" : "Set up & sync"}
                      <ChevronDown className={`w-3 h-3 transition-transform ${phonePanel === p.key ? "rotate-180" : ""}`} />
                    </button>
                  </div>
                  {phonePanel === p.key && (
                    <div className="p-4 border-t border-ca-line bg-ca-canvas/40">
                      {p.key === "twilio" ? <TwilioPanel /> : <TelnyxPanel />}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground">
            Signed in as {user?.email} — {teamMode ? "team actions log under your name" : "connections are private to you"}
          </p>
        </div>

        {/* Right rail — attribution feed + role summary (desktop) */}
        <aside className="hidden lg:block lg:col-span-3">
          <ActivityFeed entries={feedEntries} roleSummary={roleSummary} teamMode={teamMode} />
        </aside>
      </div>

      {/* Mobile — floating action bar → bottom sheet */}
      <div className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-30">
        <button onClick={() => setFeedOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-ca-primary text-white shadow-lg text-xs font-medium font-ui">
          <ActivityIcon className="w-4 h-4" /> Activity & attribution
        </button>
      </div>
      <Drawer open={feedOpen} onOpenChange={setFeedOpen}>
        <DrawerContent className="p-4 max-h-[75vh]">
          <div className="mx-auto w-full max-w-md">
            <ActivityFeed entries={feedEntries} roleSummary={roleSummary} teamMode={teamMode} />
          </div>
        </DrawerContent>
      </Drawer>

      <AccountActivityLog />
    </div>
  );
}