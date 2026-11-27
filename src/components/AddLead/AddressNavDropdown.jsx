import { useState, useRef, useEffect } from "react";
import { Navigation, ChevronDown, MapPin } from "lucide-react";

const MAP_OPTIONS = [
  { id: "google", label: "Google Maps", url: (addr) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}` },
  { id: "waze", label: "Waze", url: (addr) => `https://waze.com/ul?q=${encodeURIComponent(addr)}` },
  { id: "apple", label: "Apple Maps", url: (addr) => `https://maps.apple.com/?daddr=${encodeURIComponent(addr)}` },
];

export default function AddressNavDropdown({ street, city, state, zip, country, googleMapsUrl, googleBusinessUrl }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const fullAddress = [street, city, state, zip, country].filter(Boolean).join(", ");
  // The business's own Google Maps / Business Profile link (from import or Google sync)
  const businessUrl = googleMapsUrl || googleBusinessUrl;

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // No street address but a Google business link exists — a single button that
  // opens the business's Google Maps page directly.
  if (!fullAddress) {
    if (!businessUrl) return null;
    return (
      <button
        onClick={() => window.open(businessUrl, "_blank")}
        className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1 flex-shrink-0"
        title="Open Google Maps business profile"
      >
        <MapPin className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1"
        title="Navigate to address"
      >
        <Navigation className="w-3.5 h-3.5" />
        <ChevronDown className="w-3 h-3" />
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-1 z-50 w-44 bg-card border border-border rounded-xl shadow-xl py-1">
          {businessUrl && (
            <>
              <button
                onClick={() => { window.open(businessUrl, "_blank"); setOpen(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left font-medium"
                title="Open this business on Google Maps"
              >
                <MapPin className="w-3 h-3 text-blue-600 flex-shrink-0" />
                Google Maps — Business
              </button>
              <div className="border-t border-border my-1" />
            </>
          )}
          {MAP_OPTIONS.map(opt => (
            <button
              key={opt.id}
              onClick={() => { window.open(opt.url(fullAddress), "_blank"); setOpen(false); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left"
            >
              <MapPin className="w-3 h-3 text-blue-600 flex-shrink-0" />
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}