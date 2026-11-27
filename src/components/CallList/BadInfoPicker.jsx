import { Phone, Mail } from "lucide-react";
import { contactInfoOptions } from "@/lib/badContactInfo";

// Pick which phone number(s) / email(s) the communication error was on.
export default function BadInfoPicker({ contact, selected, onChange }) {
  const options = contactInfoOptions(contact);
  if (!options.length) return null;
  const isOn = (o) => selected.some(s => s.value === o.value);
  const toggle = (o) => onChange(isOn(o) ? selected.filter(s => s.value !== o.value) : [...selected, o]);

  return (
    <div>
      <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Which contact info had the problem?</label>
      <p className="text-[11px] text-muted-foreground mb-2">It goes on the Bad Contact Info list so a working one can be found.</p>
      <div className="flex flex-col gap-1.5">
        {options.map(o => {
          const Icon = o.kind === "phone" ? Phone : Mail;
          return (
            <button key={o.value} type="button" onClick={() => toggle(o)}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left border ${isOn(o) ? "bg-red-600 text-white border-red-600" : "bg-muted/40 border-border hover:bg-muted"}`}>
              <Icon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="font-medium">{o.label}:</span>
              <span className="truncate">{o.value}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}