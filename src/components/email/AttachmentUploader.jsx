import { useRef, useState } from "react";
import { Paperclip, X, Loader2, FileText } from "lucide-react";
import { base44 } from "@/api/base44Client";

/**
 * Upload files and manage an attachment list stored on the email template.
 * `attachments` is an array of { url, name, type, size, uploaded_at }.
 */
export default function AttachmentUploader({ attachments = [], onChange, compact = false }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleFiles = async (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        uploaded.push({
          url: file_url,
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          uploaded_at: new Date().toISOString(),
        });
      }
      onChange([...(attachments || []), ...uploaded]);
    } catch (err) {
      alert("Upload failed: " + (err?.message || "unknown"));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = (i) => onChange((attachments || []).filter((_, idx) => idx !== i));

  const fmtSize = (b) => {
    if (!b) return "";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className={compact ? "" : "rounded-lg border border-border p-2"}>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 px-2 py-1.5 text-xs border border-border rounded-lg hover:bg-muted text-muted-foreground disabled:opacity-50"
        >
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
          Attach File
        </button>
        <input ref={inputRef} type="file" multiple onChange={handleFiles} className="hidden" />
        {(attachments || []).map((a, i) => (
          <span key={a.url || i} className="flex items-center gap-1.5 text-xs bg-muted rounded-lg pl-2 pr-1 py-1">
            <FileText className="w-3.5 h-3.5 text-primary flex-shrink-0" />
            <span className="truncate max-w-32" title={a.name}>{a.name}</span>
            {a.size ? <span className="text-muted-foreground">{fmtSize(a.size)}</span> : null}
            <button onClick={() => remove(i)} className="p-0.5 hover:bg-destructive/10 rounded text-muted-foreground hover:text-destructive">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}