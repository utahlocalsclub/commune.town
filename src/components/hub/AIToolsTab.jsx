import { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi, invokeAiExtract, invokeAiImage, invokeAiSpeak, invokeAiVideo } from "@/lib/aiBackend";
import {
  Image as ImageIcon, Video, Volume2, FileSpreadsheet, Loader2, Download, Play, Upload, AlertCircle, Sparkles,
} from "lucide-react";

const TOOLS = [
  { id: "image", label: "Image Generator", icon: ImageIcon, color: "from-pink-500 to-rose-500", desc: "Generate an image from a text prompt" },
  { id: "video", label: "Video Generator", icon: Video, color: "from-violet-500 to-purple-500", desc: "Generate a short video from a text prompt" },
  { id: "speech", label: "Text → Speech", icon: Volume2, color: "from-amber-500 to-orange-500", desc: "Convert text into shareable audio" },
  { id: "extract", label: "Data Extractor", icon: FileSpreadsheet, color: "from-emerald-500 to-teal-500", desc: "Pull structured data from an uploaded file" },
];

const PLACEHOLDERS = {
  image: "Describe the image to generate...",
  video: "Describe the video to generate...",
  speech: "Type text to convert to speech audio...",
  extract: "Describe what to extract (e.g. 'names, emails, and companies')...",
};

export default function AIToolsTab() {
  const [active, setActive] = useState("image");
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file: f });
      setFileUrl(file_url);
    } catch { setFileUrl(null); }
  };

  const run = async () => {
    const text = prompt.trim();
    if (!text) return;
    if (active === "extract" && !fileUrl) { setError("Attach a file first for extraction."); return; }
    setLoading(true); setError(""); setResult(null);
    try {
      if (active === "image") {
        const res = await invokeAiImage({ prompt: text });
        setResult({ type: "image", url: res.url, prompt: text });
      } else if (active === "video") {
        const res = await invokeAiVideo({ prompt: text });
        setResult({ type: "video", url: res.url, prompt: text });
      } else if (active === "speech") {
        const res = await invokeAiSpeak({ text });
        setResult({ type: "audio", url: res.url, text });
      } else if (active === "extract") {
        const schemaRes = await invokeAi({
          prompt: `Create a JSON Schema object for extracting structured data from an uploaded file. The user wants: "${text}". Return only { "schema": <a JSON Schema with type:"object" and a "properties" map of fields to capture> }.`,
          response_json_schema: { type: "object", properties: { schema: { type: "object", additionalProperties: true } } },
        });
        const schema = schemaRes?.schema || { type: "object", properties: { rows: { type: "array", items: { type: "object", additionalProperties: true } } } };
        const res = await invokeAiExtract({ file_url: fileUrl, json_schema: schema });
        setResult({ type: "extract", data: res.output, schema });
      }
      setPrompt("");
    } catch (e) {
      setError(e?.message || "Generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const activeTool = TOOLS.find(t => t.id === active);

  return (
    <div className="h-full flex flex-col md:flex-row min-h-0">
      {/* Tool picker */}
      <div className="md:w-52 flex-shrink-0 border-b md:border-b-0 md:border-r border-border overflow-x-auto md:overflow-y-auto p-2 flex md:flex-col gap-1.5 bg-muted/30">
        {TOOLS.map(t => {
          const Icon = t.icon;
          const isActive = active === t.id;
          return (
            <button
              key={t.id}
              onClick={() => { setActive(t.id); setResult(null); setError(""); }}
              className={`flex items-center gap-2 p-2 rounded-lg text-left flex-shrink-0 md:w-full transition-colors ${isActive ? "bg-card border border-primary/30 shadow-sm" : "hover:bg-muted border border-transparent"}`}
            >
              <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${t.color} flex items-center justify-center flex-shrink-0`}>
                <Icon className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0 hidden md:block">
                <p className="text-xs font-semibold truncate">{t.label}</p>
                <p className="text-[10px] text-muted-foreground truncate">{t.desc}</p>
              </div>
              <span className="text-xs font-medium md:hidden">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active tool panel */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <div className="flex items-center gap-2 px-4 py-2 border-b border-border flex-shrink-0">
          <activeTool.icon className="w-4 h-4 text-primary" />
          <p className="text-sm font-semibold">{activeTool.label}</p>
          <p className="text-xs text-muted-foreground hidden sm:inline">— {activeTool.desc}</p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="flex items-start gap-2 p-2.5 bg-destructive/10 text-destructive rounded-lg text-xs">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}
            </div>
          )}

          {/* Prompt input */}
          <div className="space-y-2">
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } }}
              placeholder={PLACEHOLDERS[active]}
              rows={active === "speech" ? 4 : 3}
              className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
            />
            {active === "extract" && (
              <div>
                <input ref={fileInputRef} type="file" onChange={handleFile} className="hidden" accept=".csv,.xlsx,.json,.pdf,.png,.jpg,.jpeg" />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-3 py-2 border border-dashed border-border rounded-lg text-xs text-muted-foreground hover:bg-muted hover:text-foreground w-full justify-center"
                >
                  <Upload className="w-3.5 h-3.5" /> {file ? file.name : "Attach a file (CSV, Excel, PDF, image)"}
                </button>
              </div>
            )}
            <button
              onClick={run}
              disabled={loading || !prompt.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? "Generating..." : `Generate ${activeTool.label.split(" ")[0]}`}
            </button>
          </div>

          {/* Result */}
          {result && (
            <div className="border border-border rounded-lg p-3 bg-card space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Result</p>
              {result.type === "image" && (
                <img src={result.url} alt={result.prompt} className="w-full rounded-lg" />
              )}
              {result.type === "video" && (
                <video src={result.url} controls className="w-full rounded-lg" />
              )}
              {result.type === "audio" && (
                <div className="space-y-2">
                  <audio src={result.url} controls className="w-full" />
                </div>
              )}
              {result.type === "extract" && (
                <pre className="text-xs bg-muted p-3 rounded-lg overflow-x-auto max-h-64 whitespace-pre-wrap">{JSON.stringify(result.data, null, 2)}</pre>
              )}
              {(result.type === "image" || result.type === "video" || result.type === "audio") && (
                <a href={result.url} download target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted">
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
              )}
            </div>
          )}

          {!result && !loading && !error && (
            <div className="text-center py-8 text-muted-foreground">
              <activeTool.icon className="w-10 h-10 mx-auto opacity-20 mb-2" />
              <p className="text-xs">Enter a prompt above and generate {activeTool.label.toLowerCase()}.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}