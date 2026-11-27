import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { Sparkles, Loader2, X, Upload, FileText, Trash2 } from "lucide-react";

// AI Builder — paste marketing text, upload documents/photos, and the AI
// writes the whole landing page as sections. Returns the generated content
// to the editor via onGenerated().
export default function AIBuilderModal({ onClose, onGenerated }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const pickFiles = async (e) => {
    const list = [...e.target.files];
    if (!list.length) return;
    setUploading(true);
    setError("");
    try {
      const uploaded = [];
      for (const f of list) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file: f });
        uploaded.push({ name: f.name, url: file_url });
      }
      setFiles(prev => [...prev, ...uploaded]);
    } catch (err) {
      setError("Upload failed: " + (err?.response?.data?.error || err.message));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const generate = async () => {
    if (!text.trim() && !files.length) {
      setError("Paste some info about your business or upload files first.");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const res = await invokeAi({
        prompt: `You are a world-class direct-response copywriter building a high-converting, SEO-friendly landing page. The audience: marketers, advertisers, network marketers, salespeople, and small businesses. Build the page ONLY from the material provided — never invent facts, testimonials, or numbers that aren't in the material.

Return JSON with: business_name, tagline, title (SEO page title under 60 chars), meta_description (under 160 chars), keywords (5-10 SEO keyword strings), and sections — an ordered array building the page top to bottom for maximum lead conversion. ALWAYS start with exactly one "hero" section, include at least one "deck" section, and include exactly one "lead_form" section near the end. Add other section types only as the material supports them (order for conversion: hero → text/features → gallery/testimonials → deck → lead_form → cta). Only use a "testimonials" section if real quotes exist in the material.

Allowed section types and their data fields:
- hero: { heading (bold benefit promise), subheading, cta_text (e.g. "Get the details") }
- text: { heading, body (2-4 short paragraphs separated by \\n) }
- features: { heading, items: up to 6 of { emoji (one emoji), title, text } }
- gallery: { heading } (images are added by the user later)
- deck: { heading, subheading (what the presentation shows), link_text (button label) }
- testimonials: { heading, items: [{ name, text }] }
- lead_form: { heading, subheading, button_text }
- cta: { heading, subheading, button_text }

MATERIAL ABOUT THE BUSINESS:
${text.trim() || "(the business info is in the attached files — read them)"}`,
        file_urls: files.length ? files.map(f => f.url) : undefined,
        response_json_schema: {
          type: "object",
          properties: {
            business_name: { type: "string" },
            tagline: { type: "string" },
            title: { type: "string" },
            meta_description: { type: "string" },
            keywords: { type: "array", items: { type: "string" } },
            sections: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  type: { type: "string", enum: ["hero", "text", "features", "gallery", "deck", "testimonials", "lead_form", "cta"] },
                  data: { type: "object" }
                },
                required: ["type", "data"]
              }
            }
          },
          required: ["sections"]
        }
      });
      const out = typeof res === "string" ? JSON.parse(res) : res;
      const sections = (out.sections || []).map((s, i) => ({ ...s, id: `ai${Date.now()}_${i}`, data: s.data || {} }));
      if (!sections.length) throw new Error("The AI returned no sections — try adding more detail about the business.");
      onGenerated({
        sections,
        business_name: out.business_name || "",
        tagline: out.tagline || "",
        title: out.title || "",
        meta_description: out.meta_description || "",
        keywords: out.keywords || [],
      });
    } catch (err) {
      setError(err?.response?.data?.error || err.message || "Generation failed — please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const input = "mt-1 w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4" onClick={generating ? undefined : onClose}>
      <div className="bg-card rounded-2xl border border-border shadow-xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-syne font-bold text-lg flex items-center gap-2"><Sparkles className="w-5 h-5 text-primary" /> AI Page Builder</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          Paste anything about the business — what you do, who it's for, prices, results, your story — or upload documents and photos. The AI writes the entire page from it.
        </p>

        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">Paste your info (as much as you want)</span>
          <textarea value={text} onChange={e => setText(e.target.value)} rows={7} className={input}
            placeholder={"e.g. I help small businesses rank on Google. 10 years experience, based in Springfield. I offer free audits..."} />
        </label>

        <div className="mt-3">
          <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted cursor-pointer w-fit">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Upload documents &amp; photos
            <input type="file" multiple accept="image/*,.pdf,.doc,.docx,.txt,.md,.csv" className="hidden" onChange={pickFiles} disabled={uploading} />
          </label>
          {files.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {files.map((f, i) => (
                <span key={i} className="flex items-center gap-1.5 text-xs bg-muted border border-border rounded-full pl-2 pr-1 py-1">
                  <FileText className="w-3 h-3 text-muted-foreground" /> <span className="max-w-[160px] truncate">{f.name}</span>
                  <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="p-0.5 rounded-full hover:bg-destructive/10 text-destructive"><Trash2 className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && <p className="text-xs text-destructive mt-3">{error}</p>}

        <button onClick={generate} disabled={generating || uploading}
          className="w-full mt-4 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 disabled:opacity-50">
          {generating ? <><Loader2 className="w-4 h-4 animate-spin" /> Writing your page…</> : <><Sparkles className="w-4 h-4" /> Build my page</>}
        </button>
        <p className="text-[11px] text-muted-foreground mt-2 text-center">This replaces the page's current sections — your edits after this are kept.</p>
      </div>
    </div>
  );
}