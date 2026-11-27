import TeamChat from "@/components/hub/TeamChat";

// Pop-out standalone shell for team chat (opened via window.open('/team-chat')).
export default function TeamChatPage() {
  return <TeamChat standalone />;
}