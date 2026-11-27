import { useState, useEffect } from "react";
import { X, Save, FolderOpen, Trash2, Star } from "lucide-react";

const STORAGE_KEY = "saleshq_card_templates";

function loadTemplates() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch { return []; }
}

function saveTemplates(templates) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

export function saveAsTemplate(section) {
  const name = prompt("Template name:", section.title || "My Template");
  if (!name?.trim()) return false;
  const templates = loadTemplates();
  const template = {
    id: `tpl-${Date.now()}`,
    name: name.trim(),
    type: section.type,
    title: section.title,
    config: section.config,
    col_span: section.col_span,
    row_span: section.row_span,
    saved_at: new Date().toISOString(),
  };
  templates.push(template);
  saveTemplates(templates);
  return true;
}

export default function TemplateManager({ onApply, onClose }) {
  const [templates, setTemplates] = useState([]);

  useEffect(() => { setTemplates(loadTemplates()); }, []);

  const remove = (id) => {
    const next = templates.filter(t => t.id !== id);
    saveTemplates(next);
    setTemplates(next);
  };

  const apply = (template) => {
    onApply({
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: template.type,
      title: template.title,
      config: template.config,
      col_span: template.col_span || 4,
      row_span: template.row_span || 1,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-syne font-bold flex items-center gap-2"><FolderOpen className="w-5 h-5 text-primary" /> My Templates</h3>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">
          {templates.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No saved templates yet. Edit a card and click "Save as Template" to create one.</p>
          ) : (
            <div className="space-y-2">
              {templates.map(t => (
                <div key={t.id} className="flex items-center gap-3 p-3 rounded-xl border border-border hover:bg-muted/30">
                  <Star className="w-4 h-4 text-yellow-500 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{t.name}</p>
                    <p className="text-xs text-muted-foreground capitalize">{t.type?.replace(/_/g, " ")}</p>
                  </div>
                  <button onClick={() => apply(t)} className="px-2.5 py-1 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Add</button>
                  <button onClick={() => remove(t.id)} className="text-destructive hover:bg-destructive/10 p-1.5 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}