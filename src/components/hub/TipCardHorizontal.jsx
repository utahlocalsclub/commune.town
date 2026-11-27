import { motion } from "framer-motion";
import { Sparkles, X } from "lucide-react";

// Phone/tablet tip card — a wide horizontal card: AI photo on the left, the
// tip text on the right, easy to read on small screens.
export default function TipCardHorizontal({ media, isVideo, name, msg, onClose }) {
  return (
    <motion.div
      initial={{ y: 160, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 160, opacity: 0 }}
      transition={{ type: "spring", stiffness: 240, damping: 22 }}
      className="fixed bottom-3 left-3 right-3 z-50 lg:hidden flex bg-card border border-border rounded-2xl shadow-2xl overflow-hidden"
    >
      <button onClick={() => window.dispatchEvent(new CustomEvent("open-floating-chat", { detail: {} }))} className="w-20 sm:w-24 flex-shrink-0 bg-muted" title="Open quick chat">
        {media ? (
          isVideo
            ? <video src={media.url} autoPlay loop muted playsInline className="w-full h-full object-cover" />
            : <img src={media.url} alt={name} className="w-full h-full object-cover" />
        ) : (
          <span className="w-full h-full flex items-center justify-center text-2xl font-bold text-muted-foreground">{(name || "A").charAt(0)}</span>
        )}
      </button>
      <div className="flex-1 min-w-0 p-3 pr-8 relative">
        <p className="text-xs font-bold text-primary flex items-center gap-1 mb-1"><Sparkles className="w-3 h-3" /> {name}</p>
        <p className="text-sm leading-snug text-foreground">{msg}</p>
        <button onClick={onClose} className="absolute top-2 right-2 p-1 rounded-full text-muted-foreground hover:bg-muted" title="Close"><X className="w-3.5 h-3.5" /></button>
      </div>
    </motion.div>
  );
}