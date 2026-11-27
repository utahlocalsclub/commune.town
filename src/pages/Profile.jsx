import { useState, useEffect } from "react";
import { Database, Image as ImageIcon, Calculator, Users, User as UserIcon } from "lucide-react";
import TrackingData from "./TrackingData";
import MediaLibrary from "./MediaLibrary";
import Taxes from "./Taxes";
import TeamPage from "./TeamPage";
import AboutMeTab from "@/components/profile/AboutMeTab";

const TABS = [
  { key: "about", label: "About Me", icon: UserIcon, component: AboutMeTab },
  { key: "tracking", label: "Tracking Data", icon: Database, component: TrackingData },
  { key: "media", label: "Media & Files", icon: ImageIcon, component: MediaLibrary },
  { key: "taxes", label: "Taxes", icon: Calculator, component: Taxes },
  { key: "team", label: "Team", icon: Users, component: TeamPage },
];

export default function Profile() {
  const [activeTab, setActiveTab] = useState(() => {
    // A ?tab= link (e.g. from the user menu) wins; otherwise the last tab the
    // user had open; otherwise About Me — the landing tab.
    const urlParams = new URLSearchParams(window.location.search);
    const fromUrl = urlParams.get("tab");
    if (fromUrl && TABS.find(t => t.key === fromUrl)) return fromUrl;
    const saved = localStorage.getItem("profile_active_tab");
    return saved && TABS.find(t => t.key === saved) ? saved : "about";
  });

  // Keep the URL's ?tab= in sync so navigating back/forward keeps the tab.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", activeTab);
      window.history.replaceState({}, "", url);
    } catch {}
  }, [activeTab]);

  const switchTab = (key) => {
    setActiveTab(key);
    localStorage.setItem("profile_active_tab", key);
  };

  const ActiveComponent = TABS.find(t => t.key === activeTab)?.component;

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto py-2">
            {TABS.map(t => {
              const Icon = t.icon;
              return (
                <button key={t.key} onClick={() => switchTab(t.key)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${activeTab === t.key ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted"}`}>
                  <Icon className="w-4 h-4" /> {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {ActiveComponent && <ActiveComponent />}
    </div>
  );
}