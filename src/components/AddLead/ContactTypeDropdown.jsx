import { useState, useRef, useEffect } from "react";
import { User, Building2, ChevronDown, Check } from "lucide-react";

// Person / Company selector — one compact dropdown (replaces the old
// Person|Company|HQ|Branch button row). Shows the current type; the menu
// switches it, and for companies also toggles HQ / Branch.
export default function ContactTypeDropdown({ form, set }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const CurrentIcon = form.is_company ? Building2 : User;

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} className="flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted font-semibold" title="Contact type — Person or Company">
        <CurrentIcon className="w-3.5 h-3.5 text-primary" />
        {form.is_company ? "Company" : "Person"}
        <ChevronDown className="w-3 h-3 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 w-44 bg-card border border-border rounded-xl shadow-xl py-1">
          <button onClick={() => { set("is_company", false); set("company_location_type", ""); setOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left">
            <User className="w-3.5 h-3.5 text-primary" />
            <span className="flex-1 font-medium">Person</span>
            {!form.is_company && <Check className="w-3 h-3 text-primary" />}
          </button>
          <button onClick={() => { set("is_company", true); setOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left">
            <Building2 className="w-3.5 h-3.5 text-primary" />
            <span className="flex-1 font-medium">Company</span>
            {form.is_company && <Check className="w-3 h-3 text-primary" />}
          </button>
          {form.is_company && (
            <>
              <div className="border-t border-border my-1" />
              <button onClick={() => set("company_location_type", form.company_location_type === "hq" ? "" : "hq")} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left">
                <span className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${form.company_location_type === "hq" ? "bg-indigo-600 text-white" : "border border-border text-muted-foreground"}`}>HQ</span>
                <span className="flex-1">Headquarters</span>
                {form.company_location_type === "hq" && <Check className="w-3 h-3 text-primary" />}
              </button>
              <button onClick={() => set("company_location_type", form.company_location_type === "branch" ? "" : "branch")} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left">
                <span className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${form.company_location_type === "branch" ? "bg-blue-600 text-white" : "border border-border text-muted-foreground"}`}>Branch</span>
                <span className="flex-1">Branch location</span>
                {form.company_location_type === "branch" && <Check className="w-3 h-3 text-primary" />}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}