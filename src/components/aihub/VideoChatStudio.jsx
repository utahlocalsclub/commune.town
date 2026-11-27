import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Plus, Loader2, Trash2, Video as VideoIcon, Film, Save } from "lucide-react";

const LOOP_MODES = [
  { value: "loop_last", label: "One random video loops each call" },
  { value: "loop_all", label: "All videos play one after another, then loop" },
  { value: "sequence", label: "Play through once, then back to the default action" },
];

/**
 * Video Chat Studio — a per-AI library of recorded video clips:
 *   • Actions: looping "scenes" that play as the AI's live video backdrop
 *     (the default action idles; each clip can carry spoken keywords).
 *   • Transitions: videos that play when switching between actions, so the
 *     AI seems to physically walk from one scene into the next.
 * During a live voice call, saying a clip's keywords plays it instantly —
 * clips marked "with sound" play as her own recorded voice (no AI credits,
 * no character break); silent scene clips switch her video backdrop.
 */
export default function VideoChatStudio({ agent, onClose }) {
  const [tab, setTab] = useState("actions");
  const [actions, setActions] = useState([]);
  const [transitions, setTransitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cell, setCell] = useState(null); // { from, to, record }

  const reload = async () => {
    setLoading(true);
    try {
      const res = await base44.entities.AgentVideoAction.filter({ agent_id: agent.id }, "sort_order", 300);
      const rows = Array.isArray(res) ? res : (res?.items || []);
      setActions(rows.filter(r => (r.kind || "action") === "action"));
      setTransitions(rows.filter(r => r.kind === "transition"));
    } catch {} finally { setLoading(false); }
  };
  useEffect(() => { reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [agent.id]);

  const saveAction = async (id, draft) => {
    const videos = (draft.videos || [])
      .filter(v => v.url.trim())
      .map(v => ({
        url: v.url.trim(),
        name: v.name.trim(),
        keywords: String(v.keywords || "").split(",").map(k => k.trim()).filter(Boolean),
        loop: !!v.loop,
        with_sound: !!v.with_sound,
      }));
    const payload = {
      agent_id: agent.id, kind: "action",
      label: draft.label.trim(), sort_order: Number(draft.sort_order) || 0,
      is_default: !!draft.is_default, loop_mode: draft.loop_mode, videos,
    };
    if (id) await base44.entities.AgentVideoAction.update(id, payload);
    else await base44.entities.AgentVideoAction.create(payload);
    if (payload.is_default) {
      for (const o of actions.filter(a => a.is_default && a.id && a.id !== id)) {
        try { await base44.entities.AgentVideoAction.update(o.id, { is_default: false }); } catch {}
      }
    }
    await reload();
  };

  const deleteAction = async (id) => {
    if (!id) { reload(); return; }
    if (!confirm("Delete this action and all its videos?")) return;
    try { await base44.entities.AgentVideoAction.delete(id); } catch {}
    for (const t of transitions.filter(t => t.from_action_id === id || t.to_action_id === id)) {
      try { await base44.entities.AgentVideoAction.delete(t.id); } catch {}
    }
    await reload();
  };

  const addAction = () => setActions(a => [...a, { __draft: true, label: "", sort_order: a.length, loop_mode: "loop_last", is_default: a.length === 0, videos: [] }]);
  const savedActions = actions.filter(a => a.id);

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-3xl w-full border border-border max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
          <div>
            <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Film className="w-5 h-5 text-primary" /> Video Chat Media</h2>
            <p className="text-xs text-muted-foreground">{agent.name} — looping scenes, keyword clips, and transition videos for live video calls.</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted"><X className="w-5 h-5" /></button>
        </div>

        {/* Pill tabs */}
        <div className="flex items-center gap-2 px-4 pt-3">
          <button onClick={() => setTab("actions")} className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${tab === "actions" ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
            Actions & Videos ({actions.length})
          </button>
          <button onClick={() => setTab("transitions")} className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${tab === "transitions" ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
            Transitions ({transitions.length})
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
          {tab === "actions" && (
            <>
              <p className="text-xs text-muted-foreground">
                The <strong>default</strong> action's video loops as {agent.name}'s live video backdrop during a voice call. Say a clip's keywords during the call and it plays instantly — clips marked <strong>with sound</strong> play as her recorded voice (books on tape, stories, poems — no AI credits, never out of character); silent clips switch her video scene. Add as many videos and actions as you like.
              </p>
              {loading && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>}
              {actions.map((a, i) => <ActionCard key={a.id || "draft-" + i} action={a} onSave={saveAction} onDelete={deleteAction} />)}
              <button onClick={addAction} className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-dashed border-border text-sm text-primary hover:bg-primary/5 w-full justify-center">
                <Plus className="w-4 h-4" /> Add Action
              </button>
            </>
          )}
          {tab === "transitions" && (
            <>
              {!cell ? (
                <TransitionMatrix actions={savedActions} transitions={transitions} onCell={setCell} />
              ) : (
                <TransitionCellEditor cell={cell} agentId={agent.id} onDone={() => { setCell(null); reload(); }} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionCard({ action, onSave, onDelete }) {
  const isNew = !action.id;
  const [d, setD] = useState({
    label: action.label || "",
    sort_order: action.sort_order ?? 0,
    loop_mode: action.loop_mode || "loop_last",
    is_default: !!action.is_default,
    videos: (action.videos || []).map(v => ({ url: v.url || "", name: v.name || "", keywords: (v.keywords || []).join(", "), loop: !!v.loop, with_sound: !!v.with_sound })),
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const setV = (i, patch) => setD(p => ({ ...p, videos: p.videos.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  const addVideo = () => setD(p => ({ ...p, videos: [...p.videos, { url: "", name: "", keywords: "", loop: false, with_sound: false }] }));

  const uploadVideo = async (e, i) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: f });
      setV(i, { url: file_uri });
    } catch {} finally { setUploading(false); if (e.target) e.target.value = ""; }
  };

  const save = async () => {
    if (!d.label.trim() || !d.videos.some(v => v.url.trim())) return;
    setBusy(true);
    try { await onSave(action.id, d); } finally { setBusy(false); }
  };

  const inputCls = "w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="border border-border rounded-xl bg-muted/20 overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/40">
        <VideoIcon className="w-4 h-4 text-primary flex-shrink-0" />
        <p className="text-sm font-semibold truncate flex-1">{d.label || "New action"}</p>
        {d.is_default && <span className="text-[9px] font-bold bg-primary text-white px-1.5 py-0.5 rounded-full">Default</span>}
        <span className="text-[10px] text-muted-foreground">{d.videos.filter(v => v.url).length} video(s)</span>
        <button onClick={() => onDelete(action.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
      <div className="p-3 space-y-3">
        <div className="grid sm:grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">Label</label>
            <input value={d.label} onChange={e => setD(p => ({ ...p, label: e.target.value }))} placeholder="e.g. Standing in kitchen" className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">Sort</label>
              <input type="number" value={d.sort_order} onChange={e => setD(p => ({ ...p, sort_order: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-1">Loop mode</label>
              <select value={d.loop_mode} onChange={e => setD(p => ({ ...p, loop_mode: e.target.value }))} className={inputCls}>
                {LOOP_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-1.5 text-xs cursor-pointer">
            <input type="checkbox" checked={d.is_default} onChange={e => setD(p => ({ ...p, is_default: e.target.checked }))} className="accent-primary w-3.5 h-3.5" />
            Default action (idle scene)
          </label>
        </div>

        <div>
          <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">Loop Videos (a random one loads and loops each call — switch the loop mode to play them all in a looping cycle)</p>
          <div className="space-y-2">
            {d.videos.map((v, i) => (
              <div key={i} className="border border-border rounded-lg p-2 bg-background space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-muted-foreground flex-shrink-0">Video {i + 1}</span>
                  <input value={v.name} onChange={e => setV(i, { name: e.target.value })} placeholder="Title (e.g. Chapter 3)" className={inputCls} />
                  <button onClick={() => setD(p => ({ ...p, videos: p.videos.filter((_, j) => j !== i) }))} className="text-muted-foreground hover:text-destructive flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex items-center gap-2">
                  <input value={v.url} onChange={e => setV(i, { url: e.target.value })} placeholder="Video or audio URL" className={inputCls} />
                  <label className="flex items-center gap-1 px-2 py-1.5 bg-muted rounded-lg text-[10px] cursor-pointer hover:bg-muted/70 flex-shrink-0 whitespace-nowrap">
                    {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} Upload
                    <input type="file" accept="video/*,audio/*" className="hidden" onChange={e => uploadVideo(e, i)} />
                  </label>
                </div>
                <input value={v.keywords} onChange={e => setV(i, { keywords: e.target.value })} placeholder='Spoken keywords, comma separated (e.g. "chapter 3, read chapter three, microwave that")' className={inputCls} />
                <div className="flex items-center gap-4 flex-wrap">
                  <label className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                    <input type="checkbox" checked={v.loop} onChange={e => setV(i, { loop: e.target.checked })} className="accent-primary w-3 h-3" />
                    Loop this video
                  </label>
                  <label className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                    <input type="checkbox" checked={v.with_sound} onChange={e => setV(i, { with_sound: e.target.checked })} className="accent-primary w-3 h-3" />
                    With sound (story clip — plays as her voice, mic pauses)
                  </label>
                </div>
                {v.url && (v.url.match(/\.(mp3|wav|m4a|aac|ogg|flac)/i) || v.with_sound) && (
                  <p className="text-[10px] text-muted-foreground">This clip plays over the call with sound when you ask for it — no AI credits.</p>
                )}
              </div>
            ))}
          </div>
          <button onClick={addVideo} className="mt-2 text-xs text-primary font-medium hover:underline">+ Add Video</button>
        </div>

        <button onClick={save} disabled={busy || !d.label.trim() || !d.videos.some(v => v.url.trim())}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary/90 disabled:opacity-40">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save Action
        </button>
      </div>
    </div>
  );
}

function TransitionMatrix({ actions, transitions, onCell }) {
  if (actions.length < 2) {
    return <p className="text-sm text-muted-foreground">Add at least two saved actions first — then you can record the videos that transition between them.</p>;
  }
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-3">Each cell = transition from the row action → the column action. Click any cell to add/edit its videos — they play only after the previous video fully finishes, so she seems to walk seamlessly from one scene into the next.</p>
      <div className="overflow-x-auto border border-border rounded-xl">
        <table className="text-[11px] w-full border-collapse min-w-[480px]">
          <thead>
            <tr className="bg-muted/50">
              <th className="p-2 text-left font-semibold whitespace-nowrap">From ↓ / To →</th>
              {actions.map(a => <th key={a.id} className="p-2 text-left font-semibold min-w-28">{a.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {actions.map(from => (
              <tr key={from.id} className="border-t border-border">
                <td className="p-2 font-semibold whitespace-nowrap">{from.label}</td>
                {actions.map(to => {
                  if (from.id === to.id) return <td key={to.id} className="p-2 text-center text-muted-foreground">—</td>;
                  const rec = transitions.find(t => t.from_action_id === from.id && t.to_action_id === to.id);
                  const n = (rec?.videos || []).length;
                  return (
                    <td key={to.id} className="p-1.5">
                      <button onClick={() => onCell({ from, to, record: rec || null })}
                        className={`w-full px-2 py-1.5 rounded-lg text-[10px] font-medium transition-colors ${n ? "bg-primary text-white" : "bg-muted border border-border text-muted-foreground hover:text-foreground"}`}>
                        {n ? `${n} video${n > 1 ? "s" : ""}` : "+ Add"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TransitionCellEditor({ cell, agentId, onDone }) {
  const [videos, setVideos] = useState(() => (cell.record?.videos || []).map(v => ({ url: v.url || "", name: v.name || "" })));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputCls = "w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30";

  const upload = async (e, i) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: f });
      setVideos(vs => vs.map((v, j) => (j === i ? { ...v, url: file_uri } : v)));
    } catch {} finally { setUploading(false); if (e.target) e.target.value = ""; }
  };

  const save = async () => {
    const vids = videos.filter(v => v.url.trim()).map(v => ({ url: v.url.trim(), name: v.name.trim() }));
    setBusy(true);
    try {
      if (!vids.length && cell.record) {
        await base44.entities.AgentVideoAction.delete(cell.record.id);
      } else if (vids.length) {
        const payload = {
          agent_id: agentId, kind: "transition",
          label: `${cell.from.label} → ${cell.to.label}`,
          from_action_id: cell.from.id, to_action_id: cell.to.id,
          videos: vids,
        };
        if (cell.record) await base44.entities.AgentVideoAction.update(cell.record.id, payload);
        else await base44.entities.AgentVideoAction.create(payload);
      }
      onDone();
    } finally { setBusy(false); }
  };

  return (
    <div className="border border-border rounded-xl p-3 space-y-3">
      <p className="text-sm font-semibold">Transition: {cell.from.label} → {cell.to.label}</p>
      <p className="text-xs text-muted-foreground">These videos play when the AI switches from "{cell.from.label}" to "{cell.to.label}" — after the first scene's video ends, before the new one starts.</p>
      <div className="space-y-2">
        {videos.map((v, i) => (
          <div key={i} className="flex items-center gap-2">
            <input value={v.name} onChange={e => setVideos(vs => vs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Name (optional)" className={inputCls + " max-w-40"} />
            <input value={v.url} onChange={e => setVideos(vs => vs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="Transition video URL" className={inputCls} />
            <label className="flex items-center gap-1 px-2 py-1.5 bg-muted rounded-lg text-[10px] cursor-pointer hover:bg-muted/70 flex-shrink-0">
              {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} Upload
              <input type="file" accept="video/*" className="hidden" onChange={e => upload(e, i)} />
            </label>
            <button onClick={() => setVideos(vs => vs.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        <button onClick={() => setVideos(vs => [...vs, { url: "", name: "" }])} className="text-xs text-primary font-medium hover:underline">+ Add transition video</button>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={save} disabled={busy} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary/90 disabled:opacity-40">
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save Transition
        </button>
        <button onClick={onDone} className="px-4 py-2 rounded-lg text-xs border border-border text-muted-foreground hover:text-foreground">Back to matrix</button>
      </div>
    </div>
  );
}