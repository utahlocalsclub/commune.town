import { useState } from "react";
import { Zap, Phone, Search, Filter, X, Rocket, Monitor, Tablet, Smartphone, RefreshCw } from "lucide-react";

const DEVICES = [
  { id: "computer", label: "Computer", icon: Monitor, desc: "Full desktop layout" },
  { id: "tablet", label: "Tablet", icon: Tablet, desc: "Split-screen, touch-optimized" },
  { id: "phone", label: "Phone", icon: Smartphone, desc: "Compact mobile layout" },
];

export default function StartSessionModal({ listName, runCount, contactCount, onConfirm, onCancel, isResume = false }) {
  const [device, setDevice] = useState(() => window.innerWidth < 640 ? "phone" : window.innerWidth < 1024 ? "tablet" : "computer");
  const [speedRun, setSpeedRun] = useState(false);
  const [autoCall, setAutoCall] = useState(true);
  const [autoGoogleSearch, setAutoGoogleSearch] = useState(true);
  const [excludePeople, setExcludePeople] = useState(true);
  const [excludeDNC, setExcludeDNC] = useState(true);
  const [excludeCommErrors, setExcludeCommErrors] = useState(true);
  const [excludeExcessiveVM, setExcludeExcessiveVM] = useState(runCount >= 3);
  const [autoGoogleSync, setAutoGoogleSync] = useState(true);

  const handleConfirm = () => {
    onConfirm({ device, speedRun, autoCall: speedRun && autoCall, autoGoogleSearch: speedRun && autoGoogleSearch, excludePeople, excludeDNC, excludeCommErrors, excludeExcessiveVM, autoGoogleSync });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-primary/10 to-transparent flex-shrink-0">
          <div className="flex items-center gap-2">
            <Rocket className="w-5 h-5 text-primary" />
            <h2 className="font-syne font-bold text-lg">{isResume ? "Resume Session" : "Start Session"}</h2>
          </div>
          <button onClick={onCancel} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <p className="text-sm text-muted-foreground">{isResume ? "Resuming" : "Starting"} <span className="font-medium text-foreground">{listName}</span> · {contactCount} contacts{runCount > 0 && <span> · Run #{runCount + 1}</span>}</p>

          {/* Device Selection */}
          <div>
            <p className="text-sm font-medium mb-2">What device are you using?</p>
            <div className="grid grid-cols-2 gap-2">
              {DEVICES.map(d => {
                const Icon = d.icon;
                return (
                  <button key={d.id} onClick={() => setDevice(d.id)}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${device === d.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}>
                    <Icon className={`w-6 h-6 ${device === d.id ? "text-primary" : "text-muted-foreground"}`} />
                    <span className="text-xs font-medium">{d.label}</span>
                    <span className="text-[10px] text-muted-foreground text-center">{d.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto Google Sync */}
          <div className="border border-border rounded-xl p-4">
            <button onClick={() => setAutoGoogleSync(a => !a)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${autoGoogleSync ? "border-primary/30 bg-primary/5" : "border-border"}`}>
              <span className="text-xs flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5 text-primary" /> Auto-Sync Google Data</span>
              <span className={`w-9 h-5 rounded-full relative transition-colors ${autoGoogleSync ? "bg-primary" : "bg-muted"}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${autoGoogleSync ? "left-4" : "left-0.5"}`} />
              </span>
            </button>
            <p className="text-[10px] text-muted-foreground mt-1.5 pl-2">Automatically fills in empty fields (email, rating, address, etc.) from Google for contacts not synced in the last 6 months.</p>
          </div>

          {/* Speed Run */}
          <div className="border border-border rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <div>
                  <p className="text-sm font-medium">Speed Run</p>
                  <p className="text-xs text-muted-foreground">Auto-call & auto-search on Next Call</p>
                </div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => setSpeedRun(false)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${!speedRun ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>No</button>
                <button onClick={() => setSpeedRun(true)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${speedRun ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>Yes</button>
              </div>
            </div>

            {speedRun && (
              <div className="pl-6 space-y-2 border-l-2 border-primary/20 ml-2">
                <button onClick={() => setAutoCall(a => !a)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${autoCall ? "border-primary/30 bg-primary/5" : "border-border"}`}>
                  <span className="text-xs flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-primary" /> Auto-call next contact</span>
                  <span className={`w-9 h-5 rounded-full relative transition-colors ${autoCall ? "bg-primary" : "bg-muted"}`}>
                    <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${autoCall ? "left-4" : "left-0.5"}`} />
                  </span>
                </button>
                <button onClick={() => setAutoGoogleSearch(a => !a)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${autoGoogleSearch ? "border-primary/30 bg-primary/5" : "border-border"}`}>
                  <span className="text-xs flex items-center gap-1.5"><Search className="w-3.5 h-3.5 text-primary" /> Auto-open Google search</span>
                  <span className={`w-9 h-5 rounded-full relative transition-colors ${autoGoogleSearch ? "bg-primary" : "bg-muted"}`}>
                    <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${autoGoogleSearch ? "left-4" : "left-0.5"}`} />
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Default exclusions — always on for every run */}
          <div className="border border-border rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 mb-1"><Filter className="w-4 h-4 text-muted-foreground" /><p className="text-sm font-medium">Exclude Contacts</p></div>
            <button onClick={() => setExcludePeople(e => !e)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${excludePeople ? "border-primary/30 bg-primary/5" : "border-border"}`}>
              <span className="text-xs">People — individuals you added, not businesses</span>
              <span className={`w-9 h-5 rounded-full relative transition-colors ${excludePeople ? "bg-primary" : "bg-muted"}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${excludePeople ? "left-4" : "left-0.5"}`} />
              </span>
            </button>
            <button onClick={() => setExcludeDNC(e => !e)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${excludeDNC ? "border-primary/30 bg-primary/5" : "border-border"}`}>
              <span className="text-xs">Lost · Not Interested · Not a Good Fit · Excluded companies</span>
              <span className={`w-9 h-5 rounded-full relative transition-colors ${excludeDNC ? "bg-primary" : "bg-muted"}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${excludeDNC ? "left-4" : "left-0.5"}`} />
              </span>
            </button>
            <button onClick={() => setExcludeCommErrors(e => !e)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${excludeCommErrors ? "border-primary/30 bg-primary/5" : "border-border"}`}>
              <span className="text-xs">Communication errors on file</span>
              <span className={`w-9 h-5 rounded-full relative transition-colors ${excludeCommErrors ? "bg-primary" : "bg-muted"}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${excludeCommErrors ? "left-4" : "left-0.5"}`} />
              </span>
            </button>
            {runCount >= 3 && (
              <button onClick={() => setExcludeExcessiveVM(e => !e)} className={`w-full flex items-center justify-between p-2.5 rounded-lg border ${excludeExcessiveVM ? "border-primary/30 bg-primary/5" : "border-border"}`}>
                <span className="text-xs">{">3 VMs or Left Msgs"}</span>
                <span className={`w-9 h-5 rounded-full relative transition-colors ${excludeExcessiveVM ? "bg-primary" : "bg-muted"}`}>
                  <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${excludeExcessiveVM ? "left-4" : "left-0.5"}`} />
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-3 p-5 border-t border-border bg-muted/30 flex-shrink-0">
          <button onClick={onCancel} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleConfirm} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-1.5">
            <Rocket className="w-4 h-4" /> {isResume ? "Resume" : "Start"}
          </button>
        </div>
      </div>
    </div>
  );
}