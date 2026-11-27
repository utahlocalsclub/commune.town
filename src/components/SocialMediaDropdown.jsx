import { Linkedin, Facebook, Instagram, Globe, MessageCircle } from "lucide-react";

const PLATFORMS = [
  { key: "linkedin", label: "LinkedIn", icon: Linkedin, color: "text-blue-600 hover:bg-blue-50", prefix: "https://" },
  { key: "facebook", label: "Facebook", icon: Facebook, color: "text-blue-700 hover:bg-blue-50" },
  { key: "social_facebook", label: "Facebook", icon: Facebook, color: "text-blue-700 hover:bg-blue-50" },
  { key: "instagram", label: "Instagram", icon: Instagram, color: "text-pink-600 hover:bg-pink-50" },
  { key: "social_instagram", label: "Instagram", icon: Instagram, color: "text-pink-600 hover:bg-pink-50" },
  { key: "twitter", label: "Twitter / X", icon: MessageCircle, color: "text-sky-600 hover:bg-sky-50" },
  { key: "website", label: "Website", icon: Globe, color: "text-purple-600 hover:bg-purple-50" },
];

export default function SocialMediaDropdown({ contact, size = "sm" }) {
  // Render social links inline, spread left-to-right (no dropdown menu).
  const seen = new Set();
  const socials = PLATFORMS
    .filter(p => {
      const val = contact?.[p.key];
      if (!val) return false;
      const canonical = p.label.toLowerCase();
      if (seen.has(canonical)) return false;
      seen.add(canonical);
      return true;
    })
    .map(p => ({ ...p, value: contact[p.key] }));

  if (socials.length === 0) return null;

  const iconSize = size === "lg" ? "w-4 h-4" : "w-3.5 h-3.5";
  const btnSize = size === "lg" ? "w-8 h-8" : "w-7 h-7";

  const normalizeUrl = (value, prefix) => {
    if (!value) return "#";
    if (value.startsWith("http")) return value;
    if (prefix) return prefix + value;
    if (value.startsWith("@")) return `https://instagram.com/${value.slice(1)}`;
    return value;
  };

  return (
    <div className="flex items-center gap-1">
      {socials.map(s => {
        const url = normalizeUrl(s.value, s.prefix);
        return (
          <a
            key={s.key}
            href={url}
            target="_blank"
            rel="noreferrer"
            onClick={e => e.stopPropagation()}
            className={`${btnSize} rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${s.color}`}
            title={`${s.label}: ${s.value}`}
          >
            <s.icon className={iconSize} />
          </a>
        );
      })}
    </div>
  );
}