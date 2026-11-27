import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { MoreVertical, Trash2, X, Check, Pencil, ExternalLink } from "lucide-react";

const PRESET_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#3b82f6", "#8b5cf6", "#ec4899", "#6b7280",
];

function hexToRgba(hex, opacity) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
}

export default function CardMenu({ card, onDelete, onColorChange, onEdit }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [customColor, setCustomColor] = useState("#3b82f6");
  const [opacity, setOpacity] = useState(30);
  const [label, setLabel] = useState("");
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const h = (e) => {
      if (btnRef.current && !btnRef.current.contains(e.target) && menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const toggleOpen = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, left: Math.max(8, rect.right - 200) });
    }
    setOpen(!open);
  };

  const handlePresetClick = (color) => {
    onColorChange(card.id, color, null);
    setOpen(false);
  };

  const applyCustomColor = () => {
    const rgba = hexToRgba(customColor, opacity);
    onColorChange(card.id, rgba, label.trim() || null);
    setLabel("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={toggleOpen}
        className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
        title="Card options"
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="fixed bg-card border border-border rounded-xl shadow-2xl z-[9999] w-52 p-2.5 space-y-2.5"
          style={{ top: menuPos.top, left: menuPos.left }}
          onClick={e => e.stopPropagation()}
        >
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Card Color</p>
            <div className="grid grid-cols-4 gap-1.5">
              <button onClick={() => handlePresetClick("")} className="w-7 h-7 rounded-lg border-2 border-border hover:scale-110 transition-transform flex items-center justify-center" title="No color">
                <X className="w-3 h-3 text-muted-foreground" />
              </button>
              {PRESET_COLORS.map(c => (
                <button key={c} onClick={() => handlePresetClick(c)} className="w-7 h-7 rounded-lg hover:scale-110 transition-transform border-2 border-transparent" style={{ backgroundColor: c }} title={c} />
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase">Custom Color</p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={customColor}
                onChange={e => setCustomColor(e.target.value)}
                className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent p-0"
              />
              <div className="flex-1">
                <label className="text-[10px] text-muted-foreground block">Opacity: {opacity}%</label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={opacity}
                  onChange={e => setOpacity(Number(e.target.value))}
                  className="w-full h-1.5 cursor-pointer accent-primary"
                />
              </div>
            </div>
            <div className="w-full h-7 rounded-lg border border-border" style={{ backgroundColor: hexToRgba(customColor, opacity) }} />
            <input
              value={label}
              onChange={e => setLabel(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") applyCustomColor(); }}
              placeholder="Label (e.g. Hot Lead)"
              className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30"
            />
            <button onClick={applyCustomColor} className="w-full px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center justify-center gap-1">
              <Check className="w-3 h-3" /> Apply Color
            </button>
          </div>

          <div className="pt-2 border-t border-border space-y-0.5">
            {onEdit && (
              <button
                onClick={(e) => { e.stopPropagation(); onEdit(card); setOpen(false); }}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-muted rounded-lg"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Card
              </button>
            )}
            {card.contact_id && (
              <button
                onClick={(e) => { e.stopPropagation(); setOpen(false); navigate(`/add-lead?id=${card.contact_id}`); }}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-muted rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Pipeline Contact
              </button>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(card); setOpen(false); }}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-destructive hover:bg-destructive/10 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Card
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}