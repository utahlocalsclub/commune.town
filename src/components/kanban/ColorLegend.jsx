export default function ColorLegend({ colors }) {
  const entries = Object.entries(colors).filter(([c, l]) => c && l);
  if (!entries.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 px-1">
      {entries.map(([color, label]) => (
        <div key={color} className="flex items-center gap-1.5">
          <div className="w-3.5 h-3.5 rounded" style={{ backgroundColor: color }} />
          <span className="text-xs text-muted-foreground font-medium">{label}</span>
        </div>
      ))}
    </div>
  );
}