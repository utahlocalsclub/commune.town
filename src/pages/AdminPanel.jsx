import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Shield, Users, Search, Check, CreditCard, LogIn, Building2, Presentation, Eye, Loader2, Database, Bot, Lock, BarChart3 } from "lucide-react";
import { PLAN_DISPLAY_NAMES } from "@/lib/plans";
import AIUsageStats from "@/components/AIUsageStats";
import TeamAdminCard from "@/components/admin/TeamAdminCard";
import UserAIHistory from "@/components/admin/UserAIHistory";
import CallNotesArchive from "@/components/aihub/CallNotesArchive";
import MasterAgentModal from "@/components/aihub/MasterAgentModal";
import { isUserAdmin } from "@/lib/accessControl";

const PLAN_OPTIONS = [
  { value: "free", label: "Free" },
  { value: "starter", label: "Bronze" },
  { value: "pro", label: "Silver" },
  { value: "unlimited", label: "Gold" },
  { value: "team", label: "Team" },
];

const ROLE_OPTIONS = [
  { value: "user", label: "User" },
  { value: "team_member", label: "Team Member" },
  { value: "team_captain", label: "Team Captain" },
  { value: "team_leader", label: "Team Leader" },
  { value: "admin", label: "Admin" },
];

const ADMIN_EMAIL = "owner@example.com";

export default function AdminPanel() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userDecks, setUserDecks] = useState([]);
  const [userLeads, setUserLeads] = useState([]);
  const [loginAsLoading, setLoginAsLoading] = useState(false);
  const [loginAsResult, setLoginAsResult] = useState(null);
  const [auditing, setAuditing] = useState(false);
  const [audit, setAudit] = useState(null);
  const [aiAgents, setAiAgents] = useState([]);
  const [editingAgent, setEditingAgent] = useState(null);

  const isAdmin = user?.role === "admin" || user?.email === ADMIN_EMAIL || user?.role === "super_admin";

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([
      base44.entities.User.list("-created_date", 200),
      base44.entities.Team.list("-updated_date", 100),
      base44.entities.CustomAgent.list("-updated_date", 200).catch(() => []),
    ]).then(([u, t, a]) => {
      setUsers(u || []);
      setTeams(t || []);
      setAiAgents((a || []).filter(x => x.is_master));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [isAdmin]);

  const updatePlan = async (userId, plan) => {
    setSaving(userId);
    await base44.entities.User.update(userId, { plan });
    setUsers(u => u.map(x => x.id === userId ? { ...x, plan } : x));
    setSaving(null);
    setSavedId(userId);
    setTimeout(() => setSavedId(null), 1500);
  };

  const updateRole = async (userId, role) => {
    setSaving(userId + "_role");
    await base44.entities.User.update(userId, { role });
    setUsers(u => u.map(x => x.id === userId ? { ...x, role } : x));
    setSaving(null);
    setSavedId(userId + "_role");
    setTimeout(() => setSavedId(null), 1500);
  };

  const runAudit = async () => {
    setAuditing(true);
    try {
      const res = await base44.functions.invoke("migrate-data", { action: "audit" });
      setAudit(res.data);
    } catch (err) {
      setAudit({ error: err?.response?.data?.error || err.message });
    } finally { setAuditing(false); }
  };

  const reloadTeams = () => {
    base44.entities.Team.list("-updated_date", 100).then(t => setTeams(t || [])).catch(() => {});
  };

  const loadUserData = async (u) => {
    setSelectedUser(u);
    const [decks, leads] = await Promise.all([
      base44.entities.Deck.filter({ created_by: u.email }, "-created_date", 20).catch(() => []),
      base44.entities.Lead.filter({ created_by: u.email }, "-created_date", 20).catch(() => []),
    ]);
    setUserDecks(decks);
    setUserLeads(leads);
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
        <Shield className="w-16 h-16 text-muted-foreground/30" />
        <h2 className="font-syne font-bold text-xl">Access Denied</h2>
        <p className="text-muted-foreground">You don't have permission to view this page.</p>
      </div>
    );
  }

  const filtered = users.filter(u =>
    !search ||
    u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  const roleBadge = (role) => {
    const badges = {
      admin: "bg-red-100 text-red-700",
      super_admin: "bg-red-100 text-red-700",
      team_leader: "bg-purple-100 text-purple-700",
      team_captain: "bg-blue-100 text-blue-700",
      team_member: "bg-green-100 text-green-700",
      user: "bg-gray-100 text-gray-600",
    };
    return badges[role] || badges.user;
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-yellow-500/10 flex items-center justify-center">
          <Shield className="w-6 h-6 text-yellow-600" />
        </div>
        <div>
          <h1 className="text-3xl font-syne font-bold">Admin Panel</h1>
          <p className="text-muted-foreground mt-0.5">Full oversight — manage users, roles, plans, teams, and billing.</p>
        </div>
        <Link to="/admin/site-analytics" className="ml-auto flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary/10 text-primary text-sm font-medium hover:bg-primary/20 transition-colors flex-shrink-0">
          <BarChart3 className="w-4 h-4" /> Site Analytics
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Users", value: users.length, icon: Users },
          { label: "Paid Users", value: users.filter(u => u.plan && u.plan !== "free").length, icon: CreditCard },
          { label: "Teams", value: teams.length, icon: Building2 },
          { label: "Admins", value: users.filter(u => u.role === "admin" || u.role === "super_admin" || u.email === ADMIN_EMAIL).length, icon: Shield },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-card border border-border rounded-2xl p-4">
            <Icon className="w-5 h-5 text-yellow-500 mb-2" />
            <p className="text-2xl font-bold">{loading ? "—" : value}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      {/* Data Ownership & Access Audit */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
        <h3 className="font-semibold mb-2 flex items-center gap-2"><Database className="w-4 h-4 text-yellow-600" /> Data Ownership &amp; Access Audit</h3>
        <p className="text-sm text-muted-foreground mb-1">Who owns every record — and whether your admin access covers it.</p>
        <p className="text-xs text-muted-foreground mb-3 bg-muted/50 rounded-lg px-3 py-2">
          Record ownership (who created it) is stamped permanently by the platform — it can't be reassigned, even by an admin, and that's a security feature. You don't need it reassigned: your admin access already lets you see and edit every record below, no matter who created it. The audit proves it.
        </p>
        <button onClick={runAudit} disabled={auditing} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-yellow-500 text-white text-sm font-medium hover:bg-yellow-600 disabled:opacity-50">
          {auditing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
          Run Access Audit
        </button>
        {audit && (
          <div className="bg-muted/50 rounded-xl p-4 mt-3">
            {audit.error ? (
              <p className="text-sm text-destructive">{audit.error}</p>
            ) : (
              <>
                <p className="text-xs font-semibold mb-2">Audited as: {audit.target_user?.email}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-muted-foreground uppercase border-b border-border">
                        <th className="px-2 py-1.5">Entity</th>
                        <th className="px-2 py-1.5">Total</th>
                        <th className="px-2 py-1.5">Yours</th>
                        <th className="px-2 py-1.5">Others'</th>
                        <th className="px-2 py-1.5">Owned by</th>
                        <th className="px-2 py-1.5">Your access</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {Object.entries(audit.results || {}).map(([entity, r]) => (
                        <tr key={entity}>
                          <td className="px-2 py-1.5 font-medium">{entity}</td>
                          <td className="px-2 py-1.5">{r.total}{r.truncated ? "+" : ""}</td>
                          <td className="px-2 py-1.5">{r.owned_by_admin}</td>
                          <td className="px-2 py-1.5">{r.foreign}</td>
                          <td className="px-2 py-1.5 text-muted-foreground truncate max-w-[220px]" title={(r.owners || []).map(o => `${o.email} (${o.count})`).join(", ")}>
                            {(r.owners || []).length ? r.owners.map(o => `${o.email} (${o.count})`).join(", ") : "—"}
                          </td>
                          <td className="px-2 py-1.5">
                            {r.error ? <span className="text-red-500">Error</span> :
                              r.foreign === 0 ? <span className="text-muted-foreground">all yours</span> :
                              r.access === "full" ? <span className="text-green-600 flex items-center gap-1"><Check className="w-3 h-3" /> full</span> :
                              <span className="text-red-500">limited — {r.access}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* AI Access Locks — which plans/teams can use each default AI */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
        <h3 className="font-semibold mb-2 flex items-center gap-2"><Bot className="w-4 h-4 text-yellow-600" /> AI Access Locks</h3>
        <p className="text-sm text-muted-foreground mb-3">Lock any default AI to specific plans or teams — users outside the lock never see it. Admins always have access.</p>
        {aiAgents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No default AIs found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  <th className="px-3 py-2">AI</th>
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Plan lock</th>
                  <th className="px-3 py-2">Team lock</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {aiAgents.map(a => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 font-medium">
                      <span className="flex items-center gap-2">
                        {a.headshot_url ? <img src={a.headshot_url} alt="" className="w-6 h-6 rounded-full object-cover" /> : <Bot className="w-4 h-4 text-muted-foreground" />}
                        {a.name}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground capitalize">{a.department || "general"}</td>
                    <td className="px-3 py-2 text-xs">
                      {a.allowed_plans?.length ? a.allowed_plans.map(p => PLAN_DISPLAY_NAMES[p] || p).join(", ") : <span className="text-muted-foreground">All plans</span>}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {a.allowed_team_ids?.length ? `${a.allowed_team_ids.length} team${a.allowed_team_ids.length > 1 ? "s" : ""}` : <span className="text-muted-foreground">All users</span>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => setEditingAgent(a)} className="text-xs px-2.5 py-1.5 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 font-medium">Edit access</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {editingAgent && (
          <div className="fixed inset-0 z-50">
            <MasterAgentModal
              agent={editingAgent}
              existingAgents={aiAgents}
              onClose={() => setEditingAgent(null)}
              onSaved={() => {
                setEditingAgent(null);
                base44.entities.CustomAgent.list("-updated_date", 200).then(a => setAiAgents((a || []).filter(x => x.is_master))).catch(() => {});
              }}
            />
          </div>
        )}
      </div>

      {/* Teams overview */}
      {teams.length > 0 && (
        <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
          <h3 className="font-semibold mb-3 flex items-center gap-2"><Building2 className="w-4 h-4" /> Teams</h3>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {teams.map(t => (
              <TeamAdminCard key={t.id} team={t} users={users} onChanged={reloadTeams} />
            ))}
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search users by name or email..."
          className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Users table */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">User</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Plan</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Role</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr><td colSpan={4} className="p-4 space-y-2">{[1,2,3,4,5].map(i => <div key={i} className="h-10 bg-muted rounded-xl animate-pulse" />)}</td></tr>
                ) : filtered.map(u => (
                  <tr key={u.id} className={`hover:bg-muted/30 transition-colors cursor-pointer ${selectedUser?.id === u.id ? "bg-primary/5 border-l-2 border-primary" : ""} ${u.email === ADMIN_EMAIL ? "bg-yellow-50/30" : ""}`} onClick={() => loadUserData(u)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary font-semibold text-sm">
                          {u.full_name?.charAt(0) || "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium truncate">{u.full_name || "—"}</p>
                          <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                        </div>
                        {u.email === ADMIN_EMAIL && (
                          <span className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-full font-medium flex-shrink-0">Owner</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      {isUserAdmin(u) ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-yellow-100 text-yellow-700 whitespace-nowrap" title="The admin role automatically has every plan's capabilities — plus more.">
                          <Lock className="w-3 h-3" /> Admin · All Access
                        </span>
                      ) : (
                        <select
                          value={u.plan || "free"}
                          onChange={e => updatePlan(u.id, e.target.value)}
                          disabled={saving === u.id}
                          className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none capitalize cursor-pointer"
                        >
                          {PLAN_OPTIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <select
                        value={u.role || "user"}
                        onChange={e => updateRole(u.id, e.target.value)}
                        disabled={saving === u.id + "_role" || u.email === ADMIN_EMAIL}
                        className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none cursor-pointer"
                      >
                        {ROLE_OPTIONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {savedId === u.id || savedId === u.id + "_role" ? (
                        <span className="flex items-center gap-1 text-xs text-green-600"><Check className="w-3.5 h-3.5" /> Saved</span>
                      ) : saving === u.id || saving === u.id + "_role" ? (
                        <span className="text-xs text-muted-foreground">Saving...</span>
                      ) : (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${roleBadge(u.role)}`}>{(u.role || "user").replace(/_/g, " ")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && !loading && (
              <div className="text-center py-10 text-muted-foreground">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No users found.</p>
              </div>
            )}
          </div>
        </div>

        {/* User detail panel */}
        {selectedUser ? (
          <div className="space-y-4">
            <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <span className="text-primary font-syne font-bold text-xl">{selectedUser.full_name?.charAt(0)}</span>
                </div>
                <div className="flex-1">
                  <h2 className="font-syne font-bold text-xl">{selectedUser.full_name}</h2>
                  <p className="text-sm text-muted-foreground">{selectedUser.email}</p>
                  <p className="text-xs text-muted-foreground">{selectedUser.company_name}</p>
                </div>
                <button
                  onClick={async () => {
                    setLoginAsLoading(true);
                    try {
                      const res = await base44.functions.invoke("teamManagement", { action: "login_as_user", target_user_id: selectedUser.id });
                      if (res.data?.success) {
                        setLoginAsResult(res.data.target_user);
                        alert(`Login As initiated for ${res.data.target_user.full_name || res.data.target_user.email}.\n\nNote: True session impersonation requires platform-level support. This action has been logged for audit purposes.`);
                      }
                    } catch (err) {
                      alert("Failed: " + (err?.response?.data?.error || err.message));
                    } finally {
                      setLoginAsLoading(false);
                    }
                  }}
                  disabled={loginAsLoading}
                  className="flex items-center gap-1.5 px-3 py-2 bg-yellow-500/20 text-yellow-700 rounded-lg text-xs font-medium hover:bg-yellow-500/30 disabled:opacity-50"
                  title="Login as this user (audited)"
                >
                  {loginAsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />} Login As
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  { label: "Plan", value: isUserAdmin(selectedUser) ? "Admin — All Access" : (PLAN_DISPLAY_NAMES[selectedUser.plan] || selectedUser.plan || "free") },
                  { label: "Role", value: (selectedUser.role || "user").replace(/_/g, " ") },
                  { label: "Team", value: selectedUser.team_id ? "Yes" : "No" },
                  { label: "Referral Code", value: selectedUser.referral_code || "None" },
                  { label: "Referred By", value: selectedUser.referred_by || "—" },
                  { label: "Plan Expires", value: selectedUser.plan_expires_at ? new Date(selectedUser.plan_expires_at).toLocaleDateString() : "—" },
                  { label: "Phone", value: selectedUser.phone || "—" },
                  { label: "Member Since", value: new Date(selectedUser.created_date).toLocaleDateString() },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-muted rounded-xl p-3">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="font-medium capitalize mt-0.5">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
              <h3 className="font-semibold mb-3 flex items-center gap-2"><Presentation className="w-4 h-4" />Their Decks ({userDecks.length})</h3>
              {userDecks.length === 0 ? <p className="text-sm text-muted-foreground">No decks yet</p> : (
                <div className="space-y-2">
                  {userDecks.map(d => (
                    <div key={d.id} className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted">
                      <span className="font-medium truncate">{d.title}</span>
                      <span className="text-muted-foreground text-xs">{d.total_views || 0} views</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
              <h3 className="font-semibold mb-3 flex items-center gap-2"><Users className="w-4 h-4" />Their Leads ({userLeads.length})</h3>
              {userLeads.length === 0 ? <p className="text-sm text-muted-foreground">No leads yet</p> : (
                <div className="space-y-2">
                  {userLeads.map(l => (
                    <div key={l.id} className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted">
                      <span className="font-medium">{l.name || l.email || "Unknown"}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${l.completed_deck ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                        {l.completed_deck ? "Completed" : "In progress"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <UserAIHistory user={selectedUser} />
          </div>
        ) : (
          <div className="bg-card rounded-2xl border border-border shadow-sm flex items-center justify-center p-12 text-center">
            <div>
              <Eye className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">Select a user to view their full account details</p>
            </div>
          </div>
        )}
      </div>

      {/* Call Notes — all users' saved call notes */}
      <div className="bg-card border border-border rounded-xl p-4">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-1"><Bot className="w-5 h-5 text-primary" /> Call Notes</h2>
        <p className="text-xs text-muted-foreground mb-3">Every call note saved by every user's AI (notes mode + the phone's Call Notes app).</p>
        <CallNotesArchive />
      </div>

      {/* AI Activity — all users */}
      <AIUsageStats adminMode />
    </div>
  );
}