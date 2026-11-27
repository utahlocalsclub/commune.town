import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Shield, Lock, Loader2, Users, Gift, DollarSign, Save, UserPlus, Eye, Bot, Check } from "lucide-react";
import { PLANS, PLAN_DISPLAY_NAMES } from "@/lib/plans";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { ROUTE_ACCESS, PLAN_HIERARCHY, getPlanAccessSummary, ROUTE_LABELS } from "@/lib/accessControl";
import { loadTierConfig } from "@/lib/tierConfig";
import InfoEye from "@/components/InfoEye";
import { ROUTE_INFO } from "@/lib/featureDescriptions";

/**
 * Tier Management — the admin control room for plans:
 *  - Route Tiers: move ANY section between tiers (it applies to every user
 *    on their next page load — and you can move it again anytime).
 *  - Plans & Pricing: edit monthly/annual prices and referral commissions.
 *  - Alpha Waitlist: add people yourself, invite them as real app users,
 *    and track onboarding.
 */
export default function TierManagement() {
  const { user } = useAuth();
  const [tab, setTab] = useState("tiers");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  // route -> minimum plan key
  const [routeTiers, setRouteTiers] = useState({});
  // plan key -> { monthly, annual }
  const [prices, setPrices] = useState({});
  // plan key -> referral commission %
  const [commissions, setCommissions] = useState({});
  const [waitlist, setWaitlist] = useState([]);
  const [newPerson, setNewPerson] = useState({ name: "", email: "", plan_interest: "starter" });
  const [inviting, setInviting] = useState("");
  const cfgIdRef = useRef(null);
  const [eyePlan, setEyePlan] = useState("");
  const [aiAgents, setAiAgents] = useState([]);
  const [aiLocks, setAiLocks] = useState({}); // agentId -> allowed_plans array
  const [savingAi, setSavingAi] = useState(false);

  const isCreatorAdmin = user?.role === "admin" || user?.role === "super_admin" || user?.email === "owner@example.com";

  const load = async () => {
    setLoading(true);
    try {
      const cfg = (await base44.entities.TierConfig.filter({ key: "global" }).catch(() => []))[0];
      if (cfg) {
        cfgIdRef.current = cfg.id;
        setRouteTiers({ ...ROUTE_ACCESS, ...(cfg.route_overrides || {}) });
        setPrices(cfg.plan_prices || {});
        setCommissions(cfg.commission_pcts || {});
      } else {
        setRouteTiers({ ...ROUTE_ACCESS });
      }
      // Seed editable price/commission fields from the current plan values.
      setPrices(prev => {
        const next = { ...prev };
        PLANS.forEach(p => { if (!next[p.key]) next[p.key] = { monthly: p.monthlyPrice, annual: p.annualPrice }; });
        return next;
      });
      setCommissions(prev => {
        const next = { ...prev };
        PLANS.forEach(p => { if (next[p.key] == null) next[p.key] = p.commissionPct; });
        return next;
      });
      const wl = await base44.entities.WaitingList.list("-created_date", 200).catch(() => []);
      setWaitlist(wl || []);
      const agents = await base44.entities.CustomAgent.list("-updated_date", 200).catch(() => []);
      const masters = (agents || []).filter(a => a.is_master);
      setAiAgents(masters);
      setAiLocks(Object.fromEntries(masters.map(a => [a.id, a.allowed_plans || []])));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (isCreatorAdmin) load(); }, []);

  const saveAll = async () => {
    setSaving(true);
    try {
      const payload = { route_overrides: routeTiers, plan_prices: prices, commission_pcts: commissions };
      if (cfgIdRef.current) {
        await base44.entities.TierConfig.update(cfgIdRef.current, payload);
      } else {
        const rec = await base44.entities.TierConfig.create({ key: "global", ...payload });
        cfgIdRef.current = rec.id;
      }
      loadTierConfig(true); // apply immediately
      setSavedMsg("Saved — applies to everyone on their next page load.");
      setTimeout(() => setSavedMsg(""), 4000);
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const setRouteTier = (route, planKey) => setRouteTiers(prev => ({ ...prev, [route]: planKey }));

  // AI access locks — click plan chips to lock a default AI to those plans.
  const toggleAiPlanLock = (agentId, planKey) => setAiLocks(prev => ({
    ...prev,
    [agentId]: (prev[agentId] || []).includes(planKey)
      ? (prev[agentId] || []).filter(x => x !== planKey)
      : [...(prev[agentId] || []), planKey],
  }));

  const saveAiLocks = async () => {
    setSavingAi(true);
    try {
      const updates = aiAgents
        .filter(a => JSON.stringify(aiLocks[a.id] || []) !== JSON.stringify(a.allowed_plans || []))
        .map(a => ({ id: a.id, allowed_plans: aiLocks[a.id] || [] }));
      if (updates.length) await base44.entities.CustomAgent.bulkUpdate(updates);
      setSavedMsg("AI access locks saved — applies to every user on their next page load.");
      setTimeout(() => setSavedMsg(""), 4000);
    } catch (err) {
      alert(err?.message || "Save failed");
    } finally { setSavingAi(false); }
  };

  // Drag-drop: dropping a section chip onto a tier column moves that section
  // to that tier. Same change the selects used to make — just drag instead.
  const onDragEnd = (result) => {
    const { destination, draggableId } = result;
    if (!destination || destination.droppableId === routeTiers[draggableId]) return;
    setRouteTier(draggableId, destination.droppableId);
  };

  // Group routes by their CURRENT tier for a readable layout.
  const routesByTier = {};
  Object.entries(routeTiers).forEach(([route, plan]) => {
    if (!routesByTier[plan]) routesByTier[plan] = [];
    routesByTier[plan].push(route);
  });

  const addPerson = async () => {
    const email = newPerson.email.trim();
    if (!email) { alert("Enter an email address."); return; }
    try {
      const rec = await base44.entities.WaitingList.create({
        email,
        name: newPerson.name.trim() || undefined,
        plan_interest: newPerson.plan_interest,
        source: "admin_add",
      });
      setWaitlist(prev => [rec, ...prev]);
      setNewPerson({ name: "", email: "", plan_interest: "starter" });
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || "Couldn't add them");
    }
  };

  const invitePerson = async (w) => {
    setInviting(w.id);
    try {
      await base44.users.inviteUser(w.email, "user");
      await base44.entities.WaitingList.update(w.id, { status: "invited" });
      setWaitlist(prev => prev.map(x => x.id === w.id ? { ...x, status: "invited" } : x));
    } catch (err) {
      alert(err?.response?.data?.error || err?.message || "Invite failed");
    } finally {
      setInviting("");
    }
  };

  const updateWaitlistStatus = async (id, status) => {
    try {
      await base44.entities.WaitingList.update(id, { status });
      setWaitlist(prev => prev.map(w => w.id === id ? { ...w, status } : w));
    } catch (err) {
      console.error(err);
    }
  };

  if (!isCreatorAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <Lock className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">You don't have access to this page.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-syne font-bold flex items-center gap-2">
              <Shield className="w-7 h-7 text-primary" /> Tier & Access Management
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Move sections between tiers, set plan prices and commissions, and manage the Alpha Tester waitlist.</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border">
          <button onClick={() => setTab("tiers")} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === "tiers" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            <Lock className="w-4 h-4 inline mr-1.5" /> Route Tiers
          </button>
          <button onClick={() => setTab("pricing")} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === "pricing" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            <DollarSign className="w-4 h-4 inline mr-1.5" /> Plans & Pricing
          </button>
          <button onClick={() => setTab("waitlist")} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === "waitlist" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            <Users className="w-4 h-4 inline mr-1.5" /> Alpha Waitlist ({waitlist.length})
          </button>
          <button onClick={() => setTab("ai")} className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === "ai" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            <Bot className="w-4 h-4 inline mr-1.5" /> AI Access
          </button>
        </div>

        {savedMsg && (
          <div className="bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 text-sm px-3 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">{savedMsg}</div>
        )}

        {/* Route Tiers — move any section to any tier, anytime */}
        {tab === "tiers" && (
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <div>
                <h3 className="font-syne font-bold text-sm">Which tier gets each section</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Drag each section into the tier that gets it — higher tiers inherit everything below them. Changes apply to every user on their next page load — and you can move things again anytime.</p>
              </div>
              <button onClick={saveAll} disabled={saving} className="flex items-center gap-1.5 bg-primary text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save Changes
              </button>
            </div>
            <DragDropContext onDragEnd={onDragEnd}>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {PLANS.map(p => (
                  <Droppable droppableId={p.key} key={p.key}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`rounded-lg border-2 ${p.color} p-2 min-h-[200px] transition-all ${snapshot.isDraggingOver ? "ring-2 ring-primary/50" : ""}`}
                      >
                        <div className="text-center mb-2 pb-1.5 border-b border-border/60 relative">
                          <span className="text-lg block">{p.icon}</span>
                          <p className="text-[11px] font-bold">{p.name}</p>
                          <p className="text-[9px] text-muted-foreground">{(routesByTier[p.key] || []).length} sections</p>
                          <button onClick={() => setEyePlan(eyePlan === p.key ? "" : p.key)} title="What this plan can (and can't) access"
                            className="absolute top-0 right-0 p-1 text-muted-foreground hover:text-primary rounded">
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {eyePlan === p.key && (
                            <div className="absolute top-7 right-0 z-50 w-64 bg-card border border-border rounded-xl shadow-2xl p-3 text-left">
                              <div className="flex items-center justify-between mb-1.5">
                                <p className="text-xs font-semibold">{p.name} gets…</p>
                                <button onClick={() => setEyePlan("")} className="text-muted-foreground hover:text-foreground text-xs">✕</button>
                              </div>
                              {(() => {
                                const { unlocked, locked } = getPlanAccessSummary(p.key, routeTiers);
                                return (
                                  <>
                                    <div className="max-h-36 overflow-y-auto space-y-1 mb-2">
                                      {unlocked.map(u => (
                                        <p key={u.route} className="flex items-center gap-1.5 text-[11px]"><Check className="w-3 h-3 text-green-500 flex-shrink-0" />{u.label}</p>
                                      ))}
                                    </div>
                                    {locked.length > 0 && (
                                      <>
                                        <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">Locked on {p.name}</p>
                                        <div className="max-h-28 overflow-y-auto space-y-1">
                                          {locked.map(u => (
                                            <p key={u.route} className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Lock className="w-3 h-3 flex-shrink-0" />{u.label} <span className="text-[9px]">({PLAN_DISPLAY_NAMES[u.requiredPlan] || u.requiredPlan})</span></p>
                                          ))}
                                        </div>
                                      </>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                        {(routesByTier[p.key] || []).sort().map((route, idx) => (
                          <Draggable draggableId={route} index={idx} key={route}>
                            {(prov) => (
                              <div
                                ref={prov.innerRef}
                                {...prov.draggableProps}
                                {...prov.dragHandleProps}
                                className="bg-card border border-border rounded-md px-2 py-1.5 mb-1.5 text-[11px] font-medium shadow-sm cursor-grab active:cursor-grabbing hover:border-primary/40 flex items-center justify-between gap-1"
                                title={`${route} — drag to another tier`}
                              >
                                <span className="truncate">{route}</span>
                                <InfoEye description={ROUTE_INFO[route] || ""} title={ROUTE_LABELS[route] || route} />
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                        {(routesByTier[p.key] || []).length === 0 && !snapshot.isDraggingOver && (
                          <p className="text-[10px] text-muted-foreground/60 text-center pt-4">Drop sections here</p>
                        )}
                      </div>
                    )}
                  </Droppable>
                ))}
              </div>
            </DragDropContext>
          </div>
        )}

        {/* Plans & Pricing — editable prices + commissions */}
        {tab === "pricing" && (
          <div className="bg-card rounded-xl border border-border p-4 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-syne font-bold text-sm flex items-center gap-2"><DollarSign className="w-4 h-4 text-primary" /> Plan prices & referral commissions</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Edit the monthly and annual prices and the referral commission each plan pays. Applies across the site — pricing pages, checkout, and referral payouts.</p>
              </div>
              <button onClick={saveAll} disabled={saving} className="flex items-center gap-1.5 bg-primary text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save Changes
              </button>
            </div>
            <div className="space-y-2">
              {PLANS.map(p => (
                <div key={p.key} className={`rounded-lg border-2 ${p.color} p-3 flex items-center gap-3 flex-wrap`}>
                  <span className="text-xl w-8">{p.icon}</span>
                  <span className="font-syne font-bold text-sm w-16">{p.name}</span>
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    $ <input type="number" min="0" step="1" value={prices[p.key]?.monthly ?? 0}
                      onChange={(e) => setPrices(prev => ({ ...prev, [p.key]: { ...(prev[p.key] || {}), monthly: e.target.value } }))}
                      className="w-16 px-2 py-1 bg-background border border-border rounded-lg text-foreground text-sm" /> /mo
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    $ <input type="number" min="0" step="1" value={prices[p.key]?.annual ?? 0}
                      onChange={(e) => setPrices(prev => ({ ...prev, [p.key]: { ...(prev[p.key] || {}), annual: e.target.value } }))}
                      className="w-16 px-2 py-1 bg-background border border-border rounded-lg text-foreground text-sm" /> /mo annual
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground ml-auto">
                    <Gift className="w-3.5 h-3.5" /> commission
                    <input type="number" min="0" max="100" step="1" value={commissions[p.key] ?? 0}
                      onChange={(e) => setCommissions(prev => ({ ...prev, [p.key]: e.target.value }))}
                      className="w-16 px-2 py-1 bg-background border border-border rounded-lg text-foreground text-sm" /> %
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Access — lock default AIs to specific plans */}
        {tab === "ai" && (
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <div>
                <h3 className="font-syne font-bold text-sm">Which plans get each AI</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Click plan chips to lock a default AI to those plans. No chips selected = every plan gets it. Admins always have access to every AI.</p>
              </div>
              <button onClick={saveAiLocks} disabled={savingAi} className="flex items-center gap-1.5 bg-primary text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
                {savingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save Changes
              </button>
            </div>
            <div className="space-y-2">
              {aiAgents.map(a => (
                <div key={a.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-border flex-wrap">
                  <div className="w-7 h-7 rounded-full overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                    {a.headshot_url ? <img src={a.headshot_url} alt="" className="w-full h-full object-cover" /> : <Bot className="w-4 h-4 text-muted-foreground" />}
                  </div>
                  <div className="min-w-[120px]">
                    <p className="text-xs font-semibold">{a.name}</p>
                    <p className="text-[10px] text-muted-foreground capitalize">{a.department || "general"}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 flex-1">
                    {PLANS.map(p => (
                      <button key={p.key} onClick={() => toggleAiPlanLock(a.id, p.key)}
                        className={`text-[10px] px-2 py-1 rounded-md font-medium border transition-colors ${(aiLocks[a.id] || []).includes(p.key) ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {aiAgents.length === 0 && <p className="text-xs text-muted-foreground">No default AIs found.</p>}
            </div>
          </div>
        )}

        {/* Alpha Waitlist — add + invite */}
        {tab === "waitlist" && (
          <div className="space-y-4">
            <div className="bg-card rounded-xl border border-border p-4">
              <h3 className="font-syne font-bold text-sm flex items-center gap-2 mb-2"><UserPlus className="w-4 h-4 text-primary" /> Add someone to the waitlist</h3>
              <div className="flex gap-2 flex-wrap">
                <input value={newPerson.name} onChange={(e) => setNewPerson(p => ({ ...p, name: e.target.value }))} placeholder="Name" className="flex-1 min-w-[140px] px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                <input value={newPerson.email} onChange={(e) => setNewPerson(p => ({ ...p, email: e.target.value }))} placeholder="Email address" className="flex-1 min-w-[180px] px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                <select value={newPerson.plan_interest} onChange={(e) => setNewPerson(p => ({ ...p, plan_interest: e.target.value }))} className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
                  {PLANS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
                </select>
                <button onClick={addPerson} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Add</button>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              {waitlist.length === 0 ? (
                <div className="p-12 text-center">
                  <Users className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">No waitlist entries yet — add someone above.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 border-b border-border">
                      <tr className="text-left text-xs text-muted-foreground uppercase">
                        <th className="px-3 py-2">Email</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Interested In</th>
                        <th className="px-3 py-2">Joined</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {waitlist.map((w) => (
                        <tr key={w.id} className="border-b border-border hover:bg-muted/30">
                          <td className="px-3 py-2 font-medium">{w.email}</td>
                          <td className="px-3 py-2 text-muted-foreground">{w.name || "—"}</td>
                          <td className="px-3 py-2"><span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">{PLAN_DISPLAY_NAMES[w.plan_interest] || w.plan_interest}</span></td>
                          <td className="px-3 py-2 text-xs text-muted-foreground">{w.created_date ? new Date(w.created_date).toLocaleDateString() : "—"}</td>
                          <td className="px-3 py-2">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              w.status === "waiting" ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/30 dark:text-yellow-400" :
                              w.status === "invited" ? "bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400" :
                              w.status === "onboarded" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400" :
                              "bg-muted text-muted-foreground"
                            }`}>{w.status}</span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              {w.status === "waiting" && (
                                <button onClick={() => invitePerson(w)} disabled={inviting === w.id} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded hover:bg-primary/20 disabled:opacity-50 flex items-center gap-1">
                                  {inviting === w.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />} Invite
                                </button>
                              )}
                              {w.status === "invited" && (
                                <button onClick={() => updateWaitlistStatus(w.id, "onboarded")} className="text-xs px-2 py-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 rounded hover:bg-emerald-200">Onboard</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}