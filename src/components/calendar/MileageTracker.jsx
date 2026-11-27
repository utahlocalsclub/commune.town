import { useState, useEffect } from "react";
import { Car, MapPin, Loader2, X } from "lucide-react";
import { getHomeAddress, saveHomeAddress, estimateDrivingMiles } from "@/lib/mileage";

/**
 * MileageTracker — shared "Traveled" toggle for meeting forms.
 * - Checkbox defaults to CHECKED (driving is the norm; uncheck for virtual meetings).
 * - When checked, shows an automatic mileage estimate from the user's home
 *   address (stored in settings) to the meeting location.
 * - "Change home address" link opens an inline editor for the home address.
 * Reports the latest estimate to the parent via onMiles(miles|null) so it can be
 * recorded when the meeting completes.
 */
export default function MileageTracker({ traveled, onTraveledChange, location, onMiles }) {
  const [homeAddress, setHomeAddress] = useState(getHomeAddress());
  const [showHomeEdit, setShowHomeEdit] = useState(false);
  const [homeInput, setHomeInput] = useState(homeAddress);
  const [calc, setCalc] = useState({ state: "idle", miles: null });

  useEffect(() => {
    onMiles?.(null);
    if (!traveled) { setCalc({ state: "idle", miles: null }); return; }
    const home = getHomeAddress();
    if (!home) { setCalc({ state: "nohome", miles: null }); return; }
    const loc = (location || "").trim();
    if (!loc) { setCalc({ state: "idle", miles: null }); return; }
    let active = true;
    setCalc({ state: "loading", miles: null });
    estimateDrivingMiles(home, loc).then(m => {
      if (!active) return;
      setCalc(m ? { state: "done", miles: m } : { state: "error", miles: null });
      onMiles?.(m);
    });
    return () => { active = false; };
  }, [traveled, location, homeAddress]);

  const saveHome = () => {
    saveHomeAddress(homeInput);
    setHomeAddress(homeInput.trim());
    setShowHomeEdit(false);
  };

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm cursor-pointer p-2.5 bg-muted/30 rounded-lg border border-border">
        <input type="checkbox" checked={traveled} onChange={e => onTraveledChange(e.target.checked)} className="w-4 h-4" />
        <span className="flex items-center gap-1.5"><Car className="w-4 h-4 text-primary" /> Traveled (track miles for taxes)</span>
      </label>
      {traveled && (
        <div className="px-3 py-2 bg-primary/5 border border-primary/20 rounded-lg space-y-1.5">
          {calc.state === "loading" && <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculating miles from your home address…</p>}
          {calc.state === "done" && (
            <p className="text-xs flex items-center gap-1.5 font-medium text-primary">
              <MapPin className="w-3.5 h-3.5" /> ≈ {calc.miles} miles from your home address
              <span className="text-muted-foreground font-normal">(est. driving)</span>
            </p>
          )}
          {calc.state === "nohome" && <p className="text-xs text-muted-foreground">Add your home address below to track miles automatically.</p>}
          {(calc.state === "error" || calc.state === "idle") && <p className="text-xs text-muted-foreground">Miles appear once a meeting location is entered.</p>}
          <button onClick={() => { setHomeInput(getHomeAddress()); setShowHomeEdit(v => !v); }} className="text-xs text-primary hover:underline flex items-center gap-1">
            <MapPin className="w-3 h-3" /> {showHomeEdit ? "Close" : "Change home address"}
          </button>
          {showHomeEdit && (
            <div className="flex gap-1.5">
              <input
                value={homeInput}
                onChange={e => setHomeInput(e.target.value)}
                placeholder="e.g. 123 Main St, Springfield, ST"
                className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              <button onClick={saveHome} className="px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Save</button>
              <button onClick={() => setShowHomeEdit(false)} className="p-1.5 text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
          {homeAddress && !showHomeEdit && <p className="text-[10px] text-muted-foreground">Home: {homeAddress}</p>}
        </div>
      )}
    </div>
  );
}