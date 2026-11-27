import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Plus, Trash2, Shield, ShieldOff, Mail, Loader2 } from "lucide-react";

export default function EmailRulesModal({ onClose, onSaved }) {
  const [rules, setRules] = useState(null);
  const [emailAddr, setEmailAddr] = useState("");
  const [ruleType, setRuleType] = useState("never_show");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const data = await base44.entities.EmailRule.list("-created_date", 200).catch(() => []);
    setRules(data || []);
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!emailAddr.trim()) return;
    setSaving(true);
    try {
      await base44.entities.EmailRule.create({
        email_address: emailAddr.trim().toLowerCase(),
        rule_type: ruleType,
        label: ruleType === "never_show" ? "Never show in activities" : "Always show until replied",
        active: true,
      });
      setEmailAddr("");
      await load();
      onSaved?.();
    } catch (e) { alert("Failed to add rule: " + e.message); }
    finally { setSaving(false); }
  };

  const remove = async (id) => {
    await base44.entities.EmailRule.delete(id);
    setRules(r => (r || []).filter(x => x.id !== id));
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-syne font-bold flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> Email Activity Rules</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <p className="text-sm text-muted-foreground">
            Control which emails create activities and tasks. Use <strong>Never Show</strong> to block an address entirely, or <strong>Always Show Until Replied</strong> to keep tasks active until you respond.
          </p>

          {/* Add new rule */}
          <div className="flex gap-2">
            <input
              value={emailAddr}
              onChange={e => setEmailAddr(e.target.value)}
              placeholder="email@example.com"
              className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <select value={ruleType} onChange={e => setRuleType(e.target.value)} className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
              <option value="never_show">Never Show</option>
              <option value="always_show_until_replied">Show Until Replied</option>
            </select>
            <button onClick={add} disabled={saving || !emailAddr.trim()} className="flex items-center gap-1 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add
            </button>
          </div>

          {/* Existing rules */}
          {!rules ? (
            <div className="text-center py-6 text-muted-foreground text-sm">Loading rules...</div>
          ) : rules.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-sm">
              <Mail className="w-8 h-8 mx-auto mb-2 opacity-30" />
              No rules yet. Add an email address above to control how it's handled.
            </div>
          ) : (
            <div className="space-y-2">
              {rules.map(r => (
                <div key={r.id} className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg border border-border">
                  {r.rule_type === "never_show" ? <ShieldOff className="w-4 h-4 text-red-500 flex-shrink-0" /> : <Shield className="w-4 h-4 text-green-500 flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{r.email_address}</p>
                    <p className="text-xs text-muted-foreground">{r.rule_type === "never_show" ? "Never creates activities" : "Always shows until you reply"}</p>
                  </div>
                  <button onClick={() => remove(r.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}