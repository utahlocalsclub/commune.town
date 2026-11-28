import { useLocation } from "react-router-dom";
import { AlertTriangle, ExternalLink, Newspaper, Share2 } from "lucide-react";

const SERVICES = {
  "/stack/social": {
    title: "Social",
    icon: Share2,
    lede: "Social schedules and publishes posts. It runs next to Commune.town as its own service, and this app reaches it only through its address.",
    url: import.meta.env.VITE_SOCIAL_URL || "http://127.0.0.1:4010",
    local: "On this computer it listens at 127.0.0.1:4010. A console for its background jobs listens at 127.0.0.1:4011.",
  },
  "/stack/newsletters": {
    title: "Newsletters",
    icon: Newspaper,
    lede: "Newsletters sends email campaigns. It runs next to Commune.town as its own service, with its own database, and this app reaches it only through its address.",
    url: import.meta.env.VITE_NEWSLETTERS_URL || "http://127.0.0.1:4000",
    local: "On this computer it listens at 127.0.0.1:4000. The default setup captures outgoing mail in a local mailbox viewer at 127.0.0.1:8025 and does not deliver it to the internet.",
  },
};

export default function StackService() {
  const { pathname } = useLocation();
  const service = SERVICES[pathname] || SERVICES["/stack/social"];
  const Icon = service.icon;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <Icon className="w-7 h-7 text-primary" />
          <h1 className="text-3xl font-syne font-bold">{service.title}</h1>
        </div>
        <p className="text-muted-foreground mt-2">{service.lede}</p>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <p className="text-sm">{service.local}</p>
        <a
          href={service.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          Open {service.title}
          <ExternalLink className="w-4 h-4" />
        </a>
        <p className="text-xs text-muted-foreground break-all">{service.url}</p>
      </div>

      <div className="flex gap-3 p-4 border border-amber-500/40 bg-amber-500/10 rounded-xl">
        <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm space-y-2">
          <p className="font-medium">A public address is required for the hosted app.</p>
          <p className="text-muted-foreground">
            Commune.town&apos;s backend runs on Base44 cloud. That cloud cannot call a service that is only on this computer.
            Social and Newsletters need a public URL (a tunnel or a VPS) before the hosted app can use them.
            Opening the service in a browser on this machine still works.
          </p>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Social and Newsletters are separate programs with their own licenses. Source and notices are in the repository at THIRD_PARTY/NOTICE.md.
      </p>
    </div>
  );
}
