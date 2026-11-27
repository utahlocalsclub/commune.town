import { useState } from "react";
import { Activity, BarChart3, FileText, Database } from "lucide-react";
import LiveFeedTab from "@/components/tracking/LiveFeedTab";
import SalesMetricsTab from "@/components/tracking/SalesMetricsTab";
import AuditLogTab from "@/components/tracking/AuditLogTab";
import DataExplorerTab from "@/components/tracking/DataExplorerTab";

const TABS = [
  { id: "feed", label: "Live Feed", icon: Activity },
  { id: "sales", label: "Sales Metrics", icon: BarChart3 },
  { id: "logs", label: "Audit Logs", icon: FileText },
  { id: "explorer", label: "Data Explorer", icon: Database },
];

export default function TrackingData() {
  const [tab, setTab] = useState("feed");

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Tracking Data</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track everything happening across your site — sales, activities, system logs, and more. Data is the way to dial in CAC, LTV, and margins.
          </p>
        </div>

        <div className="flex items-center gap-1 mb-6 border-b border-border overflow-x-auto">
          {TABS.map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === "feed" && <LiveFeedTab />}
        {tab === "sales" && <SalesMetricsTab />}
        {tab === "logs" && <AuditLogTab />}
        {tab === "explorer" && <DataExplorerTab />}
      </div>
    </div>
  );
}