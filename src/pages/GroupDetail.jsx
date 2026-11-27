import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { ArrowLeft, Plus, X, File, Folder, Trash2, Users } from "lucide-react";

export default function GroupDetail() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [group, setGroup] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [allContacts, setAllContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddContacts, setShowAddContacts] = useState(false);
  const [selectedContacts, setSelectedContacts] = useState(new Set());

  useEffect(() => {
    const loadData = async () => {
      try {
        const [groupData, allContactsData] = await Promise.all([
          ws.filter("ContactGroup", { id: groupId }),
          ws.list("Contact", "-last_activity", 500)
        ]);
        
        if (groupData?.[0]) {
          const g = groupData[0];
          setGroup(g);
          const groupContacts = allContactsData.filter(c => g.contact_ids?.includes(c.id));
          setContacts(groupContacts);
          setAllContacts(allContactsData);
        }
      } catch (err) {
        console.error("Error loading:", err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [groupId, ws.isTeamMode]);

  const handleAddContacts = async () => {
    if (selectedContacts.size === 0) return;
    try {
      const newContactIds = [...(group.contact_ids || []), ...selectedContacts];
      await ws.update("ContactGroup", groupId, {
        contact_ids: [...new Set(newContactIds)]
      });
      
      const updatedGroup = { ...group, contact_ids: [...new Set(newContactIds)] };
      setGroup(updatedGroup);
      setContacts(allContacts.filter(c => updatedGroup.contact_ids.includes(c.id)));
      setShowAddContacts(false);
      setSelectedContacts(new Set());
    } catch (err) {
      console.error("Error adding contacts:", err);
    }
  };

  const handleRemoveContact = async (contactId) => {
    try {
      const updated = (group.contact_ids || []).filter(id => id !== contactId);
      await ws.update("ContactGroup", groupId, { contact_ids: updated });
      setGroup({ ...group, contact_ids: updated });
      setContacts(contacts.filter(c => c.id !== contactId));
    } catch (err) {
      console.error("Error removing contact:", err);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Group not found</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/groups")}
            className="p-1.5 hover:bg-muted rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-3xl font-syne font-bold">{group.name}</h1>
            {group.description && (
              <p className="text-muted-foreground text-sm mt-1">{group.description}</p>
            )}
          </div>
        </div>

        {/* Tabs/Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Members */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-border p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-syne font-bold flex items-center gap-2">
                <Users className="w-5 h-5" /> Members ({contacts.length})
              </h2>
              <button
                onClick={() => setShowAddContacts(true)}
                className="flex items-center gap-2 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            {showAddContacts && (
              <div className="bg-muted/30 p-4 rounded-lg space-y-3 border border-border">
                <h3 className="text-sm font-semibold">Select contacts to add</h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {allContacts
                    .filter(c => !group.contact_ids?.includes(c.id))
                    .map(contact => (
                      <label key={contact.id} className="flex items-center gap-2 text-sm p-2 hover:bg-background rounded cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedContacts.has(contact.id)}
                          onChange={e => {
                            const updated = new Set(selectedContacts);
                            if (e.target.checked) updated.add(contact.id);
                            else updated.delete(contact.id);
                            setSelectedContacts(updated);
                          }}
                          className="w-4 h-4"
                        />
                        <span>{contact.company || contact.name}</span>
                      </label>
                    ))}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setShowAddContacts(false);
                      setSelectedContacts(new Set());
                    }}
                    className="flex-1 px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddContacts}
                    disabled={selectedContacts.size === 0}
                    className="flex-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
                  >
                    Add ({selectedContacts.size})
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {contacts.map(contact => (
                <div key={contact.id} className="flex items-center justify-between p-3 bg-muted/20 rounded-lg border border-border hover:border-primary/30 transition-colors">
                  <div
                    onClick={() => navigate(`/add-lead?id=${contact.id}`)}
                    className="flex-1 cursor-pointer"
                  >
                    <p className="text-sm font-medium">{contact.company || contact.name}</p>
                    {contact.company && contact.is_company === false && (
                      <p className="text-xs text-muted-foreground">{contact.name}</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-0.5">{contact.phone || contact.email}</p>
                  </div>
                  <button
                    onClick={() => handleRemoveContact(contact.id)}
                    className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-colors flex-shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {contacts.length === 0 && !showAddContacts && (
              <p className="text-center py-8 text-muted-foreground text-sm">No contacts in this group yet</p>
            )}
          </div>

          {/* Files & Automations */}
          <div className="space-y-4">
            {/* Files Section */}
            <div className="bg-card rounded-xl border border-border p-4 space-y-3">
              <h3 className="text-sm font-syne font-bold flex items-center gap-2">
                <File className="w-4 h-4" /> Files
              </h3>
              <div className="space-y-2 text-xs">
                {group.files?.length > 0 ? (
                  group.files.map((file, i) => (
                    <div key={i} className="flex items-center justify-between p-2 bg-muted/20 rounded border border-border/50">
                      <span className="truncate">{file.name}</span>
                      <button className="text-muted-foreground hover:text-destructive text-xs">×</button>
                    </div>
                  ))
                ) : (
                  <p className="text-muted-foreground">No files yet</p>
                )}
              </div>
              <button className="w-full px-3 py-2 border border-border rounded-lg text-xs font-medium hover:bg-muted transition-colors">
                + Add File
              </button>
            </div>

            {/* Automations Section */}
            <div className="bg-card rounded-xl border border-border p-4 space-y-3">
              <h3 className="text-sm font-syne font-bold">Automations</h3>
              <p className="text-xs text-muted-foreground">
                Set up automations to automatically trigger actions for this group's contacts
              </p>
              <button className="w-full px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors">
                + Add Automation
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}