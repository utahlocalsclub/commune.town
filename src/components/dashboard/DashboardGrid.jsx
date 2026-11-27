import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import {
  Sparkles, GripVertical, Trash2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Pencil,
  Users, DollarSign, CheckCircle, Calendar, Phone, Mail, Eye, Zap, Presentation,
  TrendingUp, Activity as ActivityIcon, Target, Star, AlertCircle, Clock, Settings,
  Copy, Plus, Volume2,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line, CartesianGrid } from "recharts";
import CardEditorModal from "@/components/dashboard/CardEditorModal";
import PipelinePhasesCard from "@/components/dashboard/PipelinePhasesCard";
import FocusCard from "@/components/dashboard/FocusCard";
import TeamFeedCard from "@/components/dashboard/TeamFeedCard";
import ActivityDetailModal from "@/components/ActivityDetailModal";
import { toModalActivity } from "@/hooks/useActivityDetail";
import { saveAsTemplate } from "@/components/dashboard/TemplateManager";
import { PRESET_CARDS } from "@/lib/defaultDashboardSections";
import { countAccurate } from "@/lib/accurateCount";
import { fetchAllRecords } from "@/lib/fetchAllRecords";
import { teamFilterOrUndefined } from "@/lib/teamDataLayer";
import { useWorkspace } from "@/lib/WorkspaceContext";

const COL_SPAN_OPTIONS = [2, 4, 6, 8];
const ROW_SPAN_OPTIONS = [1, 2, 3, 4];
// Rows hug their content (min 170px) so cards never sit in a sea of empty
// space — taller content grows the card naturally, and lists scroll once past
// the card's height.
const ROW_HEIGHT = "minmax(170px, auto)";
const CHART_COLORS = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#ef4444", "#22c55e"];

const ICON_MAP = { Users, DollarSign, CheckCircle, Calendar, Phone, Mail, Eye, Zap, Presentation, TrendingUp, Activity: ActivityIcon, Target, Star, AlertCircle, Clock, Sparkles };

// Gradient accent strip across the top of each card, keyed by section type.
const CARD_ACCENT = {
  kpi_row: "from-sky-500 to-blue-600",
  list: "from-emerald-500 to-teal-600",
  chart: "from-violet-500 to-purple-600",
  ranking: "from-amber-500 to-orange-600",
  ai_briefing: "from-primary to-purple-500",
  quick_links: "from-pink-500 to-rose-500",
  focus: "from-orange-500 to-red-500",
  pipeline_phases: "from-cyan-500 to-blue-600",
  team_feed: "from-indigo-500 to-violet-600",
  custom: "from-slate-400 to-slate-600",
};

function formatValue(val, format) {
  if (val == null) return "—";
  if (format === "currency") {
    if (val >= 1000000) return `$${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `$${(val / 1000).toFixed(0)}k`;
    return `$${val}`;
  }
  // Counts always show the exact number ("2,431"), never a rounded "2k" —
  // the user needs to trust what the key metrics say.
  if (typeof val === "number" && val > 999) return val.toLocaleString();
  return val;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffH = diffMs / 3600000;
    if (diffH < 1) return "just now";
    if (diffH < 24) return `${Math.floor(diffH)}h ago`;
    if (diffH < 48) return "yesterday";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch { return ""; }
}

function getDisplayText(item, fields) {
  if (!fields || !Array.isArray(fields)) return item.name || item.title || item.subject || item.text || "";
  for (const f of fields) {
    if (item[f] != null && item[f] !== "") return String(item[f]);
  }
  return "";
}

export default function DashboardGrid({ dashboard, onUpdated, isDefault = false, onSaveAsCustom, onDoneEdit, sharedData }) {
  const [editMode, setEditMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [editingSection, setEditingSection] = useState(null);
  const [showAddPreset, setShowAddPreset] = useState(false);
  const sections = dashboard?.sections || [];

  if (!sections.length) {
    return (
      <div className="text-center py-20">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/10 to-purple-500/10 flex items-center justify-center mx-auto mb-4">
          <Sparkles className="w-8 h-8 text-primary" />
        </div>
        <h3 className="font-syne font-bold text-lg mb-1">This dashboard is empty</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
          Click "Create Card" to add a card manually, or "Customize" to ask AI to build sections for you.
        </p>
      </div>
    );
  }

  const updateSections = (newSections) => {
    onUpdated({ ...dashboard, sections: newSections });
  };

  const handleDrop = (targetIndex) => {
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null); setDragOverIndex(null); return;
    }
    const newSections = [...sections];
    const [moved] = newSections.splice(draggedIndex, 1);
    newSections.splice(targetIndex, 0, moved);
    setDraggedIndex(null); setDragOverIndex(null);
    updateSections(newSections);
  };

  const moveSection = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= sections.length) return;
    const newSections = [...sections];
    [newSections[index], newSections[newIndex]] = [newSections[newIndex], newSections[index]];
    updateSections(newSections);
  };

  const resizeSection = (index, field, value) => {
    const newSections = sections.map((s, i) => (i === index ? { ...s, [field]: value } : s));
    updateSections(newSections);
  };

  const deleteSection = (index) => {
    if (!confirm("Delete this card?")) return;
    const newSections = sections.filter((_, i) => i !== index);
    updateSections(newSections);
  };

  const duplicateSection = (index) => {
    const orig = sections[index];
    const copy = { ...JSON.parse(JSON.stringify(orig)), id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: `${orig.title || "Card"} (Copy)` };
    const newSections = [...sections];
    newSections.splice(index + 1, 0, copy);
    updateSections(newSections);
  };

  const editSection = (index) => {
    setEditingSection({ ...sections[index], _index: index });
  };

  const handleEditSave = (updated) => {
    const idx = updated._index;
    delete updated._index;
    const newSections = sections.map((s, i) => (i === idx ? updated : s));
    updateSections(newSections);
    setEditingSection(null);
  };

  const handleSaveTemplate = (index) => {
    const ok = saveAsTemplate(sections[index]);
    if (ok) alert("Saved as template! You can add it to any dashboard from the Templates button.");
  };

  const addPresetCard = (preset) => {
    const section = {
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...JSON.parse(JSON.stringify(preset)),
    };
    delete section.name;
    updateSections([...sections, section]);
    setShowAddPreset(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        {isDefault && editMode && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg text-xs text-amber-700 dark:text-amber-400 font-medium">
            <Sparkles className="w-3 h-3" /> Editing default dashboard — your changes save automatically when you hit Done Editing
          </div>
        )}
        <div className="flex items-center gap-2 ml-auto">
          {editMode && (
            <button onClick={() => setShowAddPreset(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-muted">
              <Plus className="w-3 h-3" /> Add Preset Card
            </button>
          )}
          {isDefault && editMode && onSaveAsCustom && (
            <button onClick={onSaveAsCustom} className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700">
              <Plus className="w-3 h-3" /> Save as Dashboard
            </button>
          )}
          <button
            onClick={() => {
              if (editMode && isDefault && onDoneEdit) onDoneEdit();
              setEditMode(!editMode);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              editMode ? "bg-primary text-white border-primary" : "border-border hover:bg-muted"
            }`}
          >
            <Pencil className="w-3 h-3" /> {editMode ? "Done Editing" : "Edit Layout"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-8 gap-3" style={{ gridAutoRows: ROW_HEIGHT }}>
        {sections.map((section, index) => {
          const colSpan = section.col_span || 8;
          const rowSpan = section.row_span || 1;
          const isDragging = draggedIndex === index;
          const isDragOver = dragOverIndex === index && draggedIndex !== null && draggedIndex !== index;
          return (
            <div
              key={section.id}
              draggable={editMode}
              onDragStart={() => editMode && setDraggedIndex(index)}
              onDragOver={(e) => { if (editMode) { e.preventDefault(); setDragOverIndex(index); } }}
              onDragLeave={() => setDragOverIndex(null)}
              onDrop={() => editMode && handleDrop(index)}
              style={{ gridColumn: `span ${colSpan}`, gridRow: `span ${rowSpan}` }}
              className={`relative ${editMode ? "cursor-grab active:cursor-grabbing" : ""} ${isDragging ? "opacity-40" : ""} ${isDragOver ? "ring-2 ring-primary ring-offset-2 ring-offset-background rounded-2xl" : ""}`}
            >
              <CardWrapper editMode={editMode} section={section} index={index} total={sections.length}
                onMove={moveSection} onResize={resizeSection} onEdit={editSection} onDuplicate={duplicateSection}
                onDelete={deleteSection} onSaveTemplate={handleSaveTemplate} rowSpan={rowSpan} sharedData={sharedData} />
            </div>
          );
        })}
      </div>

      {editingSection && (
        <CardEditorModal section={editingSection} onSave={handleEditSave} onClose={() => setEditingSection(null)} />
      )}

      {showAddPreset && (
        <PresetCardPicker onAdd={addPresetCard} onClose={() => setShowAddPreset(false)} />
      )}
    </div>
  );
}

/* --- Card wrapper with edit toolbar INSIDE the card (no overlap) --- */
function CardWrapper({ editMode, section, index, total, onMove, onResize, onEdit, onDuplicate, onDelete, onSaveTemplate, rowSpan, sharedData }) {
  const colSpan = section.col_span || 8;
  return (
    <div className="bg-card rounded-xl border border-border h-full flex flex-col overflow-hidden shadow-sm hover:shadow-lg hover:border-primary/30 transition-all">
      <div className={`h-1 w-full bg-gradient-to-r ${CARD_ACCENT[section.type] || "from-primary to-sky-500"} flex-shrink-0`} />
      {editMode && (
        <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-border bg-muted/30 flex-shrink-0 flex-wrap">
          <GripVertical className="w-3 h-3 text-muted-foreground flex-shrink-0" />
          <button onClick={() => onMove(index, -1)} disabled={index === 0} className="p-0.5 hover:bg-muted rounded disabled:opacity-30" title="Move left">
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button onClick={() => onMove(index, 1)} disabled={index === total - 1} className="p-0.5 hover:bg-muted rounded disabled:opacity-30" title="Move right">
            <ArrowRight className="w-3 h-3" />
          </button>
          <div className="flex items-center gap-0.5 border-l border-border pl-1 ml-0.5">
            <span className="text-[8px] text-muted-foreground mr-0.5">W</span>
            {COL_SPAN_OPTIONS.map((span) => (
              <button key={span} onClick={() => onResize(index, "col_span", span)}
                className={`px-1 py-0.5 text-[9px] font-bold rounded ${colSpan === span ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted"}`}>
                {span}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-0.5 border-l border-border pl-1 ml-0.5">
            <span className="text-[8px] text-muted-foreground mr-0.5">H</span>
            {ROW_SPAN_OPTIONS.map((span) => (
              <button key={span} onClick={() => onResize(index, "row_span", span)}
                className={`px-1 py-0.5 text-[9px] font-bold rounded ${rowSpan === span ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted"}`}>
                {span}x
              </button>
            ))}
          </div>
          <div className="flex items-center gap-0.5 ml-auto">
            <button onClick={() => onEdit(index)} className="p-1 text-primary hover:bg-primary/10 rounded" title="Edit card content">
              <Settings className="w-3 h-3" />
            </button>
            <button onClick={() => onDuplicate(index)} className="p-1 text-blue-500 hover:bg-blue-500/10 rounded" title="Duplicate card">
              <Copy className="w-3 h-3" />
            </button>
            <button onClick={() => onSaveTemplate(index)} className="p-1 text-yellow-500 hover:bg-yellow-500/10 rounded" title="Save as template">
              <Star className="w-3 h-3" />
            </button>
            <button onClick={() => onDelete(index)} className="p-1 text-destructive hover:bg-destructive/10 rounded" title="Delete card">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
      <div className="flex-1 overflow-hidden">
        <SectionContent section={section} rowSpan={rowSpan} editMode={editMode} sharedData={sharedData} />
      </div>
    </div>
  );
}

function SectionContent({ section, rowSpan, editMode, sharedData }) {
  const { type, title, config = {}, ai_insight } = section;
  const [liveData, setLiveData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [kpiData, setKpiData] = useState({});
  const [detail, setDetail] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Switching workspace (Personal ⇄ Team) must refetch every card — switching
  // on the dashboard doesn't remount it, so without this the metrics would
  // keep showing the other workspace's numbers.
  const { workspace, teamId } = useWorkspace();

  useEffect(() => {
    if (!config?.entity) return;
    let cancelled = false;
    setLoading(true);
    const fetchData = async () => {
      try {
        let results;
        // Charts summarize the WHOLE dataset — they used to group only the
        // first 10 records the card fetched.
        if (type === "chart") {
          const q = { ...(config.query || {}) };
          if (config.dateBucket) {
            const { field = "created_date", days = 14 } = config.dateBucket;
            const start = new Date(Date.now() - (days - 1) * 86400000); start.setHours(0, 0, 0, 0);
            q[field] = { $gte: start.toISOString() };
          }
          const all = await fetchAllRecords(config.entity, q, config.sort || "-created_date");
          if (!cancelled) setLiveData(all || []);
          return;
        }
        // Team Workspace first — cards show ONLY team data while it's active.
        const scoped = await teamFilterOrUndefined(config.entity, config.query && Object.keys(config.query).length > 0 ? config.query : {}, config.sort || "-created_date", config.limit || 10);
        if (scoped) {
          results = scoped;
        } else if (config.query && Object.keys(config.query).length > 0) {
          results = await base44.entities[config.entity]?.filter(config.query, config.sort || "-created_date", config.limit || 10);
        } else {
          results = await base44.entities[config.entity]?.list(config.sort || "-created_date", config.limit || 10);
        }
        if (!cancelled) setLiveData(results || []);
      } catch (e) {
        console.error("Dashboard card data fetch error:", e);
        if (!cancelled) setLiveData([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchData();
    return () => { cancelled = true; };
  }, [config?.entity, JSON.stringify(config?.query), config?.sort, config?.limit, reloadKey, workspace, teamId]);

  useEffect(() => {
    if (type !== "kpi_row" || !config.stats) return;
    let cancelled = false;
    const fetchKpiStats = async () => {
      const results = {};
      await Promise.all((config.stats || []).map(async (stat, i) => {
        if (!stat.entity) return;
        try {
          let value = 0;
          if (stat.aggregation === "count") {
            // Accurate counting — a single list() silently caps out (the old
            // "exactly 2,000" bug), so walk the whole dataset page by page.
            value = await countAccurate(stat.entity, stat.query || {});
          } else if (stat.aggregation === "sum" && stat.field) {
            const data = await fetchAllRecords(stat.entity, stat.query || {});
            value = (data || []).reduce((s, r) => s + (Number(r[stat.field]) || 0), 0);
          }
          results[i] = value;
        } catch (e) { results[i] = 0; }
      }));
      if (!cancelled) setKpiData(results);
    };
    fetchKpiStats();
    return () => { cancelled = true; };
  }, [JSON.stringify(config?.stats), workspace, teamId]);

  const headerLink = config.headerLink;
  // List rows for these entities open the site-wide activity detail window
  const MODAL_ENTITIES = ["Activity", "CalendarEvent", "TodoItem"];
  const opensModal = MODAL_ENTITIES.includes(config?.entity);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {title && (
        <div className="flex items-center justify-between px-3 pt-3 pb-1.5 flex-shrink-0">
          <h3 className="font-syne font-bold text-xs uppercase tracking-wide text-muted-foreground">{title}</h3>
          {headerLink && (
            <Link to={headerLink} className="text-[11px] text-primary hover:underline flex items-center gap-0.5 flex-shrink-0">
              View All <ArrowRight className="w-2.5 h-2.5" />
            </Link>
          )}
        </div>
      )}
      <div className="flex-1 overflow-auto px-3 pb-3">
        {loading && <div className="flex items-center justify-center py-8"><div className="w-6 h-6 border-2 border-muted border-t-primary rounded-full animate-spin" /></div>}

        {type === "kpi_row" && !loading && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 h-full content-start">
            {(config.stats || []).map((s, i) => {
              const rawValue = kpiData[i];
              const value = rawValue != null ? formatValue(rawValue, s.format) : "—";
              const Icon = ICON_MAP[s.icon] || ActivityIcon;
              const content = (
                <>
                  <div className={`w-7 h-7 rounded-md ${s.bg || "bg-muted/30"} flex items-center justify-center mb-1`}>
                    <Icon className={`w-3.5 h-3.5 ${s.color || "text-muted-foreground"}`} />
                  </div>
                  <p className="text-xl font-syne font-bold leading-none">{value}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{s.label}</p>
                </>
              );
              return s.link ? (
                <Link key={i} to={s.link} className="p-2.5 rounded-lg border border-border hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md transition-all group">{content}</Link>
              ) : (
                <div key={i} className="p-2.5 rounded-lg border border-border">{content}</div>
              );
            })}
          </div>
        )}

        {type === "list" && !loading && (
          <div className="space-y-1">
            {(liveData || config.items || []).slice(0, config.limit || 10).map((item, i) => {
              const text = getDisplayText(item, config.displayFields);
              const secondary = config.secondaryField ? item[config.secondaryField] : "";
              const dateStr = config.dateField ? formatDate(item[config.dateField]) : "";
              const badge = config.badgeField ? item[config.badgeField] : "";
              const link = config.linkPattern ? config.linkPattern.replace("{{id}}", item.id || "").replace("{{contact_id}}", item.contact_id || "") : null;
              const isOverdue = config.overdueHighlight && config.dateField && item[config.dateField] && new Date(item[config.dateField]) < new Date() && item.status !== "completed";
              return (
                <div key={i} className={`flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors ${isOverdue ? "bg-red-50 dark:bg-red-950/20" : ""}`}>
                  {opensModal ? (
                    <button type="button" onClick={() => setDetail(toModalActivity(item, config.entity))} className="flex-1 min-w-0 text-left group" title="Open details">
                      <p className="text-sm truncate group-hover:text-primary">{text}</p>
                      {(secondary || dateStr) && <p className="text-[10px] text-muted-foreground truncate">{secondary}{secondary && dateStr ? " · " : ""}{dateStr}</p>}
                    </button>
                  ) : link ? (
                    <Link to={link} className="flex-1 min-w-0 group">
                      <p className="text-sm truncate group-hover:text-primary">{text}</p>
                      {(secondary || dateStr) && <p className="text-[10px] text-muted-foreground truncate">{secondary}{secondary && dateStr ? " · " : ""}{dateStr}</p>}
                    </Link>
                  ) : (
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{text}</p>
                      {(secondary || dateStr) && <p className="text-[10px] text-muted-foreground truncate">{secondary}{secondary && dateStr ? " · " : ""}{dateStr}</p>}
                    </div>
                  )}
                  {isOverdue && <span className="text-[8px] text-red-500 font-bold flex-shrink-0">OVERDUE</span>}
                  {badge && (
                    <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0 capitalize ${
                      badge === "high" || badge === "urgent" ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
                      : badge === "medium" ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400"
                      : "bg-muted text-muted-foreground"
                    }`}>{badge}</span>
                  )}
                  {config.scoreField && item[config.scoreField] != null && (
                    <span className="text-xs font-medium text-muted-foreground flex-shrink-0">{formatValue(item[config.scoreField], config.scoreFormat)}</span>
                  )}
                </div>
              );
            })}
            {(!liveData || liveData.length === 0) && !config.items && <p className="text-xs text-muted-foreground text-center py-4">No data</p>}
          </div>
        )}

        {type === "chart" && !loading && (
          <ChartData config={config} data={liveData} rowSpan={rowSpan} />
        )}

        {type === "ai_briefing" && (
          <div className="p-4 bg-gradient-to-br from-primary/5 to-purple-500/5 rounded-xl h-full flex flex-col">
            <div className="flex-1 overflow-auto">
              {config.content ? (
                <p className="text-sm">{config.content}</p>
              ) : (
                <AIBriefingGenerator config={config} />
              )}
            </div>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("request-daily-briefing"))}
              className="mt-3 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-medium hover:bg-primary/90 flex-shrink-0 w-fit"
              title="Naomi gives you her video + voice rundown again — anytime, not just at login"
            >
              <Volume2 className="w-3.5 h-3.5" /> Daily briefing — hear it again
            </button>
          </div>
        )}

        {type === "quick_links" && (
          <div className="flex flex-wrap gap-1.5 h-full content-start">
            {(config.links || []).map((l, i) => (
              <Link key={i} to={l.to || "#"} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background hover:bg-muted/50 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-sm transition-all text-xs font-medium group">
                {l.icon && <span className="text-base">{l.icon}</span>}
                <span className="truncate group-hover:text-primary">{l.label}</span>
              </Link>
            ))}
          </div>
        )}

        {type === "ranking" && !loading && (
          <div className="space-y-1">
            {(liveData || config.items || []).slice(0, config.limit || 10).map((item, i) => {
              const text = getDisplayText(item, config.displayFields);
              const subtitle = config.subtitleField ? item[config.subtitleField] : "";
              const link = config.linkPattern ? config.linkPattern.replace("{{id}}", item.id || "").replace("{{contact_id}}", item.contact_id || "") : "#";
              return (
                <div key={i} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${i === 0 ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400" : "bg-muted text-muted-foreground"}`}>
                    {i + 1}
                  </span>
                  <Link to={link} className="flex-1 min-w-0 group">
                    <p className="text-sm truncate group-hover:text-primary">{text}</p>
                    {subtitle && <p className="text-[10px] text-muted-foreground truncate">{subtitle}</p>}
                  </Link>
                  {config.scoreField && item[config.scoreField] != null && (
                    <span className="text-sm font-bold text-green-600 dark:text-green-400 flex-shrink-0">{formatValue(item[config.scoreField], config.scoreFormat)}</span>
                  )}
                </div>
              );
            })}
            {(!liveData || liveData.length === 0) && <p className="text-xs text-muted-foreground text-center py-4">No data</p>}
          </div>
        )}

        {type === "pipeline_phases" && <PipelinePhasesCard sharedData={sharedData} />}

        {type === "focus" && <FocusCard sharedData={sharedData} />}

        {type === "team_feed" && <TeamFeedCard />}

        {type === "custom" && (config.content || config.embedUrl) && (
          config.embedUrl ? (
            <iframe src={config.embedUrl} className="w-full h-full min-h-[200px] rounded-xl border border-border" title={title || "Embedded content"} sandbox="allow-scripts allow-same-origin allow-popups" />
          ) : (
            <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: config.content }} />
          )
        )}
      </div>
      {ai_insight && (
        <div className="px-4 pb-3 flex-shrink-0">
          <div className="p-2.5 bg-primary/5 rounded-lg flex items-start gap-2">
            <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">{ai_insight}</p>
          </div>
        </div>
      )}
      {detail && (
        <ActivityDetailModal
          activity={detail.activity}
          contactId={detail.contactId}
          contactName={detail.contactName}
          onClose={() => setDetail(null)}
          onUpdated={() => { setDetail(null); setReloadKey(k => k + 1); }}
        />
      )}
    </div>
  );
}

function ChartData({ config, data, rowSpan }) {
  if (!data || data.length === 0) return <p className="text-xs text-muted-foreground text-center py-4">No chart data</p>;
  // Scale chart height by row span so taller cards show bigger charts
  const chartHeight = rowSpan >= 3 ? 420 : rowSpan === 2 ? 280 : 180;

  // Time-bucketed trend chart (e.g. activity per day over the last N days)
  if (config.dateBucket) {
    const { field = "created_date", days = 14 } = config.dateBucket;
    const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const byDay = {};
    for (let i = days - 1; i >= 0; i--) byDay[dayKey(new Date(Date.now() - i * 86400000))] = 0;
    (data || []).forEach(d => {
      if (!d[field]) return;
      const key = dayKey(new Date(d[field]));
      if (key in byDay) byDay[key] += 1;
    });
    const chartData = Object.entries(byDay).map(([k, v]) => ({ name: k.slice(5), value: v }));
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
          <Tooltip />
          <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  const groupBy = config.groupBy;
  if (!groupBy) {
    const chartData = data.map(d => ({ name: d.name || d.title || String(d.id), value: d[config.valueField] || 1 }));
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart data={chartData}>
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  const groups = {};
  data.forEach(d => {
    const key = d[groupBy] || "None";
    if (config.aggregation === "sum" && config.valueField) {
      groups[key] = (groups[key] || 0) + (d[config.valueField] || 0);
    } else {
      groups[key] = (groups[key] || 0) + 1;
    }
  });
  const chartData = Object.entries(groups).map(([name, value]) => ({ name, value }));

  if (config.chartType === "pie") {
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <PieChart>
          <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={Math.min(chartHeight / 2.5, 100)} label>
            {chartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (config.chartType === "line") {
    return (
      <ResponsiveContainer width="100%" height={chartHeight}>
        <LineChart data={chartData}>
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} />
        </LineChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={chartHeight}>
      <BarChart data={chartData} layout="vertical">
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={90} />
        <Tooltip />
        <Bar dataKey="value" radius={[0, 4, 4, 0]}>
          {chartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function AIBriefingGenerator({ config }) {
  const [text, setText] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const generate = async () => {
      try {
        let dataContext = "";
        if (config.dataSource) {
          const results = await base44.entities[config.dataSource]?.list("-created_date", 20).catch(() => []);
          dataContext = `Entity: ${config.dataSource}, ${results?.length || 0} records. Sample: ${JSON.stringify((results || []).slice(0, 3).map(r => ({ name: r.name, title: r.title, status: r.status, value: r.expected_value })))}`;
        }
        const res = await invokeAi({
          prompt: `Generate a brief 2-3 sentence insight for a dashboard card. ${dataContext ? `Data context: ${dataContext}` : "No specific data available."} Keep it actionable and concise.`,
        });
        if (!cancelled) setText(typeof res === "string" ? res : res?.text || "Insight unavailable.");
      } catch (e) {
        if (!cancelled) setText("Unable to generate insight.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    generate();
    return () => { cancelled = true; };
  }, [config?.dataSource]);

  if (loading) return <p className="text-xs text-muted-foreground">Generating AI insight...</p>;
  return <p className="text-sm">{text}</p>;
}

/* --- Preset card picker --- */
function PresetCardPicker({ onAdd, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-syne font-bold flex items-center gap-2"><Plus className="w-5 h-5 text-primary" /> Add a Preset Card</h3>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><span className="text-xl">×</span></button>
        </div>
        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PRESET_CARDS.map((preset, i) => (
            <button key={i} onClick={() => onAdd(preset)} className="flex items-start gap-3 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-primary/5 text-left transition-all">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Plus className="w-4 h-4 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">{preset.name}</p>
                <p className="text-[10px] text-muted-foreground capitalize">{preset.type.replace(/_/g, " ")} · {preset.col_span} cols · {preset.row_span}x height</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}