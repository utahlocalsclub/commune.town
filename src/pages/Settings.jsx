import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Building2, CreditCard, Check, Link2, RefreshCw, FileText, Mail, MicVocal } from "lucide-react";
import CrossAppSync from "@/components/settings/CrossAppSync";
import ConnectedAccounts from "@/components/settings/ConnectedAccounts";
import EmailSettingsSection from "@/components/settings/EmailSettingsSection";
import LiveVoiceChatSettings from "@/components/settings/LiveVoiceChatSettings";
import PassiveListenerSettings from "@/components/settings/PassiveListenerSettings";
import BillingTab from "@/components/settings/BillingTab";
import { getBusinessSettings, saveBusinessSettings, DEFAULT_BUSINESS_SETTINGS } from "@/lib/businessSettings";

const BUSINESS_TYPES = ["Sales", "Marketing", "MLM / Network Marketing", "Real Estate", "Insurance", "Consulting", "Agency", "E-commerce", "SaaS / Tech", "Other"];

// Grouped sub-pages. To add a new settings page later, add an entry here and a
// matching content block below.
const GROUPS = [
  { label: "Workspace", items: [
    { key: "business", label: "Business", icon: Building2 },
    { key: "billing", label: "Billing & Payments", icon: CreditCard },
  ]},
  { label: "Connections", items: [
    { key: "accounts", label: "Connected Accounts", icon: Link2 },
    { key: "sync", label: "Cross-App Sync", icon: RefreshCw },
    { key: "email", label: "Email", icon: Mail },
  ]},
  { label: "AI & Voice", items: [
    { key: "voice", label: "Live Voice Chat", icon: MicVocal },
  ]},
];

export default function Settings({ embedded = false }) {
  const [business, setBusiness] = useState(DEFAULT_BUSINESS_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    const savedTab = localStorage.getItem("settings_active_tab");
    return GROUPS.some(g => g.items.some(i => i.key === savedTab)) ? savedTab : "business";
  });

  useEffect(() => { setBusiness(getBusinessSettings()); }, []);

  const switchTab = (key) => {
    setActiveTab(key);
    localStorage.setItem("settings_active_tab", key);
  };

  const saveBusiness = async () => {
    setSaving(true);
    saveBusinessSettings(business);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  return (
    <div className={embedded ? "" : "p-6 space-y-6 max-w-5xl mx-auto"}>
      {!embedded && (
        <div>
          <h1 className="text-3xl font-syne font-bold">Settings</h1>
          <p className="text-muted-foreground mt-1">Manage your business, billing, and connections.</p>
        </div>
      )}

      <div className="flex items-center gap-3 p-3 bg-card border border-border rounded-xl">
        <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        <span className="text-sm text-muted-foreground">Legal:</span>
        <Link to="/legal" target="_blank" className="text-sm text-primary hover:underline">Privacy Policy</Link>
        <span className="text-muted-foreground">·</span>
        <Link to="/legal?tab=terms" target="_blank" className="text-sm text-primary hover:underline">Terms of Service</Link>
        <span className="text-muted-foreground">·</span>
        <Link to="/data-deletion" target="_blank" className="text-sm text-primary hover:underline">Data</Link>
      </div>

      <div className="grid md:grid-cols-[210px_1fr] gap-6 items-start">
        {/* Sub-page navigation */}
        <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible md:sticky md:top-20 bg-card border border-border rounded-xl p-2 md:w-full">
          {GROUPS.map(g => (
            <div key={g.label} className="flex md:flex-col gap-1">
              <p className="hidden md:block px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">{g.label}</p>
              {g.items.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => switchTab(item.key)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${activeTab === item.key ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" /> {item.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Content */}
        <div className="min-w-0">
          {activeTab === "business" && (
            <div className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-5">
              <div>
                <h2 className="font-syne font-bold text-lg">Business Customization</h2>
                <p className="text-sm text-muted-foreground mt-1">Customize this CRM for your business type. These settings power Google search defaults and personalize your experience.</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Business Name</label>
                  <input
                    value={business.business_name}
                    onChange={e => setBusiness(b => ({ ...b, business_name: e.target.value }))}
                    placeholder="Your company name"
                    className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Business Type</label>
                  <select
                    value={business.business_type}
                    onChange={e => setBusiness(b => ({ ...b, business_type: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    {BUSINESS_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Industry</label>
                  <input
                    value={business.industry}
                    onChange={e => setBusiness(b => ({ ...b, industry: e.target.value }))}
                    placeholder="e.g. Soap, SaaS, Real Estate..."
                    className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Default Search City</label>
                    <input
                      value={business.default_search_city}
                      onChange={e => setBusiness(b => ({ ...b, default_search_city: e.target.value }))}
                      placeholder="Springfield"
                      className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">State</label>
                    <input
                      value={business.default_search_state}
                      onChange={e => setBusiness(b => ({ ...b, default_search_state: e.target.value }))}
                      placeholder="ST"
                      className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-primary/5 rounded-xl p-4 border border-primary/20">
                <p className="text-xs text-muted-foreground">
                  <strong className="text-primary">Google Search:</strong> When you click the search icon on any contact card, it searches "{business.business_name || 'your company'}" + the contact's company name + their city (or "{business.default_search_city}" if no city is set).
                </p>
              </div>

              <div className="bg-primary/5 rounded-xl p-4 border border-primary/20 space-y-2">
                <p className="text-xs font-medium text-foreground">Default Call Action</p>
                <p className="text-[11px] text-muted-foreground">Clicking a phone number anywhere in Commune.town uses this action one-click. Pick WhatsApp if you rarely call, or Google Voice if that's your line.</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: "standard", label: "Standard Phone" },
                    { key: "google_voice", label: "Google Voice" },
                    { key: "whatsapp", label: "WhatsApp" },
                  ].map(o => (
                    <button key={o.key} type="button" onClick={() => setBusiness(b => ({ ...b, default_call_action: o.key }))} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${business.default_call_action === o.key ? "bg-primary text-white" : "bg-background border border-border text-muted-foreground hover:text-foreground"}`}>{o.label}</button>
                  ))}
                </div>
              </div>

              <button
                onClick={saveBusiness}
                disabled={saving}
                className="flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all disabled:opacity-60"
              >
                {saved ? <><Check className="w-4 h-4" /> Saved!</> : "Save Business Settings"}
              </button>
            </div>
          )}

          {activeTab === "billing" && <BillingTab />}

          {activeTab === "accounts" && <ConnectedAccounts />}

          {activeTab === "sync" && <CrossAppSync />}

          {activeTab === "email" && <EmailSettingsSection />}

          {activeTab === "voice" && (
            <div className="space-y-6">
              <PassiveListenerSettings />
              <LiveVoiceChatSettings />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}