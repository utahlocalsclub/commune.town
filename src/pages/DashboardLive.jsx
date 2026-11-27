import Dashboard from "./Dashboard";

// Full-screen dashboard for the pop-out window (the "Pop Out" button on the
// Dashboard page): no sidebar or hub chrome, a rotation timer that cycles
// through every dashboard until the window closes, and a 10-minute automatic
// refresh of all numbers — built to live on a second monitor.
export default function DashboardLive() {
  return (
    <div className="min-h-screen bg-background">
      <Dashboard popup />
    </div>
  );
}