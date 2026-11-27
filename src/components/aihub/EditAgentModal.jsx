import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Upload, Loader2, Eye, Download, Trash2, FileText, Shield, Bot, Video, Plus, Plug, Zap } from "lucide-react";
import VideoChatStudio from "@/components/aihub/VideoChatStudio";
import AgentMediaLibrary from "@/components/aihub/AgentMediaLibrary";
import { useSignedUrl } from "@/lib/privateMedia";
import { useAuth } from "@/lib/AuthContext";
import { isUserAdmin } from "@/lib/accessControl";

const PERMISSIONS = [
  { key: "website_access", label: "Website Access", desc: "Browse and read website content" },
  { key: "read_files", label: "Read Files", desc: "Read uploaded files and documents" },
  { key: "send_messages", label: "Send Messages", desc: "Send direct messages to members" },
  { key: "write_emails", label: "Write Emails", desc: "Compose and send emails on your behalf" },
  { key: "start_automations", label: "Start Automations", desc: "Trigger and manage automations" },
  { key: "create_content", label: "Create Content", desc: "Create articles, posts, and other content" },
  { key: "manage_calendar", label: "Manage Calendar", desc: "View, create, and update calendar events" },
  { key: "access_crm", label: "Access CRM", desc: "Access and manage contacts, accounts, and pipeline" },
  { key: "delegate_tasks", label: "Delegate Tasks", desc: "Assign work to other AI employees" },
  { key: "approve_workflows", label: "Approve Workflows", desc: "Review and approve automation drafts" },
  { key: "manage_ai_employees", label: "Manage AI Employees", desc: "Create, edit, and oversee other AIs" },
  { key: "access_analytics", label: "Access Analytics", desc: "Read dashboards and analytics data" },
  { key: "manage_api_connections", label: "Manage API Connections", desc: "Use connected APIs (Gmail, Calendar, Telnyx, Twilio)" },
  { key: "access_financials", label: "Access Financials", desc: "Access payments, billing, and financial records" },
];

const CONNECTED_TOOLS = [
  { key: "gmail", label: "Gmail" },
  { key: "googlecalendar", label: "Google Calendar" },
  { key: "googledrive", label: "Google Drive" },
  { key: "googlesheets", label: "Google Sheets" },
  { key: "googleforms", label: "Google Forms" },
  { key: "google_contacts", label: "Google Contacts" },
  { key: "google_photos", label: "Google Photos" },
  { key: "meta_ads", label: "Meta Ads" },
  { key: "facebook_pages", label: "Facebook Pages" },
];

const CONNECTED_APIS = [
  { key: "gmailInbox", label: "Gmail inbox (read email)" },
  { key: "googleCalendar", label: "Google Calendar (book meetings)" },
  { key: "sendGmail", label: "Send Gmail" },
  { key: "sendEmail", label: "Send email" },
  { key: "addToCallList", label: "Add to call list" },
  { key: "autoBookFollowUp", label: "Auto-book follow-ups" },
  { key: "telnyx-api", label: "Telnyx (texts and calls)" },
  { key: "twilio-api", label: "Twilio (texts and calls)" },
  { key: "waveSpeedTTS", label: "Custom voice (WaveSpeed)" },
];

const MINIMAX_BUILTIN_VOICES = ["Wise_Woman", "Friendly_Person", "Inspirational_girl", "Deep_Voice_Man", "Calm_Woman", "Casual_Guy", "Lively_Girl", "Patient_Man", "Young_Knight", "Determined_Man", "Lovely_Girl", "Decent_Boy", "Imposing_Manner", "Elegant_Man", "Abbess", "Sweet_Girl_2", "Exuberant_Girl"];

const COLORS = ["from-pink-400 to-purple-400", "from-blue-400 to-cyan-400", "from-emerald-400 to-teal-400", "from-orange-400 to-red-400", "from-indigo-400 to-blue-400", "from-purple-400 to-pink-400"];

const VOICES = [
  { value: "river", label: "River — calm, neutral" },
  { value: "honey", label: "Honey — warm, soft" },
  { value: "sunny", label: "Sunny — bright, upbeat" },
  { value: "storm", label: "Storm — formal, authoritative" },
  { value: "spark", label: "Spark — energetic, quick" },
];

const PERSONALITY_PRESETS = ["Friendly", "Professional", "Witty", "Confident", "Empathetic", "Direct", "Energetic", "Calm"];

function detectMediaType(file) {
  if (file.type.startsWith("video")) return "video";
  if (file.type === "image/gif") return "gif";
  return "image";
}

function avatarBg(color) { return "bg-gradient-to-br " + (color || "from-primary to-purple-400") + " flex items-center justify-center"; }

export default function EditAgentModal({ agent, onClose, onSaved }) {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user);
  const isExisting = !!agent?.id;
  const isBuiltin = agent?.is_builtin;
  // A builtin with a real DB id (an override record) → update; otherwise create an override.
  const overrideExists = isBuiltin && !!agent?.id && agent.id !== (agent.builtin_id);

  const [form, setForm] = useState({
    name: agent?.name || "",
    description: agent?.description || "",
    instructions: agent?.instructions || "",
    personality: agent?.personality || "",
    color: agent?.color || COLORS[0],
    access_level: agent?.access_level || "all_members",
    permissions: agent?.permissions || ["website_access", "read_files"],
    active: agent?.active !== false,
    in_hub: agent?.in_hub !== false,
    training_text: agent?.training_text || "",
    training_file_urls: agent?.training_file_urls || [],
    shared_file_urls: agent?.shared_file_urls || [],
    shared_media: agent?.shared_media || [],
    headshot_url: agent?.headshot_url || "",
    profile_video_url: agent?.profile_video_url || "",
    profile_media_type: agent?.profile_media_type || "image",
    profile_media: (agent?.profile_media && agent.profile_media.length)
      ? agent.profile_media
      : (agent?.profile_video_url
        ? [{ url: agent.profile_video_url, type: agent.profile_media_type === "image" ? "image" : "video" }]
        : (agent?.headshot_url ? [{ url: agent.headshot_url, type: "image" }] : [])),
    voice: agent?.voice || "river",
    custom_voice_id: agent?.custom_voice_id || "",
    voice_clone_model: agent?.voice_clone_model || "minimax/speech-2.6-turbo",
    connected_tools: agent?.connected_tools || [],
    connected_apis: agent?.connected_apis || [],
    away: agent?.away || false,
    away_message: agent?.away_message || "",
    away_media_url: agent?.away_media_url || "",
    away_media_type: agent?.away_media_type || "",
  });
  // Saved voice library (AI Tools → Voice Studio) for the voice picker
  const [savedVoices, setSavedVoices] = useState([]);
  const [customVoiceMode, setCustomVoiceMode] = useState(false);
  useEffect(() => { base44.entities.VoiceClone.list("-created_date", 100).then(setSavedVoices).catch(() => {}); }, []);
  const isKnownVoice = (id) => !id || MINIMAX_BUILTIN_VOICES.includes(id) || (savedVoices || []).some(v => v.voice_id === id);
  useEffect(() => { if (form.custom_voice_id && !isKnownVoice(form.custom_voice_id)) setCustomVoiceMode(true); }, [savedVoices]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  // Private media (new uploads) renders through short-lived signed links
  const headshotSrc = useSignedUrl(form.headshot_url);

  const handleUploadHeadshot = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      set("headshot_url", file_uri);
    } catch (err) {
      setError("Failed to upload image");
    } finally {
      setUploading(false);
    }
  };

  // Multi-uploader for 9:16 profile media (image / video / gif)
  const handleUploadProfileMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = await Promise.all(files.map(f => base44.integrations.Core.UploadPrivateFile({ file: f })));
      const entries = files.map((f, i) => ({ url: uploaded[i].file_uri, type: detectMediaType(f) }));
      set("profile_media", [...(form.profile_media || []), ...entries]);
    } catch (err) {
      setError("Failed to upload media");
    } finally {
      setUploading(false);
    }
  };

  const removeProfileMedia = (idx) => set("profile_media", (form.profile_media || []).filter((_, j) => j !== idx));

  const handleUploadAwayMedia = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      set("away_media_url", file_uri);
      set("away_media_type", file.type.startsWith("video") ? "video" : "audio");
    } catch (err) {
      setError("Failed to upload away media");
    } finally {
      setUploading(false);
    }
  };

  const handleUploadFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = await Promise.all(files.map(f => base44.integrations.Core.UploadPrivateFile({ file: f })));
      set("training_file_urls", [...form.training_file_urls, ...urls.map(r => r.file_uri)]);
    } catch (err) {
      setError("Failed to upload files");
    } finally {
      setUploading(false);
    }
  };

  const handleUploadSharedFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = await Promise.all(files.map(f => base44.integrations.Core.UploadPrivateFile({ file: f })));
      set("shared_file_urls", [...form.shared_file_urls, ...urls.map(r => r.file_uri)]);
    } catch (err) {
      setError("Failed to upload files");
    } finally {
      setUploading(false);
    }
  };

  const togglePermission = (key) => {
    const has = form.permissions.includes(key);
    set("permissions", has ? form.permissions.filter(p => p !== key) : [...form.permissions, key]);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.instructions.trim()) {
      setError("Name and instructions are required");
      return;
    }
    // No two AIs can share a name — it confuses people (and the org chart).
    try {
      const existing = await base44.entities.CustomAgent.list("-created_date", 300);
      const clash = (existing || []).find(a => {
        const sameName = (a.name || "").trim().toLowerCase() === form.name.trim().toLowerCase();
        const isSelf = a.id === agent?.id || a.builtin_id === (agent?.builtin_id || agent?.id);
        return sameName && !isSelf;
      });
      if (clash) {
        setError(`An AI named "${clash.name}" already exists — choose a different name for this one.`);
        return;
      }
    } catch {}
    setSaving(true);
    setError("");
    // The video-call backdrop uses profile_video_url — keep it in sync with the
    // first video/GIF in the uploaded profile media.
    const callMedia = (form.profile_media || []).find(m => m.type === "video" || m.type === "gif");
    const payload = { ...form, profile_video_url: callMedia?.url || "", profile_media_type: callMedia ? callMedia.type : "image" };
    try {
      if (isExisting && !isBuiltin) {
        await base44.entities.CustomAgent.update(agent.id, payload);
      } else if (isBuiltin && overrideExists) {
        // Update the existing override record for this built-in agent
        await base44.entities.CustomAgent.update(agent.id, payload);
      } else if (isBuiltin) {
        // First customization of a built-in agent → create an override
        await base44.entities.CustomAgent.create({ ...payload, is_builtin: false, builtin_id: agent.builtin_id || agent.id });
      } else {
        await base44.entities.CustomAgent.create(payload);
      }
      // An ADMIN saving a built-in AI also updates the platform standard
      // (the master record) — otherwise the change lives only in a hidden
      // personal copy that silently shadows the backend edit.
      if (isBuiltin && isAdmin) {
        try {
          const all = await base44.entities.CustomAgent.list("-created_date", 300);
          const master = (all || []).find(a => a.is_master && a.builtin_id === (agent.builtin_id || agent.id));
          if (master) await base44.entities.CustomAgent.update(master.id, payload);
        } catch {}
      }
      onSaved();
    } catch (err) {
      setError(err?.message || "Failed to save agent");
    } finally {
      setSaving(false);
    }
  };

  const addPersonalityPreset = (preset) => {
    const cur = (form.personality || "").trim();
    if (!cur) { set("personality", preset); return; }
    if (cur.toLowerCase().includes(preset.toLowerCase())) return;
    set("personality", cur.endsWith(".") ? `${cur} ${preset}` : `${cur}, ${preset}`);
  };

  const renderProfileMediaThumb = (entry, idx) => (
    <div key={idx} className="relative group" style={{ aspectRatio: "9 / 16" }}>
      <div className="w-full h-full rounded-lg overflow-hidden border border-border bg-muted">
        <ProfileMediaTile entry={entry} className="w-full h-full" />
      </div>
      <button onClick={() => removeProfileMedia(idx)} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"><X className="w-3 h-3" /></button>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className={"w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 " + (form.headshot_url ? "" : avatarBg(form.color))}>
              {form.headshot_url ? <img src={headshotSrc} alt="" className="w-full h-full object-cover" /> : <Bot className="w-5 h-5 text-white" />}
            </div>
            <div>
              <h2 className="text-lg font-syne font-bold">{isExisting ? "Edit Agent" : "New Agent"}</h2>
              <p className="text-xs text-muted-foreground">{isBuiltin ? "Customizing built-in agent" : form.name || "Untitled agent"}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted"><X className="w-5 h-5" /></button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* 9:16 Profile Media — multi (photo / video / GIF), random in the Hub */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Profile Media (9:16 — shown in the Communication Hub)</label>
            <p className="text-xs text-muted-foreground mb-2">Upload one or more vertical photos, videos, or GIFs. A random one shows each time you open the Hub; the first video/GIF is also used as this AI's video-call backdrop.</p>
            <div className="flex gap-3">
              <div style={{ aspectRatio: "9 / 16" }} className="w-24 flex-shrink-0 rounded-xl overflow-hidden border-2 border-border bg-muted">
                {form.profile_media?.length ? (
                  <ProfileMediaTile entry={form.profile_media[0]} className="w-full h-full" />
                ) : (
                  <div className={"w-full h-full flex items-center justify-center " + avatarBg(form.color)}><Video className="w-6 h-6 text-white/80" /></div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-2">
                  {(form.profile_media || []).map((entry, i) => renderProfileMediaThumb(entry, i))}
                </div>
                <label className="flex items-center gap-2 px-3 py-2 bg-background border border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted w-fit">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add photo / video / GIF
                  <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleUploadProfileMedia} />
                </label>
              </div>
            </div>
          </div>

          {/* Video Chat Media — looping scenes, keyword clips, transitions (admins only) */}
          {isAdmin && (
          <div className="flex items-center justify-between gap-3 p-3 border border-border rounded-lg bg-muted/30">
            <div className="min-w-0">
              <p className="text-sm font-medium flex items-center gap-1.5"><Video className="w-4 h-4 text-primary flex-shrink-0" /> Video Chat Media</p>
              <p className="text-xs text-muted-foreground mt-0.5">Looping idle videos, keyword-triggered clips ("read me chapter 3"), and seamless transition videos — dozens per AI, played in her own recorded voice with no credits.</p>
            </div>
            <button onClick={() => setStudioOpen(true)} disabled={!agent?.id}
              title={agent?.id ? "Open the Video Chat Media studio" : "Save the agent first, then add its video chat media"}
              className="flex-shrink-0 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40">
              Open Studio
            </button>
          </div>
          )}

          {/* Card thumbnail (small avatar) */}
          <div className="flex items-center gap-4">
            <div className={"w-14 h-14 rounded-xl overflow-hidden border-2 border-border flex-shrink-0 " + (form.headshot_url ? "" : avatarBg(form.color))}>
              {form.headshot_url ? <img src={headshotSrc} alt="" className="w-full h-full object-cover" /> : <Bot className="w-6 h-6 text-white" />}
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3 py-2 bg-background border border-border rounded-lg text-sm cursor-pointer hover:bg-muted">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Upload thumbnail
                <input type="file" accept="image/*" className="hidden" onChange={handleUploadHeadshot} />
              </label>
              {form.headshot_url && <button onClick={() => set("headshot_url", "")} className="ml-2 text-xs text-destructive hover:underline">Remove</button>}
              <p className="text-xs text-muted-foreground mt-1">Small icon shown on agent cards (optional — the 9:16 media above is the main avatar).</p>
            </div>
          </div>

          {/* Voice */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">AI Voice (for voice chat)</label>
            <select value={form.voice} onChange={e => set("voice", e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
              {VOICES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
            <div className="mt-2 p-3 border border-border rounded-lg bg-muted/30 space-y-2">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase block">WaveSpeed voice (optional — overrides the built-in voice above)</label>
              <select
                value={customVoiceMode ? "__custom__" : (form.custom_voice_id || "")}
                onChange={e => { const v = e.target.value; if (v === "__custom__") setCustomVoiceMode(true); else { setCustomVoiceMode(false); set("custom_voice_id", v); } }}
                className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                <option value="">Use the built-in platform voice (above)</option>
                {(savedVoices || []).map(v => <option key={v.id} value={v.voice_id}>{v.name} — saved voice</option>)}
                {MINIMAX_BUILTIN_VOICES.map(id => <option key={id} value={id}>{id} — Minimax built-in</option>)}
                <option value="__custom__">Custom voice ID…</option>
              </select>
              {customVoiceMode && (
                <input value={form.custom_voice_id} onChange={e => set("custom_voice_id", e.target.value)} placeholder="WaveSpeed voice ID (e.g. HostVoice0012)" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              )}
              <select value={form.voice_clone_model} onChange={e => set("voice_clone_model", e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                <option value="minimax/speech-2.6-turbo">Minimax Speech 2.6 Turbo — fastest (recommended)</option>
                <option value="minimax/speech-2.6-hd">Minimax Speech 2.6 HD — highest quality</option>
                <option value="minimax/speech-02-turbo">Minimax Speech 02 Turbo</option>
                <option value="minimax/speech-2.8-turbo">Minimax Speech 2.8 Turbo</option>
              </select>
              <p className="text-[10px] text-muted-foreground">Saved voices come from AI Tools → Voice Studio and never expire. Leave empty to use the built-in voice above.</p>
            </div>
          </div>

          {/* Color picker */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-muted-foreground uppercase">Color:</span>
            {COLORS.map(c => (
              <button key={c} onClick={() => set("color", c)} className={"w-6 h-6 rounded-full bg-gradient-to-br " + c + (form.color === c ? " ring-2 ring-offset-2 ring-primary" : "")} />
            ))}
          </div>

          {/* Name + Description */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Agent Name</label>
              <input value={form.name} onChange={e => set("name", e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Description</label>
              <input value={form.description} onChange={e => set("description", e.target.value)} placeholder="Short label shown in the Hub" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
          </div>

          {/* Toggles */}
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <button onClick={() => set("active", !form.active)} className={"relative w-10 h-5 rounded-full transition-colors " + (form.active ? "bg-primary" : "bg-muted")}>
                <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.active ? "translate-x-5" : "")} />
              </button>
              <span className="text-sm font-medium">Active</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <button onClick={() => set("in_hub", !form.in_hub)} className={"relative w-10 h-5 rounded-full transition-colors " + (form.in_hub ? "bg-primary" : "bg-muted")}>
                <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.in_hub ? "translate-x-5" : "")} />
              </button>
              <span className="text-sm font-medium">In Communication Hub</span>
            </label>
          </div>

          {/* Access Control */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Who Can Access This Agent</label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { v: "just_me", l: "Only Me (private)" },
                { v: "all_members", l: "All Members" },
                { v: "admins_only", l: "Admins Only" },
              ].map(o => (
                <button key={o.v} type="button" onClick={() => set("access_level", o.v)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.access_level === o.v ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {o.l}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {form.access_level === "admins_only" ? "Only admins and master admins can use this AI."
                : form.access_level === "just_me" ? "Just for you — completely private. Only you (and admins) can see, chat with, or edit this AI."
                : "All team members can see and chat with this AI in the Communication Hub."}
            </p>
          </div>

          {/* Away (out of office) */}
          <div className="p-3 border border-border rounded-lg bg-muted/30 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <button onClick={() => set("away", !form.away)} className={"relative w-10 h-5 rounded-full transition-colors flex-shrink-0 " + (form.away ? "bg-amber-500" : "bg-muted")}>
                <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.away ? "translate-x-5" : "")} />
              </button>
              <span className="text-sm font-medium">Away (out of office)</span>
            </label>
            <p className="text-[10px] text-muted-foreground">While away, anyone who tries to chat or call gets your away message — and can leave a message for when you're back. No AI credits are used.</p>
            {form.away && (
              <>
                <textarea value={form.away_message} onChange={e => set("away_message", e.target.value)} rows={2} placeholder="e.g. I'm with a client right now — leave a message and I'll get back to you as soon as I can." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y" />
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="flex items-center gap-1.5 px-3 py-2 bg-background border border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted w-fit">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Away video / audio
                    <input type="file" accept="audio/*,video/*" className="hidden" onChange={handleUploadAwayMedia} />
                  </label>
                  {form.away_media_url && (
                    <>
                      <span className="text-[10px] text-muted-foreground">{form.away_media_type === "video" ? "Away video saved" : "Away audio saved"}</span>
                      <button onClick={() => { set("away_media_url", ""); set("away_media_type", ""); }} className="text-xs text-destructive hover:underline">Remove media</button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Personality */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Personality</label>
            <textarea value={form.personality} onChange={e => set("personality", e.target.value)} rows={2} placeholder="e.g. Confident, witty, Tony Stark-style. Friendly and efficient." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PERSONALITY_PRESETS.map(p => (
                <button key={p} type="button" onClick={() => addPersonalityPreset(p)} className="px-2 py-0.5 text-xs rounded-full border border-border text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/30">{p}</button>
              ))}
            </div>
          </div>

          {/* System Prompt */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">System Prompt (Instructions)</label>
            <textarea value={form.instructions} onChange={e => set("instructions", e.target.value)} rows={5} placeholder="You are [name], a [role] for Commune.town. Your job is to..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
          </div>

          {/* Training Data */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Training Data (Text)</label>
            <textarea value={form.training_text} onChange={e => set("training_text", e.target.value)} rows={3} placeholder="Paste any text, FAQs, or knowledge your AI should know..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
          </div>

          {/* Training Files */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Training Files</label>
            <div className="space-y-1.5">
              {form.training_file_urls.map((url, i) => (
                <FileRow key={i} url={url} onRemove={() => set("training_file_urls", form.training_file_urls.filter((_, j) => j !== i))} />
              ))}
              {form.training_file_urls.length === 0 && <p className="text-xs text-muted-foreground italic">No training files</p>}
            </div>
            <label className="mt-2 flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Upload Training File
              <input type="file" multiple className="hidden" onChange={handleUploadFiles} />
            </label>
          </div>

          {/* Shared Files */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Shared Files (available to all agents)</label>
            <div className="space-y-1.5">
              {form.shared_file_urls.map((url, i) => (
                <FileRow key={i} url={url} onRemove={() => set("shared_file_urls", form.shared_file_urls.filter((_, j) => j !== i))} />
              ))}
              {form.shared_file_urls.length === 0 && <p className="text-xs text-muted-foreground italic">No shared files assigned yet.</p>}
            </div>
            <label className="mt-2 flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Upload Shared File
              <input type="file" multiple className="hidden" onChange={handleUploadSharedFiles} />
            </label>
          </div>

          {/* Media Library — pre-recorded books / podcasts / vlogs the AI plays
              by voice during a call. Separate from the training library. */}
          <AgentMediaLibrary media={form.shared_media} onChange={(media) => set("shared_media", media)} />

          {/* Permissions */}
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Shield className="w-4 h-4 text-primary" />
              <label className="text-xs font-semibold text-muted-foreground uppercase">Agent Permissions</label>
            </div>
            <p className="text-xs text-muted-foreground mb-3">Control what this AI agent is allowed to do on the website. These are enforced — anything toggled off is something the AI will ask you to enable instead of doing itself.</p>
            <div className="space-y-2">
              {PERMISSIONS.map(perm => {
                const has = form.permissions.includes(perm.key);
                return (
                  <label key={perm.key} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer">
                    <button onClick={() => togglePermission(perm.key)} className={"relative w-10 h-5 rounded-full transition-colors flex-shrink-0 " + (has ? "bg-primary" : "bg-muted")}>
                      <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (has ? "translate-x-5" : "")} />
                    </button>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{perm.label}</p>
                      <p className="text-xs text-muted-foreground">{perm.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Connected Tools */}
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Plug className="w-4 h-4 text-primary" />
              <label className="text-xs font-semibold text-muted-foreground uppercase">Connected Tools</label>
            </div>
            <p className="text-xs text-muted-foreground mb-3">Connected accounts this AI can use through the site's connections.</p>
            <div className="grid sm:grid-cols-2 gap-1">
              {CONNECTED_TOOLS.map(t => {
                const has = form.connected_tools.includes(t.key);
                return <ToggleRow key={t.key} label={t.label} has={has} onToggle={() => has ? set("connected_tools", form.connected_tools.filter(k => k !== t.key)) : set("connected_tools", [...form.connected_tools, t.key])} />;
              })}
            </div>
          </div>

          {/* Connected APIs */}
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Zap className="w-4 h-4 text-primary" />
              <label className="text-xs font-semibold text-muted-foreground uppercase">Connected APIs</label>
            </div>
            <p className="text-xs text-muted-foreground mb-3">Site abilities this AI can call — email, calendar, calls & texts, and more.</p>
            <div className="grid sm:grid-cols-2 gap-1">
              {CONNECTED_APIS.map(t => {
                const has = form.connected_apis.includes(t.key);
                return <ToggleRow key={t.key} label={t.label} has={has} onToggle={() => has ? set("connected_apis", form.connected_apis.filter(k => k !== t.key)) : set("connected_apis", [...form.connected_apis, t.key])} />;
              })}
            </div>
          </div>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">Cancel</button>
          <button onClick={handleSave} disabled={saving || !form.name.trim() || !form.instructions.trim()} className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isExisting ? "Save Agent" : "Create Agent"}
          </button>
        </div>
      {studioOpen && isAdmin && (agent?.builtin_id || agent?.id) && (
        <VideoChatStudio agent={{ id: agent.builtin_id || agent.id, name: form.name || agent.name }} onClose={() => setStudioOpen(false)} />
      )}
      </div>
    </div>
  );
}

function ToggleRow({ label, desc, has, onToggle }) {
  return (
    <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer">
      <button type="button" onClick={onToggle} className={"relative w-10 h-5 rounded-full transition-colors flex-shrink-0 " + (has ? "bg-primary" : "bg-muted")}>
        <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (has ? "translate-x-5" : "")} />
      </button>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
      </div>
    </label>
  );
}

/** One 9:16 profile media entry — private files render via a signed link. */
function ProfileMediaTile({ entry, className }) {
  const src = useSignedUrl(entry?.url);
  if (!src) return <div className={className + " bg-muted"} />;
  if (entry?.type === "video" || entry?.type === "gif") {
    return <video src={src} className={className} autoPlay loop muted playsInline />;
  }
  return <img src={src} alt="" className={className} />;
}

function FileRow({ url, onRemove }) {
  const signed = useSignedUrl(url);
  const getFileName = (url) => {
    try { return decodeURIComponent(url.split("/").pop().split("?")[0]); } catch { return "file"; }
  };
  const isImage = (signed || url).match(/\.(jpg|jpeg|png|gif|webp)/i);
  return (
    <div className="flex items-center gap-2 p-2 border border-border rounded-lg bg-muted/30">
      <div className="w-8 h-8 rounded flex items-center justify-center flex-shrink-0">
        {isImage && signed ? <img src={signed} alt="" className="w-full h-full object-cover rounded" /> : <FileText className="w-4 h-4 text-muted-foreground" />}
      </div>
      <span className="text-xs truncate flex-1">{getFileName(url)}</span>
      <a href={signed || "#"} target="_blank" rel="noreferrer" className="p-1 text-muted-foreground hover:text-primary"><Eye className="w-3.5 h-3.5" /></a>
      <a href={signed || "#"} download className="p-1 text-muted-foreground hover:text-primary"><Download className="w-3.5 h-3.5" /></a>
      <button onClick={onRemove} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
    </div>
  );
}