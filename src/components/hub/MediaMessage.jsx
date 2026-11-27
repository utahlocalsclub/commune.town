import { Download, ExternalLink } from "lucide-react";

// Renders an AI-generated media result inline in the chat (image / video / audio / extracted data).
export default function MediaMessage({ media }) {
  if (!media) return null;

  if (media.type === "image" && media.url) {
    return (
      <div className="space-y-1">
        <img src={media.url} alt={media.prompt || "Generated image"} className="rounded-md max-w-full border border-border" />
        <a href={media.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
          <ExternalLink className="w-3 h-3" /> Open / download
        </a>
      </div>
    );
  }

  if (media.type === "video" && media.url) {
    return (
      <div className="space-y-1">
        <video src={media.url} controls className="rounded-md max-w-full border border-border" />
        <a href={media.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
          <Download className="w-3 h-3" /> Open / download
        </a>
      </div>
    );
  }

  if (media.type === "audio" && media.url) {
    return (
      <div className="space-y-1">
        <audio src={media.url} controls className="w-full" />
        <a href={media.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
          <Download className="w-3 h-3" /> Download audio
        </a>
      </div>
    );
  }

  if (media.type === "extract") {
    return <ExtractDataView data={media.data} />;
  }

  return null;
}

function ExtractDataView({ data }) {
  if (data == null) {
    return <p className="text-xs text-muted-foreground italic">No data could be extracted from this file.</p>;
  }

  const rows = Array.isArray(data) ? data : [data];

  // If every row is an object, render a compact table; otherwise show JSON.
  const isTable = rows.length > 0 && rows.every(r => r && typeof r === "object" && !Array.isArray(r));
  if (isTable) {
    const cols = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
    return (
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-[11px]">
          <thead className="bg-muted">
            <tr>{cols.map(c => <th key={c} className="text-left px-2 py-1 font-semibold whitespace-nowrap">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                {cols.map(c => <td key={c} className="px-2 py-1 align-top whitespace-nowrap max-w-xs truncate" title={String(r[c] ?? "")}>{formatCell(r[c])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] text-muted-foreground px-2 py-1 border-t border-border">{rows.length} row{rows.length === 1 ? "" : "s"} extracted</p>
      </div>
    );
  }

  return (
    <pre className="text-[11px] bg-muted rounded-md p-2 overflow-x-auto whitespace-pre-wrap break-words">
      {JSON.stringify(data, null, 2)}
    </pre>
  );
}

function formatCell(v) {
  if (v == null) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}