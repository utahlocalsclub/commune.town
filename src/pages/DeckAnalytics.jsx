import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import {
  ArrowLeft, Eye, Users, Clock, MousePointerClick, FileText, TrendingUp,
  BarChart3, Map as MapIcon, Calendar, Zap, Loader2, Share2, Copy, Check,
  ExternalLink, Monitor, MapPin, Link2, Send, Mail, Phone
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

const THEME_PRIMARY = "#0ea5e9";
const PIE_COLORS = ["#0ea5e9", "#8b5cf6", "#10b981", "#f59e0b", "#ef4444", "#6366f1", "#ec4899"];

export default function DeckAnalytics() {
  const { id } = useParams();
  const ws = useWorkspaceEntities();
  const [deck, setDeck] = useState(null);
  const [journeys, setJourneys] = useState([]);
  const [slideLinks, setSlideLinks] = useState([]);
  const [linkViews, setLinkViews] = useState({});
  const [loading, setLoading] = useState(true);
  const [copiedLinkId, setCopiedLinkId] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [decks] = await Promise.all([ws.filter("Deck", { id })]);
        if (decks[0]) setDeck(decks[0]);

        // Get all journeys that visited this deck
        let allJourneys = [];
        let batch = await base44.entities.ViewerJourney.list("-created_at", 500);
        allJourneys = allJourneys.concat(batch || []);
        while (batch && batch.length === 500) {
          batch = await base44.entities.ViewerJourney.list("-created_at", 500, allJourneys.length);
          allJourneys = allJourneys.concat(batch || []);
        }
        // Filter to journeys that include this deck
        const relevant = allJourneys.filter(j =>
          j.entry_deck_id === id ||
          (j.decks_viewed || []).includes(id) ||
          (j.deck_visits || []).some(v => v.deck_id === id)
        );
        setJourneys(relevant);

        // Load SlideLinks for this deck
        const links = await base44.entities.SlideLink.filter({ deck_id: id });
        setSlideLinks(links);

        // Load SlideLinkViews for each link
        const viewsMap = {};
        await Promise.all(links.map(async (link) => {
          viewsMap[link.id] = await base44.entities.SlideLinkView.filter({ slide_link_id: link.id }).catch(() => []);
        }));
        setLinkViews(viewsMap);
      } catch (err) {
        console.error("Error loading analytics:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id, ws.isTeamMode]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
  );

  if (!deck) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <p className="text-muted-foreground">Deck not found</p>
        <Link to="/decks" className="text-primary text-sm hover:underline mt-2 inline-block">← Back to Decks</Link>
      </div>
    </div>
  );

  // Compute stats
  const totalViews = journeys.length;
  const totalSlidesViewed = journeys.reduce((sum, j) => sum + (j.total_slides_viewed || 0), 0);
  const totalTime = journeys.reduce((sum, j) => sum + (j.total_time_seconds || 0), 0);
  const totalBtnClicks = journeys.reduce((sum, j) => sum + (j.button_clicks?.length || 0), 0);
  const totalFormSubs = journeys.reduce((sum, j) => sum + (j.form_submissions?.length || 0), 0);
  const completedCount = journeys.filter(j => j.completed).length;
  const avgTime = totalViews > 0 ? Math.round(totalTime / totalViews) : 0;

  // Deck transitions (where people went from this deck)
  const transitions = {};
  journeys.forEach(j => {
    (j.button_clicks || []).forEach(bc => {
      if (bc.deck_id === id && bc.target_deck_id) {
        transitions[bc.target_deck_id] = (transitions[bc.target_deck_id] || 0) + 1;
      }
    });
    (j.form_submissions || []).forEach(fs => {
      if (fs.deck_id === id && fs.routed_to_deck_id) {
        transitions[fs.routed_to_deck_id] = (transitions[fs.routed_to_deck_id] || 0) + 1;
      }
    });
  });

  // Form answer distribution
  const formAnswers = {};
  journeys.forEach(j => {
    (j.form_submissions || []).forEach(fs => {
      if (fs.deck_id === id) {
        const key = `${fs.question_label}`;
        if (!formAnswers[key]) formAnswers[key] = {};
        formAnswers[key][fs.answer] = (formAnswers[key][fs.answer] || 0) + 1;
      }
    });
  });

  // Button click distribution
  const btnClicks = {};
  journeys.forEach(j => {
    (j.button_clicks || []).forEach(bc => {
      if (bc.deck_id === id) {
        btnClicks[bc.button_label] = (btnClicks[bc.button_label] || 0) + 1;
      }
    });
  });

  // Daily views
  const dailyViews = {};
  journeys.forEach(j => {
    const day = new Date(j.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dailyViews[day] = (dailyViews[day] || 0) + 1;
  });
  const dailyData = Object.entries(dailyViews).map(([date, count]) => ({ date, count }));

  const fmtTime = (s) => s > 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Link to="/decks" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Back to Decks
          </Link>
        </div>
        <div>
          <h1 className="text-2xl md:text-3xl font-syne font-bold flex items-center gap-2">
            <BarChart3 className="w-7 h-7 text-primary" /> Analytics: {deck.title}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Full viewer journey tracking across all connected decks</p>
        </div>

        {/* Shared Links with per-link metrics */}
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold flex items-center gap-2"><Share2 className="w-4 h-4 text-muted-foreground" /> Shared Links ({slideLinks.length})</h3>
            <button onClick={() => window.history.back()} className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80">
              <Send className="w-3.5 h-3.5" /> Send to more contacts
            </button>
          </div>
          {slideLinks.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No links shared yet. Send this deck to start tracking individual viewers.</p>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto">
              {slideLinks.map(link => {
                const views = linkViews[link.id] || [];
                const lastView = views[views.length - 1];
                const shareUrl = `${window.location.origin}/s/${link.token}`;
                const isGeneric = !link.contact_name && !link.contact_email;
                return (
                  <div key={link.id} className="border border-border rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{link.contact_name || link.contact_email || "Generic Link"}</span>
                          {isGeneric && <span className="text-xs px-1.5 py-0.5 bg-primary/10 text-primary rounded">Generic</span>}
                        </div>
                        {link.contact_email && <span className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> {link.contact_email}</span>}
                        {link.contact_phone && <span className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {link.contact_phone}</span>}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button onClick={() => { navigator.clipboard.writeText(shareUrl); setCopiedLinkId(link.id); setTimeout(() => setCopiedLinkId(null), 2000); }}
                          className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-muted hover:bg-muted/80">
                          {copiedLinkId === link.id ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                          {copiedLinkId === link.id ? "Copied" : "Copy"}
                        </button>
                        <a href={shareUrl} target="_blank" rel="noreferrer" className="text-xs p-1.5 rounded-lg bg-muted hover:bg-muted/80">
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {link.total_opens || 0} opens</span>
                      <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {views.length} session{views.length !== 1 ? "s" : ""}</span>
                      {lastView && (
                        <>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {fmtTime(lastView.total_time_seconds || 0)} last session</span>
                          <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> {lastView.slides_viewed?.length || 0} slides viewed</span>
                          {lastView.completed && <span className="text-green-600 flex items-center gap-1"><Check className="w-3 h-3" /> Completed</span>}
                          {lastView.device_type && <span className="flex items-center gap-1"><Monitor className="w-3 h-3" /> {lastView.device_type} · {lastView.browser}</span>}
                          {lastView.ip_address && <span className="flex items-center gap-1">IP: {lastView.ip_address}</span>}
                          {lastView.location_city && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {lastView.location_city}, {lastView.location_region}, {lastView.location_country}</span>}
                          {lastView.exit_slide_title && <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> Exited on: {lastView.exit_slide_title}</span>}
                        </>
                      )}
                      {link.last_opened_at && <span>Last opened: {new Date(link.last_opened_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
                      {link.expires_at && <span className="text-amber-600">Expires: {new Date(link.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
                    </div>
                    {/* Per-session details */}
                    {views.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border">
                        {views.map((v, i) => (
                          <span key={i} className="text-xs px-2 py-0.5 bg-muted rounded" title={`Session ${i + 1}: ${v.opened_at ? new Date(v.opened_at).toLocaleString() : ""}`}>
                            S{i + 1}: {fmtTime(v.total_time_seconds || 0)} · {v.slides_viewed?.length || 0} slides {v.completed ? "✓" : "✗"}
                            {v.device_type && ` · ${v.device_type}`}
                            {v.location_city && ` · ${v.location_city}`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          <StatCard icon={Eye} label="Total Viewers" value={totalViews} color="text-primary" />
          <StatCard icon={TrendingUp} label="Completed" value={completedCount} color="text-green-600" />
          <StatCard icon={Clock} label="Avg Time" value={fmtTime(avgTime)} color="text-amber-600" />
          <StatCard icon={FileText} label="Slides Viewed" value={totalSlidesViewed} color="text-blue-600" />
          <StatCard icon={MousePointerClick} label="Button Clicks" value={totalBtnClicks} color="text-purple-600" />
          <StatCard icon={FileText} label="Form Answers" value={totalFormSubs} color="text-pink-600" />
        </div>

        {/* Daily views chart */}
        {dailyData.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><Calendar className="w-4 h-4 text-muted-foreground" /> Views Over Time</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={dailyData}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill={THEME_PRIMARY} radius={[4, 4, 0, 0]} name="Viewers" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Button clicks */}
          {Object.keys(btnClicks).length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><MousePointerClick className="w-4 h-4 text-muted-foreground" /> Button Clicks</h3>
              <div className="space-y-2">
                {Object.entries(btnClicks).sort((a, b) => b[1] - a[1]).map(([label, count]) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground flex-1 truncate">{label}</span>
                    <div className="flex-1 bg-muted rounded-full h-5 relative">
                      <div className="absolute inset-y-0 left-0 bg-primary rounded-full" style={{ width: `${(count / totalBtnClicks) * 100}%` }} />
                      <span className="absolute inset-0 flex items-center justify-center text-xs font-medium text-white">{count}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Form answer distribution */}
          {Object.keys(formAnswers).length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><FileText className="w-4 h-4 text-muted-foreground" /> Form Answer Distribution</h3>
              <div className="space-y-3">
                {Object.entries(formAnswers).map(([question, answers]) => {
                  const total = Object.values(answers).reduce((a, b) => a + b, 0);
                  const pieData = Object.entries(answers).map(([answer, count]) => ({ name: answer, value: count }));
                  return (
                    <div key={question}>
                      <p className="text-xs font-medium text-muted-foreground mb-1">{question}</p>
                      <div className="flex items-center gap-3">
                        <div className="w-24 h-24">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie data={pieData} cx="50%" cy="50%" innerRadius={20} outerRadius={40} dataKey="value">
                                {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                              </Pie>
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="flex-1 space-y-1">
                          {pieData.map((d, i) => (
                            <div key={d.name} className="flex items-center gap-1.5 text-xs">
                              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                              <span className="flex-1 truncate">{d.name}</span>
                              <span className="font-medium">{d.value} ({Math.round(d.value / total * 100)}%)</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Deck transitions */}
          {Object.keys(transitions).length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><MapIcon className="w-4 h-4 text-muted-foreground" /> Where Viewers Went Next</h3>
              <div className="space-y-2">
                {Object.entries(transitions).sort((a, b) => b[1] - a[1]).map(([deckId, count]) => (
                  <div key={deckId} className="flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <span className="text-xs text-muted-foreground flex-1 truncate">{deckId.slice(0, 8)}...</span>
                    <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full">{count} transitions</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Individual viewer journeys */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><Users className="w-4 h-4 text-muted-foreground" /> Individual Viewer Journeys ({journeys.length})</h3>
          {journeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No viewer journeys recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {journeys.map(j => (
                <div key={j.id} className="border border-border rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-medium">{j.viewer_name || j.viewer_email || "Anonymous"}</span>
                      {j.viewer_email && <span className="text-xs text-muted-foreground ml-2">{j.viewer_email}</span>}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground flex-shrink-0">
                      {j.completed && <span className="text-green-600">✓ Completed</span>}
                      <span>{new Date(j.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="flex items-center gap-1 text-muted-foreground"><Clock className="w-3 h-3" /> {fmtTime(j.total_time_seconds || 0)}</span>
                    <span className="flex items-center gap-1 text-muted-foreground"><FileText className="w-3 h-3" /> {j.total_slides_viewed || 0} slides</span>
                    <span className="flex items-center gap-1 text-muted-foreground"><MapIcon className="w-3 h-3" /> {(j.decks_viewed || []).length} decks</span>
                    <span className="flex items-center gap-1 text-muted-foreground"><MousePointerClick className="w-3 h-3" /> {(j.button_clicks || []).length} clicks</span>
                    <span className="flex items-center gap-1 text-muted-foreground"><FileText className="w-3 h-3" /> {(j.form_submissions || []).length} forms</span>
                  </div>
                  {/* Deck visit path */}
                  {(j.deck_visits || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      {j.deck_visits.map((v, i) => (
                        <span key={i} className="flex items-center gap-1">
                          {i > 0 && <span className="text-muted-foreground/50">→</span>}
                          <span className="text-xs px-1.5 py-0.5 bg-primary/10 text-primary rounded truncate max-w-[100px]">{v.deck_title || v.deck_id.slice(0, 8)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {/* Form answers */}
                  {(j.form_submissions || []).length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {j.form_submissions.map((fs, i) => (
                        <span key={i} className="text-xs px-1.5 py-0.5 bg-muted rounded">
                          {fs.question_label}: <span className="font-medium">{fs.answer}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}