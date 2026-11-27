import React from "react";
import { ExternalLink } from "lucide-react";
import { Section, Field } from "./ClientField";

const SOCIAL_FIELDS = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "youtube", label: "YouTube" },
  { key: "yelp", label: "Yelp" },
];

function LinkField({ label, value, onChange }) {
  return (
    <div>
      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">{label}</label>
      <div className="flex gap-1.5">
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://"
          className="flex-1 min-w-0 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
        {value && (
          <a href={value} target="_blank" rel="noreferrer" className="px-2.5 flex items-center bg-muted border border-border rounded-lg hover:bg-muted/70" title={`Open ${label}`}>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
          </a>
        )}
      </div>
    </div>
  );
}

function Toggle({ label, hint, value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`w-full text-left p-3 rounded-xl border flex items-start gap-3 ${value ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}
    >
      <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${value ? "bg-primary border-primary text-white" : "border-border"}`}>
        {value && <span className="text-[10px] leading-none">✓</span>}
      </span>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

export default function ClientMarketingTab({ account, update }) {
  const socials = account.socials || {};
  const setSocial = (key, value) => update({ socials: { ...socials, [key]: value } });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Section title="Google Listings & Reviews">
        <div className="space-y-3">
          <LinkField label="Google Business Profile" value={socials.google_business} onChange={(v) => setSocial("google_business", v)} />
          <LinkField label="Google Maps Listing" value={socials.google_maps} onChange={(v) => setSocial("google_maps", v)} />
          <div className="grid grid-cols-1 gap-2 pt-1">
            <Toggle
              label="We manage their listings"
              hint="Google Business Profile, directory listings, hours and photos stay updated by us."
              value={!!account.manages_listings}
              onChange={(v) => update({ manages_listings: v })}
            />
            <Toggle
              label="We manage their reviews"
              hint="Review requests, responses and reputation monitoring."
              value={!!account.manages_reviews}
              onChange={(v) => update({ manages_reviews: v })}
            />
          </div>
        </div>
      </Section>

      <Section title="Social Accounts">
        <div className="space-y-3">
          {SOCIAL_FIELDS.map((f) => (
            <LinkField key={f.key} label={f.label} value={socials[f.key]} onChange={(v) => setSocial(f.key, v)} />
          ))}
        </div>
      </Section>

      <Section title="Marketing Notes" className="lg:col-span-2">
        <Field
          label="Notes"
          multiline
          rows={6}
          value={account.marketing_notes}
          onChange={(v) => update({ marketing_notes: v })}
          placeholder="Content ideas, posting cadence, brand voice, offers running, what's working, what to avoid."
        />
      </Section>
    </div>
  );
}