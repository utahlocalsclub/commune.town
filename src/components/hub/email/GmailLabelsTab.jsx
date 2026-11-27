import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Tag, Plus, X, Search, Loader2, Mail, ArrowLeft, AlertCircle } from "lucide-react";

// Labels tab of the hub's Email section — every Gmail label the AI made (plus
// your own), the emails filed inside each, and controls to move emails in or
// out, create new labels, and search for emails to file. The AI uses these same
// labels when it files your mail, so anything you organize here teaches it.
export default function GmailLabelsTab() {
  const [labels, setLabels] = useState([]);
  const [selected, setSelected] = useState(null);
  const [labelMsgs, setLabelMsgs] = useState([]);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const invoke = (payload) => base44.functions.invoke("gmailLabels", payload);

  const loadLabels = useCallback(async () => {
    try {
      const res = await invoke({ action: "list" });
      setLabels((res.data?.labels || []).filter(l => l.type === "user"));
    } catch (e) {
      setError(e?.response?.data?.error || e?.data?.error || e?.message || "Couldn't load your Gmail labels.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { loadLabels(); }, [loadLabels]);

  const openLabel = async (l) => {
    setSelected(l);
    setError("");
    setResults(null);
    setSearchQ("");
    setMsgsLoading(true);
    try {
      const res = await invoke({ action: "messages", labelId: l.id });
      setLabelMsgs(res.data?.messages || []);
    } catch (e) {
      setError(e?.response?.data?.error || e?.data?.error || e?.message || "Couldn't load this label's emails.");
    } finally { setMsgsLoading(false); }
  };

  const bumpCount = (labelId, delta) =>
    setLabels(prev => prev.map(l => l.id === labelId ? { ...l, messagesTotal: Math.max(0, (l.messagesTotal || 0) + delta) } : l));

  const removeFromLabel = async (m) => {
    setBusy(m.id);
    try {
      await invoke({ action: "modify", messageId: m.id, removeLabelIds: [selected.id] });
      setLabelMsgs(prev => prev.filter(x => x.id !== m.id));
      bumpCount(selected.id, -1);
    } catch (e) {
      setError(e?.response?.data?.error || e?.data?.error || e?.message || "Couldn't remove that email.");
    } finally { setBusy(""); }
  };

  const addToLabel = async (m) => {
    setBusy(m.id);
    try {
      await invoke({ action: "modify", messageId: m.id, addLabelIds: [selected.id] });
      setLabelMsgs(prev => (prev.some(x => x.id === m.id) ? prev : [...prev, m]));
      setResults(prev => (prev ? prev.filter(x => x.id !== m.id) : prev));
      bumpCount(selected.id, 1);
    } catch (e) {
      setError(e?.response?.data?.error || e?.data?.error || e?.message || "Couldn't add that email.");
    } finally { setBusy(""); }
  };

  const search = async (e) => {
    e.preventDefault();
    if (!searchQ.trim() || !selected) return;
    setSearching(true);
    setError("");
    try {
      const res = await invoke({ action: "search", query: searchQ.trim() });
      setResults(res.data?.messages || []);
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.data?.error || e2?.message || "Search failed.");
    } finally { setSearching(false); }
  };

  const createLabel = async () => {
    const name = newLabel.trim();
    if (!name) return;
    setCreating(true);
    setError("");
    try {
      const res = await invoke({ action: "create", name });
      setNewLabel("");
      const created = res.data?.label;
      await loadLabels();
      if (created) openLabel({ ...created, messagesTotal: 0 });
    } catch (e) {
      setError(e?.response?.data?.error || e?.data?.error || e?.message || "Couldn't create that label.");
    } finally { setCreating(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-2">
      {error && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs bg-destructive/10 text-destructive">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {error}
        </div>
      )}

      <div className="grid md:grid-cols-[220px,1fr] gap-3">
        {/* Label list */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <input value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => e.key === "Enter" && createLabel()} placeholder="New label name…" className="flex-1 min-w-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" />
            <button onClick={createLabel} disabled={creating || !newLabel.trim()} className="flex items-center gap-1 px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40">
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            </button>
          </div>
          {labels.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No labels yet — create one above.</p>
          ) : (
            <div className="space-y-1 max-h-80 md:max-h-[420px] overflow-y-auto pr-0.5">
              {labels.map(l => (
                <button key={l.id} onClick={() => openLabel(l)} className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-sm ${selected?.id === l.id ? "bg-primary text-white" : "hover:bg-muted"}`}>
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Tag className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate font-medium">{l.name}</span>
                  </span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 ${selected?.id === l.id ? "bg-white/25" : "bg-muted text-muted-foreground"}`}>{l.messagesTotal}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected label detail */}
        <div className="min-w-0">
          {!selected ? (
            <div className="flex flex-col items-center justify-center text-center py-10 px-4">
              <Tag className="w-8 h-8 text-muted-foreground mb-2" />
              <p className="text-sm font-medium">Pick a label to see its emails</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">Every label on your Gmail shows here — the ones your AI files email into, and any you create. Open one to move emails in or out.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button onClick={() => { setSelected(null); setLabelMsgs([]); setResults(null); }} className="p-1 rounded-md hover:bg-muted text-muted-foreground" title="Back to labels"><ArrowLeft className="w-4 h-4" /></button>
                <h4 className="text-sm font-semibold flex items-center gap-1.5 min-w-0"><Tag className="w-3.5 h-3.5 text-primary flex-shrink-0" /> <span className="truncate">{selected.name}</span> <span className="text-xs font-normal text-muted-foreground flex-shrink-0">· {labelMsgs.length} shown</span></h4>
              </div>

              <form onSubmit={search} className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center gap-1.5 px-2 py-1.5 bg-background border border-border rounded-lg">
                  <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  <input value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search your mail to add emails to this label…" className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none" />
                </div>
                <button type="submit" disabled={searching || !searchQ.trim()} className="px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40">
                  {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Find"}
                </button>
              </form>

              {results && (
                <div className="border border-border rounded-lg divide-y divide-border">
                  <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase text-muted-foreground">Search results — click + to file into {selected.name}</p>
                  {results.length === 0 ? (
                    <p className="px-2.5 py-2 text-xs text-muted-foreground italic">Nothing matched that search.</p>
                  ) : results.map(m => (
                    <div key={m.id} className="flex items-center gap-2 px-2.5 py-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{m.subject}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{m.from}</p>
                      </div>
                      <button onClick={() => addToLabel(m)} disabled={busy === m.id} className="p-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-40 flex-shrink-0" title={`Add to ${selected.name}`}><Plus className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              )}

              <div className="border border-border rounded-lg divide-y divide-border">
                {msgsLoading ? (
                  <div className="flex items-center justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>
                ) : labelMsgs.length === 0 ? (
                  <p className="px-2.5 py-4 text-xs text-muted-foreground italic text-center">No emails in this label yet — search above to add some.</p>
                ) : labelMsgs.map(m => (
                  <div key={m.id} className="flex items-start gap-2 px-2.5 py-2">
                    <Mail className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{m.subject}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{m.from}{m.date ? ` · ${m.date}` : ""}</p>
                      {m.snippet && <p className="text-[10px] text-muted-foreground/70 truncate">{m.snippet}</p>}
                    </div>
                    <button onClick={() => removeFromLabel(m)} disabled={busy === m.id} className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-40 flex-shrink-0" title={`Remove from ${selected.name}`}>
                      {busy === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}