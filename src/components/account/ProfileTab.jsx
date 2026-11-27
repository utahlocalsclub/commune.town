import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Check, Loader2 } from "lucide-react";
import { PLAN_DISPLAY_NAMES } from "@/lib/plans";
import EmailSignatureSection from "@/components/settings/EmailSignatureSection";
import AIAssistantCard from "./AIAssistantCard";

const inputCls = "w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

export default function ProfileTab() {
  const { user } = useAuth();
  const [profile, setProfile] = useState({
    full_name: user?.full_name || "",
    phone: user?.phone || "",
    company_name: user?.company_name || "",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const saveProfile = async () => {
    setSaving(true);
    await base44.auth.updateMe(profile);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-5">
        <h2 className="font-syne font-bold text-lg">Profile Information</h2>

        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
            <span className="text-primary font-syne font-bold text-2xl">{user?.full_name?.charAt(0) || "U"}</span>
          </div>
          <div>
            <p className="font-semibold">{user?.full_name}</p>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
            <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full font-medium capitalize">{PLAN_DISPLAY_NAMES[user?.plan] || "Free"} plan</span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {[
            { label: "Full Name", key: "full_name", placeholder: "Your name" },
            { label: "Company Name", key: "company_name", placeholder: "Your company" },
            { label: "Phone", key: "phone", placeholder: "+1 555 000 0000" },
          ].map(({ label, key, placeholder }) => (
            <div key={key}>
              <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
              <input
                value={profile[key] || ""}
                onChange={e => setProfile(p => ({ ...p, [key]: e.target.value }))}
                placeholder={placeholder}
                className={inputCls}
              />
            </div>
          ))}
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Email</label>
            <input value={user?.email || ""} disabled
              className="w-full px-3 py-2.5 bg-muted border border-border rounded-xl text-sm text-muted-foreground cursor-not-allowed" />
          </div>
        </div>

        {user?.referral_code && (
          <div className="bg-primary/5 rounded-xl p-4 border border-primary/20">
            <p className="text-xs font-medium text-muted-foreground mb-1">Your Referral Code</p>
            <p className="font-mono font-bold text-primary text-lg">{user.referral_code}</p>
            <p className="text-xs text-muted-foreground mt-1">Share this to earn commission. Manage referrals from the Referrals tab.</p>
          </div>
        )}

        <button
          onClick={saveProfile}
          disabled={saving}
          className="flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all disabled:opacity-60"
        >
          {saved ? <><Check className="w-4 h-4" /> Saved!</> : saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
        </button>
      </div>

      <EmailSignatureSection />
      <AIAssistantCard />
    </div>
  );
}