import { useState, useRef, useEffect } from "react";
import { Navigation, MapPin, ChevronDown, Apple, Car } from "lucide-react";

/**
 * Dropdown button for navigating to a contact's address using
 * Google Maps, Apple Maps, or Waze. Appears when the contact has
 * enough address data to navigate to.
 */
export default function AddressNav({ contact }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const { street, street2, city, state, zip } = contact || {};
  const hasAddress = !!(street || (city && state));

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!hasAddress) return null;

  const fullAddress = [street, street2, city, state, zip].filter(Boolean).join(", ");
  const encoded = encodeURIComponent(fullAddress);

  const options = [
    { id: "google_maps", label: "Google Maps", icon: MapPin, color: "text-red-500", url: `https://www.google.com/maps/dir/?api=1&destination=${encoded}` },
    { id: "apple_maps", label: "Apple Maps", icon: Apple, color: "text-gray-700", url: `https://maps.apple.com/?daddr=${encoded}` },
    { id: "waze", label: "Waze", icon: Car, color: "text-blue-500", url: `https://www.waze.com/ul?q=${encoded}&navigate=yes` },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-sm font-medium transition-colors"
        title={`Navigate to ${fullAddress}`}
      >
        <Navigation className="w-4 h-4 text-primary" />
        <span className="hidden sm:inline">Navigate</span>
        <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 bg-card border border-border rounded-xl shadow-lg z-30 w-44 overflow-hidden">
          <div className="px-3 py-1.5 text-[10px] text-muted-foreground border-b border-border bg-muted/30 truncate">
            {fullAddress}
          </div>
          {options.map((opt) => {
            const Icon = opt.icon;
            return (
              <a
                key={opt.id}
                href={opt.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 px-3 py-2 hover:bg-muted text-sm transition-colors"
              >
                <Icon className={`w-4 h-4 ${opt.color}`} />
                <span>{opt.label}</span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}