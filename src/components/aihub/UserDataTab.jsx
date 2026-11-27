import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Users, Loader2, MessageSquare, Image } from "lucide-react";

export default function UserDataTab() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const data = await base44.asServiceRole.entities.User.list("-created_date", 200);
      setUsers(data || []);
    } catch (err) {
      console.error("Error loading users:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadUserData = async (email) => {
    setLoadingConversations(true);
    setSelectedUser(email);
    try {
      const aiData = await base44.entities.UserAIData.filter({ user_email: email }, "-updated_date", 100);
      setConversations(aiData || []);
    } catch (err) {
      console.error("Error loading AI data:", err);
      setConversations([]);
    } finally {
      setLoadingConversations(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center gap-2 mb-1">
        <Users className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-syne font-bold">User AI Data</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">Review all AI conversations and creations from every member.</p>

      {!selectedUser ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {users.map(u => {
            const totalMsgs = (u.conversation_count || 0);
            const totalPhotos = (u.photos_uploaded || 0);
            return (
              <button
                key={u.id}
                onClick={() => loadUserData(u.email)}
                className="flex items-center gap-3 p-4 border border-border rounded-xl hover:bg-muted/30 hover:border-primary/30 transition-all text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{u.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {totalMsgs} AI msgs - {totalPhotos} photos
                  </p>
                </div>
              </button>
            );
          })}
          {users.length === 0 && (
            <p className="text-muted-foreground text-center py-8 col-span-2">No users found</p>
          )}
        </div>
      ) : (
        <div>
          <button onClick={() => { setSelectedUser(null); setConversations([]); }} className="text-sm text-primary hover:underline mb-4">
            ← Back to users
          </button>
          <h3 className="text-lg font-medium mb-4">{selectedUser}</h3>

          {loadingConversations ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-muted-foreground text-center py-12">No AI conversations found for this user.</p>
          ) : (
            <div className="space-y-3">
              {conversations.map(c => (
                <div key={c.id} className="border border-border rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">{c.agent_name}</span>
                    <span className="text-xs text-muted-foreground">{new Date(c.updated_date).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" /> {c.messages_sent || 0} messages</span>
                    <span className="flex items-center gap-1"><Image className="w-3 h-3" /> {c.photos_uploaded || 0} photos</span>
                  </div>
                  {c.learning_notes && c.learning_notes.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-border">
                      <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">AI Learning</p>
                      {c.learning_notes.slice(-3).map((n, i) => (
                        <p key={i} className="text-xs text-muted-foreground">• {n.note || n.topic}</p>
                      ))}
                    </div>
                  )}
                  {c.communication_style && (
                    <p className="text-xs text-muted-foreground mt-2 italic">Style: {c.communication_style}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}