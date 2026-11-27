import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Copy, Check, X, GripVertical, Loader2, Plus, User, Users, Mail, Phone, Link2, Trash2, Send } from "lucide-react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";

const EXPIRY_OPTIONS = [
  { label: "1 Hour", hours: 1 },
  { label: "6 Hours", hours: 6 },
  { label: "24 Hours", hours: 24 },
  { label: "3 Days", hours: 72 },
  { label: "7 Days", hours: 168 },
  { label: "30 Days", hours: 720 },
  { label: "Never", hours: null },
];

function generateToken() {
  return Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
}

export default function CreateSlideLinkModal({ onClose, onCreated, preselectedDeckId = null }) {
  const ws = useWorkspaceEntities();
  const [step, setStep] = useState(preselectedDeckId ? "slides" : "deck");
  const [decks, setDecks] = useState([]);
  const [allSlides, setAllSlides] = useState([]);
  const [orderedSlides, setOrderedSlides] = useState([]);
  const [selectedDeckId, setSelectedDeckId] = useState(preselectedDeckId || "");
  const [expiry, setExpiry] = useState(EXPIRY_OPTIONS[5]);

  // Recipients
  const [contacts, setContacts] = useState([]);
  const [selectedContactIds, setSelectedContactIds] = useState([]);
  const [customRecipients, setCustomRecipients] = useState([]);
  const [customName, setCustomName] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [customPhone, setCustomPhone] = useState("");
  const [createGeneric, setCreateGeneric] = useState(true);
  const [contactSearch, setContactSearch] = useState("");

  // Tracking
  const [utmSource, setUtmSource] = useState("");
  const [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");

  const [saving, setSaving] = useState(false);
  const [createdLinks, setCreatedLinks] = useState([]);
  const [copiedIdx, setCopiedIdx] = useState(null);

  useEffect(() => {
    ws.list("Deck", "-updated_date", 100).then(setDecks);
    ws.list("Contact", "-updated_date", 500).then(setContacts);
  }, [ws.isTeamMode]);

  useEffect(() => {
    if (!selectedDeckId) { setAllSlides([]); setOrderedSlides([]); return; }
    base44.entities.Slide.filter({ deck_id: selectedDeckId }, "order").then(s => {
      setAllSlides(s);
      setOrderedSlides(s);
    });
  }, [selectedDeckId]);

  const onDragEnd = (result) => {
    if (!result.destination) return;
    const items = Array.from(orderedSlides);
    const [moved] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, moved);
    setOrderedSlides(items);
  };

  const removeSlide = (id) => setOrderedSlides(prev => prev.filter(s => s.id !== id));
  const addSlide = (slide) => {
    if (!orderedSlides.find(s => s.id === slide.id)) setOrderedSlides(prev => [...prev, slide]);
  };

  const toggleContact = (id) => {
    setSelectedContactIds(prev => prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]);
  };

  const addCustomRecipient = () => {
    if (!customEmail.trim() && !customPhone.trim()) return;
    setCustomRecipients(prev => [...prev, { name: customName.trim(), email: customEmail.trim(), phone: customPhone.trim() }]);
    setCustomName(""); setCustomEmail(""); setCustomPhone("");
  };

  const removeCustomRecipient = (idx) => setCustomRecipients(prev => prev.filter((_, i) => i !== idx));

  const handleCreate = async () => {
    if (!selectedDeckId || orderedSlides.length === 0) return;
    setSaving(true);
    const expiresAt = expiry.hours ? new Date(Date.now() + expiry.hours * 3600 * 1000).toISOString() : null;
    const slideIds = orderedSlides.map(s => s.id);
    const deckTitle = decks.find(d => d.id === selectedDeckId)?.title || "Deck";
    const created = [];

    const baseLinkData = {
      deck_id: selectedDeckId,
      slide_ids: slideIds,
      expires_at: expiresAt,
      is_active: true,
      total_opens: 0,
      utm_source: utmSource || null,
      utm_medium: utmMedium || null,
      utm_campaign: utmCampaign || null,
    };

    // CRM contacts
    for (const contactId of selectedContactIds) {
      const contact = contacts.find(c => c.id === contactId);
      if (!contact) continue;
      const link = await base44.entities.SlideLink.create({
        ...baseLinkData,
        name: `${deckTitle} – ${contact.name}`,
        token: generateToken(),
        contact_name: contact.name || "",
        contact_email: contact.email || "",
        contact_phone: contact.phone || contact.mobile || "",
        crm_contact_id: contactId,
      });
      created.push(link);
    }

    // Custom recipients
    for (const r of customRecipients) {
      const link = await base44.entities.SlideLink.create({
        ...baseLinkData,
        name: `${deckTitle} – ${r.name || r.email}`,
        token: generateToken(),
        contact_name: r.name || "",
        contact_email: r.email || "",
        contact_phone: r.phone || "",
      });
      created.push(link);
    }

    // Generic link
    if (createGeneric) {
      const link = await base44.entities.SlideLink.create({
        ...baseLinkData,
        name: `${deckTitle} – Generic`,
        token: generateToken(),
        contact_name: "", contact_email: "", contact_phone: "",
      });
      created.push(link);
    }

    setCreatedLinks(created);
    setSaving(false);
    onCreated?.(created);
  };

  const copyLink = (idx) => {
    const url = `${window.location.origin}/s/${createdLinks[idx].token}`;
    navigator.clipboard.writeText(url);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  const lowerSearch = contactSearch.toLowerCase();
  const filteredContacts = contacts.filter(c =>
    !contactSearch || c.name?.toLowerCase().includes(lowerSearch) || c.email?.toLowerCase().includes(lowerSearch) || c.company?.toLowerCase().includes(lowerSearch)
  );

  const unselectedSlides = allSlides.filter(s => !orderedSlides.find(o => o.id === s.id));

  const STEPS = [
    { key: "deck", label: "1. Deck" },
    { key: "slides", label: "2. Slides" },
    { key: "recipients", label: "3. Recipients" },
    { key: "tracking", label: "4. Tracking" },
  ];

  if (createdLinks.length > 0) {
    return (
      <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
        <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border p-6 space-y-4">
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto">
            <Check className="w-7 h-7 text-green-600" />
          </div>
          <h3 className="font-syne font-bold text-xl text-center">{createdLinks.length} Link{createdLinks.length > 1 ? "s" : ""} Created!</h3>
          <p className="text-muted-foreground text-sm text-center">Each recipient has their own individual tracked link.</p>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {createdLinks.map((link, i) => {
              const url = `${window.location.origin}/s/${link.token}`;
              return (
                <div key={link.id} className="flex items-center gap-2 bg-muted rounded-xl px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{link.contact_name || link.contact_email || "Generic Link"}</p>
                    <p className="text-xs text-muted-foreground truncate">{url}</p>
                  </div>
                  <button onClick={() => copyLink(i)} className="flex-shrink-0 p-1.5 hover:bg-background rounded-lg">
                    {copiedIdx === i ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4 text-muted-foreground" />}
                  </button>
                </div>
              );
            })}
          </div>
          <button onClick={onClose} className="w-full py-2.5 rounded-xl bg-primary text-white font-medium hover:bg-primary/90">Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border flex-shrink-0">
          <h2 className="font-syne font-bold text-lg">Send Deck</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-lg"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex border-b border-border flex-shrink-0 overflow-x-auto">
          {STEPS.map(s => (
            <button key={s.key} onClick={() => setStep(s.key)}
              className={`flex-1 py-3 text-xs font-semibold whitespace-nowrap px-2 border-b-2 transition-colors ${step === s.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Step 1: Deck */}
          {step === "deck" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Choose a deck to send.</p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {decks.map(d => (
                  <button key={d.id} onClick={() => setSelectedDeckId(d.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${selectedDeckId === d.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}>
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary font-bold text-lg">{d.title?.charAt(0)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{d.title}</p>
                      <p className="text-xs text-muted-foreground capitalize">{d.status} · {d.total_views || 0} views</p>
                    </div>
                    {selectedDeckId === d.id && <Check className="w-4 h-4 text-primary flex-shrink-0" />}
                  </button>
                ))}
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Link Expires</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {EXPIRY_OPTIONS.map(opt => (
                    <button key={opt.label} onClick={() => setExpiry(opt)}
                      className={`py-1.5 rounded-lg text-xs font-medium border transition-all ${expiry.label === opt.label ? "bg-primary text-white border-primary" : "border-border hover:bg-muted"}`}>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Slides */}
          {step === "slides" && (
            <div className="space-y-4">
              {!selectedDeckId ? (
                <p className="text-sm text-muted-foreground text-center py-8">Please select a deck first.</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">Drag to reorder. Remove slides you don't want included.</p>
                  <DragDropContext onDragEnd={onDragEnd}>
                    <Droppable droppableId="slide-order">
                      {(provided) => (
                        <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-1.5 min-h-[60px] border border-border rounded-xl p-2 bg-background">
                          {orderedSlides.map((s, i) => (
                            <Draggable key={s.id} draggableId={s.id} index={i}>
                              {(provided, snapshot) => (
                                <div ref={provided.innerRef} {...provided.draggableProps}
                                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border transition-all ${snapshot.isDragging ? "bg-primary/5 border-primary shadow-lg" : "bg-card border-border"}`}>
                                  <div {...provided.dragHandleProps} className="text-muted-foreground cursor-grab"><GripVertical className="w-4 h-4" /></div>
                                  <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                                  <span className="text-sm flex-1 truncate">{s.title || `Slide ${i + 1}`}</span>
                                  <button onClick={() => removeSlide(s.id)} className="text-muted-foreground hover:text-destructive"><X className="w-3.5 h-3.5" /></button>
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                        </div>
                      )}
                    </Droppable>
                  </DragDropContext>
                  {unselectedSlides.length > 0 && (
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Available — click to add</label>
                      <div className="space-y-1 max-h-40 overflow-y-auto border border-border rounded-xl p-2 bg-background">
                        {unselectedSlides.map(s => (
                          <button key={s.id} onClick={() => addSlide(s)} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-primary/5 border border-transparent text-left">
                            <Plus className="w-3.5 h-3.5 text-primary" />
                            <span className="text-sm flex-1 truncate">{s.title || `Slide ${allSlides.indexOf(s) + 1}`}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Step 3: Recipients */}
          {step === "recipients" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Select multiple contacts — each gets their own individual tracked link.</p>

              {/* Search */}
              <input value={contactSearch} onChange={e => setContactSearch(e.target.value)} placeholder="Search contacts..."
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />

              {/* CRM contacts */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5 mb-2">
                  <Users className="w-3.5 h-3.5" /> CRM Contacts ({selectedContactIds.length} selected)
                </label>
                <div className="space-y-1 max-h-48 overflow-y-auto border border-border rounded-xl p-2 bg-background">
                  {filteredContacts.slice(0, 50).map(c => (
                    <button key={c.id} onClick={() => toggleContact(c.id)}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-all border ${selectedContactIds.includes(c.id) ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted"}`}>
                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${selectedContactIds.includes(c.id) ? "bg-primary border-primary" : "border-border"}`}>
                        {selectedContactIds.includes(c.id) && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{c.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{c.company || c.email || ""}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom recipients */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Add Custom Recipient</label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <input value={customName} onChange={e => setCustomName(e.target.value)} placeholder="Name" className="px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                  <input value={customEmail} onChange={e => setCustomEmail(e.target.value)} placeholder="Email" className="px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                  <input value={customPhone} onChange={e => setCustomPhone(e.target.value)} placeholder="Phone" className="px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                </div>
                <button onClick={addCustomRecipient} disabled={!customEmail.trim() && !customPhone.trim()}
                  className="flex items-center gap-1.5 text-xs text-primary hover:underline disabled:opacity-50">
                  <Plus className="w-3.5 h-3.5" /> Add recipient
                </button>
                {customRecipients.length > 0 && (
                  <div className="space-y-1 mt-2">
                    {customRecipients.map((r, i) => (
                      <div key={i} className="flex items-center gap-2 px-3 py-1.5 bg-muted rounded-lg text-xs">
                        <span className="flex-1 truncate">{r.name || "—"} · {r.email || r.phone || "—"}</span>
                        <button onClick={() => removeCustomRecipient(i)} className="text-destructive hover:opacity-70"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Generic link */}
              <label className="flex items-center gap-2 cursor-pointer text-sm p-3 border border-border rounded-xl hover:bg-muted">
                <input type="checkbox" checked={createGeneric} onChange={e => setCreateGeneric(e.target.checked)} className="rounded" />
                <Link2 className="w-3.5 h-3.5 text-primary" />
                <span>Also create a generic link (no specific recipient — for anyone)</span>
              </label>

              {selectedContactIds.length === 0 && customRecipients.length === 0 && !createGeneric && (
                <p className="text-xs text-amber-600 text-center">Select at least one recipient or enable generic link.</p>
              )}
            </div>
          )}

          {/* Step 4: Tracking */}
          {step === "tracking" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">UTM tracking parameters (optional).</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">UTM Source</label>
                  <input value={utmSource} onChange={e => setUtmSource(e.target.value)} placeholder="e.g. email" className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">UTM Medium</label>
                  <input value={utmMedium} onChange={e => setUtmMedium(e.target.value)} placeholder="e.g. outreach" className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">UTM Campaign</label>
                  <input value={utmCampaign} onChange={e => setUtmCampaign(e.target.value)} placeholder="e.g. q2-followup" className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-border flex-shrink-0">
          <button onClick={() => {
            const idx = STEPS.findIndex(s => s.key === step);
            if (idx > 0) setStep(STEPS[idx - 1].key);
            else onClose();
          }} className="px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">
            {step === "deck" ? "Cancel" : "Back"}
          </button>
          <div className="flex gap-1.5">
            {STEPS.map(s => <div key={s.key} className={`w-2 h-2 rounded-full transition-colors ${step === s.key ? "bg-primary" : "bg-border"}`} />)}
          </div>
          {step === "tracking" ? (
            <button onClick={handleCreate}
              disabled={!selectedDeckId || orderedSlides.length === 0 || saving || (selectedContactIds.length === 0 && customRecipients.length === 0 && !createGeneric)}
              className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {saving ? "Creating..." : `Create ${selectedContactIds.length + customRecipients.length + (createGeneric ? 1 : 0)} Link${selectedContactIds.length + customRecipients.length + (createGeneric ? 1 : 0) > 1 ? "s" : ""}`}
            </button>
          ) : (
            <button onClick={() => {
              const idx = STEPS.findIndex(s => s.key === step);
              if (idx < STEPS.length - 1) setStep(STEPS[idx + 1].key);
            }}
              disabled={(step === "deck" && !selectedDeckId) || (step === "slides" && orderedSlides.length === 0)}
              className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}