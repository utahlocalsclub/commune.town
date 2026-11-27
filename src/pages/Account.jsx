import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { User, Settings as SettingsIcon, Gift, Crown } from "lucide-react";
import ProfileTab from "@/components/account/ProfileTab";
import BillingTab from "@/components/settings/BillingTab";
import Settings from "./Settings";
import Referrals from "./Referrals";

const TABS = [
  { key: "profile", label: "Profile", icon: User, component: ProfileTab },
  { key: "settings", label: "Settings", icon: SettingsIcon, component: () => <Settings embedded /> },
  { key: "referrals", label: "Referrals", icon: Gift, component: Referrals },
  { key: "plan", label: "Current Plan", icon: Crown, component: BillingTab },
];

// Unified account page — Profile, Settings, Referrals and Current Plan all
// live here as tabs. Adding a new tab is just one more entry in TABS.
export default function Account() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => {
    const fromUrl = searchParams.get("tab");
    if (fromUrl && TABS.find(t => t.key === fromUrl)) return fromUrl;
    const saved = localStorage.getItem("account_active_tab");
    return saved && TABS.find(t => t.key === saved) ? saved : "profile";
  });

  const switchTab = (key) => {
    setActiveTab(key);
    localStorage.setItem("account_active_tab", key);
  };

  const ActiveComponent = TABS.find(t => t.key === activeTab)?.component;

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-20 bg-card border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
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
      <div className="max-w-5xl mx-auto p-4 sm:p-6">
        {ActiveComponent && <ActiveComponent />}
      </div>
    </div>
  );
}