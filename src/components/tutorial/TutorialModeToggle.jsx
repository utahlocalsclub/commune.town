import { Lightbulb } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useTutorialMode, setTutorialMode } from "@/lib/tutorialMode";

// Profile-menu switch for tutorial helper mode.
export default function TutorialModeToggle() {
  const on = useTutorialMode();
  return (
    <div data-help="tutorial mode" className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-foreground border-b border-border">
      <Lightbulb className="w-4 h-4 text-muted-foreground" />
      <span className="flex-1">Tutorial Mode</span>
      <Switch checked={on} onCheckedChange={(v) => setTutorialMode(v)} />
    </div>
  );
}