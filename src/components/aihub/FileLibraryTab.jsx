import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { canUserAccessAgent } from "@/lib/activeAgents";
import { isUserAdmin, getUserPlan } from "@/lib/accessControl";
import { FileText, Eye, Download, Trash2, Loader2 } from "lucide-react";
import { useSignedUrl } from "@/lib/privateMedia";

export default function FileLibraryTab({ agents, onReload }) {
  const { user } = useAuth();
  const [deleting, setDeleting] = useState("");

  // Access gate — an AI's training files, videos, and photos are only visible
  // to whoever can access that AI (private / specific users / admins-only /
  // locked plans & teams). Admins see everything.
  const visibleAgents = (agents || []).filter(a =>
    canUserAccessAgent(a, { userId: user?.id, isAdmin: isUserAdmin(user), userPlan: getUserPlan(user), userTeamId: user?.team_id })
  );

  // Collect all files from all agents
  const allFiles = [];
  visibleAgents.forEach(agent => {
    (agent.training_file_urls || []).forEach(url => {
      allFiles.push({ url, agentName: agent.name, category: "training" });
    });
    (agent.shared_file_urls || []).forEach(url => {
      allFiles.push({ url, agentName: agent.name, category: "shared" });
    });
  });

  // Also include built-in agents' shared files
  const builtinFiles = [];
  visibleAgents.forEach(agent => {
    if (agent.builtin_id === "jarvis" || agent.name === "Jarvis") {
      (agent.training_file_urls || []).forEach(url => {
        builtinFiles.push({ url, agentName: "Jarvis", category: "training" });
      });
    }
  });

  const combined = [...builtinFiles, ...allFiles];

  const getFileName = (url) => {
    try { return decodeURIComponent(url.split("/").pop().split("?")[0]); } catch { return "file"; }
  };

  const isImage = (url) => url.match(/\.(jpg|jpeg|png|gif|webp)/i);

  const handleDelete = async (url, agentName) => {
    if (!confirm("Remove this file from the agent?")) return;
    setDeleting(url);
    try {
      const agent = visibleAgents.find(a => a.name === agentName);
      if (!agent) return;
      const updatedTraining = (agent.training_file_urls || []).filter(u => u !== url);
      const updatedShared = (agent.shared_file_urls || []).filter(u => u !== url);
      await base44.entities.CustomAgent.update(agent.id, {
        training_file_urls: updatedTraining,
        shared_file_urls: updatedShared,
      });
      onReload();
    } catch (err) {
      console.error("Error deleting file:", err);
    } finally {
      setDeleting("");
    }
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center gap-2 mb-1">
        <FileText className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-syne font-bold">File Library</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">All training files across all agents. View, download, or delete.</p>

      {combined.length === 0 ? (
        <div className="text-center py-12">
          <FileText className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">No files uploaded yet</p>
          <p className="text-xs text-muted-foreground mt-1">Upload files from any agent's edit modal.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {combined.map((file, i) => (
            <LibraryFileRow key={i} file={file} deleting={deleting} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One library row — private files open and preview through a signed link. */
function LibraryFileRow({ file, deleting, onDelete }) {
  const signed = useSignedUrl(file.url);
  const name = (() => { try { return decodeURIComponent(file.url.split("/").pop().split("?")[0]); } catch { return "file"; } })();
  const img = (signed || file.url).match(/\.(jpg|jpeg|png|gif|webp)/i);
  return (
    <div className="flex items-center gap-3 p-3 border border-border rounded-xl hover:bg-muted/30 transition-colors">
      <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 bg-muted">
        {img && signed ? <img src={signed} alt="" className="w-full h-full object-cover rounded-lg" /> : <FileText className="w-5 h-5 text-muted-foreground" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{name}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{file.agentName}</span>
          <span>·</span>
          <span>{file.category}</span>
        </div>
      </div>
      <a href={signed || "#"} target="_blank" rel="noreferrer" className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg" title="Preview">
        <Eye className="w-4 h-4" />
      </a>
      <a href={signed || "#"} download className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg" title="Download">
        <Download className="w-4 h-4" />
      </a>
      <button
        onClick={() => onDelete(file.url, file.agentName)}
        disabled={deleting === file.url}
        className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg"
        title="Delete"
      >
        {deleting === file.url ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
      </button>
    </div>
  );
}