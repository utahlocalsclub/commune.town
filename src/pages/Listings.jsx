import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { useAuth } from "@/lib/AuthContext";
import { recordVisibleToUser } from "@/lib/teamDataLayer";
import {
  Star, Globe, Plus, Copy, Check, ExternalLink,
  MapPin, Phone, Clock, Send, Loader2, Link2, X, MessageSquare
} from "lucide-react";
import GoogleBusinessProfilePanel from "@/components/listings/GoogleBusinessProfilePanel";

const PLATFORMS = [
  { value: "google", label: "Google Business Profile", color: "bg-blue-100 text-blue-700", dot: "bg-blue-500" },
  { value: "yelp", label: "Yelp", color: "bg-red-100 text-red-700", dot: "bg-red-500" },
  { value: "facebook", label: "Facebook", color: "bg-indigo-100 text-indigo-700", dot: "bg-indigo-500" },
  { value: "trustpilot", label: "Trustpilot", color: "bg-green-100 text-green-700", dot: "bg-green-500" },
  { value: "angies_list", label: "Angi", color: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-500" },
  { value: "thumbtack", label: "Thumbtack", color: "bg-teal-100 text-teal-700", dot: "bg-teal-500" },
  { value: "nextdoor", label: "Nextdoor", color: "bg-lime-100 text-lime-700", dot: "bg-lime-500" },
  { value: "yellow_pages", label: "Yellow Pages", color: "bg-yellow-100 text-yellow-700", dot: "bg-yellow-500" },
  { value: "other", label: "Other", color: "bg-gray-100 text-gray-700", dot: "bg-gray-500" },
];
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const platMeta = (v) => PLATFORMS.find(p => p.value === v) || PLATFORMS[6];
const genToken = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const Stars = ({ n, size = 14 }) => (
  <div className="flex">
    {[1, 2, 3, 4, 5].map(i => (
      <Star key={i} className={`${size === 14 ? "w-3.5 h-3.5" : "w-4 h-4"} ${i <= Math.round(n) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`} />
    ))}
  </div>
);

export default function Listings() {
  const { workspace, team } = useWorkspace();
  const { user } = useAuth();
  const teamId = workspace === "team" && team ? team.id : null;
  const [tab, setTab] = useState("listings");
  const [listings, setListings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [copied, setCopied] = useState(null);
  const [respondTo, setRespondTo] = useState(null);
  const [responseText, setResponseText] = useState("");
  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({ listing_id: "", contact_name: "", contact_email: "", contact_phone: "", method: "email" });
  const [saving, setSaving] = useState(false);

  const scopeMatch = (ent) => {
    if ((ent.team_id || null) !== (teamId || null)) return false;
    if (teamId) return true;
    return recordVisibleToUser(ent, user?.id, "BusinessListing");
  };

  const load = async () => {
    setLoading(true);
    try {
      const [l, r, rq] = await Promise.all([
        base44.entities.BusinessListing.list("-updated_date", 200),
        base44.entities.Review.list("-updated_date", 200),
        base44.entities.ReviewRequest.list("-updated_date", 200),
      ]);
      setListings((l || []).filter(scopeMatch));
      setReviews((r || []).filter(scopeMatch));
      setRequests((rq || []).filter(scopeMatch));
    } catch (e) { console.error(e); }
    setLoading(false);
  };
  useEffect(() => { load(); }, [teamId, user?.id]);

  const listingName = (id) => listings.find(x => x.id === id)?.name || "Listing";

  const copyLink = (token) => {
    const url = `${window.location.origin}/review/${token}`;
    navigator.clip?.writeText(url);
    setCopied(token);
    setTimeout(() => setCopied(null), 1500);
  };

  const generateRequest = async () => {
    if (!genForm.listing_id || saving) return;
    setSaving(true);
    try {
      const listing = listings.find(x => x.id === genForm.listing_id);
      const token = genToken();
      const created = await base44.entities.ReviewRequest.create({
        token,
        listing_id: genForm.listing_id,
        listing_name: listing?.name || "",
        platform: listing?.platform || "google",
        contact_name: genForm.contact_name,
        contact_email: genForm.contact_email,
        contact_phone: genForm.contact_phone,
        method: genForm.method,
        status: "pending",
        sent_at: new Date().toISOString(),
        team_id: teamId,
      });
      setRequests(prev => [created, ...prev]);
      copyLink(token);
      setGenForm({ listing_id: "", contact_name: "", contact_email: "", contact_phone: "", method: "email" });
      setGenOpen(false);
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const sendRespond = async () => {
    if (!respondTo || !responseText.trim()) return;
    setSaving(true);
    try {
      const updated = await base44.entities.Review.update(respondTo.id, {
        response_text: responseText,
        responded: true,
        responded_at: new Date().toISOString(),
        status: "responded",
      });
      setReviews(prev => prev.map(r => r.id === respondTo.id ? updated : r));
      setRespondTo(null);
      setResponseText("");
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const avgRating = reviews.length ? (reviews.reduce((a, r) => a + (r.rating || 0), 0) / reviews.length).toFixed(1) : "—";
  const newCount = reviews.filter(r => r.status === "new").length;
  const readyCount = reviews.filter(r => r.status === "ready_to_publish").length;

  if (loading) return <div className="min-h-full flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Listings & Reviews</h1>
          <p className="text-sm text-muted-foreground">Manage every business profile, read & respond to reviews, and collect new ones with a star-gated link.</p>
        </div>
        <div className="flex gap-2">
          {tab === "listings" && <button onClick={() => { setEditing(null); setShowAdd(true); }} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90"><Plus className="w-4 h-4" /> Add listing</button>}
          {tab === "links" && <button onClick={() => setGenOpen(true)} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90"><Link2 className="w-4 h-4" /> New review link</button>}
        </div>
      </div>

      {/* stat row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Connected profiles" value={listings.length} icon={Globe} />
        <Stat label="Avg. rating" value={`${avgRating} ★`} icon={Star} />
        <Stat label="New reviews" value={newCount} icon={MessageSquare} />
        <Stat label="Ready to publish" value={readyCount} icon={Check} />
      </div>

      {/* tabs */}
      <div className="flex gap-1 border-b border-border">
        {[
          { id: "listings", label: "Listings" },
          { id: "reviews", label: `Reviews${newCount ? ` (${newCount})` : ""}` },
          { id: "links", label: "Review Links" },
          { id: "google", label: "Google Sync" },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "listings" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {listings.length === 0 && (
            <div className="col-span-full text-center py-12 border border-dashed border-border rounded-xl text-muted-foreground text-sm">
              No profiles yet. Add your first listing to start collecting reviews.
            </div>
          )}
          {listings.map(l => {
            const pm = platMeta(l.platform);
            const locCount = listings.filter(x => x.business_name && x.business_name === l.business_name).length;
            return (
              <div key={l.id} className="bg-card border border-border rounded-xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${pm.color}`}>{pm.label}</span>
                    {l.location_type === "hq" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary">HQ</span>}
                    {l.location_type === "branch" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Branch</span>}
                  </div>
                  <button onClick={() => { setEditing(l); setShowAdd(true); }} className="text-xs text-primary hover:underline">Edit</button>
                </div>
                <h3 className="font-semibold mt-2 truncate">{l.name}</h3>
                {l.location_name && l.location_name !== l.name && <p className="text-xs text-muted-foreground truncate">{l.location_name}</p>}
                {l.address && <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1"><MapPin className="w-3 h-3" /> {l.address}</p>}
                {l.phone && <p className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {l.phone}</p>}
                <div className="flex items-center gap-2 mt-2 text-xs">
                  <span className={`flex items-center gap-1 ${l.connected ? "text-green-600" : "text-muted-foreground"}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${l.connected ? "bg-green-500" : "bg-muted-foreground/40"}`} /> {l.connected ? "Connected" : "Not connected"}
                  </span>
                  {l.profile_url && <a href={l.profile_url} target="_blank" rel="noopener" className="text-primary hover:underline flex items-center gap-0.5 ml-auto"><ExternalLink className="w-3 h-3" /> View</a>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "reviews" && (
        <div className="space-y-2.5">
          {reviews.length === 0 && <div className="text-center py-12 border border-dashed border-border rounded-xl text-muted-foreground text-sm">No reviews yet. Send a review link to get started.</div>}
          {reviews.map(r => {
            const pm = platMeta(r.platform);
            return (
              <div key={r.id} className="bg-card border border-border rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm">{r.author_name || "Customer"}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${pm.color}`}>{pm.label}</span>
                      {r.status === "new" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">New</span>}
                      {r.status === "ready_to_publish" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-green-100 text-green-700">Ready to publish</span>}
                      {r.status === "flagged" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">Internal feedback</span>}
                      {r.status === "responded" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Responded</span>}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <Stars n={r.rating} />
                      <span className="text-xs text-muted-foreground">{r.date ? new Date(r.date).toLocaleDateString() : ""}</span>
                    </div>
                    <p className="text-sm mt-2 text-foreground/90">{r.text}</p>
                    {r.media_urls && r.media_urls.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {r.media_urls.map((u, i) => <img key={i} src={u} alt="" className="w-14 h-14 rounded object-cover border border-border" />)}
                      </div>
                    )}
                    {r.responded && r.response_text && (
                      <div className="mt-2 pl-3 border-l-2 border-primary/40 bg-muted/30 rounded-r p-2">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase">Your response</p>
                        <p className="text-sm mt-0.5">{r.response_text}</p>
                      </div>
                    )}
                  </div>
                  {!r.responded && r.status !== "flagged" && (
                    <button onClick={() => { setRespondTo(r); setResponseText(r.response_text || ""); }} className="flex items-center gap-1.5 px-2.5 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex-shrink-0">
                      <MessageSquare className="w-3.5 h-3.5" /> Respond
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "links" && (
        <div className="space-y-2.5">
          {requests.length === 0 && <div className="text-center py-12 border border-dashed border-border rounded-xl text-muted-foreground text-sm">No review links yet. Click "New review link" to generate one.</div>}
          {requests.map(rq => {
            const pm = platMeta(rq.platform);
            return (
              <div key={rq.id} className="bg-card border border-border rounded-xl p-3.5 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${pm.color}`}>{pm.label}</span>
                  <span className="text-sm font-medium truncate">{rq.listing_name || "Listing"}</span>
                  {rq.contact_name && <span className="text-xs text-muted-foreground truncate">· {rq.contact_name}</span>}
                </div>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                  rq.status === "pending" ? "bg-muted text-muted-foreground" :
                  rq.status === "ready_to_publish" ? "bg-green-100 text-green-700" :
                  rq.status === "responded_internal" ? "bg-amber-100 text-amber-700" :
                  "bg-muted text-muted-foreground"
                }`}>{rq.status.replace(/_/g, " ")}</span>
                {rq.rating ? <Stars n={rq.rating} /> : null}
                <button onClick={() => copyLink(rq.token)} className="flex items-center gap-1 px-2 py-1 border border-border rounded-lg text-xs hover:bg-muted">
                  {copied === rq.token ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                  {copied === rq.token ? "Copied" : "Copy link"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === "google" && (
        <GoogleBusinessProfilePanel teamId={teamId} onSynced={load} />
      )}

      {/* Add/Edit listing modal */}
      {showAdd && (
        <ListingForm
          editing={editing}
          teamId={teamId}
          onClose={() => { setShowAdd(false); setEditing(null); }}
          onSaved={async () => { setShowAdd(false); setEditing(null); await load(); }}
        />
      )}

      {/* Generate link modal */}
      {genOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setGenOpen(false)}>
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">New review link</h3>
              <button onClick={() => setGenOpen(false)}><X className="w-4 h-4 text-muted-foreground" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Listing</label>
                <select value={genForm.listing_id} onChange={e => setGenForm({ ...genForm, listing_id: e.target.value })} className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm">
                  <option value="">Select a listing…</option>
                  {listings.map(l => <option key={l.id} value={l.id}>{l.name} ({platMeta(l.platform).label})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={genForm.contact_name} onChange={e => setGenForm({ ...genForm, contact_name: e.target.value })} placeholder="Customer name" className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
                <select value={genForm.method} onChange={e => setGenForm({ ...genForm, method: e.target.value })} className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm">
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                  <option value="manual">Manual</option>
                </select>
              </div>
              <input value={genForm.contact_email} onChange={e => setGenForm({ ...genForm, contact_email: e.target.value })} placeholder="Customer email (optional)" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
              <input value={genForm.contact_phone} onChange={e => setGenForm({ ...genForm, contact_phone: e.target.value })} placeholder="Customer phone (optional)" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setGenOpen(false)} className="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-muted">Cancel</button>
              <button onClick={generateRequest} disabled={!genForm.listing_id || saving} className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />} Generate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Respond modal */}
      {respondTo && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setRespondTo(null)}>
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold">Respond to review</h3>
              <button onClick={() => setRespondTo(null)}><X className="w-4 h-4 text-muted-foreground" /></button>
            </div>
            <div className="bg-muted/40 rounded-lg p-2.5 mb-3">
              <div className="flex items-center gap-2"><Stars n={respondTo.rating} /><span className="text-xs font-medium">{respondTo.author_name}</span></div>
              <p className="text-sm mt-1.5">{respondTo.text}</p>
            </div>
            <textarea value={responseText} onChange={e => setResponseText(e.target.value)} placeholder="Write your public response…" rows={4} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/20" />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setRespondTo(null)} className="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-muted">Cancel</button>
              <button onClick={sendRespond} disabled={!responseText.trim() || saving} className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, icon: Icon }) {
  return (
    <div className="bg-card border border-border rounded-xl p-3.5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{label}</p>
        <Icon className="w-4 h-4 text-muted-foreground/60" />
      </div>
      <p className="text-xl font-bold mt-1">{value}</p>
    </div>
  );
}

function ListingForm({ editing, teamId, onClose, onSaved }) {
  const [form, setForm] = useState(editing || {
    name: "", platform: "google", location_type: "single", location_name: "",
    business_name: "", profile_url: "", external_id: "", phone: "", address: "",
    offerings: "", connected: false, status: "active",
    hours: { monday: "9:00-17:00", tuesday: "9:00-17:00", wednesday: "9:00-17:00", thursday: "9:00-17:00", friday: "9:00-17:00", saturday: "", sunday: "" },
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm({ ...form, [k]: v });
  const setHour = (d, v) => setForm({ ...form, hours: { ...(form.hours || {}), [d]: v } });

  const save = async () => {
    if (!form.name.trim() || saving) return;
    setSaving(true);
    try {
      const payload = { ...form, team_id: teamId };
      if (editing) {
        await base44.entities.BusinessListing.update(editing.id, payload);
      } else {
        await base44.entities.BusinessListing.create(payload);
      }
      onSaved();
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">{editing ? "Edit listing" : "Add listing"}</h3>
          <button onClick={onClose}><X className="w-4 h-4 text-muted-foreground" /></button>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Profile name</label>
              <input value={form.name} onChange={e => set("name", e.target.value)} placeholder="e.g. Downtown Clinic" className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Platform</label>
              <select value={form.platform} onChange={e => set("platform", e.target.value)} className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm">
                {PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Location type</label>
              <select value={form.location_type} onChange={e => set("location_type", e.target.value)} className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm">
                <option value="single">Single location</option>
                <option value="hq">Headquarters</option>
                <option value="branch">Branch</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Business name (group)</label>
              <input value={form.business_name} onChange={e => set("business_name", e.target.value)} placeholder="e.g. Acme Dental" className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Public profile URL</label>
            <input value={form.profile_url} onChange={e => set("profile_url", e.target.value)} placeholder="https://google.com/maps/..." className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="Phone" className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
            <input value={form.address} onChange={e => set("address", e.target.value)} placeholder="Address" className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" /> Hours (one place — syncs to all connected listings)</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1">
              {DAYS.map(d => (
                <div key={d} className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground w-20 capitalize">{d.slice(0, 3)}</span>
                  <input value={(form.hours && form.hours[d]) || ""} onChange={e => setHour(d, e.target.value)} placeholder="e.g. 9:00-17:00 or Closed" className="flex-1 px-2 py-1 bg-background border border-border rounded-lg text-xs" />
                </div>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Offerings / services</label>
            <textarea value={form.offerings} onChange={e => set("offerings", e.target.value)} placeholder="What you offer…" rows={2} className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm resize-none" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.connected} onChange={e => set("connected", e.target.checked)} className="rounded" />
            <span>Mark as connected (live API link active)</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-muted">Cancel</button>
          <button onClick={save} disabled={!form.name.trim() || saving} className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} {editing ? "Save" : "Add"}
          </button>
        </div>
      </div>
    </div>
  );
}