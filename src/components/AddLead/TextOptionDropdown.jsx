import { useState, useEffect, useRef } from "react";
import { MessageCircle, Smartphone } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { getCarrierSmsUrl, getWhatsappUrl } from "@/lib/textChannels";

/**
 * All phone numbers on the contact with their declared type.
 * Used to gate texting: SMS is only offered for mobile (cell) numbers,
 * WhatsApp only for numbers explicitly typed as WhatsApp.
 */
export function getTextableNumbers(form) {
  const nums = [];
  if (form.phone) nums.push({ number: form.phone, type: form.phone_type || "phone", label: "Main" });
  if (form.phone_secondary) nums.push({ number: form.phone_secondary, type: form.phone_secondary_type || "mobile", label: "Secondary" });
  (form.phone_numbers || []).forEach((p, i) => {
    if (p.number) nums.push({ number: p.number, type: p.type || "phone", label: `Phone ${i + 1}` });
  });
  return nums;
}

/**
 * Text button for the contact card. Only shows valid options so you never
 * text a landline or WhatsApp a cell that doesn't have it:
 *   - SMS → numbers typed "mobile"
 *   - WhatsApp → numbers typed "whatsapp" AND a WhatsApp channel is connected
 */
export default function TextOptionDropdown({ form, numsOverride }) {
  const [open, setOpen] = useState(false);
  const [whatsappConnected, setWhatsappConnected] = useState(null);
  const ref = useRef(null);

  const nums = numsOverride ?? getTextableNumbers(form);
  const smsOptions = nums.filter(n => n.type === "mobile");
  const waOptions = nums.filter(n => n.type === "whatsapp");

  // Check for a connected WhatsApp channel only when the menu opens.
  useEffect(() => {
    if (!open || whatsappConnected !== null) return;
    let active = true;
    base44.entities.TextChannel.list("-updated_date", 50)
      .then(chs => { if (active) setWhatsappConnected((chs || []).some(c => c.provider === "whatsapp")); })
      .catch(() => { if (active) setWhatsappConnected(false); });
    return () => { active = false; };
  }, [open, whatsappConnected]);

  useEffect(() => {
    if (!open) return;
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button onClick={() => setOpen(o => !o)} className="p-1.5 text-cyan-600 hover:bg-cyan-50 dark:hover:bg-cyan-950/30 rounded-lg transition-colors" title="Text — SMS or WhatsApp (only offered for numbers that support it)">
        <MessageCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-50 w-64 bg-card border border-border rounded-xl shadow-xl py-1">
          {smsOptions.map(n => (
            <button key={`sms-${n.label}`} onClick={() => { setOpen(false); const url = getCarrierSmsUrl(n.number); if (url) window.open(url, "_blank"); }} className="w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-center gap-2">
              <Smartphone className="w-3.5 h-3.5 text-cyan-600 flex-shrink-0" />
              <span>SMS</span>
              <span className="text-muted-foreground truncate">{n.label} · {n.number}</span>
            </button>
          ))}
          {waOptions.map(n => (
            whatsappConnected ? (
              <button key={`wa-${n.label}`} onClick={() => { setOpen(false); const url = getWhatsappUrl(n.number); if (url) window.open(url, "_blank"); }} className="w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-center gap-2">
                <MessageCircle className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                <span>WhatsApp</span>
                <span className="text-muted-foreground truncate">{n.label} · {n.number}</span>
              </button>
            ) : (
              <div key={`wa-${n.label}`} className="px-3 py-2 text-xs text-muted-foreground flex items-center gap-2">
                <MessageCircle className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                <span>WhatsApp — connect a WhatsApp number in the Hub first</span>
              </div>
            )
          ))}
          {smsOptions.length + waOptions.length === 0 && (
            <p className="px-3 py-2.5 text-xs text-muted-foreground">No textable number yet — set this phone's type to Mobile or WhatsApp.</p>
          )}
        </div>
      )}
    </div>
  );
}