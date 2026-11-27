import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { X, Sparkles, Loader2, Plus, BarChart3, List, Layout, FileText, Link2, Trophy, Code } from "lucide-react";

const CARD_TYPES = [
  { type: "kpi_row", label: "KPI Stats", icon: Layout, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30", desc: "Display key metrics as stat cards (contacts, pipeline value, tasks, etc.)" },
  { type: "chart", label: "Chart", icon: BarChart3, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30", desc: "Visualize data as a bar, line, or pie chart from any entity" },
  { type: "list", label: "Record List", icon: List, color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/30", desc: "Show a list of records from any entity (contacts, activities, deals)" },
  { type: "ai_briefing", label: "AI Insight", icon: FileText, color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30", desc: "AI-generated text insight, summary, or briefing based on your data" },
  { type: "quick_links", label: "Quick Links", icon: Link2, color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30", desc: "Navigation shortcuts to other pages in the app" },
  { type: "ranking", label: "Ranking", icon: Trophy, color: "text-yellow-500", bg: "bg-yellow-50 dark:bg-yellow-950/30", desc: "Ranked list of items by a metric (e.g., top deals by value)" },
  { type: "custom", label: "Custom / AI", icon: Code, color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-950/30", desc: "Free-form content — HTML, embedded iframe, games, or AI-generated content" },
];

export default function CreateCardModal({ onCreated, onClose }) {
  const [selectedType, setSelectedType] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [useAI, setUseAI] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!selectedType || !title.trim()) return;
    setLoading(true);
    try {
      let config = {};
      let aiPrompt = "";

      if (useAI && description.trim()) {
        aiPrompt = description.trim();
        const res = await invokeAi({
          prompt: `You are generating a dashboard card configuration for a sales CRM app called Commune.town.

Available entities and their key fields:
- Contact: name, email, phone, company, pipeline_phase (New/Called/Interested/Meeting Set/Proposal/Negotiation/Won/Lost), priority, source, tags, call_count, created_date
- Activity: type (call/email/meeting/whatsapp/note/task/sms), subject, description, status (planned/completed/overdue/cancelled), channel, contact_id, contact_name, due_date, created_date
- TodoItem: title, status (pending/completed), priority, due_date, contact_id, contact_name, created_date
- CalendarEvent: title, type (Appointment/Call/Meeting/Task/Reminder/Demo), date, time, status (scheduled/completed/cancelled), contact_id, contact_name, priority, created_date
- Opportunity: name, expected_value, status (opportunity/won/lost), pipeline_stage, probability, contact_id, contact_name, board, created_date, updated_date
- Deck: title, total_views, status, created_date, updated_date
- EmailTriage: subject, from_email, from_name, category (real/newsletter/promo/notification), is_important, meeting_request, urgency, handled, received_at
- Automation: name, trigger, status (active/paused), category, enrolled_count, completed_count, created_date

Card type: ${selectedType}
Card title: ${title}
User's description of what they want: ${description}

Generate a "config" object for this card. The config should specify how to fetch and display the data:
- For kpi_row: { entity (e.g. "Contact"), stats: [{ label, query (mongo filter object), aggregation ("count"|"sum"), field (for sum) }] }
- For list: { entity, query (mongo filter object, empty {} for all), sort (e.g. "-created_date"), limit (number), displayFields (array of field names to show), linkPattern (optional, e.g. "/add-lead?id={{id}}") }
- For chart: { entity, query, groupBy (field name to group by), chartType ("bar"|"line"|"pie"), aggregation ("count"|"sum"), valueField (for sum) }
- For ai_briefing: { content (the insight text, or leave empty to generate at runtime), dataSource (entity name for context) }
- For quick_links: { links: [{ label, to (route path), icon (emoji) }] }
- For ranking: { entity, query, sort, limit, displayFields, scoreField (field to show as score/value) }
- For custom: { content (HTML string) or embedUrl (URL to iframe) }

Return ONLY the config object.`,
          response_json_schema: {
            type: "object",
            properties: {
              entity: { type: "string" },
              stats: { type: "array" },
              query: { type: "object" },
              sort: { type: "string" },
              limit: { type: "number" },
              displayFields: { type: "array" },
              linkPattern: { type: "string" },
              groupBy: { type: "string" },
              chartType: { type: "string" },
              aggregation: { type: "string" },
              valueField: { type: "string" },
              content: { type: "string" },
              embedUrl: { type: "string" },
              dataSource: { type: "string" },
              links: { type: "array" },
              scoreField: { type: "string" },
            }
          }
        });
        config = res || {};
      } else {
        // Basic config for manual creation
        if (selectedType === "kpi_row") config = { entity: "Contact", stats: [{ label: title, query: {}, aggregation: "count" }] };
        else if (selectedType === "list") config = { entity: "Contact", query: {}, sort: "-created_date", limit: 10, displayFields: ["name", "email"] };
        else if (selectedType === "chart") config = { entity: "Contact", query: {}, groupBy: "pipeline_phase", chartType: "bar", aggregation: "count" };
        else if (selectedType === "ai_briefing") config = { content: "", dataSource: "Contact" };
        else if (selectedType === "quick_links") config = { links: [{ label: "Dashboard", to: "/", icon: "📊" }] };
        else if (selectedType === "ranking") config = { entity: "Opportunity", query: { status: "opportunity" }, sort: "-expected_value", limit: 5, displayFields: ["name"], scoreField: "expected_value" };
        else if (selectedType === "custom") config = { content: `<p>${title}</p>` };
      }

      const section = {
        id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: selectedType,
        title: title.trim(),
        config,
        ai_prompt: aiPrompt,
        col_span: selectedType === "kpi_row" || selectedType === "quick_links" ? 8 : 4,
        row_span: 1,
      };
      onCreated(section);
    } catch (e) {
      alert("Failed to create card: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5 text-primary" />
            <h3 className="font-syne font-bold">Create New Card</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Card Type</label>
            <div className="grid grid-cols-2 gap-2">
              {CARD_TYPES.map(ct => (
                <button
                  key={ct.type}
                  onClick={() => setSelectedType(ct.type)}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all ${selectedType === ct.type ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
                >
                  <div className={`w-8 h-8 rounded-lg ${ct.bg} flex items-center justify-center flex-shrink-0`}>
                    <ct.icon className={`w-4 h-4 ${ct.color}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{ct.label}</p>
                    <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">{ct.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Card Title *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g., Top 5 Open Deals" className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Description (what data should this card show?)</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="e.g., Show my top 5 open deals by expected value, with contact name and stage" className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={useAI} onChange={e => setUseAI(e.target.checked)} className="w-4 h-4 rounded" />
            <span className="text-sm flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-primary" /> Generate data config with AI</span>
          </label>
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm hover:bg-muted">Cancel</button>
          <button onClick={handleCreate} disabled={!selectedType || !title.trim() || loading} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create Card
          </button>
        </div>
      </div>
    </div>
  );
}