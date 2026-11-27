import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { FileText, Users, Trash2, Zap, AudioLines, History, NotebookPen, BrainCircuit, Repeat } from "lucide-react";
import AILoopsTab from "@/components/aihub/loops/AILoopsTab";
import CallNotesArchive from "@/components/aihub/CallNotesArchive";
import AutonomyTab from "@/components/aihub/AutonomyTab";
import AITasks from "./AITasks";
import FileLibraryTab from "../components/aihub/FileLibraryTab";
import UserDataTab from "../components/aihub/UserDataTab";
import TrashTab from "../components/aihub/TrashTab";
import WorkforceTab from "@/components/aihub/WorkforceTab";
import VoiceToolsTab from "@/components/aihub/VoiceToolsTab";
import VoiceLogTab from "@/components/aihub/VoiceLogTab";

const TABS = [
  { id: "autonomy", label: "Autonomy", icon: BrainCircuit },
  { id: "workforce", label: "AI Workforce", icon: Users },
  { id: "tasks", label: "AI Tasks", icon: Zap },
  { id: "loops", label: "AI Loops", icon: Repeat },
  { id: "voicestudio", label: "Voice Studio", icon: AudioLines },
  { id: "voicelog", label: "Voice Log", icon: History },
  { id: "callnotes", label: "Call Notes", icon: NotebookPen },
  { id: "files", label: "File Library", icon: FileText },
  { id: "trash", label: "Trash", icon: Trash2 },
  { id: "userdata", label: "User Data", icon: Users },
];

export default function AIHub() {
  const { user } = useAuth();
  const [tab, setTab] = useState("workforce");
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAgents = async () => {
    try {
      const data = await base44.entities.CustomAgent.list("-sort_order", 200);
      setAgents(data || []);
    } catch (err) {
      console.error("Error loading agents:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAgents(); }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-syne font-bold">AI Tools</h1>
          <p className="text-muted-foreground mt-0.5">Manage your AI workforce — every AI on the site — plus training files and user AI data.</p>
        </div>

        {/* Tabs + New Agent button */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-1 bg-muted rounded-xl p-1">
            {TABS.map(t => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t.id ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

        </div>

        {/* Content */}
        {tab === "autonomy" && <AutonomyTab />}
        {tab === "workforce" && <WorkforceTab agents={agents} loading={loading} onReload={loadAgents} userRole={user?.role} />}
        {tab === "tasks" && <AITasks embedded />}
        {tab === "loops" && <AILoopsTab agents={agents} />}
        {tab === "voicestudio" && <VoiceToolsTab />}
        {tab === "voicelog" && <VoiceLogTab />}
        {tab === "callnotes" && <CallNotesArchive />}
        {tab === "files" && <FileLibraryTab agents={agents} onReload={loadAgents} />}
        {tab === "trash" && <TrashTab />}
        {tab === "userdata" && <UserDataTab />}
      </div>

    </div>
  );
}