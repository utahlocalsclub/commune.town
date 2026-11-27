import { Phone, Smartphone, MessageCircle, Monitor } from "lucide-react";
import { useState } from "react";

const PHONE_TYPES = [
  { value: "phone", icon: Phone, label: "Phone" },
  { value: "mobile", icon: Smartphone, label: "Mobile" },
  { value: "whatsapp", icon: MessageCircle, label: "WhatsApp" },
  { value: "skype", icon: Monitor, label: "Skype" }
];

export default function PhoneTypeToggle({ value, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const current = PHONE_TYPES.find(t => t.value === value);
  const Icon = current?.icon || Phone;

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 hover:bg-muted/80 transition-colors"
      >
        <Icon className="w-3 h-3 text-muted-foreground" />
      </button>

      {isOpen && (
        <div className="absolute top-8 left-0 bg-card border border-border rounded-lg shadow-lg z-40 min-w-32">
          {PHONE_TYPES.map(type => {
            const TypeIcon = type.icon;
            return (
              <button
                key={type.value}
                onClick={() => {
                  onChange(type.value);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted ${value === type.value ? "bg-primary/10 text-primary font-medium" : "text-foreground"}`}
              >
                <TypeIcon className="w-3.5 h-3.5" />
                {type.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}