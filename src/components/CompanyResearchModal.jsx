import { useState } from "react";
import { X, Loader2, Globe, BarChart3, Zap } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";

export default function CompanyResearchModal({ contact, onClose }) {
  const [loading, setLoading] = useState(false);
  const [research, setResearch] = useState(null);

  const handleResearch = async () => {
    if (!contact.website && !contact.company) {
      alert("Please add a website or company name first");
      return;
    }
    
    setLoading(true);
    try {
      const response = await invokeAi({
        prompt: `Research the company "${contact.company || contact.name}" with website "${contact.website || 'not provided'}". Provide a brief strategic overview including:
1. What type of business they are (industry, services/products)
2. Their marketing presence (are they active in marketing? rating 1-10)
3. Approximate company size/maturity (startup/mid-market/enterprise)
4. Marketing channels they seem to use (social, content, ads, etc.)
5. What they might be looking for (growth, leads, brand awareness, etc.)
6. Overall fit assessment (rating 1-10)
Format as a JSON object with fields: industry, companyType, marketingRating, size, marketingChannels, likelyNeeds, fitRating, summary (2-3 sentences).`,
        response_json_schema: {
          type: "object",
          properties: {
            industry: { type: "string" },
            companyType: { type: "string" },
            marketingRating: { type: "number" },
            size: { type: "string" },
            marketingChannels: { type: "array", items: { type: "string" } },
            likelyNeeds: { type: "array", items: { type: "string" } },
            fitRating: { type: "number" },
            summary: { type: "string" }
          }
        }
      });
      setResearch(response);
    } catch (err) {
      console.error("Research error:", err);
      alert("Failed to research company. Try again with more info.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-syne font-bold">Company Research</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {!research ? (
            <>
              <p className="text-sm text-muted-foreground">
                AI will analyze {contact.website ? "their website" : "their company"} to give you a quick overview of what they do, their marketing presence, and what they might be looking for.
              </p>
              <button
                onClick={handleResearch}
                disabled={loading}
                className="w-full px-4 py-3 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Researching...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Generate Research
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <div className="bg-muted/30 p-4 rounded-xl space-y-3">
                <p className="text-sm font-semibold">{research.summary}</p>
                
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Industry</p>
                    <p className="font-semibold text-foreground">{research.industry}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Company Type</p>
                    <p className="font-semibold text-foreground">{research.companyType}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Size</p>
                    <p className="font-semibold text-foreground">{research.size}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Fit Rating</p>
                    <p className="font-semibold text-foreground">{research.fitRating}/10 ⭐</p>
                  </div>
                </div>

                <div>
                  <p className="text-muted-foreground text-xs mb-1.5">Marketing Presence</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-background rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-primary transition-all"
                        style={{ width: `${research.marketingRating * 10}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold">{research.marketingRating}/10</span>
                  </div>
                </div>

                <div>
                  <p className="text-muted-foreground text-xs mb-1">Channels</p>
                  <div className="flex flex-wrap gap-1">
                    {research.marketingChannels.map((ch, i) => (
                      <span key={i} className="px-2 py-0.5 bg-primary/10 text-primary rounded-full text-xs font-medium">
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-muted-foreground text-xs mb-1">Likely Looking For</p>
                  <div className="flex flex-wrap gap-1">
                    {research.likelyNeeds.map((need, i) => (
                      <span key={i} className="px-2 py-0.5 bg-blue-100/50 text-blue-700 rounded-full text-xs font-medium">
                        {need}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={handleResearch}
                disabled={loading}
                className="w-full px-4 py-2 border border-border text-sm font-medium rounded-xl hover:bg-muted transition-colors"
              >
                {loading ? "Regenerating..." : "Re-research"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}