import { useState } from "react";
import { Loader2, Upload, X, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// An AI's pre-recorded MEDIA LIBRARY — books, podcasts, vlogs recorded with
// the AI's own voice (or anyone's). Each entry carries a name, description,
// and spoken keywords/tags, so "read me that book" or "play that podcast
// about nature and the human mind" finds and plays the right file during a
// voice call. This is SEPARATE from the training library.

export default function AgentMediaLibrary({ media = [], onChange }) {
  const [uploading, setUploading] = useState(false);

  const upload = async (e) => {
    const files = [...(e.target.files || [])];
    if (e.target) e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    const next = [...media];
    for (const f of files) {
      try {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: f });
        next.push({
          url: file_uri,
          name: f.name.replace(/\.[^.]+$/, ""),
          type: f.type?.startsWith("video") ? "video" : "audio",
          tags: [],
          description: "",
        });
      } catch { /* skip failed upload */ }
    }
    setUploading(false);
    onChange(next);
  };

  const update = (i, patch) => onChange(media.map((m, j) => j === i ? { ...m, ...patch } : m));
  const remove = (i) => onChange(media.filter((_, j) => j !== i));

  return (
    <div>
      <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Media Library (books, podcasts, vlogs the AI can play by voice)</label>
      <p className="text-[10px] text-muted-foreground mb-2">Separate from training files. Give each recording a name, a short description, and spoken keywords — then say “read me that book” or “play that podcast about nature” during a voice call and the AI plays it like it's really them talking.</p>
      <div className="space-y-2">
        {media.map((m, i) => (
          <div key={i} className="border border-border rounded-lg p-2 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-primary/10 text-primary flex-shrink-0">{m.type}</span>
              <input value={m.name} onChange={(e) => update(i, { name: e.target.value })} placeholder="Title, e.g. 'Chapter 1 — Think and Grow Rich'"
                className="flex-1 min-w-0 px-2 py-1 bg-background border border-border rounded text-xs focus:outline-none" />
              <button onClick={() => remove(i)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
            <input value={m.description} onChange={(e) => update(i, { description: e.target.value })} placeholder="What it's about, e.g. 'podcast about nature and the human mind'"
              className="w-full px-2 py-1 bg-background border border-border rounded text-xs focus:outline-none" />
            <input value={(m.tags || []).join(", ")} onChange={(e) => update(i, { tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) })}
              placeholder="Spoken keywords, comma-separated — e.g. read me that book, nature, human mind"
              className="w-full px-2 py-1 bg-background border border-border rounded text-xs focus:outline-none" />
          </div>
        ))}
        {media.length === 0 && <p className="text-xs text-muted-foreground italic">No media yet — upload recordings this AI can play.</p>}
      </div>
      <label className="mt-2 flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg text-sm cursor-pointer hover:bg-muted">
        {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        Upload audio / video recording
        <input type="file" accept="audio/*,video/*" multiple className="hidden" onChange={upload} />
      </label>
    </div>
  );
}