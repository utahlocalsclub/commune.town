import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Upload, Loader2 } from "lucide-react";

export default function DeckSettingsPanel({ deck, onChange }) {
  const [uploading, setUploading] = useState(false);

  const uploadLogo = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    onChange({ logo_url: file_url });
    setUploading(false);
  };

  return (
    <div className="p-4 space-y-5">
      <section>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Branding</h3>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Brand Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={deck.brand_color || "#0ea5e9"}
                onChange={e => onChange({ brand_color: e.target.value })}
                className="w-10 h-10 rounded-lg border border-border cursor-pointer"
              />
              <span className="text-xs text-muted-foreground">{deck.brand_color || "#0ea5e9"}</span>
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Logo</label>
            {deck.logo_url && <img src={deck.logo_url} alt="Logo" className="w-16 h-16 object-contain rounded-lg border border-border mb-2" />}
            <label className="flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted transition-colors">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-muted-foreground" />}
              <span className="text-xs text-muted-foreground">{uploading ? "Uploading..." : "Upload logo"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={uploadLogo} />
            </label>
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Lead Capture</h3>
        <div className="space-y-3">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={deck.collect_lead_info || false}
              onChange={e => onChange({ collect_lead_info: e.target.checked })}
              className="rounded"
            />
            <span className="text-sm">Collect visitor info</span>
          </label>
          {deck.collect_lead_info && (
            <>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={deck.require_name || false} onChange={e => onChange({ require_name: e.target.checked })} className="rounded" />
                <span className="text-xs text-muted-foreground">Require name</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={deck.require_email || false} onChange={e => onChange({ require_email: e.target.checked })} className="rounded" />
                <span className="text-xs text-muted-foreground">Require email</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={deck.require_phone || false} onChange={e => onChange({ require_phone: e.target.checked })} className="rounded" />
                <span className="text-xs text-muted-foreground">Require phone</span>
              </label>
            </>
          )}
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Lead Magnet</h3>
        <div className="space-y-2">
          <input
            value={deck.lead_magnet_title || ""}
            onChange={e => onChange({ lead_magnet_title: e.target.value })}
            placeholder="Lead magnet title (e.g. Free Guide)"
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <textarea
            value={deck.lead_magnet_description || ""}
            onChange={e => onChange({ lead_magnet_description: e.target.value })}
            placeholder="What will they receive?"
            rows={2}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
          />
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">UTM Tracking</h3>
        <div className="space-y-2">
          {["utm_source", "utm_medium", "utm_campaign"].map(field => (
            <input
              key={field}
              value={deck[field] || ""}
              onChange={e => onChange({ [field]: e.target.value })}
              placeholder={field.replace("_", " ").toUpperCase()}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          ))}
        </div>
      </section>

      <section>
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">CTA Button</h3>
        <div className="space-y-2">
          <input
            value={deck.cta_text || ""}
            onChange={e => onChange({ cta_text: e.target.value })}
            placeholder="Button text (e.g. Get Started)"
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <input
            value={deck.cta_url || ""}
            onChange={e => onChange({ cta_url: e.target.value })}
            placeholder="Button URL"
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </section>
    </div>
  );
}