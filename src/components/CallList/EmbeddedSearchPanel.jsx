import { useState, useEffect } from "react";
import { Search, Globe, Facebook, MapPin, X, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { getBusinessSettings } from "@/lib/businessSettings";

/**
 * Collapsible search panel embedded in the Call Session. Shows a pre-filled
 * search bar with quick buttons for Google, Facebook, and Google Maps.
 * Results open in a dedicated reusable window so the call list stays open.
 */
export default function EmbeddedSearchPanel({ contact }) {
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState("");

  const settings = getBusinessSettings();
  const companyName = contact?.company || contact?.name || "";
  const city = contact?.city || settings.default_search_city || "";
  const state = contact?.state || settings.default_search_state || "";

  useEffect(() => {
    if (companyName) setQuery(`${companyName} ${city}`.trim());
  }, [companyName, city]);

  const openSearch = (type) => {
    const q = encodeURIComponent(query || `${companyName} ${city}`);
    let url = "";
    switch (type) {
      case "google":
        url = `https://www.google.com/search?q=${q}`;
        break;
      case "facebook":
        url = `https://www.facebook.com/search/pages/?q=${q}`;
        break;
      case "maps":
        url = `https://www.google.com/maps/search/${q}`;
        break;
      default:
        return;
    }
    window.open(url, "saleshq_search_window");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") openSearch("google");
  };

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden flex-shrink-0">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-muted/50 transition-colors"
      >
        <Search className="w-4 h-4 text-primary flex-shrink-0" />
        <span className="text-sm font-medium flex-1 text-left truncate">Quick Search</span>
        {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>

      {expanded && (
        <div className="px-3 pb-3 space-y-2">
          <div className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search..."
              className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button
              onClick={() => openSearch("google")}
              className="px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 flex items-center gap-1 flex-shrink-0"
              title="Google Search"
            >
              <Globe className="w-4 h-4" /> Search
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => openSearch("facebook")}
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors"
              title="Search Facebook Pages"
            >
              <Facebook className="w-3.5 h-3.5 text-blue-600" /> Facebook
            </button>
            <button
              onClick={() => openSearch("maps")}
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors"
              title="Search Google Maps"
            >
              <MapPin className="w-3.5 h-3.5 text-red-500" /> Maps
            </button>
          </div>
          {contact?.google_maps_url && (
            <a
              href={contact.google_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs text-primary hover:underline"
            >
              <ExternalLink className="w-3 h-3" /> View on Google Maps
            </a>
          )}
        </div>
      )}
    </div>
  );
}