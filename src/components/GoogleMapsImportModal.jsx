import { useState } from "react";
import { X, Loader2, MapPin, Link as LinkIcon, FileText, Check, Camera } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";

const FIELDS = [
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
  { key: "business_description", label: "Description" },
  { key: "star_rating", label: "Star Rating" },
  { key: "google_rating_count", label: "Review Count" },
  { key: "google_maps_url", label: "Maps URL" },
  { key: "google_business_url", label: "Business URL" },
  { key: "business_logo_url", label: "Logo URL" },
  { key: "cover_photo_url", label: "Cover Photo URL" },
  { key: "industries", label: "Industries (comma-sep)" },
  { key: "services", label: "Services (comma-sep)", array: true },
  { key: "sub_categories", label: "Sub Industries (comma-sep)", array: true },
  { key: "linkedin", label: "LinkedIn" },
  { key: "twitter", label: "X.com" },
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
];

export default function GoogleMapsImportModal({ onImport, onClose }) {
  const [mode, setMode] = useState("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [parsed, setParsed] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");

  const schema = {
    type: "object",
    properties: {
      name: { type: "string" }, street: { type: "string" }, city: { type: "string" },
      state: { type: "string" }, zip: { type: "string" }, country: { type: "string" },
      phone: { type: "string" }, website: { type: "string" }, email: { type: "string" },
      category: { type: "string" }, google_category: { type: "string" },
      business_description: { type: "string" },
      star_rating: { type: "number" }, google_rating_count: { type: "number" },
      google_maps_url: { type: "string" }, google_business_url: { type: "string" },
      business_logo_url: { type: "string" }, cover_photo_url: { type: "string" },
      industries: { type: "string" },
      services: { type: "array", items: { type: "string" } },
      sub_categories: { type: "array", items: { type: "string" } },
      linkedin: { type: "string" }, twitter: { type: "string" },
      facebook: { type: "string" }, instagram: { type: "string" },
      businessHours: { type: "object", properties: { monday: { type: "string" }, tuesday: { type: "string" }, wednesday: { type: "string" }, thursday: { type: "string" }, friday: { type: "string" }, saturday: { type: "string" }, sunday: { type: "string" } } }
    }
  };

  const handleLinkImport = async () => {
    if (!url.trim()) return;
    setLoading(true);
    try {
      const response = await invokeAi({
        prompt: `Extract ALL business information from this Google Maps/Google Business URL: "${url}". Include name, address (street, city, state, zip, country), phone, email, website, category, Google category, business description, star rating (number 0-5), review count, Google Maps URL, Google Business URL, business logo image URL, cover photo URL, services, sub industries, social links (LinkedIn, X.com, Facebook, Instagram), industries (comma-separated string), and business hours (monday-sunday as "9am-5pm" strings). Return as JSON. Only include fields you can reliably extract.`,
        response_json_schema: schema,
        add_context_from_internet: true,
      });
      onImport(response);
      onClose();
    } catch (err) {
      console.error("Import error:", err);
      alert("Could not extract data from URL.");
    } finally {
      setLoading(false);
    }
  };

  const handleTextParse = async () => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const response = await invokeAi({
        prompt: `Extract ALL contact/business information from the following text and return it as structured JSON. Parse whatever fields are present: name, phone, email, website, address parts (street, city, state, zip, country), category, business description, star rating (number 0-5), Google Maps URL, Google Business URL, business logo image URL, cover photo URL, industries (comma-separated string), and business hours (monday-sunday as "9am-5pm" strings). Text:\n\n${text}`,
        response_json_schema: schema
      });
      setParsed(response || {});
    } catch (err) {
      console.error("Parse error:", err);
      alert("Could not parse the text.");
    } finally {
      setLoading(false);
    }
  };

  // Photo scan — read a business card / truck / billboard photo, then Google-sync the business
  const handlePhotoScan = async () => {
    if (!photoFile) return;
    setLoading(true);
    try {
      const res = await base44.integrations.Core.UploadFile({ file: photoFile });
      const response = await invokeAi({
        model: "gemini_3_flash",
        prompt: `This image is a photo of a business card, company truck, billboard, or business sign. STEP 1: Extract all business information visible in the photo (name, phone, email, website, address, category). STEP 2: Search Google for that business and fill in everything you find online — its Google Business Profile (star rating, review count, official Google category, services, sub specialties, business hours, Google Maps URL, Google Business Profile URL), its website (email, social links: LinkedIn, X.com, Facebook, Instagram, a short description), and a direct business logo image URL. Fill every field you can; leave empty only what truly can't be found.`,
        file_urls: [res.file_url],
        add_context_from_internet: true,
        response_json_schema: schema,
      });
      setParsed(response || {});
    } catch (err) {
      console.error("Photo scan error:", err);
      alert("Could not scan this photo. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const applyParsed = () => {
    // Sanitize numeric fields — strip commas and minus signs from ratings/counts
    const cleaned = { ...parsed };
    if (cleaned.star_rating != null) {
      const n = Number(String(cleaned.star_rating).replace(/,/g, "").replace(/-/g, "").trim());
      if (!isNaN(n)) cleaned.star_rating = n;
    }
    if (cleaned.google_rating_count != null) {
      const n = Number(String(cleaned.google_rating_count).replace(/,/g, "").replace(/-/g, "").trim());
      if (!isNaN(n) && n >= 0) cleaned.google_rating_count = n;
    }
    if (typeof cleaned.services === "string") cleaned.services = cleaned.services.split(",").map(s => s.trim()).filter(Boolean);
    if (typeof cleaned.sub_categories === "string") cleaned.sub_categories = cleaned.sub_categories.split(",").map(s => s.trim()).filter(Boolean);
    onImport(cleaned);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-syne font-bold">Import Data</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex gap-1 p-1 bg-muted rounded-lg">
            <button onClick={() => setMode("link")} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium ${mode === "link" ? "bg-card shadow" : "text-muted-foreground"}`}><LinkIcon className="w-4 h-4" /> Paste Link</button>
            <button onClick={() => setMode("text")} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium ${mode === "text" ? "bg-card shadow" : "text-muted-foreground"}`}><FileText className="w-4 h-4" /> Paste Text</button>
            <button onClick={() => setMode("photo")} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium ${mode === "photo" ? "bg-card shadow" : "text-muted-foreground"}`}><Camera className="w-4 h-4" /> Photo Scan</button>
          </div>

          {mode === "link" ? (
            <div className="space-y-3">
              <textarea value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste a Google Maps or Google Business listing URL..." rows={3} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
              <button onClick={handleLinkImport} disabled={loading || !url.trim()} className="w-full px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing...</> : "Import Data"}
              </button>
            </div>
          ) : !parsed ? (
            <div className="space-y-3">
              {mode === "text" ? (
                <>
                  <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Paste any text with contact info — name, phone, email, address, hours... AI will extract the fields." rows={5} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
                  <button onClick={handleTextParse} disabled={loading || !text.trim()} className="w-full px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Parsing...</> : "Extract with AI"}
                  </button>
                </>
              ) : (
                <>
                  <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-8 cursor-pointer hover:border-primary hover:bg-primary/5">
                    {photoPreview ? <img src={photoPreview} alt="preview" className="max-h-40 rounded-lg" /> : <Camera className="w-8 h-8 text-muted-foreground" />}
                    <span className="text-sm font-medium">{photoFile ? photoFile.name : "Click to upload a photo"}</span>
                    <span className="text-xs text-muted-foreground text-center px-4">Business card, company truck, billboard, or sign — AI reads it and Google-syncs the business to fill the fields.</span>
                    <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; setPhotoFile(f || null); setPhotoPreview(f ? URL.createObjectURL(f) : ""); }} />
                  </label>
                  <button onClick={handlePhotoScan} disabled={loading || !photoFile} className="w-full px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Scanning photo & Googling...</> : "Scan Photo & Google Sync"}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">Verify the extracted data below, then apply it to the contact.</p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {FIELDS.map(f => (
                  <div key={f.key} className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground w-24 flex-shrink-0">{f.label}</span>
                    <input
                      value={Array.isArray(parsed[f.key]) ? parsed[f.key].join(", ") : (parsed[f.key] ?? "")}
                      onChange={e => setParsed(p => ({ ...p, [f.key]: f.array ? e.target.value.split(",").map(s => s.trim()).filter(Boolean) : e.target.value }))}
                      className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                ))}
                {parsed.businessHours && (
                  <div className="text-xs text-muted-foreground italic">Business hours also extracted.</div>
                )}
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setParsed(null); setPhotoFile(null); setPhotoPreview(""); }} className="flex-1 px-3 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Re-scan</button>
                <button onClick={applyParsed} className="flex-1 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-1"><Check className="w-4 h-4" /> Apply</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}