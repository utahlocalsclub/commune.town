import { useState } from "react";
import { Sparkles, X, Loader2 } from "lucide-react";

export default function ToolCall({ toolCall }) {
  const [expanded, setExpanded] = useState(false);
  const status = toolCall.status || "completed";
  const failed = ["failed", "error"].includes(status);
  let args = toolCall.arguments_string;
  try { args = JSON.stringify(JSON.parse(toolCall.arguments_string), null, 2); } catch {}
  let results = toolCall.results;
  try { results = JSON.stringify(JSON.parse(toolCall.results), null, 2); } catch {}
  const proj = toolCall.display_projection || {};
  const hideDetails = proj.hide_details && proj.details_redacted;
  const label = failed ? (proj.error_label || "Failed") : (status === "completed" ? (proj.label || "Done") : (proj.active_label || "Working..."));
  return (
    <div className="mt-2 text-xs border border-border rounded-lg overflow-hidden bg-muted/30 max-w-[80%]">
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center gap-2 px-3 py-2 hover:bg-muted/50">
        {failed ? <X className="w-3.5 h-3.5 text-destructive" /> : status === "completed" ? <Sparkles className="w-3.5 h-3.5 text-green-600" /> : <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />}
        <span className="font-medium">{toolCall.name || "tool"}</span>
        <span className={failed ? "text-destructive" : "text-muted-foreground"}>· {label}</span>
      </button>
      {!hideDetails && expanded && (
        <div className="px-3 pb-2 space-y-2">
          {args && args !== "undefined" && <div><p className="font-semibold text-muted-foreground mb-1">Parameters:</p><pre className="bg-background p-2 rounded text-xs overflow-x-auto whitespace-pre-wrap">{args}</pre></div>}
          {results && results !== "undefined" && <div><p className="font-semibold text-muted-foreground mb-1">Result:</p><pre className="bg-background p-2 rounded text-xs overflow-x-auto whitespace-pre-wrap">{results}</pre></div>}
        </div>
      )}
    </div>
  );
}