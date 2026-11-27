import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Folder, FolderX, Plus, X, Check } from "lucide-react";

// Popover to manage email folders: list every folder (from folder +
// ignore_folder rules), toggle "ignore" on each (ignored folders stop
// surfacing activities / triggering automations), and add a new folder.
export default function EmailFolderManager({ onClose, onChanged }) {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newFolder, setNewFolder] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.EmailRule.filter({ rule_type: { $in: ["folder", "ignore_folder"] } }, "-created_date", 200).catch(() => []);
      setRules(list || []);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  // distinct folder names + whether each is ignored
  const folders = {};
  for (const r of rules) {
    if (!r.folder) continue;
    if (!folders[r.folder]) folders[r.folder] = { ignored: false, senders: 0 };
    if (r.rule_type === "ignore_folder") folders[r.folder].ignored = true;
    if (r.rule_type === "folder") folders[r.folder].senders++;
  }
  const folderList = Object.entries(folders).sort((a, b) => a[0].localeCompare(b[0]));

  const toggleIgnore = async (folderName, currentlyIgnored) => {
    setBusy(true);
    try {
      if (currentlyIgnored) {
        // remove ignore_folder rule(s) for this folder
        const toDelete = rules.filter(r => r.rule_type === "ignore_folder" && r.folder === folderName);
        for (const r of toDelete) await base44.entities.EmailRule.delete(r.id).catch(() => {});
      } else {
        await base44.entities.EmailRule.create({ rule_type: "ignore_folder", folder: folderName, label: `Ignore ${folderName}`, active: true });
      }
      await load();
      onChanged?.();
    } finally { setBusy(false); }
  };

  const addFolder = async () => {
    const name = newFolder.trim();
    if (!name) return;
    setBusy(true);
    try {
      await base44.entities.EmailRule.create({ rule_type: "ignore_folder", folder: name, label: `Ignore ${name}`, active: false });
      setNewFolder("");
      await load();
      onChanged?.();
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Folder className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Email Folders</h3>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-3 border-b border-border">
          <p className="text-[11px] text-muted-foreground mb-2">Toggle <b>Ignore</b> on a folder to stop its emails from surfacing as activities or triggering automations. Future emails from senders filed there auto-skip too.</p>
          <div className="flex items-center gap-1.5">
            <input value={newFolder} onChange={e => setNewFolder(e.target.value)} onKeyDown={e => e.key === "Enter" && addFolder()} placeholder="New folder name…" className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" />
            <button onClick={addFolder} disabled={busy || !newFolder.trim()} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40">
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="flex items-center justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          ) : folderList.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">No folders yet. File an email into a folder from the Review tab, or add one above.</p>
          ) : (
            folderList.map(([name, info]) => (
              <div key={name} className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-muted/40">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate flex items-center gap-1.5"><Folder className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" /> {name}</p>
                  <p className="text-[10px] text-muted-foreground">{info.senders} sender{info.senders === 1 ? "" : "s"} mapped</p>
                </div>
                <button onClick={() => toggleIgnore(name, info.ignored)} disabled={busy} className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${info.ignored ? "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-600 dark:text-red-400" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {info.ignored ? <><FolderX className="w-3 h-3" /> Ignored</> : <><Check className="w-3 h-3" /> Active</>}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}