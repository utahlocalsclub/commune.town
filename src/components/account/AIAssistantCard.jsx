import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Bot, Sparkles, ExternalLink } from "lucide-react";

// Live info card for the site's main AI assistant. It reads the SAME workforce
// record the AI runs on — rename her, change her title or mission in AI
// Workforce, and every section using this card updates automatically.
export default function AIAssistantCard() {
  const [agent, setAgent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    base44.entities.CustomAgent.list("-updated_date", 100)
      .then(list => { if (active) setAgent((list || []).find(a => a.builtin_id === "naomi") || null); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const name = agent?.name || "Naomi";

  return (
    <div className="bg-gradient-to-br from-purple-500/5 to-primary/5 rounded-2xl p-5 border border-purple-500/20 space-y-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-400 to-purple-500 flex items-center justify-center flex-shrink-0 overflow-hidden">
          {agent?.headshot_url ? <img src={agent.headshot_url} alt={name} className="w-full h-full object-cover" /> : <Bot className="w-5 h-5 text-white" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-purple-500" /> Your AI Assistant</p>
          <p className="text-xs text-muted-foreground">{loading ? "Loading…" : `${name}${agent?.job_title ? ` — ${agent.job_title}` : ""}`}</p>
        </div>
        <Link to="/workforce" className="flex items-center gap-1 text-xs text-primary hover:underline flex-shrink-0" title="Edit name, title & abilities">
          Customize <ExternalLink className="w-3 h-3" />
        </Link>
      </div>
      {agent?.mission && <p className="text-xs text-muted-foreground leading-relaxed">{agent.mission}</p>}
      <p className="text-[11px] text-muted-foreground/70">This card always shows her current name and abilities — changes made in AI Workforce appear everywhere automatically.</p>
    </div>
  );
}