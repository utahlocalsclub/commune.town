import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Users, Mail, Loader2, Check, X, UserPlus, Shield, Activity, MessageSquare, Phone, Trash2, Crown, TrendingUp, Building2, ArrowLeftRight, User as UserIcon } from "lucide-react";
import { useWorkspace } from "@/lib/WorkspaceContext";
import CreateTeamModal from "@/components/team/CreateTeamModal";
import InviteMemberModal from "@/components/team/InviteMemberModal";
import RolePermissionsMatrix from "@/components/team/RolePermissionsMatrix";

export default function TeamPage() {
  const { user } = useAuth();
  const { workspace, team: userTeam, switchWorkspace, isTeamMode } = useWorkspace();
  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [teamData, setTeamData] = useState(null);
  const [activeTab, setActiveTab] = useState("members");

  useEffect(() => {
    loadTeam();
  }, []);

  const loadTeam = async () => {
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "get_my_team" });
      if (res.data?.team) {
        setTeam(res.data.team);
        if (res.data.team.team_lead_id === user.id) {
          loadTeamData(res.data.team.id);
        }
      }
    } catch (err) {
      console.error("Error loading team:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadTeamData = async (teamId) => {
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "get_team_data", team_id: teamId });
      if (res.data) {
        setTeamData(res.data);
      }
    } catch (err) {
      console.error("Error loading team data:", err);
    }
  };

  const handleCreateTeam = async (name, workspaceType) => {
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "create_team", team_name: name, workspace_type: workspaceType });
      if (res.data?.team) {
        setTeam(res.data.team);
        setShowCreate(false);
        loadTeamData(res.data.team.id);
      }
    } catch (err) {
      alert(err?.response?.data?.error || "Failed to create team");
    }
  };

  const handleInvite = async (payload) => {
    const res = await base44.functions.invoke("teamManagement", payload);
    if (res.data?.success) {
      setTeam(prev => ({ ...prev, pending_invites: res.data.invites }));
    }
    return res.data;
  };

  const handleRemoveMember = async (memberId) => {
    if (!confirm("Remove this member from the team?")) return;
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "remove_member", team_id: team.id, member_id: memberId });
      if (res.data?.success) {
        setTeam(prev => ({ ...prev, member_ids: res.data.member_ids, member_emails: res.data.member_emails }));
        loadTeamData(team.id);
      }
    } catch (err) { alert("Failed to remove member"); }
  };

  const handleRoleChange = async (memberId, newRole) => {
    try {
      await base44.functions.invoke("teamManagement", { action: "update_member_role", team_id: team.id, member_id: memberId, new_role: newRole });
      loadTeamData(team.id);
    } catch (err) { alert("Failed to update role"); }
  };

  const handleAcceptInvite = async (code) => {
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "accept_invite", referral_code: code });
      if (res.data?.success) {
        loadTeam();
      }
    } catch (err) {
      alert(err?.response?.data?.error || "Failed to accept invite");
    }
  };

  // Accept or decline a pending join-by-name request
  const handleJoinRequest = async (requestUserId, approve) => {
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "respond_join_request", team_id: team.id, request_user_id: requestUserId, approve });
      if (res.data?.success) {
        loadTeam();
      }
    } catch (err) {
      alert(err?.response?.data?.error || "Failed to respond to request");
    }
  };

  // Check for referral code in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref && user && !team && !loading) {
      // Check if this is a team invite (SHQ- prefix)
      if (ref.startsWith("SHQ-")) {
        if (confirm("You've been invited to join a team! Would you like to accept?")) {
          handleAcceptInvite(ref);
        }
      }
    }
  }, [user, team, loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const isTeamLead = team?.team_lead_id === user.id;

  // PERSONAL workspace: NO team information here at all — not the name, not
  // the members, not the invite link. Team management lives entirely inside
  // the Team workspace so the two can never leak into each other.
  if (!isTeamMode) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-6">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <h1 className="text-3xl font-syne font-bold flex items-center gap-2"><Users className="w-7 h-7 text-primary" /> Team</h1>
            <p className="text-muted-foreground mt-1">Team tools live in your separate Team workspace.</p>
          </div>
          <div className="bg-card border border-border rounded-2xl p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <Building2 className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-xl font-syne font-bold mb-2">You're in your Personal workspace</h2>
            <p className="text-muted-foreground text-sm mb-6 max-w-md mx-auto">
              Members, invites, roles, and the team activity feed are only visible inside the Team workspace — completely walled off from your personal data, and your personal data never appears there.
            </p>
            <button onClick={() => switchWorkspace("team")} className="inline-flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl text-sm font-medium hover:bg-primary/90">
              <ArrowLeftRight className="w-4 h-4" /> Open Team Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }

  // No team yet
  if (!team) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-6">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <h1 className="text-3xl font-syne font-bold flex items-center gap-2"><Users className="w-7 h-7 text-primary" /> Team</h1>
            <p className="text-muted-foreground mt-1">Create a team to invite members, share data, and collaborate.</p>
          </div>

          <div className="bg-card border border-border rounded-2xl p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <UserPlus className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-xl font-syne font-bold mb-2">Start Your Team</h2>
            <p className="text-muted-foreground text-sm mb-6 max-w-md mx-auto">As a team leader, you can invite members, share your database, and track who's doing what across the site. Choose how to set up your team workspace.</p>
            <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl text-sm font-medium hover:bg-primary/90">
              <UserPlus className="w-4 h-4" /> Create Team
            </button>
          </div>
        </div>

        {showCreate && <CreateTeamModal onClose={() => setShowCreate(false)} onCreate={handleCreateTeam} />}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-syne font-bold flex items-center gap-2">
              <Users className="w-7 h-7 text-primary" /> {team.name}
            </h1>
            <p className="text-muted-foreground mt-1">
              {isTeamLead ? "Team Lead" : "Team Member"} · {(team.member_ids || []).length} member{(team.member_ids || []).length !== 1 ? "s" : ""}
            </p>
          </div>
          {isTeamLead && (
            <button onClick={() => setShowInvite(true)} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-primary/90">
              <UserPlus className="w-4 h-4" /> Invite Member
            </button>
          )}
        </div>

        {/* Workspace context — makes it obvious WHICH workspace you're in and
            that team data is fully separate from personal data. */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold flex items-center gap-1.5">
                {workspace === "team" ? <Building2 className="w-4 h-4 text-primary" /> : <UserIcon className="w-4 h-4 text-primary" />}
                You're in your {workspace === "team" ? "TEAM" : "PERSONAL"} workspace
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {workspace === "team"
                  ? "Only this team's data is shown — your personal contacts, activities, decks and connections stay in your Personal workspace."
                  : "This is your private workspace. The team's shared workspace is completely separate from everything you see here."}
              </p>
            </div>
            {userTeam && (
              <button onClick={() => { switchWorkspace(workspace === "team" ? "personal" : "team"); }} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-primary text-white hover:bg-primary/90 flex-shrink-0">
                <ArrowLeftRight className="w-3.5 h-3.5" /> Switch to {workspace === "team" ? "Personal" : "Team"} Workspace
              </button>
            )}
          </div>
        </div>

        {/* Referral code */}
        {isTeamLead && (
          <div className="bg-gradient-to-r from-primary to-primary/70 rounded-2xl p-6 text-white">
            <div className="flex items-center gap-2 mb-2">
              <Mail className="w-4 h-4" />
              <span className="text-sm text-white/80 font-medium">Team Invite Link</span>
            </div>
            <p className="font-mono font-bold text-lg break-all">{window.location.origin}?ref={team.referral_code}</p>
            <p className="text-xs text-white/70 mt-2">Share this link with team members. They'll be added to your team when they sign up.</p>
          </div>
        )}

        {/* Tabs */}
        {isTeamLead && (
          <div className="flex gap-1 bg-muted rounded-xl p-1 w-fit">
            <button onClick={() => setActiveTab("members")} className={`px-4 py-2 rounded-lg text-sm font-medium ${activeTab === "members" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Members</button>
            <button onClick={() => setActiveTab("activity")} className={`px-4 py-2 rounded-lg text-sm font-medium ${activeTab === "activity" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Activity Log</button>
            <button onClick={() => setActiveTab("ai")} className={`px-4 py-2 rounded-lg text-sm font-medium ${activeTab === "ai" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>AI Data</button>
            <button onClick={() => setActiveTab("permissions")} className={`px-4 py-2 rounded-lg text-sm font-medium ${activeTab === "permissions" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Roles & Permissions</button>
          </div>
        )}

        {/* Members Tab */}
        {(!isTeamLead || activeTab === "members") && (
          <div className="bg-card border border-border rounded-2xl p-6">
            <h2 className="text-lg font-syne font-bold mb-4">Team Members</h2>
            <div className="space-y-2">
              {(team.member_emails || []).map((email, i) => {
                const member = teamData?.members?.find(m => m.email === email);
                const memberId = team.member_ids?.[i];
                const isLead = memberId === team.team_lead_id;
                return (
                  <div key={i} className="flex items-center gap-3 p-3 border border-border rounded-xl">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <span className="text-primary font-semibold text-sm">{email.charAt(0).toUpperCase()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{member?.full_name || email}</p>
                      <p className="text-xs text-muted-foreground truncate">{email}</p>
                    </div>
                    {isLead ? (
                      <span className="flex items-center gap-1 text-xs px-2 py-1 bg-amber-100 text-amber-700 rounded-full font-medium"><Crown className="w-3 h-3" /> Leader</span>
                    ) : isTeamLead ? (
                      <div className="flex items-center gap-2">
                        <select value={member?.role || "team_member"} onChange={e => handleRoleChange(memberId, e.target.value)} className="text-xs px-2 py-1 bg-background border border-border rounded-lg focus:outline-none">
                          <option value="team_member">Team Member</option>
                          <option value="team_captain">Team Captain</option>
                          <option value="team_leader">Team Leader</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button onClick={() => handleRemoveMember(memberId)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    ) : (
                      <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded-full font-medium capitalize">{(member?.role || "team_member").replace(/_/g, " ")}</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Pending invites */}
            {isTeamLead && (team.pending_invites || []).filter(i => i.status === "pending").length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase mb-2">Pending Invites</h3>
                <div className="space-y-2">
                  {(team.pending_invites || []).filter(i => i.status === "pending").map((invite, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 border border-dashed border-border rounded-xl">
                      {invite.phone && !invite.email ? <Phone className="w-4 h-4 text-muted-foreground" /> : <Mail className="w-4 h-4 text-muted-foreground" />}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{invite.email || invite.phone}</p>
                        <p className="text-xs text-muted-foreground">Invited {new Date(invite.invited_at).toLocaleDateString()} · {invite.role || "team_member"}</p>
                      </div>
                      <span className="text-xs px-2 py-1 bg-amber-100 text-amber-700 rounded-full font-medium">Pending</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Join Requests — people who asked to join BY NAME (pending until the lead accepts) */}
            {isTeamLead && (team.join_requests || []).filter(r => r.status === "pending").length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase mb-2">Join Requests</h3>
                <div className="space-y-2">
                  {(team.join_requests || []).filter(r => r.status === "pending").map((r, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 border border-dashed border-border rounded-xl">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <span className="text-primary font-semibold text-sm">{(r.name || r.email || "?").charAt(0).toUpperCase()}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.name || r.email}</p>
                        <p className="text-xs text-muted-foreground truncate">{r.email}</p>
                        <p className="text-[11px] text-muted-foreground">Requested {new Date(r.requested_at).toLocaleDateString()}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button onClick={() => handleJoinRequest(r.user_id, true)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90"><Check className="w-3 h-3" /> Accept</button>
                        <button onClick={() => handleJoinRequest(r.user_id, false)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted"><X className="w-3 h-3" /> Decline</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Activity Log Tab */}
        {isTeamLead && activeTab === "activity" && (
          <div className="bg-card border border-border rounded-2xl p-6">
            <h2 className="text-lg font-syne font-bold mb-4 flex items-center gap-2"><Activity className="w-5 h-5 text-primary" /> Team Activity</h2>
            <p className="text-sm text-muted-foreground mb-4">See who did what across the site.</p>
            {(!teamData?.auditLogs || teamData.auditLogs.length === 0) ? (
              <p className="text-center text-muted-foreground py-8">No activity recorded yet</p>
            ) : (
              <div className="space-y-2">
                {teamData.auditLogs.map(log => (
                  <div key={log.id} className="flex items-start gap-3 p-3 border border-border rounded-xl">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-primary font-semibold text-xs">{log.user_name?.charAt(0) || log.user_email?.charAt(0) || "U"}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm"><span className="font-medium">{log.user_name || log.user_email}</span> <span className="text-muted-foreground">{log.details || log.action}</span></p>
                      <p className="text-xs text-muted-foreground">{new Date(log.created_date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                    {log.entity_type && <span className="text-xs px-2 py-1 bg-muted rounded-full text-muted-foreground">{log.entity_type}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* AI Data Tab */}
        {isTeamLead && activeTab === "ai" && (
          <div className="bg-card border border-border rounded-2xl p-6">
            <h2 className="text-lg font-syne font-bold mb-4 flex items-center gap-2"><MessageSquare className="w-5 h-5 text-primary" /> Team AI Data</h2>
            <p className="text-sm text-muted-foreground mb-4">Each member's AI conversations and learning profiles.</p>
            {(!teamData?.memberAIData || Object.keys(teamData.memberAIData).length === 0) ? (
              <p className="text-center text-muted-foreground py-8">No AI data yet</p>
            ) : (
              <div className="space-y-4">
                {Object.entries(teamData.memberAIData).map(([email, aiData]) => (
                  <div key={email} className="border border-border rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium text-sm">{email}</p>
                      <span className="text-xs text-muted-foreground">{aiData.length} agent(s)</span>
                    </div>
                    {aiData.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No AI conversations yet</p>
                    ) : (
                      <div className="space-y-2">
                        {aiData.map(d => (
                          <div key={d.id} className="flex items-center gap-3 p-2 bg-muted/30 rounded-lg">
                            <span className="text-xs font-medium">{d.agent_name}</span>
                            <span className="text-xs text-muted-foreground">{d.messages_sent || 0} msgs</span>
                            <span className="text-xs text-muted-foreground">{d.photos_uploaded || 0} photos</span>
                            {d.communication_style && <span className="text-xs italic text-muted-foreground truncate flex-1">"{d.communication_style}"</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Roles & Permissions Tab */}
        {isTeamLead && activeTab === "permissions" && (
          <RolePermissionsMatrix team={team} />
        )}
      </div>

      {/* Invite modal */}
      {showInvite && <InviteMemberModal team={team} onClose={() => setShowInvite(false)} onInvite={handleInvite} />}
    </div>
  );
}