import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Building2 } from "lucide-react";

export default function CompanyAutocomplete({ value, onChange, accounts, allContacts, className, onAccountSelect }) {
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (value && value.trim().length >= 2) {
      const term = value.trim().toLowerCase();
      const fromAccounts = (accounts || []).filter(a => a.name?.toLowerCase().includes(term)).slice(0, 5).map(a => ({ name: a.name, id: a.id, source: "account" }));
      const fromContacts = (allContacts || []).filter(c => c.is_company && c.id !== value && c.name?.toLowerCase().includes(term) && !fromAccounts.find(a => a.name === c.name)).slice(0, 5).map(c => ({ name: c.name, id: c.id, source: "contact" }));
      setSuggestions([...fromAccounts, ...fromContacts]);
      setShowDropdown(true);
    } else {
      setSuggestions([]);
      setShowDropdown(false);
    }
    setHighlightIdx(-1);
  }, [value, accounts, allContacts]);

  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target) && inputRef.current && !inputRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectSuggestion = (s) => {
    onChange(s.name);
    if (s.source === "account" && onAccountSelect) onAccountSelect(s.id);
    setShowDropdown(false);
    setSuggestions([]);
  };

  const handleKeyDown = (e) => {
    if (!showDropdown || suggestions.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlightIdx(i => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightIdx(i => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && highlightIdx >= 0) { e.preventDefault(); selectSuggestion(suggestions[highlightIdx]); }
    else if (e.key === "Escape") { setShowDropdown(false); }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        value={value}
        onChange={e => { onChange(e.target.value); if (onAccountSelect) onAccountSelect(""); }}
        onKeyDown={handleKeyDown}
        placeholder="Type company name..."
        className={className}
        autoComplete="off"
      />
      {showDropdown && suggestions.length > 0 && (
        <div ref={dropdownRef} className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg z-30 max-h-48 overflow-y-auto">
          {suggestions.map((s, i) => (
            <button
              key={`${s.source}-${s.id}`}
              type="button"
              onClick={() => selectSuggestion(s)}
              className={`w-full text-left px-3 py-2 text-sm border-b border-border last:border-b-0 hover:bg-muted flex items-center gap-2 ${i === highlightIdx ? "bg-muted" : ""}`}
            >
              <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <span className="truncate">{s.name}</span>
              <span className="text-xs text-muted-foreground ml-auto">{s.source === "account" ? "Account" : "Contact"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}