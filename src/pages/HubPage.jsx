import CommunicationHub from "@/components/CommunicationHub";

export default function HubPage() {
  return (
    <div className="h-screen w-screen overflow-hidden bg-card">
      <CommunicationHub open={true} onToggle={() => window.close()} isStandalone={true} />
    </div>
  );
}