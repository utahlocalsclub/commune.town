import { PhoneCall, PhoneOff, X } from "lucide-react";

export default function SpokeToModal({ contactName, onAnswer, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-sm w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-base">Call Summary</h2>
          <button onClick={onCancel} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 text-center">
          <p className="text-sm text-muted-foreground mb-1">Contact: <span className="font-medium text-foreground">{contactName}</span></p>
          <p className="text-lg font-syne font-bold mb-5">Did you speak to somebody?</p>
          <div className="flex gap-3">
            <button onClick={() => onAnswer(true)} className="flex-1 px-4 py-3 bg-green-600 text-white rounded-xl text-sm font-bold hover:bg-green-700 flex flex-col items-center gap-1">
              <PhoneCall className="w-5 h-5" /> Yes
            </button>
            <button onClick={() => onAnswer(false)} className="flex-1 px-4 py-3 bg-muted text-muted-foreground rounded-xl text-sm font-bold hover:bg-muted/80 flex flex-col items-center gap-1">
              <PhoneOff className="w-5 h-5" /> No
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}