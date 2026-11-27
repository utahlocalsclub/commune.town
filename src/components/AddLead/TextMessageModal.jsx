import { X, MessageCircle } from "lucide-react";
import TextComposer from "./TextComposer";

export default function TextMessageModal({ contact, onClose, onSent }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><MessageCircle className="w-5 h-5 text-cyan-600" /> Send Text</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 overflow-y-auto">
          <div className="mb-3 px-3 py-2 bg-muted/40 rounded-lg text-sm font-medium">{contact?.name || "Contact"}{contact?.phone ? ` · ${contact.phone}` : ""}</div>
          <TextComposer contact={contact} onSent={onSent} />
        </div>
      </div>
    </div>
  );
}