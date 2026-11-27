import { Workflow } from "lucide-react";

export default function WorkflowRetentionSection({ workflows }) {
  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
      <h3 className="font-semibold mb-1 flex items-center gap-2"><Workflow className="w-4 h-4 text-primary" /> CRM Workflow Retention</h3>
      <p className="text-xs text-muted-foreground mb-4">How many enrolled contacts stay in, complete, or drop out of your automated follow-up workflows.</p>
      {(workflows || []).length === 0 ? (
        <p className="text-sm text-muted-foreground">No workflow enrollments yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground uppercase border-b border-border">
                <th className="px-2 py-1.5">Workflow</th>
                <th className="px-2 py-1.5 text-right">Enrolled</th>
                <th className="px-2 py-1.5 text-right">Active</th>
                <th className="px-2 py-1.5 text-right">Completed</th>
                <th className="px-2 py-1.5 text-right">Stopped</th>
                <th className="px-2 py-1.5 text-right">Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {workflows.map((w, i) => (
                <tr key={i}>
                  <td className="px-2 py-1.5 font-medium truncate max-w-[180px]" title={w.name}>{w.name}</td>
                  <td className="px-2 py-1.5 text-right">{w.enrolled.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right text-green-600 font-medium">{w.active.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right text-primary font-medium">{w.completed.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right text-red-500">{w.stopped.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right font-bold">{w.enrolled ? Math.round((w.completed / w.enrolled) * 100) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}