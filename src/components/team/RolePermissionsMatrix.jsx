import { useState, Fragment } from "react";
import { base44 } from "@/api/base44Client";
import { Shield, Loader2, Check, RotateCcw, Save } from "lucide-react";
import { PERMISSION_CATALOG, TEAM_ROLES, DEFAULT_ROLE_PERMISSIONS, getRolePermissions } from "@/lib/teamPermissions";

export default function RolePermissionsMatrix({ team }) {
  const [perms, setPerms] = useState(() => getRolePermissions(team));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const toggle = (role, key) => {
    setPerms((prev) => {
      const list = prev[role] || [];
      return { ...prev, [role]: list.includes(key) ? list.filter((k) => k !== key) : [...list, key] };
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      await base44.functions.invoke("teamManagement", {
        action: "update_role_permissions",
        team_id: team.id,
        role_permissions: perms,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      alert(e?.response?.data?.error || "Failed to save permissions");
    } finally {
      setSaving(false);
    }
  };

  const groups = [...new Set(PERMISSION_CATALOG.map((p) => p.group))];

  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> Roles &amp; Permissions</h2>
        <div className="flex items-center gap-2">
          <button onClick={() => setPerms(DEFAULT_ROLE_PERMISSIONS)} className="flex items-center gap-1.5 px-3 py-2 text-xs border border-border rounded-lg hover:bg-muted"><RotateCcw className="w-3.5 h-3.5" /> Reset to defaults</button>
          <button onClick={save} disabled={saving} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />} {saved ? "Saved" : "Save"}
          </button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground mb-4">Choose what each role can do. You (team lead) always keep full access. Assign a role to each member on the Members tab.</p>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left font-medium text-muted-foreground py-2 pr-3 min-w-52">Permission</th>
              {TEAM_ROLES.map((r) => (
                <th key={r.value} className="text-center font-medium text-muted-foreground px-2 py-2 min-w-24">{r.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group}>
                <tr className="bg-muted/30"><td colSpan={TEAM_ROLES.length + 1} className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{group}</td></tr>
                {PERMISSION_CATALOG.filter((p) => p.group === group).map((p) => (
                  <tr key={p.key} className="border-b border-border/50">
                    <td className="py-2 pr-3"><p className="font-medium">{p.label}</p><p className="text-xs text-muted-foreground">{p.description}</p></td>
                    {TEAM_ROLES.map((r) => {
                      const checked = (perms[r.value] || []).includes(p.key);
                      return (
                        <td key={r.value} className="text-center px-2">
                          <button onClick={() => toggle(r.value, p.key)} className={`w-6 h-6 rounded-md border inline-flex items-center justify-center transition-colors ${checked ? "bg-primary border-primary text-white" : "border-border hover:bg-muted"}`}>
                            <Check className={`w-3.5 h-3.5 ${checked ? "" : "opacity-0"}`} />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}