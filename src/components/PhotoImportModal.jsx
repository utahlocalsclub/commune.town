import { useState, useEffect, useRef } from "react";
import { X, Loader2, Camera, AlertCircle, Check, Search, Trash2, Pencil, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { fetchAllContacts } from "@/lib/allContacts";
import { invokeAi } from "@/lib/aiBackend";

const normPhone = (p) => (p || "").replace(/\D/g, "").slice(-10);
// Review counts / ratings: strip commas and stray minus signs
const sanitizeNum = (v) => {
  const n = Number(String(v ?? "").replace(/,/g, "").replace(/-/g, "").trim());
  return isNaN(n) || n < 0 ? null : n;
};

// One entry = one company's ad. A single photo (magazine page, flyer wall)
// can hold several, so the scan always returns a list.
const BUSINESS_SCHEMA = {
  type: "object",
  properties: {
    is_business: { type: "boolean" },
    name: { type: "string" },
    contact_person: { type: "string" },
    job_position: { type: "string" },
    phone: { type: "string" },
    email: { type: "string" },
    website: { type: "string" },
    street: { type: "string" },
    street2: { type: "string" },
    city: { type: "string" },
    state: { type: "string" },
    zip: { type: "string" },
    country: { type: "string" },
    category: { type: "string" },
    google_category: { type: "string" },
    sub_categories: { type: "array", items: { type: "string" } },
    services: { type: "array", items: { type: "string" } },
    business_description: { type: "string" },
    star_rating: { type: "number" },
    google_rating_count: { type: "number" },
    google_maps_url: { type: "string" },
    google_business_url: { type: "string" },
    linkedin: { type: "string" },
    twitter: { type: "string" },
    facebook: { type: "string" },
    instagram: { type: "string" },
    logo_urls: { type: "array", items: { type: "string" } },
    business_hours: {
      type: "object",
      properties: {
        monday: { type: "string" }, tuesday: { type: "string" }, wednesday: { type: "string" },
        thursday: { type: "string" }, friday: { type: "string" }, saturday: { type: "string" }, sunday: { type: "string" },
      },
    },
  },
};

const PHOTO_SCHEMA = {
  type: "object",
  properties: {
    businesses: { type: "array", items: BUSINESS_SCHEMA },
  },
  required: ["businesses"],
};

const PHOTO_FIELDS = [
  { key: "name", label: "Name" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "website", label: "Website" },
  { key: "street", label: "Street" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "zip", label: "ZIP" },
  { key: "country", label: "Country" },
  { key: "category", label: "Category" },
  { key: "google_category", label: "Google Category" },
  { key: "sub_industry", label: "Sub Industries" },
  { key: "business_description", label: "Description" },
  { key: "star_rating", label: "Star Rating" },
  { key: "google_rating_count", label: "Review Count" },
  { key: "google_maps_url", label: "Maps URL" },
  { key: "google_business_url", label: "Business URL" },
  { key: "business_logo_url", label: "Logo URL" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "twitter", label: "X.com" },
  { key: "social_facebook", label: "Facebook" },
  { key: "social_instagram", label: "Instagram" },
];

const EDIT_FIELDS = ["name", "phone", "email", "website", "street", "city", "state", "zip"];

async function scanPhoto(fileUrl) {
  return invokeAi({
    model: "gemini_3_flash",
    prompt: `This image is a photo of one or more business advertisements — it may be a business card, company truck, billboard or storefront sign, OR a magazine/newspaper page, flyer wall or directory holding SEVERAL different companies' ads.

STEP 1 — Split the photo into separate ads. Read every DISTINCT company visible and return ONE entry per company in "businesses". A magazine page with five ads must produce five entries. Never merge two different companies into one entry, and never split one company's ad into two. Ignore anything that is not an ad for a business (page numbers, article text, editorial photos, companies only mentioned in passing).

STEP 2 — For EACH company, extract every piece of business information printed in its own ad (business name, phone, email, website, address, tagline, person name and title).

STEP 3 — For EACH company, search Google and fill in what you find online — its Google Business Profile (star rating, review count, official Google category, sub specialties, services offered, business hours, Google Maps URL, Google Business Profile URL), its website (email address from contact/footer pages, social media links: LinkedIn, X.com, Facebook, Instagram, a short business description), and up to 3 direct LOGO image URLs (website header/og:image/favicon or social profile pictures).

Every entry must hold that ONE company's own information — never mix details between companies that share the page. Fill every field you can, and leave a field empty only if it truly can't be found. Set is_business=false only for a personal card with no company on it. Return an empty list only if the photo has no business advertising at all.`,
    file_urls: [fileUrl],
    add_context_from_internet: true,
    response_json_schema: PHOTO_SCHEMA,
  });
}

function buildDraft(data, photos) {
  const isBusiness = data.is_business !== false;
  const person = (data.contact_person || "").trim();
  const draft = {
    name: (data.name || person || "Unknown Business").trim(),
    is_company: isBusiness,
    phone: data.phone || "",
    email: data.email || "",
    website: data.website || "",
    street: data.street || "",
    street2: data.street2 || "",
    city: data.city || "",
    state: data.state || "",
    zip: data.zip || "",
    country: data.country || "",
    category: data.google_category || data.category || "",
    google_category: data.google_category || "",
    sub_industry: (data.sub_categories || []).join(", "),
    services: data.services || [],
    business_description: data.business_description || "",
    star_rating: sanitizeNum(data.star_rating),
    google_rating_count: sanitizeNum(data.google_rating_count),
    google_maps_url: data.google_maps_url || "",
    google_business_url: data.google_business_url || "",
    linkedin: data.linkedin || "",
    twitter: data.twitter || "",
    social_facebook: data.facebook || "",
    social_instagram: data.instagram || "",
    business_logo_url: (data.logo_urls || []).filter(Boolean)[0] || "",
    business_hours: data.business_hours || null,
    source: "Photo Upload",
    created_method: "ai_extract",
    created_source_name: "Photo Upload",
    media_files: photos.map(p => ({ url: p.url, name: p.name, type: p.type, uploaded_at: new Date().toISOString(), tags: ["Photo Import"] })),
    gallery_photos: photos.map(p => p.url),
    last_activity: new Date().toISOString(),
  };
  if (draft.star_rating == null) delete draft.star_rating;
  if (draft.google_rating_count == null) delete draft.google_rating_count;
  if (!isBusiness) {
    if (person) draft.name = person;
    draft.job_position = data.job_position || "";
  } else if (person) {
    draft.notes = `Contact person from photo: ${person}${data.job_position ? ` (${data.job_position})` : ""}`;
  }
  return draft;
}

// Merge scans of the SAME business (same phone or same name) into one contact.
// Every ad read off a photo becomes its own entry first, so a magazine page
// with six ads yields six drafts — while the same company seen twice across
// two photos still collapses into a single contact.
function mergeScanned(items) {
  const groups = [];
  const scans = [];
  items.filter(i => i.status === "done" && (i.scans || []).length).forEach(it => {
    it.scans.forEach(b => scans.push({ data: b, url: it.url, name: it.name, type: it.type, preview: it.preview || it.url }));
  });
  scans.forEach(it => {
    const key = normPhone(it.data.phone) || (it.data.name || "").toLowerCase().trim();
    let g = key && groups.find(x => x.key === key);
    if (!g) { g = { key, items: [] }; groups.push(g); }
    g.items.push(it);
  });
  return groups.map(g => {
    const merged = {};
    g.items.forEach(it => {
      Object.entries(it.data || {}).forEach(([k, v]) => {
        if (v == null || v === "") return;
        if (Array.isArray(v)) merged[k] = [...new Set([...(merged[k] || []), ...v])];
        else if (typeof v === "object") merged[k] = { ...(merged[k] || {}), ...v };
        else if (merged[k] == null) merged[k] = v;
      });
    });
    // The source photo is attached once per contact, even if several ads on it
    // were read into the same batch.
    const seen = new Set();
    const photos = [];
    g.items.forEach(it => {
      const url = it.url || it.preview;
      if (!url || seen.has(url)) return;
      seen.add(url);
      photos.push({ url: it.url, name: it.name, type: it.type });
    });
    return { ...buildDraft(merged, photos), _photos: photos.map(p => p.url), _photoCount: g.items.length };
  });
}

// Bulk photo import — scan photos of business cards / trucks / billboards,
// Google-sync each business, review everything, auto-merge duplicates within
// the batch, then check the whole site for duplicates before creating.
export default function PhotoImportModal({ onImported, onClose, initialFiles }) {
  const [phase, setPhase] = useState("scan"); // scan | review | dups | done
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [editingIdx, setEditingIdx] = useState(null);
  const [importing, setImporting] = useState(false);
  const [dupReview, setDupReview] = useState(null);
  const [mergeSelections, setMergeSelections] = useState({});
  const [result, setResult] = useState(null);
  // Photos handed in by the phone capture page start scanning right away.
  const autoStartedRef = useRef(false);

  const handleFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    processFiles(files);
  };

  useEffect(() => {
    if (autoStartedRef.current || !initialFiles?.length) return;
    autoStartedRef.current = true;
    processFiles(initialFiles);
  }, [initialFiles]);

  const processFiles = async (files) => {
    if (!files.length) return;
    setPhase("scan");
    const startIdx = items.length;
    const snapshot = [...items, ...files.map(f => ({
      id: Math.random().toString(36).slice(2),
      name: f.name, type: f.type, file: f,
      url: "", preview: URL.createObjectURL(f),
      status: "queued", scans: [], error: "",
    }))];
    setItems([...snapshot]);
    for (let i = startIdx; i < snapshot.length; i++) {
      snapshot[i] = { ...snapshot[i], status: "uploading" };
      setItems([...snapshot]);
      try {
        const { file_url } = await base44.integrations.Core.UploadFile({ file: snapshot[i].file });
        snapshot[i] = { ...snapshot[i], url: file_url, status: "scanning" };
        setItems([...snapshot]);
        const data = await scanPhoto(file_url);
        // A page can hold several ads — each company becomes its own contact.
        const businesses = (data?.businesses || []).filter(b => `${b?.name || ""}${b?.phone || ""}`.trim());
        snapshot[i] = businesses.length
          ? { ...snapshot[i], status: "done", scans: businesses }
          : { ...snapshot[i], status: "error", error: "No businesses found in this photo" };
        setItems([...snapshot]);
      } catch (err) {
        snapshot[i] = { ...snapshot[i], status: "error", error: err?.message || "Scan failed" };
        setItems([...snapshot]);
      }
    }
    const merged = mergeScanned(snapshot);
    if (merged.length) {
      setDrafts(merged);
      setEditingIdx(null);
      setPhase("review");
    }
  };

  const updateDraft = (i, key, val) => setDrafts(prev => prev.map((d, idx) => idx === i ? { ...d, [key]: val } : d));
  const removeDraft = (i) => setDrafts(prev => prev.filter((_, idx) => idx !== i));

  const startImport = async () => {
    setImporting(true);
    try {
      const existing = await fetchAllContacts();
      const phoneMap = new Map(), emailMap = new Map();
      existing.forEach(c => {
        [c.phone, c.mobile, c.phone_secondary].filter(Boolean).forEach(p => { const k = normPhone(p); if (k && k.length >= 7) phoneMap.set(k, c); });
        if (c.email) emailMap.set(c.email.toLowerCase(), c);
      });
      const dups = [], nonDups = [];
      drafts.forEach(d => {
        const pk = normPhone(d.phone || d.mobile || d.phone_secondary);
        const ek = (d.email || "").toLowerCase();
        const match = (pk && phoneMap.get(pk)) || (ek && emailMap.get(ek));
        if (match) dups.push({ newContact: d, existing: match }); else nonDups.push(d);
      });
      if (dups.length) {
        const init = {};
        dups.forEach((d, i) => {
          const set = new Set();
          PHOTO_FIELDS.forEach(f => {
            if (f.key === "name") return;
            const nv = d.newContact[f.key];
            const ev = d.existing[f.key];
            if (nv != null && String(nv).trim() !== "" && (ev == null || String(ev).trim() === "")) set.add(f.key);
          });
          init[i] = set;
        });
        setMergeSelections(init);
        setDupReview({ dups, nonDups });
        setPhase("dups");
        return;
      }
      await createContacts(drafts);
    } catch (e) {
      console.error("Import check error:", e);
      alert("Failed to check duplicates: " + (e?.message || "please try again"));
    } finally { setImporting(false); }
  };

  const createContacts = async (list, extra = {}) => {
    setImporting(true);
    let imported = 0, skipped = 0;
    const clean = list.map(({ _photos, _photoCount, ...c }) => {
      const p = { ...c };
      if (!p.star_rating) delete p.star_rating;
      if (p.google_rating_count == null) delete p.google_rating_count;
      return p;
    });
    try {
      for (let i = 0; i < clean.length; i += 500) {
        const batch = clean.slice(i, i + 500);
        await base44.entities.Contact.bulkCreate(batch);
        imported += batch.length;
      }
    } catch (err) {
      for (const c of clean) {
        try { await base44.entities.Contact.create(c); imported++; } catch { skipped++; }
      }
    }
    setResult({ imported, skipped, merged: extra.merged || 0 });
    setPhase("done");
    setDupReview(null);
    setImporting(false);
  };

  const mergeAndImport = async () => {
    setImporting(true);
    let mergedCount = 0;
    for (let i = 0; i < dupReview.dups.length; i++) {
      const d = dupReview.dups[i];
      const sel = mergeSelections[i] || new Set();
      const updates = {};
      sel.forEach(k => { const v = d.newContact[k]; if (v != null && v !== "") updates[k] = v; });
      // Always attach the scanned photos + union services to the existing contact
      const seen = new Set();
      const media = [];
      [...(d.existing.media_files || []), ...(d.newContact.media_files || [])].forEach(m => { if (!seen.has(m.url)) { seen.add(m.url); media.push(m); } });
      updates.media_files = media;
      updates.gallery_photos = [...new Set([...(d.existing.gallery_photos || []), ...(d.newContact.gallery_photos || [])])];
      updates.services = [...new Set([...(d.existing.services || []), ...(d.newContact.services || [])])];
      updates.last_activity = new Date().toISOString();
      try { await base44.entities.Contact.update(d.existing.id, updates); mergedCount++; }
      catch (e) { console.error("Merge failed:", e); }
    }
    await createContacts(dupReview.nonDups, { merged: mergedCount });
  };

  const toggleMergeField = (i, key) => {
    setMergeSelections(prev => {
      const set = new Set(prev[i] || []);
      set.has(key) ? set.delete(key) : set.add(key);
      return { ...prev, [i]: set };
    });
  };

  const inputCls = "w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-primary" />
            <div>
              <h2 className="font-syne font-bold text-lg">Photo Upload Import</h2>
              <p className="text-xs text-muted-foreground">Business cards, company trucks, billboards — AI reads each photo and Google-syncs the business</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        {phase === "done" ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h3 className="font-syne font-bold text-xl mb-2">Import Complete!</h3>
            <p className="text-muted-foreground text-sm">
              {result?.imported || 0} new contacts created · {result?.merged || 0} merged into existing · {result?.skipped || 0} skipped
            </p>
            <p className="text-xs text-muted-foreground mt-1">Source: Photo Upload — scanned photos are attached to each contact's media.</p>
            <button onClick={() => { onImported?.(); onClose(); }} className="mt-6 px-6 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90">Done</button>
          </div>
        ) : phase === "dups" && dupReview ? (
          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center gap-2 text-amber-700 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2">
              <AlertCircle className="w-4 h-4" />
              <span className="text-sm font-medium">{dupReview.dups.length} duplicate{dupReview.dups.length > 1 ? "s" : ""} already on your site (matching phone or email)</span>
            </div>
            <p className="text-xs text-muted-foreground">For each duplicate, pick which fields to add to the existing contact — its photos and services are always attached. Checked fields fill only what the existing contact is missing.</p>
            <div className="max-h-[45vh] overflow-y-auto space-y-3">
              {dupReview.dups.map((d, i) => {
                const fields = PHOTO_FIELDS.filter(f => f.key !== "name" && d.newContact[f.key] != null && String(d.newContact[f.key]).trim() !== "");
                return (
                  <div key={i} className="border border-border rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-sm font-medium truncate">{d.newContact.name}</p>
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">vs {d.existing.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate mb-2">New: {[d.newContact.phone, d.newContact.email].filter(Boolean).join(" · ") || "—"} <span className="text-primary">· Existing: {[d.existing.phone, d.existing.email].filter(Boolean).join(" · ") || "—"}</span></p>
                    {fields.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">No extra fields to merge — photos will still be attached.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {fields.map(f => {
                          const ev = d.existing[f.key];
                          const existingEmpty = ev == null || String(ev).trim() === "";
                          const checked = (mergeSelections[i] || new Set()).has(f.key);
                          return (
                            <label key={f.key} className={`flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg border cursor-pointer ${checked ? "border-primary bg-primary/5" : "border-border"}`}>
                              <input type="checkbox" checked={checked} onChange={() => toggleMergeField(i, f.key)} className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="font-medium w-20 flex-shrink-0 truncate">{f.label}</span>
                              <span className={`truncate flex-1 ${existingEmpty ? "text-muted-foreground italic" : "text-foreground line-through opacity-50"}`}>{existingEmpty ? "empty" : String(ev)}</span>
                              <span className="text-muted-foreground flex-shrink-0">→</span>
                              <span className="text-primary truncate flex-1">{String(d.newContact[f.key])}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">{dupReview.nonDups.length} new (non-duplicate) contacts will be imported.</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { setDupReview(null); setPhase("review"); }} disabled={importing} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
              <button onClick={() => createContacts(dupReview.nonDups)} disabled={importing} className="flex-1 py-2.5 bg-card border border-border rounded-xl text-sm font-medium hover:bg-muted flex items-center justify-center gap-1.5">{importing ? <Loader2 className="w-4 h-4 animate-spin" /> : `Skip dups (${dupReview.nonDups.length})`}</button>
              <button onClick={mergeAndImport} disabled={importing} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 flex items-center justify-center gap-1.5">{importing ? <Loader2 className="w-4 h-4 animate-spin" /> : "Merge & Import"}</button>
              <button onClick={() => createContacts([...dupReview.nonDups, ...dupReview.dups.map(d => d.newContact)])} disabled={importing} className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-1.5">{importing ? <Loader2 className="w-4 h-4 animate-spin" /> : `Import all (${dupReview.nonDups.length + dupReview.dups.length})`}</button>
            </div>
          </div>
        ) : phase === "review" ? (
          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{drafts.length} business{drafts.length > 1 ? "es" : ""} found — duplicates in the batch were auto-merged</p>
              <label className="px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-medium cursor-pointer hover:bg-primary/20 flex items-center gap-1.5 flex-shrink-0">
                <Plus className="w-3.5 h-3.5" /> Add more photos
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
              </label>
            </div>
            <div className="space-y-3">
              {drafts.map((d, i) => (
                <div key={i} className="border border-border rounded-xl p-3 space-y-2">
                  <div className="flex items-start gap-3">
                    <div className="flex gap-1 flex-shrink-0">
                      {d._photos.map((url, pi) => (
                        <img key={pi} src={url} alt="scanned" className="w-12 h-12 object-cover rounded-lg border border-border" />
                      ))}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{d.name} <span className="text-[10px] font-medium text-muted-foreground uppercase">({d.is_company ? "Company" : "Person"})</span></p>
                      <p className="text-xs text-muted-foreground truncate">{[d.phone, d.email, d.website].filter(Boolean).join(" · ") || "—"}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {d.category || "No category"} {d.star_rating ? `· ⭐ ${d.star_rating}${d.google_rating_count ? ` (${d.google_rating_count})` : ""}` : ""} {d._photoCount > 1 ? `· ${d._photoCount} ad reads merged` : ""}
                      </p>
                    </div>
                    <button onClick={() => removeDraft(i)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0" title="Don't import this one"><Trash2 className="w-4 h-4" /></button>
                  </div>
                  {/* All scraped + Google-synced data */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 max-h-36 overflow-y-auto">
                    {PHOTO_FIELDS.filter(f => d[f.key] != null && String(d[f.key]).trim() !== "" && f.key !== "name").map(f => (
                      <p key={f.key} className="text-xs flex gap-1 min-w-0">
                        <span className="text-muted-foreground flex-shrink-0 font-medium">{f.label}:</span>
                        <span className="truncate">{String(d[f.key]).slice(0, 60)}</span>
                      </p>
                    ))}
                    {(d.services || []).length > 0 && (
                      <p className="text-xs flex gap-1 min-w-0 sm:col-span-2">
                        <span className="text-muted-foreground font-medium flex-shrink-0">Services:</span>
                        <span className="truncate">{d.services.join(", ")}</span>
                      </p>
                    )}
                  </div>
                  <button onClick={() => setEditingIdx(editingIdx === i ? null : i)} className="text-xs text-primary hover:text-primary/80 font-medium flex items-center gap-1"><Pencil className="w-3 h-3" /> {editingIdx === i ? "Close editor" : "Edit details"}</button>
                  {editingIdx === i && (
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border">
                      {EDIT_FIELDS.map(k => (
                        <div key={k}>
                          <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5 capitalize">{k === "zip" ? "ZIP" : k}</label>
                          <input value={d[k] || ""} onChange={e => updateDraft(i, k, e.target.value)} className={inputCls} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button onClick={startImport} disabled={importing || !drafts.length} className="w-full py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {importing ? <><Loader2 className="w-4 h-4 animate-spin" /> Checking duplicates...</> : <><Search className="w-4 h-4" /> Import {drafts.length} Contact{drafts.length > 1 ? "s" : ""}</>}
            </button>
          </div>
        ) : (
          <div className="p-5 space-y-4 overflow-y-auto">
            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-10 cursor-pointer hover:border-primary hover:bg-primary/5">
              {importing ? <Loader2 className="w-8 h-8 animate-spin text-primary" /> : <Camera className="w-8 h-8 text-muted-foreground" />}
              <span className="text-sm font-medium">Click to upload photos — select as many as you want</span>
              <span className="text-xs text-muted-foreground text-center">Each photo is scanned for business info, then Google-synced. Photos of the same business are merged into one contact automatically.</span>
              <input type="file" accept="image/*" multiple className="hidden" onChange={handleFiles} />
            </label>
            {items.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {items.map(it => (
                  <div key={it.id} className="relative">
                    <img src={it.preview} alt={it.name} className="w-full h-16 object-cover rounded-lg border border-border" />
                    <div className="absolute inset-0 rounded-lg flex items-center justify-center bg-black/30">
                      {it.status === "done" ? <Check className="w-4 h-4 text-green-400 bg-black/50 rounded-full p-0.5" />
                        : it.status === "error" ? <AlertCircle className="w-4 h-4 text-red-400 bg-black/50 rounded-full p-0.5" title={it.error} />
                        : <Loader2 className="w-4 h-4 text-white animate-spin" />}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {items.some(i => i.status === "error") && (
              <div className="flex items-center gap-2 text-destructive text-xs bg-destructive/10 px-3 py-2 rounded-lg">
                <AlertCircle className="w-4 h-4" /> Some photos couldn't be scanned. Add them again or continue without them.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}