import { useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { GripVertical, Trash2, ChevronDown, Plus } from "lucide-react";
import SectionFields from "./SectionFields";

const TYPES = [
  { type: "hero", label: "Hero" },
  { type: "text", label: "Text" },
  { type: "features", label: "Features" },
  { type: "gallery", label: "Gallery" },
  { type: "deck", label: "Deck" },
  { type: "testimonials", label: "Testimonials" },
  { type: "lead_form", label: "Lead Form" },
  { type: "cta", label: "Call to Action" },
];

const newData = (type) => ({
  hero: { heading: "", subheading: "", cta_text: "Learn more", background_url: "" },
  text: { heading: "", body: "" },
  features: { heading: "", items: [{ emoji: "✅", title: "", text: "" }] },
  gallery: { heading: "", images: [] },
  deck: { heading: "See it in action", subheading: "", link_text: "View the presentation", deck_id: "" },
  testimonials: { heading: "", items: [{ name: "", text: "" }] },
  lead_form: { heading: "Get in touch", subheading: "", button_text: "Send" },
  cta: { heading: "", subheading: "", button_text: "Get started", button_url: "" },
}[type] || {});

const newSection = (type) => ({ id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, type, data: newData(type) });

export default function SectionsEditor({ sections, onChange, decks = [] }) {
  const [open, setOpen] = useState(null);

  const add = (type) => {
    onChange([...(sections || []), newSection(type)]);
    setOpen((sections || []).length);
  };
  const update = (i, data) => onChange((sections || []).map((s, x) => x === i ? { ...s, data: { ...s.data, ...data } } : s));
  const remove = (i) => { onChange((sections || []).filter((_, x) => x !== i)); setOpen(null); };

  const onDragEnd = (res) => {
    if (!res.destination) return;
    const next = [...(sections || [])];
    const [moved] = next.splice(res.source.index, 1);
    next.splice(res.destination.index, 0, moved);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="bg-card border border-border rounded-2xl p-3">
        <p className="text-xs font-medium text-muted-foreground mb-2">Add a section</p>
        <div className="flex flex-wrap gap-1.5">
          {TYPES.map(t => (
            <button key={t.type} onClick={() => add(t.type)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-primary/10 hover:text-primary hover:border-primary/40 transition-colors">
              <Plus className="w-3 h-3" /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="sections">
          {(prov) => (
            <div ref={prov.innerRef} {...prov.droppableProps} className="space-y-2">
              {(sections || []).map((s, i) => (
                <Draggable key={s.id} draggableId={s.id} index={i}>
                  {(p) => (
                    <div ref={p.innerRef} {...p.draggableProps} className="bg-card border border-border rounded-xl">
                      <div className="flex items-center gap-2 px-3 py-2.5">
                        <span {...p.dragHandleProps} className="cursor-grab active:cursor-grabbing text-muted-foreground flex-shrink-0" title="Drag to reorder">
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <span className="text-sm font-medium flex-1 min-w-0 truncate">
                          <span className="text-muted-foreground text-xs mr-1.5">{i + 1}.</span>
                          {TYPES.find(t => t.type === s.type)?.label || s.type}
                          {s.data?.heading ? <span className="text-muted-foreground font-normal"> — {s.data.heading}</span> : ""}
                        </span>
                        <button onClick={() => setOpen(open === i ? null : i)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground" title={open === i ? "Collapse" : "Edit section"}>
                          <ChevronDown className={`w-4 h-4 transition-transform ${open === i ? "rotate-180" : ""}`} />
                        </button>
                        <button onClick={() => remove(i)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive" title="Delete section">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {open === i && (
                        <div className="px-3 pb-3 pt-1 border-t border-border">
                          <SectionFields section={s} onChange={(data) => update(i, data)} decks={decks} />
                        </div>
                      )}
                    </div>
                  )}
                </Draggable>
              ))}
              {prov.placeholder}
              {(sections || []).length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border rounded-xl">
                  No sections yet — add one above, or use AI Build to generate the whole page.
                </p>
              )}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    </div>
  );
}