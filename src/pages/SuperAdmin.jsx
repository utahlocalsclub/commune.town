import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Shield, Search, Eye, Users, Presentation, AlertTriangle, CreditCard, LogIn, Building2 } from "lucide-react";

export default function SuperAdmin() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [userDecks, setUserDecks] = useState([]);
  const [userLeads, setUserLeads] = useState([]);

  const isSuperAdmin = user?.role === "super_admin" || user?.email?.toLowerCase() === "owner@example.com";

  useEffect(() => {
    if (!isSuperAdmin) return;
    Promise.all([
      base44.entities.User.list("-created_date", 200),
      base44.entities.Team.list("-updated_date", 100),
    ]).then(([u, t]) => {
      setUsers(u || []);
      setTeams(t || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [user]);

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <AlertTriangle className="w-16 h-16 text-destructive mb-4" />
        <h1 className="font-syne font-bold text-2xl mb-2">Access Denied</h1>
        <p className="text-muted-foreground">You don't have permission to access this area.</p>
      </div>
    );
  }

  const loadUserData = async (u) => {
    setSelectedUser(u);
    const [decks, leads] = await Promise.all([
      base44.entities.Deck.filter({ created_by: u.email }, "-created_date", 20),
      base44.entities.Lead.filter({ created_by: u.email }, "-created_date", 20),
    ]);
    setUserDecks(decks);
    setUserLeads(leads);
  };

  const filtered = users.filter(u =>
    !search || [u.full_name, u.email, u.company_name].some(f =>
      f?.toLowerCase().includes(search.toLowerCase())
    )
  );

  const roleBadge = (role) => {
    const badges = {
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
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-yellow-500/20 flex items-center justify-center">
          <Shield className="w-5 h-5 text-yellow-500" />
        </div>
        <div>
          <h1 className="text-3xl font-syne font-bold">Super Admin</h1>
          <p className="text-muted-foreground">Full oversight of all users, teams, and billing.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Users", value: users.length, icon: Users },
          { label: "Paid Users", value: users.filter(u => u.plan && u.plan !== "free").length, icon: CreditCard },
          { label: "Teams", value: teams.length, icon: Building2 },
          { label: "Super Admins", value: users.filter(u => u.role === "super_admin" || u.email?.toLowerCase() === "owner@example.com").length, icon: Shield },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-card rounded-2xl p-5 border border-yellow-500/20 shadow-sm">
            <Icon className="w-5 h-5 text-yellow-500 mb-2" />
            <p className="text-2xl font-syne font-bold">{loading ? "—" : value}</p>
            <p className="text-sm text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
        <h3 className="font-semibold mb-3 flex items-center gap-2"><Building2 className="w-4 h-4" /> Teams</h3>
        {teams.length === 0 ? <p className="text-sm text-muted-foreground">No teams created yet</p> : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {teams.map(t => (
              <div key={t.id} className="border border-border rounded-xl p-3">
                <p className="font-medium text-sm">{t.name}</p>
                <p className="text-xs text-muted-foreground">Lead: {t.team_lead_email || "—"}</p>
                <p className="text-xs text-muted-foreground">Members: {(t.member_ids || []).length}</p>
                <p className="text-xs text-muted-foreground">Referral: {t.referral_code || "—"}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search users..."
                className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>
          <div className="overflow-y-auto max-h-[500px] divide-y divide-border">
            {loading ? (
              <div className="p-4 space-y-3">{[1,2,3,4,5].map(i => <div key={i} className="h-14 bg-muted rounded-xl animate-pulse" />)}</div>
            ) : filtered.map(u => (
              <button
                key={u.id}
                onClick={() => loadUserData(u)}
                className={`w-full text-left flex items-center gap-3 p-4 hover:bg-muted/50 transition-colors ${selectedUser?.id === u.id ? "bg-primary/5 border-l-2 border-primary" : ""}`}
              >
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-primary font-semibold text-sm">{u.full_name?.charAt(0) || "?"}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{u.full_name || "Unknown"}</p>
                  <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${
                    u.plan === "unlimited" ? "bg-purple-100 text-purple-700" :
                    u.plan === "pro" ? "bg-blue-100 text-blue-700" :
                    u.plan === "starter" ? "bg-green-100 text-green-700" :
                    "bg-gray-100 text-gray-600"
                  }`}>{u.plan || "free"}</span>
                  {u.role && u.role !== "user" && (
                    <span className={`text-xs px-1.5 py-0.5 rounded font-medium capitalize ${roleBadge(u.role)}`}>{u.role.replace(/_/g, " ")}</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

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
                  onClick={() => alert("Login as user requires backend support — coming soon.")}
                  className="flex items-center gap-1.5 px-3 py-2 bg-yellow-500/20 text-yellow-700 rounded-lg text-xs font-medium hover:bg-yellow-500/30"
                  title="Login as this user"
                >
                  <LogIn className="w-3.5 h-3.5" /> Login As
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  { label: "Plan", value: selectedUser.plan || "free" },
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
          </div>
        ) : (
          <div className="bg-card rounded-2xl border border-border shadow-sm flex items-center justify-center p-12 text-center">
            <div>
              <Eye className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">Select a user to view their account details</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}