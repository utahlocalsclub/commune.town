import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Upload, Trash2, Plus } from "lucide-react";

// Inline edit form for one section's data fields.
export default function SectionFields({ section, onChange, decks = [] }) {
  const [urlDraft, setUrlDraft] = useState("");
  const d = section.data || {};

  const input = "mt-1 w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";
  const field = (label, key, placeholder = "") => (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <input value={d[key] || ""} placeholder={placeholder} onChange={e => onChange({ [key]: e.target.value })} className={input} />
    </label>
  );
  const area = (label, key, rows = 3) => (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <textarea value={d[key] || ""} rows={rows} onChange={e => onChange({ [key]: e.target.value })} className={input} />
    </label>
  );

  switch (section.type) {
    case "hero":
      return <div className="space-y-3">{field("Headline", "heading")}{area("Subheading", "subheading", 2)}{field("Button text", "cta_text")}{field("Background image URL (optional)", "background_url")}</div>;

    case "text":
      return <div className="space-y-3">{field("Heading", "heading")}{area("Body", "body", 6)}</div>;

    case "features":
      return (
        <div className="space-y-3">
          {field("Heading", "heading")}
          {(d.items || []).map((it, ix) => (
            <div key={ix} className="flex gap-2">
              <input value={it.emoji || ""} title="Emoji"
                onChange={e => onChange({ items: d.items.map((x, j) => j === ix ? { ...x, emoji: e.target.value } : x) })}
                className="w-12 px-2 py-2 bg-background border border-border rounded-lg text-sm text-center" />
              <input value={it.title || ""} placeholder="Title"
                onChange={e => onChange({ items: d.items.map((x, j) => j === ix ? { ...x, title: e.target.value } : x) })}
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm" />
              <input value={it.text || ""} placeholder="Short description"
                onChange={e => onChange({ items: d.items.map((x, j) => j === ix ? { ...x, text: e.target.value } : x) })}
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm" />
              <button onClick={() => onChange({ items: d.items.filter((_, j) => j !== ix) })} className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive" title="Remove"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button onClick={() => onChange({ items: [...(d.items || []), { emoji: "✅", title: "", text: "" }] })}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted"><Plus className="w-3.5 h-3.5" /> Add item</button>
        </div>
      );

    case "gallery":
      return (
        <div className="space-y-3">
          {field("Heading", "heading")}
          <div className="flex flex-wrap gap-2">
            {(d.images || []).map((url, ix) => (
              <div key={ix} className="relative group">
                <img src={url} alt="" className="w-20 h-20 rounded-lg object-cover border border-border" />
                <button onClick={() => onChange({ images: d.images.filter((_, j) => j !== ix) })}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-white flex items-center justify-center" title="Remove"><Trash2 className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload photos
              <input type="file" accept="image/*" multiple className="hidden" onChange={async e => {
                const files = [...e.target.files];
                if (!files.length) return;
                const urls = [];
                for (const f of files) {
                  const { file_url } = await base44.integrations.Core.UploadPublicFile({ file: f });
                  urls.push(file_url);
                }
                onChange({ images: [...(d.images || []), ...urls] });
                e.target.value = "";
              }} />
            </label>
            <input value={urlDraft} onChange={e => setUrlDraft(e.target.value)} placeholder="…or paste an image URL"
              className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm" />
            <button onClick={() => { if (urlDraft.trim()) { onChange({ images: [...(d.images || []), urlDraft.trim()] }); setUrlDraft(""); } }}
              className="px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted">Add</button>
          </div>
        </div>
      );

    case "deck":
      return (
        <div className="space-y-3">
          {field("Heading", "heading")}
          {area("Subheading (what the presentation shows)", "subheading", 2)}
          {field("Button text", "link_text")}
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Deck to open</span>
            <select value={d.deck_id || ""} onChange={e => onChange({ deck_id: e.target.value })} className={input}>
              <option value="">First deck linked to this page</option>
              {decks.map(dk => <option key={dk.id} value={dk.id}>{dk.title || "Untitled deck"}</option>)}
            </select>
          </label>
        </div>
      );

    case "testimonials":
      return (
        <div className="space-y-3">
          {field("Heading", "heading")}
          {(d.items || []).map((it, ix) => (
            <div key={ix} className="flex gap-2">
              <input value={it.name || ""} placeholder="Name"
                onChange={e => onChange({ items: d.items.map((x, j) => j === ix ? { ...x, name: e.target.value } : x) })}
                className="w-32 px-3 py-2 bg-background border border-border rounded-lg text-sm" />
              <textarea value={it.text || ""} placeholder="Quote" rows={1}
                onChange={e => onChange({ items: d.items.map((x, j) => j === ix ? { ...x, text: e.target.value } : x) })}
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm" />
              <button onClick={() => onChange({ items: d.items.filter((_, j) => j !== ix) })} className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive" title="Remove"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button onClick={() => onChange({ items: [...(d.items || []), { name: "", text: "" }] })}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted"><Plus className="w-3.5 h-3.5" /> Add testimonial</button>
        </div>
      );

    case "lead_form":
      return (
        <div className="space-y-3">
          {field("Heading", "heading")}
          {area("Subheading", "subheading", 2)}
          {field("Button text", "button_text")}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-1">Form fields shown</p>
            <div className="flex flex-wrap gap-4">
              {[
                { key: "show_phone", label: "Phone" },
                { key: "show_company", label: "Company" },
                { key: "show_notes", label: "Notes box" },
              ].map(f => (
                <label key={f.key} className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input type="checkbox" checked={d[f.key] !== false} onChange={e => onChange({ [f.key]: e.target.checked })} />
                  {f.label}
                </label>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Name and email always show — everything else is your call.</p>
          </div>
        </div>
      );

    case "cta":
      return <div className="space-y-3">{field("Heading", "heading")}{area("Subheading", "subheading", 2)}{field("Button text", "button_text")}{field("Button link (optional — leave blank to open the deck)", "button_url")}</div>;

    default:
      return null;
  }
}