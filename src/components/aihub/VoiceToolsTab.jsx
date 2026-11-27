import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isUserAdmin } from "@/lib/accessControl";
import { MicVocal, Plus, Play, Trash2, Loader2, Upload, ShieldCheck, Volume2, AlertCircle, Download } from "lucide-react";

export const MINIMAX_BUILTIN_VOICES = [
  "Wise_Woman", "Friendly_Person", "Inspirational_girl", "Deep_Voice_Man", "Calm_Woman",
  "Casual_Guy", "Lively_Girl", "Patient_Man", "Young_Knight", "Determined_Man",
  "Lovely_Girl", "Decent_Boy", "Imposing_Manner", "Elegant_Man", "Abbess",
  "Sweet_Girl_2", "Exuberant_Girl",
];

const CLONE_MODELS = [
  { value: "speech-2.6-turbo", label: "Speech 2.6 Turbo — fastest (recommended)" },
  { value: "speech-2.6-hd", label: "Speech 2.6 HD — highest quality" },
  { value: "speech-02-turbo", label: "Speech 02 Turbo" },
  { value: "speech-2.8-turbo", label: "Speech 2.8 Turbo" },
];

const LANGUAGES = ["English", "Spanish", "French", "German", "Portuguese", "Italian", "Japanese", "Korean", "Chinese"];

// WaveSpeed rule: voice ID must be 8+ chars, start with a letter, and contain
// letters and numbers — suggest a valid one from the friendly name.
function suggestVoiceId(name) {
  const base = ((name || "").replace(/[^a-zA-Z]/g, "") || "Voice");
  return base.charAt(0).toUpperCase() + base.slice(1) + "001" + Math.floor(Math.random() * 10);
}

export default function VoiceToolsTab() {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user);
  const [voices, setVoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", voice_id: "", model: "speech-2.6-turbo", accuracy: 0.7, noise: false, volume: false, language: "English", audioUrl: "", is_master: false });
  const [uploading, setUploading] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [testing, setTesting] = useState("");
  const [testText, setTestText] = useState("Hey, this is your new AI voice. How do I sound?");
  const audioRef = useRef(null);

  const load = async () => {
    try { setVoices((await base44.entities.VoiceClone.list("-created_date", 100)) || []); }
    catch {} finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const uploadAudio = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      set("audioUrl", file_url);
    } catch { setError("Upload failed — try again."); }
    finally { setUploading(false); if (e.target) e.target.value = ""; }
  };

  const playUrl = (url) => { if (audioRef.current && url) { audioRef.current.src = url; audioRef.current.play().catch(() => {}); } };

  const createClone = async () => {
    setError(""); setSuccess("");
    if (!form.name.trim()) return setError("Give this voice a name.");
    if (!form.audioUrl) return setError("Upload a 5–20 second audio clip of the voice to clone.");
    if (!form.voice_id.trim()) return setError("Choose a voice ID (the suggestion works).");
    setCloning(true);
    try {
      const res = await base44.functions.invoke("waveSpeedVoiceClone", {
        audio: form.audioUrl,
        custom_voice_id: form.voice_id.trim(),
        model: form.model,
        need_noise_reduction: form.noise,
        need_volume_normalization: form.volume,
        accuracy: form.accuracy,
        language_boost: form.language,
      });
      const previewUrl = res?.data?.preview_url || null;
      await base44.entities.VoiceClone.create({
        name: form.name.trim(),
        voice_id: form.voice_id.trim(),
        source: "minimax_clone",
        model: "minimax/" + form.model,
        preview_url: previewUrl || "",
        sample_audio_url: form.audioUrl,
        notes: "Created in Voice Studio",
        active: true,
        is_master: isAdmin ? !!form.is_master : false,
      });
      setSuccess(`"${form.name.trim()}" is saved and will never expire — we refresh it automatically every week.`);
      if (previewUrl) playUrl(previewUrl);
      setForm(f => ({ ...f, name: "", voice_id: "", audioUrl: "" }));
      load();
    } catch (err) {
      setError(err?.response?.data?.error || err?.data?.error || err?.message || "Voice clone failed.");
    } finally { setCloning(false); }
  };

  const testVoice = async (voiceId) => {
    setError(""); setSuccess("");
    setTesting(voiceId);
    try {
      const res = await base44.functions.invoke("waveSpeedTTS", { text: testText, voice_id: voiceId, model: "minimax/speech-2.6-turbo" });
      const url = res?.data?.url || res?.url;
      if (!url) throw new Error("No audio came back.");
      playUrl(url);
    } catch (err) {
      setError(err?.response?.data?.error || err?.data?.error || err?.message || "Couldn't generate a sample with that voice.");
    } finally { setTesting(""); }
  };

  const removeVoice = async (id) => {
    if (!confirm("Remove this saved voice? AIs using it will fall back to their built-in voice.")) return;
    try { await base44.entities.VoiceClone.delete(id); load(); } catch {}
  };

  return (
    <div className="space-y-5">
      <audio ref={audioRef} className="hidden" />

      {/* Intro */}
      <div className="bg-gradient-to-r from-primary/5 to-purple-500/5 rounded-2xl p-5 border border-primary/20 space-y-2">
        <div className="flex items-center gap-2">
          <MicVocal className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Voice Studio</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Clone any voice from a short audio clip, or pick one of the 17 built-in Minimax voices — then attach it to any AI in the workforce editor. Saved clones live here on the site and <strong className="text-foreground">never expire</strong>: a weekly keep-alive automatically marks each one as used so WaveSpeed never deletes it.
        </p>
        <p className="text-xs text-primary flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> {voices.length} saved voice{voices.length === 1 ? "" : "s"} · auto-refreshed every Sunday at 3 AM</p>
      </div>

      {(error || success) && (
        <div className={`flex items-start gap-2 px-3 py-2 rounded-lg text-sm ${error ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
          {error ? <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <Volume2 className="w-4 h-4 flex-shrink-0 mt-0.5" />}
          {error || success}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {/* Create a voice clone */}
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
          <div>
            <h3 className="font-syne font-bold">Create a Voice Clone</h3>
            <p className="text-xs text-muted-foreground mt-0.5">A clean 5–20 second clip of the voice works best. Cloning costs $1.60 per voice on your WaveSpeed account.</p>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Reference audio</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border-2 border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted w-fit">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {form.audioUrl ? "Audio uploaded ✓ — click to replace" : "Upload audio (mp3 / m4a / wav)"}
              <input type="file" accept="audio/*" className="hidden" onChange={uploadAudio} />
            </label>
            {form.audioUrl && (
              <button onClick={() => playUrl(form.audioUrl)} className="ml-2 text-xs text-primary hover:underline inline-flex items-center gap-1"><Play className="w-3 h-3" /> Listen</button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Voice name</label>
              <input value={form.name} onChange={e => { set("name", e.target.value); if (!form.voice_id) set("voice_id", suggestVoiceId(e.target.value)); }} placeholder="e.g. Host Voice" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Voice ID</label>
              <div className="flex gap-1.5">
                <input value={form.voice_id} onChange={e => set("voice_id", e.target.value)} placeholder="e.g. HostVoice0012" className="flex-1 min-w-0 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                <button onClick={() => set("voice_id", suggestVoiceId(form.name))} title="Suggest an ID" className="px-2 bg-muted border border-border rounded-lg text-xs hover:bg-muted/70">↻</button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Clone quality model</label>
              <select value={form.model} onChange={e => set("model", e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                {CLONE_MODELS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Reference language</label>
              <select value={form.language} onChange={e => set("language", e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Cloning accuracy</label>
            <div className="flex items-center gap-3">
              <input type="range" min="0.3" max="0.9" step="0.05" value={form.accuracy} onChange={e => set("accuracy", Number(e.target.value))} className="flex-1 accent-primary" />
              <span className="text-xs text-muted-foreground w-10 text-right">{Math.round(form.accuracy * 100)}%</span>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Higher = closer to the reference voice; lower = more forgiving of noisy audio.</p>
          </div>

          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input type="checkbox" checked={form.noise} onChange={() => set("noise", !form.noise)} className="w-3.5 h-3.5" /> Noise reduction
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input type="checkbox" checked={form.volume} onChange={() => set("volume", !form.volume)} className="w-3.5 h-3.5" /> Volume normalization
            </label>
            {isAdmin && (
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input type="checkbox" checked={!!form.is_master} onChange={() => set("is_master", !form.is_master)} className="w-3.5 h-3.5" /> Standard voice for all users
              </label>
            )}
          </div>

          <button onClick={createClone} disabled={cloning || uploading || !form.name.trim() || !form.audioUrl || !form.voice_id.trim()} className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {cloning ? <><Loader2 className="w-4 h-4 animate-spin" /> Cloning…</> : <><Plus className="w-4 h-4" /> Clone voice & save to library</>}
          </button>
        </div>

        {/* Voice library */}
        <div className="space-y-5">
          <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-3">
            <div>
              <h3 className="font-syne font-bold">Saved Voices</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Attach these to any AI in the workforce editor's voice picker.</p>
            </div>
            <div className="flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <input value={testText} onChange={e => setTestText(e.target.value)} className="flex-1 px-3 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder="Text the test clip will say" />
            </div>
            {loading ? <p className="text-xs text-muted-foreground">Loading…</p> : voices.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">No saved voices yet — clone one on the left.</p>
            ) : (
              <div className="space-y-2">
                {voices.map(v => (
                  <div key={v.id} className="p-2.5 border border-border rounded-lg space-y-1.5">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{v.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{v.voice_id} · {v.model}</p>
                      </div>
                      <button onClick={() => testVoice(v.voice_id)} disabled={testing === v.voice_id} className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20 disabled:opacity-50">
                        {testing === v.voice_id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Test
                      </button>
                      {isAdmin ? (
                        <button onClick={async () => { try { await base44.entities.VoiceClone.update(v.id, { is_master: !v.is_master }); load(); } catch {} }}
                          title={v.is_master ? "Standard voice — shared with every user. Click to make it private." : "Private to you. Click to share it as a standard voice with every user."}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex-shrink-0 ${v.is_master ? "bg-primary text-white" : "border border-border text-muted-foreground hover:text-primary"}`}>
                          {v.is_master ? "Standard" : "Private"}
                        </button>
                      ) : v.is_master && (
                        <span className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-primary/10 text-primary flex-shrink-0">Standard</span>
                      )}
                      <button onClick={() => removeVoice(v.id)} className="p-1.5 text-muted-foreground hover:text-destructive" title="Remove voice"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                    {/* Keep-safe row — play or download the original training
                        audio and the clone preview so a copy always lives on
                        your own devices even if the provider ever expires. */}
                    <div className="flex items-center gap-1 flex-wrap border-t border-border pt-1.5">
                      <span className="text-[9px] font-semibold uppercase text-muted-foreground mr-0.5">Keep safe</span>
                      {v.sample_audio_url && (
                        <>
                          <button onClick={() => playUrl(v.sample_audio_url)} title="Play the training audio this voice was cloned from" className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium border border-border text-muted-foreground hover:text-foreground hover:bg-muted">
                            <Play className="w-2.5 h-2.5" /> Training audio
                          </button>
                          <a href={v.sample_audio_url} download target="_blank" rel="noreferrer" title="Download the training audio" className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium border border-border text-muted-foreground hover:text-foreground hover:bg-muted">
                            <Download className="w-2.5 h-2.5" /> Download
                          </a>
                        </>
                      )}
                      {v.preview_url && (
                        <>
                          <button onClick={() => playUrl(v.preview_url)} title="Play the clone preview" className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium border border-border text-muted-foreground hover:text-foreground hover:bg-muted">
                            <Play className="w-2.5 h-2.5" /> Preview
                          </button>
                          <a href={v.preview_url} download target="_blank" rel="noreferrer" title="Download the clone preview" className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium border border-border text-muted-foreground hover:text-foreground hover:bg-muted">
                            <Download className="w-2.5 h-2.5" /> Download
                          </a>
                        </>
                      )}
                      {!v.sample_audio_url && !v.preview_url && <span className="text-[10px] italic text-muted-foreground">No saved audio for this voice.</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-3">
            <div>
              <h3 className="font-syne font-bold">Minimax Built-in Voices</h3>
              <p className="text-xs text-muted-foreground mt-0.5">17 ready-made voices — always available, no cloning needed.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MINIMAX_BUILTIN_VOICES.map(id => (
                <button key={id} onClick={() => testVoice(id)} disabled={testing === id}
                  className={`flex items-center gap-1 px-2 py-1 border rounded-full text-xs transition-colors ${testing === id ? "border-primary text-primary bg-primary/10" : "border-border text-muted-foreground hover:text-foreground hover:border-primary/40"}`}>
                  {testing === id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-2.5 h-2.5" />} {id.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}