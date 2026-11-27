import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { RefreshCw, Search, X, Check, MapPin, Phone, Globe, Star, Clock, FileText, Link2, Building2, Mail, Twitter, Tag } from "lucide-react";
import { getBusinessSettings } from "@/lib/businessSettings";
import { findBusinessDuplicates } from "@/lib/allContacts";
import GoogleDuplicatePrompt from "./GoogleDuplicatePrompt";

const FIELD_DEFS = [
  { key: "star_rating", label: "Star Rating", icon: Star, getValue: (r) => r.star_rating },
  { key: "google_rating_count", label: "Google Review Count", icon: Star, getValue: (r) => r.ratings_count },
  { key: "google_category", label: "Google Category", icon: Tag, getValue: (r) => r.google_category },
  { key: "sub_industry", label: "Sub Industries", icon: Tag, getValue: (r) => (r.sub_categories || []).length ? r.sub_categories.join(", ") : "" },
  { key: "services", label: "Services", icon: Tag, getValue: (r) => (r.services || []).length ? r.services.join(", ") : "" },
  { key: "email", label: "Email Address", icon: Mail, getValue: (r) => r.email },
  { key: "google_business_url", label: "Google Business Profile URL", icon: Globe, getValue: (r) => r.google_business_url },
  { key: "street", label: "Street Address", icon: MapPin, getValue: (r) => r.street },
  { key: "city", label: "City", icon: MapPin, getValue: (r) => r.city },
  { key: "state", label: "State", icon: MapPin, getValue: (r) => r.state },
  { key: "zip", label: "ZIP Code", icon: MapPin, getValue: (r) => r.zip },
  { key: "country", label: "Country", icon: MapPin, getValue: (r) => r.country },
  { key: "phone", label: "Phone", icon: Phone, getValue: (r) => r.phone },
  { key: "website", label: "Website", icon: Globe, getValue: (r) => r.website },
  { key: "linkedin", label: "LinkedIn", icon: Link2, getValue: (r) => r.linkedin },
  { key: "twitter", label: "X.com", icon: Twitter, getValue: (r) => r.twitter },
  { key: "social_facebook", label: "Facebook", icon: Link2, getValue: (r) => r.facebook },
  { key: "social_instagram", label: "Instagram", icon: Link2, getValue: (r) => r.instagram },
  { key: "business_description", label: "Business Description", icon: FileText, getValue: (r) => r.business_description },
  { key: "google_maps_url", label: "Google Maps URL", icon: MapPin, getValue: (r) => r.google_maps_url },
  { key: "business_hours", label: "Business Hours", icon: Clock, getValue: (r) => r.business_hours ? "Found" : "" },
];

export default function SyncWithGoogleButton({ form, set, onImported, onSearch, embedded = false }) {
  const [dupPrompt, setDupPrompt] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [selectedFields, setSelectedFields] = useState({});
  const [undoSnapshot, setUndoSnapshot] = useState(null);
  const [selectedLogo, setSelectedLogo] = useState(null);
  const [logoAsPhoto, setLogoAsPhoto] = useState(true);

  const handleSync = async () => {
    if (!form.name?.trim()) {
      alert("Please enter a business name first");
      return;
    }
    setSyncing(true);
    try {
      const settings = getBusinessSettings();
      const cityName = form.city || settings.default_search_city;
      const stateName = form.state || settings.default_search_state;

      const result = await invokeAi({
        // Web search requires a web-capable model; 'automatic' rejects it.
        model: "gemini_3_flash",
        prompt: `Search Google for the business "${form.name}" located in ${cityName}, ${stateName}. I need you to be extremely thorough in finding contact information.

FIRST, find their Google Business Profile and extract:
- Star rating (0-5, number only)
- Number of ratings/reviews (integer)
- Google Business category (the official Google category like "Plumber", "Restaurant", "Dental Clinic", "Real Estate Agency" — this is one of Google's ~4,000 official categories)
- Sub categories / sub industries (array of strings) — the specific specialties within their main industry. E.g. for a Construction company: Decks, Siding, Framing, New Builds, Remodels. Take these from their Google profile, website services page, or how they describe themselves
- Services offered (array of strings) — the specific services the business offers, taken from their website services page, Google Business Profile, or menu
- Google Maps URL (the maps.google.com link that opens this business on Google Maps, e.g. maps.google.com/maps?cid=...)
- Google Business Profile URL (the actual Google Business Profile page URL, e.g. business.google.com/... — NOT the maps link)
- Business hours for each day of the week
- Street address, City, State, ZIP code, Country
- Phone number
- Website URL

THEN, visit their website and search their social media pages to find:
- Email address — check their website contact page, footer, about page, and any mailto: links. Also check if they list an email on their Facebook or Instagram page. Be thorough — look for info@, contact@, hello@, or any named email addresses.
- LinkedIn URL — check their website footer and Google search results
- X.com (Twitter) URL or handle — check website footer and social media links
- Facebook page URL — check website footer and Google search results
- Instagram page URL or @handle — check website footer and Google search results
- A short business description
- Up to 5 candidate LOGO image URLs — check their website header/logo element, og:image meta tag, favicon, their Google Business Profile photo, and their Facebook/Instagram profile picture. Return direct image URLs only.

IMPORTANT: For email addresses, do NOT just check the Google Business Profile — actively search their website contact/about pages and social media profiles. Many businesses hide their email on their website rather than their Google listing.

Return ONLY the data you find. Leave fields empty if not found.`,
        add_context_from_internet: true,
        response_json_schema: {
          type: "object",
          properties: {
            star_rating: { type: "number" },
            ratings_count: { type: "number" },
            google_category: { type: "string" },
            sub_categories: { type: "array", items: { type: "string" } },
            services: { type: "array", items: { type: "string" } },
            email: { type: "string" },
            google_business_url: { type: "string" },
            twitter: { type: "string" },
            facebook: { type: "string" },
            instagram: { type: "string" },
            linkedin: { type: "string" },
            business_hours: {
              type: "object",
              properties: {
                monday: { type: "string" },
                tuesday: { type: "string" },
                wednesday: { type: "string" },
                thursday: { type: "string" },
                friday: { type: "string" },
                saturday: { type: "string" },
                sunday: { type: "string" }
              }
            },
            street: { type: "string" },
            city: { type: "string" },
            state: { type: "string" },
            zip: { type: "string" },
            country: { type: "string" },
            phone: { type: "string" },
            website: { type: "string" },
            business_description: { type: "string" },
            google_maps_url: { type: "string" },
            logo_urls: { type: "array", items: { type: "string" } }
          }
        }
      });

      const initialSelected = {};
      FIELD_DEFS.forEach(f => {
        const val = f.getValue(result);
        initialSelected[f.key] = !!val;
      });
      setPreviewData(result);
      setSelectedFields(initialSelected);
      // Pre-select the first logo candidate so a single click confirms it
      setSelectedLogo((result.logo_urls || []).filter(Boolean)[0] || null);
    } catch (err) {
      console.error("Sync error:", err);
      alert("Failed to sync with Google: " + (err?.message || "Please try again"));
    } finally {
      setSyncing(false);
    }
  };

  const applySelected = () => {
    const r = previewData;
    if (!r) return;

    const snapshot = {
      star_rating: form.star_rating, google_rating_count: form.google_rating_count,
      google_category: form.google_category, email: form.email,
      google_business_url: form.google_business_url, twitter: form.twitter,
      social_facebook: form.social_facebook, social_instagram: form.social_instagram,
      street: form.street, city: form.city, state: form.state,
      zip: form.zip, country: form.country, phone: form.phone, website: form.website,
      linkedin: form.linkedin, business_description: form.business_description,
      google_maps_url: form.google_maps_url, business_hours: form.business_hours,
      business_logo_url: form.business_logo_url, photo_url: form.photo_url,
      industries: form.industries, sub_industry: form.sub_industry, services: form.services, category: form.category, is_company: form.is_company,
    };

    if (selectedFields.star_rating && r.star_rating) set("star_rating", r.star_rating);
    if (selectedFields.google_rating_count && r.ratings_count) set("google_rating_count", r.ratings_count);
    if (selectedFields.google_category && r.google_category) {
      set("google_category", r.google_category);
      // Merge Google's category into our industries array so filtering works both ways
      const industries = [...new Set([...(form.industries || []), r.google_category])];
      set("industries", industries);
      // Also set it as the contact's category field so the two stay in sync
      set("category", r.google_category);
    }
    if (selectedFields.sub_industry && r.sub_categories?.length) {
      const cur = (form.sub_industry || "").split(",").map(s => s.trim()).filter(Boolean);
      set("sub_industry", [...new Set([...cur, ...r.sub_categories])].join(", "));
    }
    if (selectedFields.services && r.services?.length) {
      set("services", [...new Set([...(form.services || []), ...r.services])]);
    }
    if (selectedFields.email && r.email) set("email", r.email);
    if (selectedFields.google_business_url && r.google_business_url) set("google_business_url", r.google_business_url);
    if (selectedFields.twitter && r.twitter) set("twitter", r.twitter);
    if (selectedFields.street && r.street) set("street", r.street);
    if (selectedFields.city && r.city) set("city", r.city);
    if (selectedFields.state && r.state) set("state", r.state);
    if (selectedFields.zip && r.zip) set("zip", r.zip);
    if (selectedFields.country && r.country) set("country", r.country);
    if (selectedFields.phone && r.phone) set("phone", r.phone);
    if (selectedFields.website && r.website) set("website", r.website);
    if (selectedFields.linkedin && r.linkedin) set("linkedin", r.linkedin);
    if (selectedFields.social_facebook && r.facebook) set("social_facebook", r.facebook);
    if (selectedFields.social_instagram && r.instagram) set("social_instagram", r.instagram);
    if (selectedFields.business_description && r.business_description) set("business_description", r.business_description);
    if (selectedFields.google_maps_url && r.google_maps_url) set("google_maps_url", r.google_maps_url);
    if (selectedFields.business_hours && r.business_hours) {
      set("business_hours", {
        monday: r.business_hours.monday || "",
        tuesday: r.business_hours.tuesday || "",
        wednesday: r.business_hours.wednesday || "",
        thursday: r.business_hours.thursday || "",
        friday: r.business_hours.friday || "",
        saturday: r.business_hours.saturday || "",
        sunday: r.business_hours.sunday || "",
      });
    }
    set("is_company", true);

    if (selectedLogo) {
      set("business_logo_url", selectedLogo);
      if (logoAsPhoto) set("photo_url", selectedLogo);
    }

    onImported?.(r);
    setUndoSnapshot(snapshot);

    // The Google info may match a business that's already a contact —
    // offer a merge instead of silently keeping two copies.
    if (form.id) {
      const pending = { is_company: true };
      [["phone", r.phone], ["email", r.email], ["website", r.website], ["google_maps_url", r.google_maps_url], ["google_business_url", r.google_business_url], ["street", r.street], ["city", r.city], ["state", r.state], ["zip", r.zip]]
        .forEach(([k, v]) => { if (selectedFields[k] && v) pending[k] = v; });
      findBusinessDuplicates({ ...form, ...pending }).then(m => { if (m.length) setDupPrompt({ matches: m, pending }); }).catch(() => {});
    }
    setPreviewData(null);
    setSelectedFields({});
    setSelectedLogo(null);
  };

  const undoSync = () => {
    if (!undoSnapshot) return;
    Object.entries(undoSnapshot).forEach(([k, v]) => set(k, v));
    setUndoSnapshot(null);
  };

  const logoCandidates = (previewData?.logo_urls || []).filter(Boolean);
  const toggleField = (key) => setSelectedFields(prev => ({ ...prev, [key]: !prev[key] }));
  const selectAll = () => {
    const all = {};
    FIELD_DEFS.forEach(f => { all[f.key] = !!f.getValue(previewData); });
    setSelectedFields(all);
  };
  const deselectAll = () => {
    const none = {};
    FIELD_DEFS.forEach(f => { none[f.key] = false; });
    setSelectedFields(none);
  };

  return (
    <>
      <div className="flex items-center gap-1.5">
        {onSearch ? (
          <div className="flex items-stretch h-10 w-full bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-600/20 overflow-hidden">
            <button onClick={onSearch} title="Google Search" className="flex-1 flex items-center justify-center gap-2 px-3 text-sm font-bold hover:bg-blue-700">
              <Search className="w-4 h-4" /> Google
            </button>
            <span className="w-px bg-white/30 my-2" />
            <button onClick={handleSync} disabled={syncing || !form.name?.trim()} title="Sync with Google" className="px-3 flex items-center justify-center hover:bg-blue-700 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            </button>
          </div>
        ) : (
        <button
          onClick={handleSync}
          disabled={syncing || !form.name?.trim()}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          {syncing ? "Syncing..." : "Sync With Google"}
        </button>
        )}
        {undoSnapshot && (
          <button onClick={undoSync} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 text-amber-700 border border-amber-300 rounded-lg text-xs font-medium hover:bg-amber-200" title="Undo last Google sync import">
            <RefreshCw className="w-3.5 h-3.5" /> Undo Sync
          </button>
        )}
      </div>

      {previewData && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setPreviewData(null)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md max-h-[80vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-border">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-primary" />
                <div>
                  <h3 className="font-syne font-bold text-sm">Sync Preview</h3>
                  <p className="text-xs text-muted-foreground">Select fields to apply</p>
                </div>
              </div>
              <button onClick={() => setPreviewData(null)} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
            </div>

            <div className="flex items-center gap-2 px-5 py-2 border-b border-border bg-muted/30">
              <button onClick={selectAll} className="text-xs text-primary hover:underline font-medium">Select All</button>
              <span className="text-muted-foreground">·</span>
              <button onClick={deselectAll} className="text-xs text-muted-foreground hover:underline font-medium">Deselect All</button>
            </div>

            {(logoCandidates.length > 0 || selectedLogo) && (
              <div className="px-5 py-3 border-b border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Business Logo — pick the best photo</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {logoCandidates.map(url => (
                    <button
                      key={url}
                      onClick={() => setSelectedLogo(selectedLogo === url ? null : url)}
                      className={`w-16 h-16 rounded-lg border-2 overflow-hidden flex-shrink-0 bg-muted flex items-center justify-center ${selectedLogo === url ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
                      title="Click to select as the business logo"
                    >
                      <img src={url} alt="Logo candidate" className="w-full h-full object-contain" />
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground cursor-pointer">
                  <input type="checkbox" checked={logoAsPhoto} onChange={e => setLogoAsPhoto(e.target.checked)} className="w-3.5 h-3.5" />
                  Also use the picked logo as the contact's card photo
                </label>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {FIELD_DEFS.map(f => {
                const val = f.getValue(previewData);
                if (!val) return null;
                const Icon = f.icon;
                const isSelected = selectedFields[f.key];
                const displayVal = typeof val === "object" ? "Found" : String(val);
                return (
                  <button
                    key={f.key}
                    onClick={() => toggleField(f.key)}
                    className={`w-full flex items-center gap-2 p-2 rounded-lg border transition-all text-left ${isSelected ? "border-primary/30 bg-primary/5" : "border-border opacity-60"}`}
                  >
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${isSelected ? "bg-primary border-primary" : "border-border"}`}>
                      {isSelected && <Check className="w-3 h-3 text-white" />}
                    </div>
                    <Icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium">{f.label}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{displayVal.length > 50 ? displayVal.slice(0, 50) + "..." : displayVal}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 p-4 border-t border-border">
              <button onClick={() => setPreviewData(null)} className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted">Cancel</button>
              <button onClick={applySelected} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">Apply Selected</button>
            </div>
          </div>
        </div>
      )}
      {dupPrompt && <GoogleDuplicatePrompt contactId={form.id} matches={dupPrompt.matches} pendingUpdates={dupPrompt.pending} embedded={embedded} onClose={() => setDupPrompt(null)} />}
    </>
  );
}