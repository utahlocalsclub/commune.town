import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import {
  Plus, ArrowLeft, Eye, GripVertical, Trash2,
  Image, Video, FileText, MousePointerClick, Share2, Copy, Check, Presentation, Link as LinkIcon,
  ChevronDown, CircleDot
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

import SlideCanvas from "../components/SlideCanvas";
import DeckSettingsPanel from "../components/DeckSettingsPanel";

const THEME_PRIMARY = "#0ea5e9";

export default function DeckEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const isNew = id === "new";

  const [deck, setDeck] = useState({ title: "My New Deck", status: "draft", brand_color: THEME_PRIMARY });
  const [slides, setSlides] = useState([]);
  const [selectedSlide, setSelectedSlide] = useState(null);
  const [activeTab, setActiveTab] = useState("slides");
  const [loading, setLoading] = useState(!isNew);
  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [showGSlides, setShowGSlides] = useState(false);
  const [gSlidesUrl, setGSlidesUrl] = useState("");
  const [importTab, setImportTab] = useState("url");
  const [pptxFile, setPptxFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [realDeckId, setRealDeckId] = useState(isNew ? null : id);
  const [allDecks, setAllDecks] = useState([]);

  // Auto-save refs
  const saveTimerRef = useRef(null);
  const deckRef = useRef(deck);
  const slidesRef = useRef(slides);
  const realDeckIdRef = useRef(realDeckId);
  const isFirstLoadRef = useRef(true);
  const isSavingRef = useRef(false);
  const slideIdMapRef = useRef({}); // maps local _idx → server slide id
  const skipSaveRef = useRef(false); // prevents save loop when autoSave updates slide IDs
  const didCreateRef = useRef(false); // set true after ensureDeckCreated to skip reload

  useEffect(() => { deckRef.current = deck; }, [deck]);
  useEffect(() => { slidesRef.current = slides; }, [slides]);
  useEffect(() => { realDeckIdRef.current = realDeckId; }, [realDeckId]);

  useEffect(() => { ws.list("Deck", "-updated_date", 200).then(setAllDecks).catch(() => {}); }, [ws.isTeamMode]);

  useEffect(() => {
    if (!isNew) {
      // Skip reload if we just created this deck (already have data)
      if (didCreateRef.current) {
        didCreateRef.current = false;
        setLoading(false);
        return;
      }
      Promise.all([
        ws.filter("Deck", { id }),
        ws.filter("Slide", { deck_id: id }, "order"),
      ]).then(async ([decks, s]) => {
        let deckRow = decks[0];
        if (deckRow && !deckRow.share_token) {
          const shareToken = `dk_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
          deckRow = { ...deckRow, share_token: shareToken };
          await ws.update("Deck", deckRow.id, { share_token: shareToken }).catch(() => {});
        }
        if (deckRow) setDeck(deckRow);
        setSlides(s);
        setLoading(false);
        setShareUrl(deckRow?.share_token ? `${window.location.origin}/view/${deckRow.share_token}` : "");
      });
    }
  }, [id]);

  // Auto-save: debounced save whenever deck or slides change
  const autoSave = useCallback(async () => {
    if (isSavingRef.current) return;
    const currentDeckId = realDeckIdRef.current;
    const currentDeck = deckRef.current;
    const currentSlides = slidesRef.current;
    if (!currentDeckId || !currentDeck) return;

    isSavingRef.current = true;
    setSaving(true);
    try {
      await ws.update("Deck", currentDeckId, currentDeck);
      const idUpdates = {};
      for (let i = 0; i < currentSlides.length; i++) {
        const existingId = currentSlides[i].id || slideIdMapRef.current[i];
        const s = { ...currentSlides[i], id: existingId, deck_id: currentDeckId, order: i };
        if (existingId) {
          await ws.update("Slide", existingId, s).catch(() => {});
        } else {
          const created = await ws.create("Slide", s);
          if (created?.id) {
            slideIdMapRef.current[i] = created.id;
            idUpdates[i] = created.id;
          }
        }
      }
      // Update slide IDs in state without triggering re-save
      if (Object.keys(idUpdates).length > 0) {
        skipSaveRef.current = true;
        setSlides(prev => prev.map((sl, idx) => idUpdates[idx] ? { ...sl, id: idUpdates[idx] } : sl));
      }
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch (e) {
      console.error("Auto-save error:", e);
    } finally {
      isSavingRef.current = false;
      setSaving(false);
    }
  }, [ws]);

  // Save on unmount — flush pending changes when navigating away
  const autoSaveRef = useRef(autoSave);
  useEffect(() => { autoSaveRef.current = autoSave; }, [autoSave]);
  useEffect(() => {
    return () => {
      if (realDeckIdRef.current && !isSavingRef.current && !isFirstLoadRef.current) {
        autoSaveRef.current();
      }
    };
  }, []);

  // Trigger debounced auto-save on changes (skip first load and skip ID-only updates)
  useEffect(() => {
    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      return;
    }
    if (!realDeckIdRef.current) return;
    // Skip when the change was just setting slide IDs from autoSave
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => { autoSave(); }, 2000);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [deck, slides]);

  // Save new deck on first title edit
  const ensureDeckCreated = async () => {
    if (realDeckIdRef.current) return realDeckIdRef.current;
    const created = await ws.create("Deck", deckRef.current);
    if (created?.id) {
      setRealDeckId(created.id);
      realDeckIdRef.current = created.id;
      didCreateRef.current = true;
      const shareToken = deckRef.current.share_token || `dk_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      if (!deckRef.current.share_token) {
        deckRef.current = { ...deckRef.current, share_token: shareToken };
        setDeck(deckRef.current);
      }
      setShareUrl(`${window.location.origin}/view/${shareToken}`);
      navigate(`/decks/${created.id}`, { replace: true });
      // Save any existing slides to the new deck
      setTimeout(() => autoSave(), 100);
      return created.id;
    }
    return null;
  };

  // When adding the first slide on a new deck, create the deck
  useEffect(() => {
    if (isNew && slides.length > 0 && !realDeckId) {
      ensureDeckCreated();
    }
  }, [slides.length, isNew, realDeckId]);

  const addSlide = (type) => {
    const newSlide = { type, order: slides.length, title: `Slide ${slides.length + 1}`, content: "[]", background_color: "#ffffff" };
    const newSlides = [...slides, newSlide];
    setSlides(newSlides);
    setSelectedSlide({ ...newSlide, _idx: newSlides.length - 1 });
  };

  const removeSlide = (idx) => {
    const slide = slides[idx];
    setSlides(s => s.filter((_, i) => i !== idx));
    setSelectedSlide(null);
    if (slide?.id) ws.delete("Slide", slide.id).catch(() => {});
  };

  const onDragEnd = (result) => {
    if (!result.destination) return;
    const reordered = Array.from(slides);
    const [removed] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, removed);
    setSlides(reordered.map((s, i) => ({ ...s, order: i })));
  };

  const updateSlide = (idx, data) => {
    setSlides(s => s.map((sl, i) => i === idx ? { ...sl, ...data } : sl));
    setSelectedSlide(prev => prev && prev._idx === idx ? { ...prev, ...data } : prev);
  };

  const importPptx = async () => {
    if (!pptxFile) return;
    const { file_url } = await base44.integrations.Core.UploadFile({ file: pptxFile });
    const embedUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(file_url)}`;
    const newSlide = { type: "video", order: slides.length, title: pptxFile.name.replace(/\.[^.]+$/, ""), media_type: "youtube", media_url: embedUrl, content: "[]" };
    const newSlides = [...slides, newSlide];
    setSlides(newSlides);
    setSelectedSlide({ ...newSlide, _idx: newSlides.length - 1 });
    setShowGSlides(false);
    setPptxFile(null);
    setImportTab("url");
  };

  const importGoogleSlides = () => {
    const match = gSlidesUrl.match(/\/d\/([\w-]+)/);
    if (!match) return;
    const gsId = match[1];
    const embedUrl = `https://docs.google.com/presentation/d/${gsId}/embed?start=false&loop=false`;
    const newSlide = { type: "video", order: slides.length, title: "Google Slides", media_type: "youtube", media_url: embedUrl, content: "[]" };
    const newSlides = [...slides, newSlide];
    setSlides(newSlides);
    setSelectedSlide({ ...newSlide, _idx: newSlides.length - 1 });
    setShowGSlides(false);
    setGSlidesUrl("");
  };

  const copyShareUrl = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStatusChange = (newStatus) => {
    setDeck(d => ({ ...d, status: newStatus }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const isPublished = deck.status === "active";

  return (
    <div className="flex h-full bg-background">
      {/* Left panel: slide list */}
      <div className="w-64 flex-shrink-0 border-r border-border flex flex-col bg-card">
        <div className="p-4 border-b border-border">
          <Link to="/decks" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-3">
            <ArrowLeft className="w-4 h-4" /> Back to Decks
          </Link>
          <input
            value={deck.title}
            onChange={e => setDeck(d => ({ ...d, title: e.target.value }))}
            className="w-full text-sm font-semibold bg-transparent focus:outline-none border-b border-transparent focus:border-primary/50 pb-1 mb-3"
          />
          <div className="flex gap-1.5">
            <button
              onClick={() => addSlide("slide")}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-3 h-3" /> Add Slide
            </button>
            <button
              onClick={() => setShowGSlides(true)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-muted text-foreground text-xs font-medium hover:bg-primary/10 hover:text-primary transition-colors border border-border"
            >
              <LinkIcon className="w-3 h-3" /> Import
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          {["slides", "settings"].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2.5 text-xs font-medium capitalize ${
                activeTab === tab ? "text-primary border-b-2 border-primary" : "text-muted-foreground"
              }`}
            >
              {tab === "slides" ? "Slides" : "Settings"}
            </button>
          ))}
        </div>

        {activeTab === "slides" ? (
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId="slides">
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className="flex-1 overflow-y-auto p-2 space-y-1">
                  {slides.map((slide, idx) => (
                    <Draggable key={`slide-${idx}`} draggableId={`slide-${idx}`} index={idx}>
                      {(provided) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          onClick={() => { setSelectedSlide({ ...slide, _idx: idx }); }}
                          className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer border transition-all ${
                            selectedSlide?._idx === idx
                              ? "border-primary bg-primary/5"
                              : "border-transparent hover:bg-muted"
                          }`}
                        >
                          <div {...provided.dragHandleProps}>
                            <GripVertical className="w-4 h-4 text-muted-foreground" />
                          </div>
                          <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
                            {slide.type === "video" ? <Video className="w-4 h-4 text-primary" /> :
                             slide.type === "form" ? <FileText className="w-4 h-4 text-primary" /> :
                             slide.type === "cta" ? <MousePointerClick className="w-4 h-4 text-primary" /> :
                             <Image className="w-4 h-4 text-primary" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium truncate">{slide.title || `Slide ${idx + 1}`}</p>
                            <p className="text-xs text-muted-foreground capitalize">{slide.type}</p>
                          </div>
                          <button
                            onClick={e => { e.stopPropagation(); removeSlide(idx); }}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <DeckSettingsPanel deck={deck} onChange={(changes) => setDeck(d => ({ ...d, ...changes }))} />
          </div>
        )}
      </div>

      {/* Main canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="h-14 border-b border-border flex items-center gap-3 px-4 bg-card">
          {/* Combined Draft/Publish button */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={`flex items-center gap-1.5 text-sm font-medium px-4 py-1.5 rounded-lg transition-all ${
                isPublished
                  ? "bg-green-600 text-white hover:bg-green-700"
                  : "bg-amber-500 text-white hover:bg-amber-600"
              }`}>
                {saving ? <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> :
                 isPublished ? <CircleDot className="w-4 h-4" /> : <CircleDot className="w-4 h-4" />}
                {isPublished ? "Published" : "Draft"}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onClick={() => handleStatusChange("draft")} className={deck.status === "draft" ? "bg-muted" : ""}>
                <CircleDot className="w-3.5 h-3.5 mr-2 text-amber-500" /> Draft (not live)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleStatusChange("active")} className={deck.status === "active" ? "bg-muted" : ""}>
                <CircleDot className="w-3.5 h-3.5 mr-2 text-green-600" /> Publish (live)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {savedFlash && (
            <span className="text-xs text-green-600 flex items-center gap-1">
              <Check className="w-3 h-3" /> Saved
            </span>
          )}

          <div className="flex-1" />

          {!isNew && (
            <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-1.5 max-w-xs">
              <Share2 className="w-3 h-3 text-muted-foreground flex-shrink-0" />
              <span className="text-xs text-muted-foreground truncate flex-1">{shareUrl}</span>
              <button onClick={copyShareUrl}>
                {copied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3 text-muted-foreground hover:text-foreground" />}
              </button>
            </div>
          )}

          <a href={isNew || !shareUrl ? "#" : shareUrl} target="_blank" rel="noreferrer"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-lg border border-border">
            <Eye className="w-4 h-4" /> Preview
          </a>
        </div>

        {/* Google Slides import modal */}
        {showGSlides && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
            <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border p-6 space-y-4">
              <h3 className="font-syne font-bold text-lg">Import Slides</h3>
              <div className="flex gap-1 bg-muted rounded-xl p-1 mb-2">
                {["url","file"].map(t => (
                  <button key={t} onClick={() => setImportTab(t)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${importTab===t ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
                    {t === "url" ? "Google Slides URL" : "Upload PowerPoint"}
                  </button>
                ))}
              </div>
              {importTab === "url" ? (
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Google Slides URL</label>
                  <input value={gSlidesUrl} onChange={e => setGSlidesUrl(e.target.value)}
                    placeholder="https://docs.google.com/presentation/d/..."
                    className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  <p className="text-xs text-muted-foreground mt-1">Make sure sharing is set to "Anyone with the link"</p>
                </div>
              ) : (
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Upload PowerPoint (.pptx)</label>
                  <label className="flex flex-col items-center gap-2 p-5 border-2 border-dashed border-border rounded-xl cursor-pointer hover:bg-muted transition-colors">
                    <LinkIcon className="w-8 h-8 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">{pptxFile ? pptxFile.name : "Click to upload .pptx"}</span>
                    <input type="file" accept=".pptx,.ppt" className="hidden" onChange={e => setPptxFile(e.target.files[0])} />
                  </label>
                </div>
              )}
              <div className="flex gap-3">
                <button onClick={() => { setShowGSlides(false); setImportTab("url"); setPptxFile(null); }} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
                <button onClick={importTab === "url" ? importGoogleSlides : importPptx} disabled={importTab === "url" ? !gSlidesUrl : !pptxFile}
                  className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">Import</button>
              </div>
            </div>
          </div>
        )}

        {/* Slide canvas */}
        <div className="flex-1 overflow-hidden flex">
          {selectedSlide ? (
            <SlideCanvas
              key={selectedSlide._idx}
              slide={selectedSlide}
              onChange={(data) => updateSlide(selectedSlide._idx, data)}
              brandColor={deck.brand_color || THEME_PRIMARY}
              decks={allDecks}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-center p-8">
              <div>
                <div className="w-24 h-24 bg-primary/10 rounded-3xl flex items-center justify-center mx-auto mb-4">
                  <Presentation className="w-12 h-12 text-primary" />
                </div>
                <h2 className="font-syne font-bold text-xl mb-2">
                  {slides.length === 0 ? "Add your first slide" : "Select a slide to edit"}
                </h2>
                <p className="text-muted-foreground text-sm max-w-xs">
                  {slides.length === 0
                    ? "Click Add Slide in the left panel to get started."
                    : "Click any slide in the left panel to edit its content."}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}