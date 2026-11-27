import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Plus, Search, MoreVertical, Edit2, Trash2, Users } from "lucide-react";

export default function Groups() {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");

  useEffect(() => {
    const loadGroups = async () => {
      try {
        const data = await ws.list("ContactGroup", "-updated_date", 100);
        setGroups(data || []);
      } catch (err) {
        console.error("Error loading groups:", err);
      } finally {
        setLoading(false);
      }
    };
    loadGroups();
  }, [ws.isTeamMode]);

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    try {
      const created = await ws.create("ContactGroup", {
        name: newGroupName,
        description: newGroupDesc,
        contact_ids: [],
        files: [],
        automation_ids: []
      });
      setGroups([created, ...groups]);
      setNewGroupName("");
      setNewGroupDesc("");
      setShowNewGroup(false);
    } catch (err) {
      console.error("Error creating group:", err);
    }
  };

  const handleDeleteGroup = async (id) => {
    if (confirm("Delete this group? Contacts will not be deleted.")) {
      try {
        await ws.delete("ContactGroup", id);
        setGroups(groups.filter(g => g.id !== id));
      } catch (err) {
        console.error("Error deleting group:", err);
      }
    }
  };

  const filtered = groups.filter(g =>
    g.name?.toLowerCase().includes(searchTerm) ||
    g.description?.toLowerCase().includes(searchTerm)
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-syne font-bold">Contact Groups</h1>
            <p className="text-muted-foreground text-sm mt-1">{filtered.length} groups</p>
          </div>
          <button
            onClick={() => setShowNewGroup(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" /> New Group
          </button>
        </div>

        {/* New Group Modal */}
        {showNewGroup && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
            <div className="bg-card rounded-2xl shadow-2xl max-w-sm w-full border border-border p-6 space-y-4">
              <h2 className="text-lg font-syne font-bold">Create New Group</h2>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Group Name</label>
                  <input
                    value={newGroupName}
                    onChange={e => setNewGroupName(e.target.value)}
                    placeholder="e.g. Tech Companies, VIP Leads..."
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Description (Optional)</label>
                  <textarea
                    value={newGroupDesc}
                    onChange={e => setNewGroupDesc(e.target.value)}
                    placeholder="What's this group for?"
                    rows={2}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowNewGroup(false)}
                  className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateGroup}
                  disabled={!newGroupName.trim()}
                  className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="bg-card p-4 rounded-xl border border-border">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <input
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search groups..."
              className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {/* Groups Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(group => (
            <div key={group.id} className="bg-card rounded-xl border border-border p-4 space-y-3 hover:shadow-lg transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="font-syne font-bold text-foreground">{group.name}</h3>
                  {group.description && (
                    <p className="text-xs text-muted-foreground mt-1">{group.description}</p>
                  )}
                </div>
                <button
                  onClick={() => handleDeleteGroup(group.id)}
                  className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-colors flex-shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Users className="w-3.5 h-3.5" />
                <span>{group.contact_ids?.length || 0} contacts</span>
              </div>

              <button
                onClick={() => navigate(`/groups/${group.id}`)}
                className="w-full px-3 py-2 bg-muted rounded-lg text-sm font-medium hover:bg-muted/80 transition-colors"
              >
                View & Manage
              </button>
            </div>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-12 bg-muted/10 rounded-xl">
            <p className="text-muted-foreground">No groups yet. Create one to get started!</p>
          </div>
        )}
      </div>
    </div>
  );
}