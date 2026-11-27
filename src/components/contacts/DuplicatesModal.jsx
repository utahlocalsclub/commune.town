import { useState } from "react";
import { CopyX, X, Search, ChevronDown, ChevronRight, Trash2, Loader2, Phone, User, CheckSquare, Square, Building2, GitBranch, SkipForward, Layers } from "lucide-react";

/**
 * Enhanced duplicates modal - handles hundreds of duplicate groups
 * with search, collapsible groups, per-group merge, HQ/Branch marking,
 * merge-as-branches, and skip-group options.
 */
export default function DuplicatesModal({
  duplicateGroups, selectedDupIds, onToggleDup, onMergeAll, onMergeSelected,
  onMergeGroup, onMergeAsBranches, onSetLocationType, onSkipGroup,
  onBulkDelete, onDeleteSingle, onClose, merging, mergeProgress,
}) {
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState(new Set());
  const [filterType, setFilterType] = useState("all");

  const toggleCollapse = (idx) => {
    setCollapsed(prev => {
      const n = new Set(prev);
      if (n.has(idx)) n.delete(idx);
      else n.add(idx);
      return n;
    });
  };

  const filteredGroups = duplicateGroups.map((g, i) => ({ ...g, _idx: i })).filter(g => {
    if (filterType !== "all" && g.matchType !== filterType) return false;
    if (!search) return true;
    const term = search.toLowerCase();
    return g.contacts.some(c =>
      c.name?.toLowerCase().includes(term) ||
      c.company?.toLowerCase().includes(term) ||
      c.email?.toLowerCase().includes(term) ||
      c.phone?.toLowerCase().includes(term) ||
      (g.matchValue || "").includes(term)
    );
  });

  const selectAllInGroup = (group) => {
    const allSelected = group.contacts.every(c => selectedDupIds.has(c.id));
    group.contacts.forEach(c => {
      if (allSelected && selectedDupIds.has(c.id)) onToggleDup(c.id);
      else if (!allSelected && !selectedDupIds.has(c.id)) onToggleDup(c.id);
    });
  };

  const phoneCount = duplicateGroups.filter(g => g.matchType === "phone").length;
  const nameCount = duplicateGroups.filter(g => g.matchType === "name").length;

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-3xl w-full border border-border max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h2 className="text-lg font-syne font-bold flex items-center gap-2"><CopyX className="w-5 h-5 text-primary" /> Duplicate Contacts</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{duplicateGroups.length} duplicate groups · {duplicateGroups.reduce((a, g) => a + g.contacts.length, 0)} contacts</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 border-b border-border space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, company, email, phone..."
              className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex gap-1 flex-wrap">
            {[
              { key: "all", label: `All (${duplicateGroups.length})` },
              { key: "phone", label: `Phone (${phoneCount})` },
              { key: "name", label: `Name (${nameCount})` },
            ].map(t => (
              <button
                key={t.key}
                onClick={() => setFilterType(t.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${filterType === t.key ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground/80">
            <Building2 className="w-3 h-3 inline mr-1" />Mark company contacts as <span className="font-semibold text-indigo-600">HQ</span> or <span className="font-semibold text-blue-600">Branch</span>, then choose per-group: <span className="font-medium">Merge</span> (combine into one), <span className="font-medium">Merge as Branches</span> (link as associated contacts), or <span className="font-medium">Skip</span>.
          </p>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {filteredGroups.length === 0 ? (
            <div className="text-center py-12">
              <CopyX className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">{duplicateGroups.length === 0 ? "No duplicates found." : "No groups match your search."}</p>
            </div>
          ) : filteredGroups.map(group => {
            const isCollapsed = collapsed.has(group._idx);
            const allSelected = group.contacts.every(c => selectedDupIds.has(c.id));
            const someSelected = group.contacts.some(c => selectedDupIds.has(c.id));
            const hasCompanies = group.contacts.some(c => c.is_company);
            const hqCount = group.contacts.filter(c => c.company_location_type === "hq").length;

            return (
              <div key={group._idx} className="border border-border rounded-xl overflow-hidden">
                {/* Group header */}
                <div className="flex items-center gap-2 p-2.5 bg-muted/30 border-b border-border">
                  <button onClick={() => toggleCollapse(group._idx)} className="p-0.5 hover:bg-muted rounded">
                    {isCollapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                  </button>
                  <button onClick={() => selectAllInGroup(group)} className="flex items-center gap-1.5 flex-1 text-left">
                    {allSelected ? <CheckSquare className="w-4 h-4 text-primary" /> : someSelected ? <div className="w-4 h-4 rounded bg-primary/30 border border-primary" /> : <Square className="w-4 h-4 text-muted-foreground/50" />}
                    <span className="text-sm font-semibold flex items-center gap-1.5">
                      {group.matchType === "name" ? <User className="w-3.5 h-3.5 text-amber-600" /> : <Phone className="w-3.5 h-3.5 text-primary" />}
                      {group.matchType === "name" ? "Same Name: " : "Same Phone: "}
                      <span className="font-mono">{group.matchValue}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">· {group.contacts.length} contacts</span>
                    {hqCount > 0 && <span className="text-[10px] px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded-full font-medium">{hqCount} HQ</span>}
                  </button>
                  {/* Per-group action buttons */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {hasCompanies && onMergeAsBranches && (
                      <button
                        onClick={() => onMergeAsBranches(group)}
                        disabled={merging}
                        className="px-2 py-1 text-[11px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-50 flex items-center gap-1"
                        title="Link non-HQ contacts as branches of the HQ"
                      >
                        <GitBranch className="w-3 h-3" /> Branches
                      </button>
                    )}
                    {onMergeGroup && (
                      <button
                        onClick={() => onMergeGroup(group)}
                        disabled={merging}
                        className="px-2 py-1 text-[11px] font-medium bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-400 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/40 disabled:opacity-50 flex items-center gap-1"
                        title="Merge all contacts in this group into one"
                      >
                        <Layers className="w-3 h-3" /> Merge
                      </button>
                    )}
                    {onSkipGroup && (
                      <button
                        onClick={() => onSkipGroup(group)}
                        disabled={merging}
                        className="px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg disabled:opacity-50 flex items-center gap-1"
                        title="Skip this group — don't merge"
                      >
                        <SkipForward className="w-3 h-3" /> Skip
                      </button>
                    )}
                  </div>
                </div>
                {/* Contact list */}
                {!isCollapsed && (
                  <div className="divide-y divide-border">
                    {group.contacts.map(c => (
                      <div key={c.id} className={`flex items-center gap-2 p-2.5 ${selectedDupIds.has(c.id) ? "bg-primary/5" : "hover:bg-muted/30"} transition-colors`}>
                        <input type="checkbox" checked={selectedDupIds.has(c.id)} onChange={() => onToggleDup(c.id)} className="w-4 h-4 rounded flex-shrink-0" />
                        <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {c.photo_url ? <img src={c.photo_url} alt={c.name} className="w-full h-full object-cover" /> : c.is_company ? <span className="text-xs font-bold text-indigo-600">Co</span> : <span className="text-xs">👤</span>}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium truncate">{c.name}</p>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0 ${c.is_company ? "bg-indigo-100 text-indigo-700" : "bg-emerald-100 text-emerald-700"}`}>{c.is_company ? "Company" : "Person"}</span>
                            {/* HQ/Branch toggle for companies */}
                            {c.is_company && onSetLocationType && (
                              <div className="flex items-center gap-0.5 flex-shrink-0">
                                <button
                                  onClick={() => onSetLocationType(c.id, "hq")}
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${c.company_location_type === "hq" ? "bg-indigo-600 text-white" : "bg-muted text-muted-foreground hover:bg-indigo-100 hover:text-indigo-700"}`}
                                  title="Mark as Headquarters"
                                >HQ</button>
                                <button
                                  onClick={() => onSetLocationType(c.id, "branch")}
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${c.company_location_type === "branch" ? "bg-blue-600 text-white" : "bg-muted text-muted-foreground hover:bg-blue-100 hover:text-blue-700"}`}
                                  title="Mark as Branch"
                                >Branch</button>
                              </div>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate">{[c.company, c.email, c.phone].filter(Boolean).join(" · ") || "No additional info"}</p>
                        </div>
                        <button onClick={() => onDeleteSingle(c.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg flex-shrink-0" title="Delete"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 p-4 border-t border-border bg-muted/30">
          <span className="text-xs text-muted-foreground">{merging ? mergeProgress : `${selectedDupIds.size} selected`}</span>
          <div className="flex gap-2 flex-wrap">
            <button onClick={onMergeAll} disabled={duplicateGroups.length === 0 || merging} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2">
              {merging && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {merging ? "Merging..." : "Merge All"}
            </button>
            <button onClick={onMergeSelected} disabled={selectedDupIds.size < 2 || merging} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">Merge Selected</button>
            <button onClick={onBulkDelete} disabled={selectedDupIds.size === 0 || merging} className="px-4 py-2 bg-destructive text-white rounded-lg text-sm font-medium hover:bg-destructive/90 disabled:opacity-50">Delete Selected</button>
          </div>
        </div>
      </div>
    </div>
  );
}