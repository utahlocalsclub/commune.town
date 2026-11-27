import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Upload, Loader2, Eye, Download, Trash2, FileText, Bot, Video, Plus, RotateCcw } from "lucide-react";
import { DEPARTMENTS, AUTONOMY_LEVELS, ORG_LEVELS, ALL_PERMISSIONS, AVAILABLE_TOOLS } from "@/lib/workforceMetadata";
import { useAuth } from "@/lib/AuthContext";
import { isUserAdmin } from "@/lib/accessControl";
import { PLANS } from "@/lib/plans";
import VideoChatStudio from "@/components/aihub/VideoChatStudio";
import { useSignedUrl } from "@/lib/privateMedia";

const DEPT_KEYS = Object.keys(DEPARTMENTS);

const COLORS = ["from-pink-400 to-purple-400", "from-blue-400 to-cyan-400", "from-emerald-400 to-teal-400", "from-orange-400 to-red-400", "from-indigo-400 to-blue-400", "from-purple-400 to-pink-400"];

const VOICES = [
  { value: "river", label: "River — calm, neutral" },
  { value: "honey", label: "Honey — warm, soft" },
  { value: "sunny", label: "Sunny — bright, upbeat" },
  { value: "storm", label: "Storm — formal, authoritative" },
  { value: "spark", label: "Spark — energetic, quick" },
];

const PERSONALITY_PRESETS = ["Friendly", "Professional", "Witty", "Confident", "Empathetic", "Direct", "Energetic", "Calm"];

const MINIMAX_BUILTIN_VOICES = ["Wise_Woman", "Friendly_Person", "Inspirational_girl", "Deep_Voice_Man", "Calm_Woman", "Casual_Guy", "Lively_Girl", "Patient_Man", "Young_Knight", "Determined_Man", "Lovely_Girl", "Decent_Boy", "Imposing_Manner", "Elegant_Man", "Abbess", "Sweet_Girl_2", "Exuberant_Girl"];

const CONNECTED_APIS = [
  { key: "gmailInbox", label: "Gmail inbox" },
  { key: "googleCalendar", label: "Google Calendar" },
  { key: "sendGmail", label: "Send Gmail" },
  { key: "sendEmail", label: "Send email" },
  { key: "addToCallList", label: "Call list" },
  { key: "autoBookFollowUp", label: "Auto follow-ups" },
  { key: "telnyx-api", label: "Telnyx calls & texts" },
  { key: "twilio-api", label: "Twilio calls & texts" },
  { key: "waveSpeedTTS", label: "Custom voice" },
];

function detectMediaType(file) {
  if (file.type.startsWith("video")) return "video";
  if (file.type === "image/gif") return "gif";
  return "image";
}

function avatarBg(color) { return "bg-gradient-to-br " + (color || "from-primary to-purple-400") + " flex items-center justify-center"; }

/**
 * MasterAgentModal — the ONE form to add or edit any AI on the site.
 * Combines everything the old AI Agents editor and the AI Workforce editor
 * had: identity, org placement, autonomy, voice + profile media, personality,
 * permissions, connected tools, system instructions, and training knowledge.
 * Long text boxes drag-expand (resize-y).
 */
export default function MasterAgentModal({ agent, onClose, onSaved, existingAgents = [] }) {
  const { user } = useAuth();
  const isBuiltin = !!agent?.is_builtin || !!agent?.builtin;
  // A built-in with a real DB record (a customization/override) → update it;
  // otherwise saving creates the customization for the first time.
  const overrideExists = isBuiltin && !!agent?.id && agent.id !== (agent.builtin_id || agent.id);
  // A default (master) AI edited by someone who isn't its owner/admin → saving
  // creates THEIR personal copy; the platform standard stays untouched for
  // everyone else. They can revert to the default anytime.
  const masterNotMine = !!agent?.is_master && agent.created_by_id !== user?.id && !isUserAdmin(user);
  // A personal edit of a default AI → offer "Reset to default".
  const isMyOverride = !!agent?.id && !!agent?.builtin_id && !agent?.is_master && agent.created_by_id === user?.id;
  const [resetting, setResetting] = useState(false);
  const isAdmin = isUserAdmin(user);
  // Naomi can never be turned off — only muted.
  const isNaomi = (agent?.builtin_id || agent?.id) === "naomi";
  // Teams the admin can lock this AI to.
  const [teams, setTeams] = useState([]);
  useEffect(() => { if (isAdmin) base44.entities.Team.list("-created_date", 100).then(t => setTeams(t || [])).catch(() => {}); }, [isAdmin]);
  // App users the admin can grant access to (Who Can Access → Specific Users)
  const [appUsers, setAppUsers] = useState([]);
  useEffect(() => { if (isAdmin) base44.entities.User.list("-created_date", 200).then(u => setAppUsers(u || [])).catch(() => {}); }, [isAdmin]);

  const [form, setForm] = useState({
    name: agent?.name || "",
    job_title: agent?.job_title || "",
    description: agent?.description || "",
    mission: agent?.mission || "",
    responsibilities: agent?.responsibilities || "",
    department: agent?.department || "general",
    org_level: agent?.org_level || "specialist",
    autonomy_level: agent?.autonomy_level || 1,
    reporting_to: agent?.reporting_to || "",
    access_level: agent?.access_level || "all_members",
    permissions: agent?.permissions || ["website_access", "read_files"],
    connected_tools: agent?.connected_tools || [],
    instructions: agent?.instructions || "",
    personality: agent?.personality || "",
    color: agent?.color || COLORS[0],
    voice: agent?.voice || "river",
    custom_voice_id: agent?.custom_voice_id || "",
    voice_clone_model: agent?.voice_clone_model || "minimax/speech-2.6-turbo",
    connected_apis: agent?.connected_apis || [],
    headshot_url: agent?.headshot_url || "",
    profile_media: (agent?.profile_media && agent.profile_media.length)
      ? agent.profile_media
      : (agent?.profile_video_url
        ? [{ url: agent.profile_video_url, type: agent.profile_media_type === "image" ? "image" : "video" }]
        : (agent?.headshot_url ? [{ url: agent.headshot_url, type: "image" }] : [])),
    training_text: agent?.training_text || "",
    training_file_urls: agent?.training_file_urls || [],
    shared_file_urls: agent?.shared_file_urls || [],
    active: agent?.active !== false,
    in_hub: agent?.in_hub !== false,
    is_master: !!agent?.is_master,
    allowed_plans: agent?.allowed_plans || [],
    allowed_team_ids: agent?.allowed_team_ids || [],
    allowed_user_ids: agent?.allowed_user_ids || [],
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
  // Video Chat Media attaches to the id the voice phone actually uses — the
  // built-in id for builtins, the DB id for custom AIs.
  const studioAgentId = agent ? (agent.builtin_id || agent.id) : null;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  // Private media (new uploads) renders through short-lived signed links
  const headshotSrc = useSignedUrl(form.headshot_url);
  const togglePerm = (p) => set("permissions", form.permissions.includes(p) ? form.permissions.filter(x => x !== p) : [...form.permissions, p]);
  const toggleTool = (t) => set("connected_tools", form.connected_tools.includes(t) ? form.connected_tools.filter(x => x !== t) : [...form.connected_tools, t]);
  const toggleApi = (a) => set("connected_apis", form.connected_apis.includes(a) ? form.connected_apis.filter(x => x !== a) : [...form.connected_apis, a]);

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";
  const textareaCls = inputCls + " resize-y";

  const handleUploadHeadshot = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      set("headshot_url", file_uri);
    } catch { setError("Failed to upload image"); } finally { setUploading(false); }
  };

  const handleUploadProfileMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = await Promise.all(files.map(f => base44.integrations.Core.UploadPrivateFile({ file: f })));
      const entries = files.map((f, i) => ({ url: uploaded[i].file_uri, type: detectMediaType(f) }));
      set("profile_media", [...(form.profile_media || []), ...entries]);
    } catch { setError("Failed to upload media"); } finally { setUploading(false); }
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
    } catch { setError("Failed to upload away media"); } finally { setUploading(false); }
  };

  const uploadFileList = async (e, key) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = await Promise.all(files.map(f => base44.integrations.Core.UploadPrivateFile({ file: f })));
      set(key, [...(form[key] || []), ...urls.map(r => r.file_uri)]);
    } catch { setError("Failed to upload files"); } finally { setUploading(false); }
  };

  const addPersonalityPreset = (preset) => {
    const cur = (form.personality || "").trim();
    if (!cur) { set("personality", preset); return; }
    if (cur.toLowerCase().includes(preset.toLowerCase())) return;
    set("personality", cur.endsWith(".") ? `${cur} ${preset}` : `${cur}, ${preset}`);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.instructions.trim()) { setError("Name and instructions are required."); return; }
    // No two AIs can share a name — it confuses people (and the org chart).
    try {
      const existing = await base44.entities.CustomAgent.list("-created_date", 300);
      const clash = (existing || []).find(a => {
        const sameName = (a.name || "").trim().toLowerCase() === form.name.trim().toLowerCase();
        const isSelf = a.id === agent?.id || a.builtin_id === (agent?.builtin_id || agent?.id);
        return sameName && !isSelf;
      });
      if (clash) { setError(`An AI named "${clash.name}" already exists — choose a different name for this one.`); return; }
    } catch {}
    setSaving(true);
    setError("");
    try {
      const payload = { ...form };
      if (isNaomi) payload.active = true; // Naomi is always on — the toggle is advisory only
      // Keep legacy media fields in sync with the 9:16 media list
      const first = (payload.profile_media || [])[0];
      payload.profile_media_type = first && (first.type === "video" || first.type === "gif") ? "video" : "image";
      payload.profile_video_url = (payload.profile_media || []).find(m => m.type === "video" || m.type === "gif")?.url || "";
      if (!payload.reporting_to) delete payload.reporting_to;

      if (overrideExists) {
        // Update the existing customization record for a built-in AI
        await base44.entities.CustomAgent.update(agent.id, payload);
      } else if (isBuiltin) {
        // First customization of a built-in AI → create the override
        await base44.entities.CustomAgent.create({ ...payload, is_builtin: false, is_master: false, builtin_id: agent.builtin_id || agent.id });
      } else if (masterNotMine) {
        // Editing a DEFAULT AI as a regular user → save as my personal copy.
        // The admin's standard stays the default for everyone else.
        await base44.entities.CustomAgent.create({ ...payload, is_builtin: false, is_master: false, builtin_id: agent.builtin_id || agent.id });
      } else if (agent?.id) {
        await base44.entities.CustomAgent.update(agent.id, payload);
      } else {
        await base44.entities.CustomAgent.create({ ...payload, is_builtin: false, is_master: false, active: false, use_count: 0 });
      }
      // Admin edits to a platform-standard AI also flow into their own
      // personal copy when one exists — a stale override would silently
      // shadow the new voice/settings (the "my change didn't save" bug).
      if (agent?.is_master && isAdmin && agent.builtin_id) {
        try {
          await base44.entities.CustomAgent.updateMany(
            { builtin_id: agent.builtin_id, is_master: false, created_by_id: user.id },
            { $set: { voice: payload.voice, custom_voice_id: payload.custom_voice_id, voice_clone_model: payload.voice_clone_model, instructions: payload.instructions, personality: payload.personality, training_text: payload.training_text } }
          );
        } catch {}
      }
      onSaved();
    } catch (err) {
      setError(err?.message || "Failed to save");
    } finally { setSaving(false); }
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
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className={"w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 " + (form.headshot_url ? "" : avatarBg(form.color))}>
              {form.headshot_url ? <img src={headshotSrc} alt="" className="w-full h-full object-cover" /> : <Bot className="w-5 h-5 text-white" />}
            </div>
            <div>
              <h2 className="text-lg font-syne font-bold">{agent ? "Edit AI" : "Add AI"}</h2>
              <p className="text-xs text-muted-foreground">{isBuiltin ? `Customizing ${agent?.name} (built-in AI)` : form.name || "New AI employee"}</p>
              {agent?.is_master && <p className="text-[10px] text-primary font-medium">Platform standard — shared with every user</p>}
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted"><X className="w-5 h-5" /></button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {error && <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</div>}

          {/* Profile media (9:16) + thumbnail */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Profile Media (9:16 — shown in the Communication Hub)</label>
            <p className="text-xs text-muted-foreground mb-2">Upload one or more vertical photos, videos, or GIFs. A random one shows each time you open the Hub.</p>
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

          <div className="flex items-center gap-4">
            <div className={"w-14 h-14 rounded-xl overflow-hidden border-2 border-border flex-shrink-0 " + (form.headshot_url ? "" : avatarBg(form.color))}>
              {form.headshot_url ? <img src={headshotSrc} alt="" className="w-full h-full object-cover" /> : <Bot className="w-6 h-6 text-white" />}
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3 py-2 bg-background border border-border rounded-lg text-sm cursor-pointer hover:bg-muted">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Upload card thumbnail
                <input type="file" accept="image/*" className="hidden" onChange={handleUploadHeadshot} />
              </label>
              {form.headshot_url && <button onClick={() => set("headshot_url", "")} className="ml-2 text-xs text-destructive hover:underline">Remove</button>}
              <p className="text-xs text-muted-foreground mt-1">Small icon shown on the AI's card (optional).</p>
            </div>
          </div>

          {/* Video Chat Media — looping scenes, keyword clips, transitions (admins only) */}
          {isAdmin && (
          <div className="flex items-center justify-between gap-3 p-3 border border-border rounded-lg bg-muted/30">
            <div className="min-w-0">
              <p className="text-sm font-medium flex items-center gap-1.5"><Video className="w-4 h-4 text-primary flex-shrink-0" /> Video Chat Media</p>
              <p className="text-xs text-muted-foreground mt-0.5">Looping idle videos, keyword-triggered clips ("read me chapter 3"), and seamless transition videos — dozens per AI, played in her own recorded voice with no credits.</p>
            </div>
            <button onClick={() => setStudioOpen(true)} disabled={!studioAgentId}
              title={studioAgentId ? "Open the Video Chat Media studio" : "Save the AI first, then add its video chat media"}
              className="flex-shrink-0 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40">
              Open Studio
            </button>
          </div>
          )}

          {/* Voice + color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">AI Voice (for voice chat)</label>
              <select value={form.voice} onChange={e => set("voice", e.target.value)} className={inputCls}>
                {VOICES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
              <select
                value={customVoiceMode ? "__custom__" : (form.custom_voice_id || "")}
                onChange={e => { const v = e.target.value; if (v === "__custom__") setCustomVoiceMode(true); else { setCustomVoiceMode(false); set("custom_voice_id", v); } }}
                className={inputCls + " mt-2"}>
                <option value="">Built-in platform voice (above)</option>
                {(savedVoices || []).map(v => <option key={v.id} value={v.voice_id}>{v.name} — saved voice</option>)}
                {MINIMAX_BUILTIN_VOICES.map(id => <option key={id} value={id}>{id} — Minimax built-in</option>)}
                <option value="__custom__">Custom voice ID…</option>
              </select>
              {customVoiceMode && (
                <input value={form.custom_voice_id} onChange={e => set("custom_voice_id", e.target.value)} placeholder="WaveSpeed voice ID (e.g. HostVoice0012)" className={inputCls + " mt-2"} />
              )}
              <select value={form.voice_clone_model} onChange={e => set("voice_clone_model", e.target.value)} className={inputCls + " mt-2"}>
                <option value="minimax/speech-2.6-turbo">Minimax Speech 2.6 Turbo — fastest (recommended)</option>
                <option value="minimax/speech-2.6-hd">Minimax Speech 2.6 HD — highest quality</option>
                <option value="minimax/speech-02-turbo">Minimax Speech 02 Turbo</option>
                <option value="minimax/speech-2.8-turbo">Minimax Speech 2.8 Turbo</option>
              </select>
              <p className="text-[10px] text-muted-foreground mt-1">Saved voices come from AI Tools → Voice Studio and never expire. Leave empty to use the built-in voice above.</p>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Card Color</label>
              <div className="flex items-center gap-2 flex-wrap h-[38px]">
                {COLORS.map(c => (
                  <button key={c} onClick={() => set("color", c)} className={"w-6 h-6 rounded-full bg-gradient-to-br " + c + (form.color === c ? " ring-2 ring-offset-2 ring-primary" : "")} />
                ))}
              </div>
            </div>
          </div>

          {/* Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Name *</label>
              <input value={form.name} onChange={e => set("name", e.target.value)} className={inputCls} placeholder="e.g. Copywriter" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Job Title</label>
              <input value={form.job_title} onChange={e => set("job_title", e.target.value)} className={inputCls} placeholder="e.g. Senior Copywriter" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Description</label>
            <input value={form.description} onChange={e => set("description", e.target.value)} className={inputCls} placeholder="Short description of this AI's role" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Mission</label>
              <textarea value={form.mission} onChange={e => set("mission", e.target.value)} rows={2} className={textareaCls} placeholder="One-sentence mission statement" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Responsibilities</label>
              <textarea value={form.responsibilities} onChange={e => set("responsibilities", e.target.value)} rows={2} className={textareaCls} placeholder="What this AI is responsible for" />
            </div>
          </div>

          {/* Organization */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Department</label>
              <select value={form.department} onChange={e => set("department", e.target.value)} className={inputCls}>
                {DEPT_KEYS.map(d => <option key={d} value={d}>{DEPARTMENTS[d].label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Org Level</label>
              <select value={form.org_level} onChange={e => set("org_level", e.target.value)} className={inputCls}>
                {Object.entries(ORG_LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Autonomy (1-5)</label>
              <select value={form.autonomy_level} onChange={e => set("autonomy_level", parseInt(e.target.value))} className={inputCls}>
                {Object.entries(AUTONOMY_LEVELS).map(([k, v]) => <option key={k} value={k}>Lvl {k} — {v.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Reports To</label>
              <select value={form.reporting_to || ""} onChange={e => set("reporting_to", e.target.value)} className={inputCls}>
                <option value="">— None / User —</option>
                {(existingAgents || []).filter(a => a.builtin_id && a.builtin_id !== agent?.builtin_id).map(a => (
                  <option key={a.builtin_id} value={a.builtin_id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Who Can Access This AI</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { v: "just_me", l: "Only Me (private)" },
                  ...(isAdmin ? [{ v: "specific_users", l: "Specific Users" }] : []),
                  { v: "all_members", l: "All Members" },
                  { v: "admins_only", l: "Admins Only" },
                ].map(o => (
                  <button key={o.v} type="button" onClick={() => set("access_level", o.v)}
                    className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.access_level === o.v ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                    {o.l}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {form.access_level === "just_me" ? "Just for you — completely private. Only you (and admins) can see or use this AI, its training files, videos, and photos."
                  : form.access_level === "specific_users" ? "Only you, the users you pick below, and admins can see or use this AI and everything uploaded to it."
                  : form.access_level === "admins_only" ? "Only admins can use this AI — its files and media too."
                  : "All team members can see and chat with this AI (unless locked to plans/teams below)."}
              </p>
            </div>
          </div>

          {/* Permissions */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Permissions — what this AI is allowed to do</label>
            <p className="text-[10px] text-muted-foreground mb-2">These are enforced — anything toggled off is something this AI will ask you to enable instead of doing itself.</p>
            <div className="flex flex-wrap gap-2">
              {ALL_PERMISSIONS.map(p => (
                <button key={p.value} type="button" onClick={() => togglePerm(p.value)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.permissions.includes(p.value) ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Connected tools */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Connected Tools (connected accounts)</label>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_TOOLS.map(t => (
                <button key={t} type="button" onClick={() => toggleTool(t)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.connected_tools.includes(t) ? "bg-blue-600 text-white border-blue-600" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Connected APIs — site abilities this AI can call */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Connected APIs (site abilities)</label>
            <div className="flex flex-wrap gap-2">
              {CONNECTED_APIS.map(a => (
                <button key={a.key} type="button" onClick={() => toggleApi(a.key)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.connected_apis.includes(a.key) ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {/* Personality */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Personality</label>
            <textarea value={form.personality} onChange={e => set("personality", e.target.value)} rows={2} className={textareaCls} placeholder="e.g. Confident, witty, friendly and efficient." />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PERSONALITY_PRESETS.map(p => (
                <button key={p} type="button" onClick={() => addPersonalityPreset(p)} className="px-2 py-0.5 text-xs rounded-full border border-border text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/30">{p}</button>
              ))}
            </div>
          </div>

          {/* System instructions */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">System Instructions *</label>
            <textarea value={form.instructions} onChange={e => set("instructions", e.target.value)} rows={6} className={textareaCls} placeholder="You are [name], a [role] for Commune.town. Your job is to..." />
          </div>

          {/* Training knowledge */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Training Data (Text)</label>
            <textarea value={form.training_text} onChange={e => set("training_text", e.target.value)} rows={3} className={textareaCls} placeholder="Paste any text, FAQs, or knowledge your AI should know..." />
          </div>

          {/* Training files */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Training Files</label>
            <div className="space-y-1.5">
              {form.training_file_urls.map((url, i) => (
                <FileRow key={i} url={url} onRemove={() => set("training_file_urls", form.training_file_urls.filter((_, j) => j !== i))} />
              ))}
              {form.training_file_urls.length === 0 && <p className="text-xs text-muted-foreground italic">No training files</p>}
            </div>
            <label className="mt-2 flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted w-fit">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Upload Training File
              <input type="file" multiple className="hidden" onChange={(e) => uploadFileList(e, "training_file_urls")} />
            </label>
          </div>

          {/* Shared files */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Shared Files (available to all AIs)</label>
            <div className="space-y-1.5">
              {form.shared_file_urls.map((url, i) => (
                <FileRow key={i} url={url} onRemove={() => set("shared_file_urls", form.shared_file_urls.filter((_, j) => j !== i))} />
              ))}
              {form.shared_file_urls.length === 0 && <p className="text-xs text-muted-foreground italic">No shared files assigned yet.</p>}
            </div>
            <label className="mt-2 flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted w-fit">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Upload Shared File
              <input type="file" multiple className="hidden" onChange={(e) => uploadFileList(e, "shared_file_urls")} />
            </label>
          </div>

          {/* Toggles */}
          <div className="space-y-3">
            <div className="flex items-center gap-6">
              {isNaomi ? (
                <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <span className="w-2 h-2 rounded-full bg-green-500" /> Naomi is always on — she can be muted, never turned off
                </span>
              ) : (
                <label className="flex items-center gap-2 cursor-pointer">
                  <button onClick={() => set("active", !form.active)} className={"relative w-10 h-5 rounded-full transition-colors " + (form.active ? "bg-primary" : "bg-muted")}>
                    <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.active ? "translate-x-5" : "")} />
                  </button>
                  <span className="text-sm font-medium">Active</span>
                </label>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <button onClick={() => set("in_hub", !form.in_hub)} className={"relative w-10 h-5 rounded-full transition-colors " + (form.in_hub ? "bg-primary" : "bg-muted")}>
                  <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.in_hub ? "translate-x-5" : "")} />
                </button>
                <span className="text-sm font-medium">In Communication Hub</span>
              </label>
            </div>
            {isAdmin && !isNaomi && !isBuiltin && (
              <p className="text-[10px] text-muted-foreground">Inactive AIs are invisible to everyone except admins — build and test privately, then flip Active (and "Standard for all users" below) to go live for the whole site.</p>
            )}
            {/* Away (out of office) — what people see when they try to reach this AI */}
            <div className="p-3 rounded-xl bg-muted/40 border border-border space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <button onClick={() => set("away", !form.away)} className={"relative w-10 h-5 rounded-full transition-colors flex-shrink-0 " + (form.away ? "bg-amber-500" : "bg-muted")}>
                  <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.away ? "translate-x-5" : "")} />
                </button>
                <span className="text-sm font-medium">Away (out of office)</span>
              </label>
              <p className="text-[10px] text-muted-foreground">While away, the AI stays listed but anyone who tries to chat or call gets its away message below — and can leave a message for when it's back. No AI credits are used.</p>
              {form.away && (
                <>
                  <textarea value={form.away_message} onChange={e => set("away_message", e.target.value)} rows={2} className={textareaCls} placeholder="e.g. I'm with a client right now — leave a message and I'll get back to you as soon as I can." />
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
            {isAdmin && (
              <div className="p-3 rounded-xl bg-muted/40 border border-border space-y-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Share with specific users, plans, or teams</p>
                {appUsers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {appUsers.filter(u => u.id !== user?.id).map(u => {
                      const sel = form.allowed_user_ids.includes(u.id);
                      return (
                        <button key={u.id} type="button"
                          onClick={() => {
                            const next = sel ? form.allowed_user_ids.filter(x => x !== u.id) : [...form.allowed_user_ids, u.id];
                            set("allowed_user_ids", next);
                            if (next.length && form.access_level === "all_members") set("access_level", "specific_users");
                          }}
                          className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${sel ? "bg-emerald-600 text-white border-emerald-600" : "border-border text-muted-foreground hover:bg-muted"}`}>
                          {sel ? "✓ " : ""}{u.full_name || u.email}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">Tap users to grant access (sets Who Can Access to "Specific Users"). Or check the plans / teams that can access it:</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {PLANS.map(p => (
                    <label key={p.key} className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-border cursor-pointer hover:bg-muted">
                      <input type="checkbox" checked={form.allowed_plans.includes(p.key)}
                        onChange={() => set("allowed_plans", form.allowed_plans.includes(p.key) ? form.allowed_plans.filter(x => x !== p.key) : [...form.allowed_plans, p.key])}
                        className="w-3.5 h-3.5" />
                      <span className="text-xs font-medium">{p.name}</span>
                    </label>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground">Check every plan that can access this AI — leave them all unchecked for every plan. Admins always have access either way.</p>
                {teams.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {teams.map(t => (
                      <button key={t.id} type="button"
                        onClick={() => set("allowed_team_ids", form.allowed_team_ids.includes(t.id) ? form.allowed_team_ids.filter(x => x !== t.id) : [...form.allowed_team_ids, t.id])}
                        className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.allowed_team_ids.includes(t.id) ? "bg-blue-600 text-white border-blue-600" : "border-border text-muted-foreground hover:bg-muted"}`}>
                        {t.name}
                      </button>
                    ))}
                  </div>
                )}
                {form.allowed_team_ids.length > 0 && <p className="text-[10px] text-muted-foreground">Team locks: only members of the selected teams see this AI.</p>}
              </div>
            )}
            {isAdmin && !isBuiltin && (
              <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-primary/5 border border-primary/20">
                <button onClick={() => set("is_master", !form.is_master)} className={"relative w-10 h-5 rounded-full transition-colors flex-shrink-0 " + (form.is_master ? "bg-primary" : "bg-muted")}>
                  <span className={"absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform " + (form.is_master ? "translate-x-5" : "")} />
                </button>
                <span className="text-sm font-medium flex-1">Standard for all users</span>
                <span className="text-[10px] text-muted-foreground text-right max-w-[180px]">ON: every user gets this AI (they can personalize their own copy). OFF: private to you — flip this on when it's ready for the whole site to see and add.</span>
              </label>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-border bg-muted/30">
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">Cancel</button>
            {isMyOverride && (
              <button
                onClick={async () => {
                  if (!confirm(`Reset ${agent.name} to the platform default? Your personal changes to this AI will be removed.`)) return;
                  setResetting(true);
                  try {
                    await base44.entities.CustomAgent.delete(agent.id);
                    onSaved();
                  } catch (err) {
                    setError(err?.message || "Reset failed");
                    setResetting(false);
                  }
                }}
                disabled={resetting}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg disabled:opacity-50"
                title="Remove your personal changes and go back to the standard default AI">
                {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />} Reset to default
              </button>
            )}
          </div>
          <button onClick={handleSave} disabled={saving || !form.name.trim() || !form.instructions.trim()} className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {agent ? (masterNotMine ? "Save as my version" : "Save AI") : "Create AI"}
          </button>
        </div>
      </div>
      {studioOpen && studioAgentId && (
        <VideoChatStudio agent={{ id: studioAgentId, name: form.name || agent?.name }} onClose={() => setStudioOpen(false)} />
      )}
    </div>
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