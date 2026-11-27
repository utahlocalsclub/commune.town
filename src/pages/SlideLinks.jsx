import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import {
  Plus, Link2, Copy, Check, Trash2, Eye, Clock, ChevronDown, ChevronUp,
  ExternalLink, BarChart2, Building2, User, Users, Send, TrendingUp, AlertCircle
} from "lucide-react";
import CreateSlideLinkModal from "../components/CreateSlideLinkModal";

function formatDuration(seconds) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function formatExpiry(expiresAt) {
  if (!expiresAt) return "Never";
  const d = new Date(expiresAt);
  if (d < new Date()) return "Expired";
  return d.toLocaleDateString();
}

function SlideTimeBar({ slideId, seconds, maxSeconds, title }) {
  const pct = maxSeconds > 0 ? Math.round((seconds / maxSeconds) * 100) : 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-28 truncate text-muted-foreground flex-shrink-0" title={title}>{title || `Slide ${slideId.substring(0, 6)}`}</span>
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right font-medium text-foreground">{formatDuration(seconds)}</span>
    </div>
  );
}

export default function SlideLinks() {
  const ws = useWorkspaceEntities();
  const [links, setLinks] = useState([]);
  const [views, setViews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [expandedLink, setExpandedLink] = useState(null);
  const [copied, setCopied] = useState(null);
  const [decks, setDecks] = useState([]);
  const [slides, setSlides] = useState([]); // all slides for title lookup
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [crmLeads, setCrmLeads] = useState([]);

  const loadData = async () => {
    const [linksData, viewsData, decksData, slidesData, accountsData, contactsData, leadsData] = await Promise.all([
      ws.list("SlideLink", "-created_date", 200),
      ws.list("SlideLinkView", "-created_date", 1000),
      ws.list("Deck"),
      ws.list("Slide"),
      ws.list("Account"),
      ws.list("Contact"),
      ws.list("CRMLead"),
    ]);
    setLinks(linksData);
    setViews(viewsData);
    setDecks(decksData);
    setSlides(slidesData);
    setAccounts(accountsData);
    setContacts(contactsData);
    setCrmLeads(leadsData);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, [ws.isTeamMode]);

  const copyLink = (token) => {
    navigator.clipboard.writeText(`${window.location.origin}/s/${token}`);
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  };

  const deleteLink = async (id) => {
    if (!confirm("Delete this link?")) return;
    await ws.delete("SlideLink", id);
    setLinks(l => l.filter(x => x.id !== id));
  };

  const toggleActive = async (link) => {
    const updated = await ws.update("SlideLink", link.id, { is_active: !link.is_active });
    setLinks(l => l.map(x => x.id === link.id ? updated : x));
  };

  const getViewsForLink = (linkId) => views.filter(v => v.slide_link_id === linkId);
  const getDeckTitle = (deckId) => decks.find(d => d.id === deckId)?.title || "Unknown Deck";
  const getSlideTitle = (slideId) => slides.find(s => s.id === slideId)?.title || null;
  const isExpired = (link) => link.expires_at && new Date(link.expires_at) < new Date();

  // Aggregate time per slide across all views for a link
  const getAggregatedSlideTime = (linkId) => {
    const linkViews = getViewsForLink(linkId);
    const agg = {};
    for (const v of linkViews) {
      try {
        const tps = JSON.parse(v.time_per_slide || "{}");
        for (const [slideId, t] of Object.entries(tps)) {
          agg[slideId] = (agg[slideId] || 0) + (t || 0);
        }
      } catch {}
    }
    return agg;
  };

  // Get drop-off distribution
  const getDropOffStats = (linkId) => {
    const linkViews = getViewsForLink(linkId);
    const dropOffs = {};
    for (const v of linkViews) {
      if (v.drop_off_slide_title && !v.completed) {
        const label = v.drop_off_slide_title;
        dropOffs[label] = (dropOffs[label] || 0) + 1;
      }
    }
    return dropOffs;
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-syne font-bold">Shared Links</h1>
          <p className="text-muted-foreground mt-1">{links.length} links · {views.length} total sessions tracked</p>
        </div>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all shadow-lg shadow-primary/20">
          <Send className="w-4 h-4" /> Send Quick Deck
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />)}</div>
      ) : links.length === 0 ? (
        <div className="text-center py-24">
          <Link2 className="w-16 h-16 mx-auto mb-4 text-primary/30" />
          <h2 className="font-syne font-bold text-xl mb-2">No shared links yet</h2>
          <p className="text-muted-foreground mb-6">Send a deck to someone with a personalised tracking link.</p>
          <button onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl font-medium hover:bg-primary/90">
            <Send className="w-4 h-4" /> Send your first deck
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {links.map(link => {
            const linkViews = getViewsForLink(link.id);
            const completedViews = linkViews.filter(v => v.completed);
            const avgTime = linkViews.length > 0
              ? Math.round(linkViews.reduce((a, v) => a + (v.total_time_seconds || 0), 0) / linkViews.length)
              : 0;
            const expired = isExpired(link);
            const isExpanded = expandedLink === link.id;
            const aggSlideTime = isExpanded ? getAggregatedSlideTime(link.id) : {};
            const maxSlideTime = Math.max(...Object.values(aggSlideTime), 1);
            const dropOffStats = isExpanded ? getDropOffStats(link.id) : {};

            // CRM context
            const account = link.crm_account_id ? accounts.find(a => a.id === link.crm_account_id) : null;
            const contact = link.crm_contact_id ? contacts.find(c => c.id === link.crm_contact_id) : null;
            const crmLead = link.crm_lead_id ? crmLeads.find(l => l.id === link.crm_lead_id) : null;

            return (
              <div key={link.id} className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
                {/* Header row */}
                <div className="p-4 flex items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-sm">{link.name || "Untitled Link"}</h3>
                      {link.contact_name && <span className="text-xs text-muted-foreground">→ {link.contact_name}</span>}
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        expired ? "bg-red-100 text-red-600"
                        : !link.is_active ? "bg-gray-100 text-gray-500"
                        : "bg-green-100 text-green-700"
                      }`}>
                        {expired ? "Expired" : link.is_active ? "Active" : "Disabled"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {getDeckTitle(link.deck_id)} · {link.slide_ids?.length || "All"} slides · Expires: {formatExpiry(link.expires_at)}
                      {link.utm_campaign && <span className="ml-2 text-primary/70">#{link.utm_campaign}</span>}
                    </p>
                    {/* CRM badges */}
                    {(account || contact || crmLead) && (
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        {account && (
                          <span className="flex items-center gap-1 text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-100">
                            <Building2 className="w-3 h-3" /> {account.name}
                          </span>
                        )}
                        {contact && (
                          <span className="flex items-center gap-1 text-xs bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full border border-purple-100">
                            <User className="w-3 h-3" /> {contact.name}
                          </span>
                        )}
                        {crmLead && (
                          <span className="flex items-center gap-1 text-xs bg-orange-50 text-orange-700 px-2 py-0.5 rounded-full border border-orange-100">
                            <Users className="w-3 h-3" /> {crmLead.name}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Stats */}
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <div className="text-center hidden sm:block">
                      <p className="text-lg font-bold">{link.total_opens || 0}</p>
                      <p className="text-xs text-muted-foreground">Opens</p>
                    </div>
                    <div className="text-center hidden sm:block">
                      <p className="text-lg font-bold">{formatDuration(avgTime)}</p>
                      <p className="text-xs text-muted-foreground">Avg time</p>
                    </div>
                    <div className="text-center hidden sm:block">
                      <p className="text-lg font-bold">{completedViews.length}</p>
                      <p className="text-xs text-muted-foreground">Completed</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => copyLink(link.token)}
                        className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Copy link">
                        {copied === link.token ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                      </button>
                      <a href={`/s/${link.token}`} target="_blank" rel="noreferrer"
                        className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Open link">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button onClick={() => toggleActive(link)}
                        className={`p-2 rounded-lg hover:bg-muted transition-colors text-xs font-medium ${link.is_active ? "text-yellow-600" : "text-green-600"}`}
                        title={link.is_active ? "Disable" : "Enable"}>
                        {link.is_active ? "Pause" : "Enable"}
                      </button>
                      <button onClick={() => deleteLink(link.id)}
                        className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-destructive transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => setExpandedLink(isExpanded ? null : link.id)}
                        className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded analytics */}
                {isExpanded && (
                  <div className="border-t border-border bg-muted/20">
                    <div className="grid md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-border">

                      {/* Left: slide time breakdown */}
                      <div className="p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <BarChart2 className="w-4 h-4 text-primary" />
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Time Per Slide (all sessions)</h4>
                        </div>
                        {Object.keys(aggSlideTime).length === 0 ? (
                          <p className="text-sm text-muted-foreground">No slide data yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {Object.entries(aggSlideTime)
                              .sort((a, b) => b[1] - a[1])
                              .map(([slideId, t]) => (
                                <SlideTimeBar key={slideId} slideId={slideId} seconds={t} maxSeconds={maxSlideTime}
                                  title={getSlideTitle(slideId) || `Slide ${slideId.substring(0,6)}…`} />
                              ))}
                          </div>
                        )}

                        {/* Drop-off stats */}
                        {Object.keys(dropOffStats).length > 0 && (
                          <div className="pt-3 border-t border-border space-y-2">
                            <div className="flex items-center gap-2">
                              <AlertCircle className="w-3.5 h-3.5 text-orange-500" />
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Drop-off Slides</p>
                            </div>
                            {Object.entries(dropOffStats).sort((a, b) => b[1] - a[1]).map(([title, count]) => (
                              <div key={title} className="flex items-center justify-between text-xs">
                                <span className="text-muted-foreground truncate flex-1">{title}</span>
                                <span className="font-semibold text-orange-600 ml-2">{count}x</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Right: view sessions */}
                      <div className="p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <Eye className="w-4 h-4 text-primary" />
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">View Sessions ({linkViews.length})</h4>
                        </div>
                        {linkViews.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No views yet.</p>
                        ) : (
                          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {linkViews.map(v => (
                              <div key={v.id} className="bg-card rounded-xl p-3 border border-border">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                  <div className="flex items-center gap-3 text-xs">
                                    <span className="font-medium">
                                      {new Date(v.opened_at).toLocaleDateString()} {new Date(v.opened_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                    </span>
                                    <span className="text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{formatDuration(v.total_time_seconds)}</span>
                                    <span className="text-muted-foreground flex items-center gap-1"><Eye className="w-3 h-3" />{(v.slides_viewed || []).length} slides</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {v.completed
                                      ? <span className="text-xs text-green-600 font-medium flex items-center gap-1"><TrendingUp className="w-3 h-3" />Completed</span>
                                      : v.drop_off_slide_title
                                        ? <span className="text-xs text-orange-500 font-medium flex items-center gap-1"><AlertCircle className="w-3 h-3" />Left on: {v.drop_off_slide_title}</span>
                                        : null
                                    }
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <CreateSlideLinkModal
          onClose={() => setShowCreate(false)}
          onCreated={(newLink) => { setLinks(l => [newLink, ...l]); setShowCreate(false); }}
        />
      )}
    </div>
  );
}