import { useState } from "react";
import { X, NotebookPen, Loader2, Save, Copy, Check, Mail, Download, User as UserIcon, ListChecks, Calendar, CalendarClock, AlertCircle, Heart, Quote, FileText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { resolveMediaUrl } from "@/lib/privateMedia";

// The compiled recap of a notes session — a visually appealing breakdown of
// everything said: summary, key points, action items, to-dos, anything
// scheduled, dates & deadlines, and what mattered to them. Save it to a
// contact (search by name, email, or business — changeable anytime), email
// it to multiple people, copy it, or download the audio/video recordings.

function Section({ icon: Icon, title, items, cls, ordered }) {
  if (!items?.length) return null;
  return (
    <div className={`rounded-xl border p-2.5 ${cls}`}>
      <p className="text-[10px] font-bold uppercase tracking-wide flex items-center gap-1.5 mb-1.5"><Icon className="w-3.5 h-3.5" /> {title}</p>
      {ordered ? (
        <ol className="list-decimal list-inside space-y-1">{items.map((it, i) => <li key={i} className="text-[11px] leading-snug">{it}</li>)}</ol>
      ) : (
        <ul className="list-disc list-inside space-y-1">{items.map((it, i) => <li key={i} className="text-[11px] leading-snug">{it}</li>)}</ul>
      )}
    </div>
  );
}

export default function RecapModal({ recap, transcript, media, contact, onPickContact, onClose, onSave, saving, saved }) {
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [searching, setSearching] = useState(false);
  const [recipients, setRecipients] = useState("");
  const [emailing, setEmailing] = useState(false);
  const [emailStatus, setEmailStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState("");

  const runSearch = async (q) => {
    setSearch(q);
    const t = q.trim();
    if (t.length < 2) { setMatches([]); return; }
    setSearching(true);
    try {
      // Search by ANY info on the contact card: first/last name, email, or the
      // business/company name on the contact.
      const r = await base44.entities.Contact.filter(
        { $or: [{ name: { $regex: t, $options: "i" } }, { email: { $regex: t, $options: "i" } }, { company: { $regex: t, $options: "i" } }] },
        { limit: 8 }
      );
      setMatches((r.items || r || []));
    } catch { setMatches([]); }
    finally { setSearching(false); }
  };

  const recapText = () => {
    const lines = [`📋 MEETING RECAP — ${new Date().toLocaleString()}`, ""];
    if (recap?.summary) lines.push("SUMMARY", recap.summary, "");
    if (recap?.keyPoints?.length) lines.push("KEY POINTS", ...recap.keyPoints.map(p => "• " + p), "");
    if (recap?.actionItems?.length) lines.push("ACTION ITEMS", ...recap.actionItems.map(p => "• " + p), "");
    if (recap?.todos?.length) lines.push("TO-DOS", ...recap.todos.map(p => "• " + p), "");
    if (recap?.scheduled?.length) lines.push("SCHEDULED", ...recap.scheduled.map(p => "• " + p), "");
    if (recap?.dates?.length) lines.push("DATES & DEADLINES", ...recap.dates.map(p => "• " + p), "");
    if (recap?.importantNotes?.length) lines.push("IMPORTANT TO THEM", ...recap.importantNotes.map(p => "• " + p), "");
    if (media?.length) lines.push("RECORDINGS", ...media.map(m => "• " + m.name), "");
    if (transcript) lines.push("", "WORD-FOR-WORD TRANSCRIPT", transcript);
    return lines.join("\n");
  };

  const recapHtml = () => {
    const sec = (t, items) => items?.length ? `<h3 style="color:#0284c7;margin:14px 0 4px;font-size:14px">${t}</h3><ul style="margin:0;padding-left:18px">${items.map(i => `<li style="margin:3px 0">${i}</li>`).join("")}</ul>` : "";
    return `<div style="font-family:Arial,sans-serif;max-width:640px">
<h2 style="margin:0 0 4px">📋 Meeting Recap</h2>
<p style="color:#666;margin:0 0 10px">${new Date().toLocaleString()}${contact ? ` · ${contact.name}` : ""}</p>
${recap?.summary ? `<p style="background:#f0f9ff;border-left:3px solid #0284c7;padding:8px 12px;margin:0 0 6px">${recap.summary}</p>` : ""}
${sec("Key points", recap?.keyPoints)}${sec("Action items", recap?.actionItems)}${sec("To-dos", recap?.todos)}${sec("Scheduled", recap?.scheduled)}${sec("Dates & deadlines", recap?.dates)}${sec("Important to them", recap?.importantNotes)}
</div>`;
  };

  const sendEmails = async () => {
    const list = recipients.split(/[,;\s]+/).map(e => e.trim()).filter(e => /.+@.+\..+/.test(e));
    if (!list.length) { setEmailStatus("Enter at least one email address."); return; }
    setEmailing(true);
    setEmailStatus("");
    let ok = 0, fail = 0;
    for (const to of list) {
      try {
        const res = await base44.integrations.Core.SendEmail({
          to,
          subject: `Meeting Recap${contact ? " — " + contact.name : ""} — ${new Date().toLocaleDateString()}`,
          html: recapHtml(),
          text: recapText(),
          ...(media?.length ? { attachments: media.map(m => ({ filename: m.name, file_url: m.uri })) } : {}),
        });
        if (res?.error) fail++; else ok++;
      } catch { fail++; }
    }
    setEmailing(false);
    setEmailStatus(ok ? `✅ Emailed to ${ok} ${ok === 1 ? "person" : "people"}${fail ? ` · ${fail} failed (check the address${fail > 1 ? "es" : ""} — recipients may need to be registered users)` : ""}` : "Couldn't send — addresses may need to be registered app users.");
    if (ok) setRecipients("");
  };

  const download = async (m) => {
    setDownloading(m.uri);
    try {
      const url = await resolveMediaUrl(m.uri);
      const a = document.createElement("a");
      a.href = url; a.download = m.name; a.target = "_blank"; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    } catch {} finally { setDownloading(""); }
  };

  return (
    <div className="absolute inset-2 z-50 flex flex-col bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border flex-shrink-0">
        <p className="text-xs font-bold flex items-center gap-1.5"><NotebookPen className="w-4 h-4 text-amber-500" /> Call recap</p>
        <button onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
        {recap?.summary && (
          <div className="rounded-xl bg-primary/5 border border-primary/20 p-2.5">
            <p className="text-[11px] leading-relaxed">{recap.summary}</p>
          </div>
        )}
        <Section icon={ListChecks} title="Key points" items={recap?.keyPoints} cls="border-border bg-muted/30" />
        <Section icon={Check} title="Action items" items={recap?.actionItems} cls="border-emerald-300/50 bg-emerald-50 dark:bg-emerald-950/20" ordered />
        <Section icon={ListChecks} title="To-dos mentioned" items={recap?.todos} cls="border-amber-300/50 bg-amber-50 dark:bg-amber-950/20" />
        <Section icon={Calendar} title="Scheduled / on the calendar" items={recap?.scheduled} cls="border-blue-300/50 bg-blue-50 dark:bg-blue-950/20" />
        <Section icon={CalendarClock} title="Dates & deadlines" items={recap?.dates} cls="border-indigo-300/50 bg-indigo-50 dark:bg-indigo-950/20" />
        <Section icon={Heart} title="Important to them" items={recap?.importantNotes} cls="border-pink-300/50 bg-pink-50 dark:bg-pink-950/20" />
        <Section icon={Quote} title="Notable quotes" items={recap?.quotes} cls="border-border bg-muted/30" />

        {media?.length > 0 && (
          <div className="rounded-xl border border-border p-2.5 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wide flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Recordings</p>
            {media.map(m => (
              <div key={m.uri} className="flex items-center gap-2">
                <span className="flex-1 min-w-0 text-[11px] truncate">{m.name}</span>
                <button onClick={() => download(m)} disabled={downloading === m.uri}
                  className="px-2 py-1 rounded-lg border border-border text-[10px] font-semibold hover:bg-muted flex items-center gap-1 flex-shrink-0">
                  {downloading === m.uri ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />} Download
                </button>
              </div>
            ))}
            <p className="text-[9px] text-muted-foreground">Recordings are stored privately — access follows your app permissions.</p>
          </div>
        )}

        {transcript && (
          <details className="rounded-xl border border-border">
            <summary className="px-2.5 py-2 text-[10px] font-bold uppercase tracking-wide cursor-pointer">Word-for-word transcript</summary>
            <pre className="px-2.5 pb-2.5 text-[10px] leading-relaxed whitespace-pre-wrap break-words font-sans">{transcript}</pre>
          </details>
        )}
      </div>

      <div className="border-t border-border p-2.5 space-y-2 flex-shrink-0">
        {/* Save to contact — searchable by name, email, or business; changeable */}
        {contact ? (
          <div className="flex items-center gap-1.5">
            <span className="flex-1 min-w-0 flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold truncate">
              <UserIcon className="w-3.5 h-3.5 flex-shrink-0" /> <span className="truncate">{contact.name}</span>
              <button onClick={() => { onPickContact(null); setSearch(""); setMatches([]); }} title="Change contact"
                className="p-0.5 rounded-full hover:bg-amber-500/25 flex-shrink-0"><X className="w-3 h-3" /></button>
            </span>
            <button onClick={onSave} disabled={saving}
              className="px-3 py-1.5 rounded-full bg-primary text-white text-[11px] font-bold hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1 flex-shrink-0">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />} {saved ? "Saved!" : "Save"}
            </button>
          </div>
        ) : (
          <div>
            <input value={search} onChange={(e) => runSearch(e.target.value)}
              placeholder="Save to which contact? Search name, email, or business…"
              className="w-full px-2.5 py-1.5 rounded-full bg-background border border-border text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/20" />
            {searching && <p className="text-[10px] text-muted-foreground mt-1 px-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Searching…</p>}
            {matches.length > 0 && (
              <div className="mt-1 rounded-xl border border-border overflow-hidden">
                {matches.map(c => (
                  <button key={c.id} onClick={() => { onPickContact({ id: c.id, name: c.name }); setSearch(""); setMatches([]); }}
                    className="w-full px-2.5 py-1.5 text-left text-[11px] hover:bg-muted border-b border-border last:border-b-0">
                    <span className="font-medium">{c.name}</span>
                    <span className="text-muted-foreground"> {[c.email, c.company].filter(Boolean).slice(0, 2).join(" · ")}</span>
                  </button>
                ))}
              </div>
            )}
            <button onClick={onSave} disabled={saving}
              className="mt-1.5 w-full py-1.5 rounded-full bg-primary text-white text-[11px] font-bold hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save without a contact
            </button>
          </div>
        )}

        {/* Email the recap to multiple people */}
        <div>
          <div className="flex items-center gap-1.5">
            <input value={recipients} onChange={(e) => { setRecipients(e.target.value); setEmailStatus(""); }}
              placeholder="Email the recap — name@email.com, second@email.com…"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-full bg-background border border-border text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/20" />
            <button onClick={sendEmails} disabled={emailing}
              className="px-3 py-1.5 rounded-full bg-muted border border-border text-[11px] font-bold hover:bg-muted/70 flex items-center gap-1 flex-shrink-0">
              {emailing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />} Send
            </button>
          </div>
          {emailStatus && <p className="text-[10px] mt-1 px-1 text-muted-foreground flex items-center gap-1"><AlertCircle className="w-3 h-3 flex-shrink-0" /> {emailStatus}</p>}
        </div>

        <button onClick={() => { try { navigator.clipboard.writeText(recapText()); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}
          className="w-full py-1.5 rounded-full border border-border text-[11px] font-semibold hover:bg-muted flex items-center justify-center gap-1">
          {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? "Copied!" : "Copy recap + transcript"}
        </button>
      </div>
    </div>
  );
}