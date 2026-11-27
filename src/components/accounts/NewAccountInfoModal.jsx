import { X, Trophy, ArrowRight } from "lucide-react";

export default function NewAccountInfoModal({ onClose, onManageSaleTypes }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg flex items-center gap-2"><Trophy className="w-5 h-5 text-amber-500" /> How Accounts Are Created</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-sm text-muted-foreground">Accounts are only created when a <b>sale takes place</b> — and a sale happens the moment you move a contact's deal into the <b>Won</b> stage of the Pipeline.</p>
          <div className="flex items-center gap-2 text-sm">
            <span className="px-2 py-1 bg-muted rounded-lg">Open deal</span>
            <ArrowRight className="w-4 h-4 text-muted-foreground" />
            <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-lg">Drag to Won</span>
            <ArrowRight className="w-4 h-4 text-muted-foreground" />
            <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-lg">Record sale → Account created</span>
          </div>
          <p className="text-sm text-muted-foreground">When you win a deal, you'll fill out the sale's financials: sale type, sale amount, commission, contract date range, what was included, and upload the signed contract.</p>
          <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl">
            <p className="text-sm font-medium mb-1">First time here?</p>
            <p className="text-xs text-muted-foreground mb-2">Upload a document with all the offerings/sale types your company sells. AI will track each field so recording any future sale is fast — for you or anyone on your team.</p>
            <button onClick={onManageSaleTypes} className="px-3 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Upload Offerings Doc</button>
          </div>
        </div>
        <div className="p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} className="w-full px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Got it</button>
        </div>
      </div>
    </div>
  );
}