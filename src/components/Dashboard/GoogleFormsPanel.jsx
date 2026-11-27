import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { FileText, Loader2, ExternalLink, Users, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function GoogleFormsPanel() {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [counts, setCounts] = useState({});

  const load = async () => {
    setLoading(true); setError("");
    try {
      const res = await base44.functions.invoke("googleForms", { action: "list" });
      const list = res.data?.forms || [];
      setForms(list);
      // Fetch response counts in parallel (best-effort)
      const results = await Promise.all((list || []).slice(0, 8).map(async (f) => {
        try {
          const r = await base44.functions.invoke("googleForms", { action: "responses", formId: f.id });
          return [f.id, (r.data?.responses || []).length];
        } catch { return [f.id, null]; }
      }));
      setCounts(Object.fromEntries(results));
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load forms");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-syne font-bold text-lg flex items-center gap-2"><FileText className="w-5 h-5 text-primary" /> Google Forms</h2>
        <Link to="/forms" className="flex items-center gap-1 text-sm text-primary hover:underline">Manage <ArrowRight className="w-3.5 h-3.5" /></Link>
      </div>

      {error && <div className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg mb-3">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
      ) : forms.length === 0 ? (
        <div className="text-center py-8">
          <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No forms yet.</p>
          <Link to="/forms" className="text-sm text-primary mt-2 inline-block hover:underline">Create your first form</Link>
        </div>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {forms.slice(0, 6).map(f => (
            <div key={f.id} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-accent/40 transition-colors">
              <img src={f.iconLink || "https://ssl.gstatic.com/docs/doclist/images/mediatype/icon_1_forms_x128.png"} alt="" className="w-8 h-8 flex-shrink-0" onError={(e) => e.target.style.display = "none"} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{f.name}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Users className="w-3 h-3" /> {counts[f.id] != null ? `${counts[f.id]} responses` : "—"}
                </p>
              </div>
              <a href={f.webViewLink} target="_blank" rel="noreferrer" className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg" title="Open in Google Forms">
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}