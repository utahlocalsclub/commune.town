import { ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";

export default function SortableHeader({ label, field, sortField, sortDir, onSort }) {
  const isActive = sortField === field;
  return (
    <button
      onClick={() => onSort(field)}
      className={`flex items-center gap-1 transition-colors ${isActive ? "text-primary" : "hover:text-foreground"}`}
    >
      {label}
      {isActive ? (
        sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
      ) : (
        <ArrowUpDown className="w-3 h-3 opacity-30" />
      )}
    </button>
  );
}