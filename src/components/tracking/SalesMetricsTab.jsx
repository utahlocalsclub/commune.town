import { useState, useEffect } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { DollarSign, TrendingUp, Users, Target, Award, Percent, Lightbulb } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

const CHART_COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4"];

function MetricCard({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <div className={`w-8 h-8 rounded-lg ${color} flex items-center justify-center`}>
          <Icon className="w-4 h-4" />
        </div>
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

export default function SalesMetricsTab() {
  const ws = useWorkspaceEntities();
  const [data, setData] = useState({ opportunities: [], contacts: [], activities: [], accounts: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [opportunities, contacts, activities, accounts] = await Promise.all([
          ws.list("Opportunity", "-updated_date", 500).catch(() => []),
          ws.list("Contact", "-updated_date", 500).catch(() => []),
          ws.list("Activity", "-created_date", 500).catch(() => []),
          ws.list("Account", "-updated_date", 500).catch(() => []),
        ]);
        setData({ opportunities: opportunities || [], contacts: contacts || [], activities: activities || [], accounts: accounts || [] });
      } catch { /* silent */ }
      finally { setLoading(false); }
    };
    fetchData();
  }, [ws.isTeamMode]);

  if (loading) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  const { opportunities, contacts, activities, accounts } = data;
  const wonDeals = opportunities.filter(o => o.status === "won");
  const lostDeals = opportunities.filter(o => o.status === "lost");
  const openDeals = opportunities.filter(o => !["won", "lost"].includes(o.status));
  const wonRevenue = wonDeals.reduce((s, o) => s + (o.expected_revenue || 0), 0);
  const pipelineValue = openDeals.reduce((s, o) => s + (o.expected_revenue || 0), 0);
  const totalClosed = wonDeals.length + lostDeals.length;
  const winRate = totalClosed > 0 ? (wonDeals.length / totalClosed) * 100 : 0;
  const avgDealSize = wonDeals.length > 0 ? wonRevenue / wonDeals.length : 0;
  const contactsWithOpps = new Set(opportunities.map(o => o.contact_id).filter(Boolean)).size;
  const conversionRate = contacts.length > 0 ? (contactsWithOpps / contacts.length) * 100 : 0;
  const revenuePerContact = contacts.length > 0 ? wonRevenue / contacts.length : 0;

  const dealsByStatus = ["opportunity", "qualified", "proposal", "negotiation", "won", "lost"].map(s => ({
    name: s, count: opportunities.filter(o => o.status === s).length,
  }));

  const phases = ["New", "Called", "Interested", "Meeting Set", "Proposal", "Negotiation", "Won", "Lost"];
  const contactsByPhase = phases.map(p => ({ name: p, count: contacts.filter(c => c.pipeline_phase === p).length }));

  const actTypes = ["call", "email", "meeting", "whatsapp", "note", "task"];
  const activitiesByType = actTypes.map(t => ({ name: t, value: activities.filter(a => a.type === t).length })).filter(a => a.value > 0);

  const sources = [...new Set(contacts.map(c => c.source).filter(Boolean))];
  const contactsBySource = sources.map(s => ({ name: s, count: contacts.filter(c => c.source === s).length })).sort((a, b) => b.count - a.count).slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Metrics grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard icon={DollarSign} label="Won Revenue" value={`$${wonRevenue.toLocaleString()}`} sub={`${wonDeals.length} deals won`} color="bg-green-50 text-green-600" />
        <MetricCard icon={TrendingUp} label="Pipeline Value" value={`$${pipelineValue.toLocaleString()}`} sub={`${openDeals.length} open deals`} color="bg-blue-50 text-blue-600" />
        <MetricCard icon={Percent} label="Win Rate" value={`${winRate.toFixed(1)}%`} sub={`${totalClosed} closed`} color="bg-purple-50 text-purple-600" />
        <MetricCard icon={Award} label="Avg Deal Size" value={`$${avgDealSize.toLocaleString(undefined, { maximumFractionDigits: 0 })}`} sub="per won deal" color="bg-amber-50 text-amber-600" />
        <MetricCard icon={Users} label="Contacts" value={contacts.length} sub={`${conversionRate.toFixed(1)}% → deals`} color="bg-cyan-50 text-cyan-600" />
        <MetricCard icon={Target} label="Revenue/Contact" value={`$${revenuePerContact.toLocaleString(undefined, { maximumFractionDigits: 0 })}`} sub="LTV proxy" color="bg-indigo-50 text-indigo-600" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl p-4">
          <h3 className="text-sm font-semibold mb-3">Deals by Status</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={dealsByStatus}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#6366F1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <h3 className="text-sm font-semibold mb-3">Contacts by Pipeline Phase</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={contactsByPhase}>
              <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {activitiesByType.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Activities by Type</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={activitiesByType} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, value }) => `${name}: ${value}`}>
                  {activitiesByType.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {contactsBySource.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Contacts by Source</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={contactsBySource} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={80} />
                <Tooltip />
                <Bar dataKey="count" fill="#F59E0B" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* CAC / LTV note */}
      <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex items-start gap-3">
        <Lightbulb className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
        <div className="text-sm text-muted-foreground">
          <p className="font-medium text-foreground mb-1">Tracking CAC & LTV</p>
          <p>Revenue per contact (${revenuePerContact.toLocaleString(undefined, { maximumFractionDigits: 0 })}) is a rough LTV proxy. To track true Customer Acquisition Cost (CAC), connect your marketing spend data. To track Lifetime Value (LTV), connect recurring revenue and churn data. These metrics will be calculated automatically as more data sources are connected.</p>
        </div>
      </div>
    </div>
  );
}