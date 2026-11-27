import { useState } from "react";
import { X, Loader2, Globe } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";

export default function WebsiteScraperModal({ website, onImport, onClose }) {
  const [loading, setLoading] = useState(false);

  const handleScrape = async () => {
    if (!website) return;
    
    setLoading(true);
    try {
      const response = await invokeAi({
        prompt: `Visit and analyze this website: "${website}"
        Extract from the About/About Us page and Contact page:
        - Company description (what they do, mission, key focus areas)
        - Services/Products offered
        - Contact email
        - Contact phone
        - Team size hint (small, medium, large, enterprise)
        - Industries they serve
        Return as JSON: {description, services: [], email, phone, teamSize, industries: []}
        Only include fields you can find. Leave missing fields as null.`,
        response_json_schema: {
          type: "object",
          properties: {
            description: { type: "string" },
            services: { type: "array", items: { type: "string" } },
            email: { type: "string" },
            phone: { type: "string" },
            teamSize: { type: "string" },
            industries: { type: "array", items: { type: "string" } }
          }
        }
      });

      onImport(response);
      onClose();
    } catch (err) {
      console.error("Scrape error:", err);
      alert("Could not scrape website data. Make sure the URL is valid and accessible.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-syne font-bold">Scrape Website</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-muted/30 p-4 rounded-lg text-sm text-muted-foreground space-y-2">
            <p>📖 Will extract from About & Contact pages:</p>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>Company description & what they do</li>
              <li>Services & products offered</li>
              <li>Contact email & phone</li>
              <li>Team size estimate</li>
              <li>Industries they serve</li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Website
            </p>
            <p className="px-3 py-2 bg-background border border-border rounded-lg text-sm break-all">
              {website}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleScrape}
              disabled={loading}
              className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Scraping...
                </>
              ) : (
                "Extract Data"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}