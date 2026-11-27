import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import {
  Wallet, CreditCard, Landmark, Bitcoin, Hexagon, Smartphone, Zap,
  Plus, X, Check, Loader2, Trash2, ShieldCheck,
} from "lucide-react";

// Supported payment method types. Every type asks for exactly what IT needs
// (info + required fields). Only safe reference info is stored — full
// card/account numbers are never saved (last 4 + routing only).
const TYPES = [
  { value: "venmo", label: "Venmo", icon: Smartphone, info: "Your Venmo handle — how you send and receive Venmo payments.", required: ["handle"], fields: [{ key: "handle", label: "Venmo handle", placeholder: "@yourname" }] },
  { value: "paypal", label: "PayPal", icon: Wallet, info: "The email on your PayPal account — used for PayPal payments.", required: ["email"], fields: [{ key: "email", label: "PayPal email", placeholder: "you@example.com" }] },
  { value: "bitcoin", label: "Bitcoin", icon: Bitcoin, info: "Your Bitcoin wallet address.", required: ["wallet_address"], fields: [{ key: "wallet_address", label: "Bitcoin wallet address", placeholder: "bc1..." }] },
  { value: "ethereum", label: "Ethereum", icon: Hexagon, info: "Your Ethereum wallet address.", required: ["wallet_address"], fields: [{ key: "wallet_address", label: "Ethereum wallet address", placeholder: "0x..." }] },
  {
    value: "card", label: "Credit / Debit Card", icon: CreditCard,
    info: "Plan upgrades run through the secure card checkout — save the card you'll use so it's on file. Only the last 4 digits are ever stored.",
    required: ["card_brand", "card_last4"],
    fields: [
      { key: "card_brand", label: "Card brand", placeholder: "Visa, Mastercard, Amex, Discover..." },
      { key: "card_last4", label: "Last 4 digits", placeholder: "1234", maxLength: 4 },
      { key: "exp_month", label: "Expiration month (1-12)", placeholder: "12", type: "number" },
      { key: "exp_year", label: "Expiration year", placeholder: "2028", type: "number" },
    ],
  },
  {
    value: "bank", label: "Bank Account", icon: Landmark,
    info: "Bank details for transfers — the routing number and last 4 digits of the account are all that's stored.",
    required: ["bank_name", "account_last4"],
    fields: [
      { key: "bank_name", label: "Bank name", placeholder: "Chase, Wells Fargo..." },
      { key: "routing_number", label: "Routing number", placeholder: "021000021" },
      { key: "account_last4", label: "Last 4 of account number", placeholder: "4321", maxLength: 4 },
    ],
  },
  { value: "stripe", label: "Stripe", icon: Zap, info: "The email on your Stripe account — for Stripe-connected payouts and invoices.", required: ["email"], fields: [{ key: "email", label: "Stripe account email", placeholder: "you@example.com" }] },
];

const summary = (m) => {
  switch (m.type) {
    case "venmo": return m.handle;
    case "paypal": case "stripe": return m.email;
    case "bitcoin": case "ethereum": return m.wallet_address;
    case "card": return `${m.card_brand || "Card"} •••• ${m.card_last4 || ""}`;
    case "bank": return `${m.bank_name || "Bank"} •••• ${m.account_last4 || ""}`;
    default: return m.label;
  }
};

const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

export default function PaymentMethodsPanel() {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [type, setType] = useState("card");
  const [label, setLabel] = useState("");
  const [fields, setFields] = useState({});
  const [makeDefault, setMakeDefault] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = () => base44.entities.PaymentMethod.list("-updated_date", 50)
    .then(r => setMethods(r || []))
    .catch(() => {})
    .finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const current = methods.find(m => m.is_default) || methods[0] || null;
  const typeDef = TYPES.find(t => t.value === type);

  const handleAdd = async () => {
    // Each type validates exactly what it needs — nothing saves half-filled.
    const missing = (typeDef.required || []).filter(k => !(fields[k] || "").toString().trim());
    if (missing.length) {
      alert("Please fill in: " + missing.map(k => (typeDef.fields.find(f => f.key === k) || {}).label || k).join(", "));
      return;
    }
    if (type === "card" && !/^\d{4}$/.test((fields.card_last4 || "").trim())) { alert("Card last 4 must be exactly 4 digits."); return; }
    if (type === "bank" && !/^\d{4}$/.test((fields.account_last4 || "").trim())) { alert("Account last 4 must be exactly 4 digits."); return; }
    if (type === "venmo" && !(fields.handle || "").trim().startsWith("@")) { alert("Venmo handles start with @ — e.g. @yourname."); return; }
    if ((type === "paypal" || type === "stripe") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((fields.email || "").trim())) { alert("Enter a valid email address."); return; }
    if ((type === "bitcoin" || type === "ethereum") && (fields.wallet_address || "").trim().length < 10) { alert("That wallet address looks too short — double-check it."); return; }
    setSaving(true);
    try {
      const payload = { type, label: label.trim() || typeDef.label, ...fields };
      if (makeDefault || !current) {
        const others = methods.filter(m => m.is_default);
        if (others.length) await base44.entities.PaymentMethod.bulkUpdate(others.map(m => ({ id: m.id, is_default: false })));
        payload.is_default = true;
      }
      await base44.entities.PaymentMethod.create(payload);
      setFields({}); setLabel(""); setShowAdd(false);
      load();
    } catch (e) {
      alert("Failed to save payment method: " + (e?.message || "try again"));
    } finally {
      setSaving(false);
    }
  };

  const setDefault = async (id) => {
    const others = methods.filter(m => m.is_default && m.id !== id);
    if (others.length) await base44.entities.PaymentMethod.bulkUpdate(others.map(m => ({ id: m.id, is_default: false })));
    await base44.entities.PaymentMethod.update(id, { is_default: true });
    load();
  };

  const remove = async (id) => {
    if (!confirm("Remove this payment method?")) return;
    await base44.entities.PaymentMethod.delete(id);
    load();
  };

  return (
    <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-muted-foreground" />
          <h3 className="font-syne font-bold">Payment Methods</h3>
        </div>
        <button onClick={() => setShowAdd(s => !s)} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex-shrink-0">
          <Plus className="w-3.5 h-3.5" /> Add New
        </button>
      </div>

      <p className="text-[11px] text-muted-foreground">Upgrading your plan runs through the secure checkout (card). Everything saved here records how you pay and get paid with each method — full card and account numbers are never stored.</p>

      {/* Current payment method */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading payment methods…</div>
      ) : current ? (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/25">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            {(() => { const Icon = (TYPES.find(t => t.value === current.type) || TYPES[4]).icon; return <Icon className="w-4 h-4 text-primary" />; })()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground">Current payment method</p>
            <p className="text-sm font-semibold truncate">{current.label}</p>
            <p className="text-xs text-muted-foreground truncate">{summary(current)}</p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary text-white flex-shrink-0">DEFAULT</span>
          <button onClick={() => remove(current.id)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove this payment method"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No payment method saved yet — add one below.</p>
      )}

      {/* All saved methods */}
      {methods.length > 1 && (
        <div className="space-y-2">
          {methods.filter(m => m.id !== current?.id).map(m => {
            const TypeIcon = (TYPES.find(t => t.value === m.type) || TYPES[4]).icon;
            return (
              <div key={m.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-border">
                <TypeIcon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{m.label}</p>
                  <p className="text-xs text-muted-foreground truncate">{summary(m)}</p>
                </div>
                <button onClick={() => setDefault(m.id)} className="text-xs text-primary hover:underline flex-shrink-0">Set Default</button>
                <button onClick={() => remove(m.id)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add form */}
      {showAdd && (
        <div className="border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">New Payment Method</p>
            <button onClick={() => setShowAdd(false)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {TYPES.map(t => (
                <button key={t.value} type="button" onClick={() => { setType(t.value); setFields({}); }}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${type === t.value ? "bg-primary/10 border-primary text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  <t.icon className="w-3.5 h-3.5 flex-shrink-0" /> {t.label.split(" (")[0]}
                </button>
              ))}
            </div>
          </div>
          {typeDef.info && <p className="text-[11px] text-muted-foreground bg-muted/50 border border-border rounded-lg px-3 py-2">{typeDef.info}</p>}
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Nickname</label>
            <input value={label} onChange={e => setLabel(e.target.value)} placeholder={typeDef.label} className={inputCls} />
          </div>
          {typeDef.fields.map(f => (
            <div key={f.key}>
              <label className="text-xs font-medium text-muted-foreground block mb-1">{f.label}</label>
              <input
                value={fields[f.key] || ""}
                maxLength={f.maxLength}
                type={f.type || "text"}
                onChange={e => setFields(s => ({ ...s, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                className={inputCls}
              />
            </div>
          ))}
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={makeDefault} onChange={e => setMakeDefault(e.target.checked)} className="w-4 h-4" />
            Set as my current payment method
          </label>
          <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0 text-green-600" />
            For security, only reference info is stored (last 4 digits, handles, wallet addresses) — never full card or account numbers.
          </p>
          <button onClick={handleAdd} disabled={saving} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Save Payment Method
          </button>
        </div>
      )}
    </div>
  );
}