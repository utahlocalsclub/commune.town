import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Tag, ChevronDown } from "lucide-react";
import { MERGE_TAGS } from "@/lib/mergeTags";

/**
 * Dropdown of every available merge tag. Clicking a tag inserts {{key}} at the
 * cursor of the provided ReactQuill editor ref, or appends to a string via onInsertText.
 *
 * Rendered through a portal to document.body so it escapes any ancestor
 * `overflow` clipping (e.g. a modal's scroll container) and always layers on top.
 */
export default function MergeTagPicker({ quillRef, onInsertText }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (btnRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", esc); };
  }, [open]);

  // Keep the floating menu pinned to the button on scroll/resize while open.
  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      if (!btnRef.current) return;
      const r = btnRef.current.getBoundingClientRect();
      setCoords({ top: r.bottom + 6, left: r.left });
    };
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => { window.removeEventListener("scroll", reposition, true); window.removeEventListener("resize", reposition); };
  }, [open]);

  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({ top: r.bottom + 6, left: r.left });
    }
    setOpen(o => !o);
  };

  const insert = (key) => {
    const tag = `{{${key}}}`;
    if (quillRef?.current) {
      const ed = quillRef.current.getEditor();
      const sel = ed.getSelection();
      ed.insertText(sel ? sel.index : ed.getLength(), tag, "user");
    } else if (onInsertText) {
      onInsertText(tag);
    }
    setOpen(false);
  };

  const groups = [...new Set(MERGE_TAGS.map(t => t.group))];

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className="flex items-center gap-1.5 px-2 py-1.5 text-xs border border-border rounded-lg hover:bg-muted text-muted-foreground"
        title="Insert merge tag"
      >
        <Tag className="w-3.5 h-3.5" /> Merge Tags <ChevronDown className="w-3 h-3" />
      </button>
      {open && coords && createPortal(
        <div
          ref={menuRef}
          className="fixed z-[100] w-72 bg-card border border-border rounded-xl shadow-2xl max-h-80 overflow-y-auto"
          style={{ top: coords.top, left: Math.min(coords.left, window.innerWidth - 300) }}
        >
          <div className="px-3 py-2 border-b border-border text-xs font-semibold text-muted-foreground uppercase">
            Insert a merge tag
          </div>
          {groups.map(g => (
            <div key={g}>
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground/70">{g}</div>
              {MERGE_TAGS.filter(t => t.group === g).map(t => (
                <button
                  key={t.key}
                  onClick={() => insert(t.key)}
                  className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between gap-2"
                >
                  <span className="min-w-0">
                    <span className="text-xs font-medium block truncate">{t.label}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">{`{{${t.key}}}`}</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground/70 truncate">{t.example}</span>
                </button>
              ))}
            </div>
          ))}
          <div className="px-3 py-2 border-t border-border text-[10px] text-muted-foreground">
            Tags are replaced per recipient when the email is sent.
          </div>
        </div>, document.body)}
    </>
  );
}