import React, { useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Upload, Loader2, FileText, ExternalLink, Trash2 } from "lucide-react";
import { resolveMediaUrl } from "@/lib/privateMedia";
import { Section } from "./ClientField";

const CATEGORIES = ["Contract", "Amendment", "Invoice", "Brand Assets", "Creative", "Other"];
const CAT_STYLES = {
  Contract: "bg-blue-100 text-blue-700",
  Amendment: "bg-purple-100 text-purple-700",
  Invoice: "bg-emerald-100 text-emerald-700",
  "Brand Assets": "bg-amber-100 text-amber-700",
  Creative: "bg-pink-100 text-pink-700",
  Other: "bg-gray-100 text-gray-600",
};

export default function ClientDocumentsTab({ account, update, userName }) {
  const fileRef = useRef(null);
  const [category, setCategory] = useState("Contract");
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState("");
  const docs = account.documents || [];

  const handleFiles = async (files) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    setUploading(true);
    setError("");
    try {
      const uploaded = [];
      for (const file of list) {
        const res = await base44.integrations.Core.UploadPrivateFile({ file });
        const file_uri = res?.file_uri || res?.file_url;
        if (!file_uri) throw new Error("Upload failed");
        uploaded.push({
          name: file.name,
          file_uri,
          category,
          uploaded_at: new Date().toISOString(),
          uploaded_by: userName || "",
        });
      }
      update({ documents: [...uploaded, ...docs] });
    } catch (e) {
      setError("Could not upload that file. Please try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const openDoc = async (doc) => {
    setOpening(doc.file_uri);
    try {
      const url = await resolveMediaUrl(doc.file_uri);
      if (url) window.open(url, "_blank", "noopener");
    } finally {
      setOpening(null);
    }
  };

  const removeDoc = (idx) => {
    if (!confirm("Remove this document from the client profile?")) return;
    update({ documents: docs.filter((_, i) => i !== idx) });
  };

  const setDocCategory = (idx, value) => {
    update({ documents: docs.map((d, i) => (i === idx ? { ...d, category: value } : d)) });
  };

  return (
    <div className="space-y-4">
      <Section title="Upload Documents">
        <p className="text-xs text-muted-foreground mb-3">
          Contracts, signed amendments, invoices, brand assets, logos and creative — everything for this account in one place. Files are stored privately and open through a secure link.
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${category === c ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}
            >
              {c}
            </button>
          ))}
        </div>
        <label
          htmlFor="client-doc-upload"
          className="flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-6 cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
        >
          {uploading ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <Upload className="w-5 h-5 text-primary" />}
          <span className="text-sm font-medium">{uploading ? "Uploading..." : `Upload to ${category}`}</span>
          <input
            id="client-doc-upload"
            ref={fileRef}
            type="file"
            multiple
            onChange={(e) => handleFiles(e.target.files)}
            disabled={uploading}
            className="hidden"
          />
        </label>
        {error && <p className="text-xs text-destructive mt-2">{error}</p>}
      </Section>

      <Section title={`Documents (${docs.length})`}>
        {docs.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">Nothing uploaded for this client yet.</p>
        ) : (
          <div className="space-y-2">
            {docs.map((doc, idx) => (
              <div key={`${doc.file_uri}-${idx}`} className="flex items-center gap-3 p-2.5 border border-border rounded-xl bg-card hover:bg-muted/30">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.name || "Document"}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {doc.uploaded_at ? new Date(doc.uploaded_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""}
                    {doc.uploaded_by ? ` · ${doc.uploaded_by}` : ""}
                  </p>
                </div>
                <select
                  value={doc.category || "Other"}
                  onChange={(e) => setDocCategory(idx, e.target.value)}
                  className={`text-[10px] font-semibold rounded-full px-2 py-1 border-0 focus:outline-none ${CAT_STYLES[doc.category] || CAT_STYLES.Other}`}
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button onClick={() => openDoc(doc)} className="p-1.5 text-muted-foreground hover:text-primary" title="Open">
                  {opening === doc.file_uri ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                </button>
                <button onClick={() => removeDoc(idx)} className="p-1.5 text-muted-foreground hover:text-destructive" title="Remove">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}