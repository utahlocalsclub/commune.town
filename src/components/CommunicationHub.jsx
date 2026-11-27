import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useDraggable } from "@/hooks/useDraggable";
import { Bot, X, MessageSquare, Mail, Sparkles, ChevronUp, Facebook, Wand2, Users, MessageCircle, MapPin, PanelRightClose, ExternalLink, Settings2 } from "lucide-react";
import { BUILTIN_AGENTS } from "./hub/AgentPanel";
import AIChatTab from "./hub/AIChatTab";
import AIToolsTab from "./hub/AIToolsTab";
import MessagesTab from "./hub/MessagesTab";
import EmailTab from "./hub/EmailTab";
import TextTab from "./hub/TextTab";
import SocialHubTab from "./hub/SocialHubTab";
import NaomiPopup from "./hub/NaomiPopup";
import NaomiNotificationCenter from "./hub/NaomiNotificationCenter";
import VoiceCallPicker from "./hub/VoiceCallPicker";
import TeamChat from "./hub/TeamChat";
import ScrollingNotifications from "./hub/ScrollingNotifications";
import { usePageContext, buildContextString } from "@/hooks/usePageContext";
import { getHubTab, setHubTab, subscribeHubTab, getHubLinked, setHubLinked } from "@/lib/hubTabStore";
import { subscribeVoiceOnAir } from "@/lib/voiceSessionStore";
import { Link2, Link2Off, PanelBottom, PanelRight } from "lucide-react";

const TABS = [
  { id: "chat", label: "AI Chat", icon: Sparkles },
  { id: "tools", label: "AI", icon: Sparkles },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "team", label: "Groups", icon: Users },
  { id: "email", label: "Email", icon: Mail },
  { id: "text", label: "Text", icon: MessageCircle },
  { id: "social", label: "Social", icon: Facebook },
];

export default function CommunicationHub({ open, onToggle, initialTab, contactFilter, composeDraft, onLayoutChange, isStandalone = false, dock: controlledDock, onDockChange, sidebarOffset = 0 }) {
  const [width, setWidth] = useState(() => Number(localStorage.getItem("hub_width")) || 440);
  // Hub side tab — pinned to the right edge, draggable up/down only; stays
  // wherever the user leaves it. Default: center of the right edge.
  const launcher = useDraggable("hub_launcher_pos_v2", { x: 0, y: typeof window !== "undefined" ? Math.round(window.innerHeight / 2) - 40 : 400 }, { axis: "y" });
  const [height, setHeight] = useState(() => Number(localStorage.getItem("hub_height")) || Math.round((typeof window !== "undefined" ? window.innerHeight : 800) * 0.3));
  const [internalDock, setInternalDock] = useState(() => localStorage.getItem("hub_dock") === "bottom" ? "bottom" : "right");
  const dock = controlledDock !== undefined ? controlledDock : internalDock;
  const setDock = (d) => { setInternalDock(d); localStorage.setItem("hub_dock", d); if (onDockChange) onDockChange(d); };
  const [tab, setTab] = useState(() => initialTab || getHubTab());
  const [linked, setLinked] = useState(() => getHubLinked());
  const [activeAgent, setActiveAgent] = useState(BUILTIN_AGENTS[0]);
  // Is a live voice session listening right now? The hub always shows it.
  const [voiceOnAir, setVoiceOnAir] = useState(false);
  useEffect(() => subscribeVoiceOnAir(setVoiceOnAir), []);
  const pageCtx = usePageContext();

  const [overrideScope, setOverrideScope] = useState(false);
  const baseScopeId = contactFilter || pageCtx?.contactId || null;
  const scopedContactId = overrideScope ? null : baseScopeId;
  const [scopeContact, setScopeContact] = useState(null);
  useEffect(() => { setOverrideScope(false); }, [baseScopeId]);
  useEffect(() => {
    if (!scopedContactId) { setScopeContact(null); return; }
    let active = true;
    base44.entities.Contact.get(scopedContactId).then(c => { if (active) setScopeContact(c); }).catch(() => { if (active) setScopeContact(null); });
    return () => { active = false; };
  }, [scopedContactId]);
  const scopeCtx = scopedContactId ? {
    contactId: scopedContactId,
    contactName: scopeContact?.name,
    contactCompany: scopeContact?.company,
    oppStage: pageCtx?.oppStage,
  } : null;

  // A voice directive ("open the email draft") must always LAND on this hub —
  // even when the hub and the floating phone are unlinked, the requested tab
  // has to switch here or the draft would never be shown.
  useEffect(() => { if (initialTab) { setHubTab(initialTab); setTab(initialTab); } }, [initialTab]);
  // Keep this hub's tab in sync with the shared store — but only when the two
  // surfaces are "linked" (mirroring). When unlinked, this hub keeps its own
  // tab independent of the floating phone.
  useEffect(() => subscribeHubTab(() => { if (getHubLinked()) setTab(getHubTab()); setLinked(getHubLinked()); }), []);
  // Voice directive drafts (compose_email) — hold the latest one until the
  // email tab consumes it, then clear so it doesn't re-apply on re-render.
  const [pendingDraft, setPendingDraft] = useState(null);
  useEffect(() => { if (composeDraft) setPendingDraft(composeDraft); }, [composeDraft]);
  const [customAgents, setCustomAgents] = useState([]);
  const dragging = useRef(false);

  const reloadCustom = () => base44.entities.CustomAgent.list("-updated_date", 100).then(setCustomAgents).catch(() => {});
  useEffect(() => { if (open || isStandalone) reloadCustom(); }, [open, isStandalone]);
  useEffect(() => { reloadCustom(); }, []);

  useEffect(() => {
    const onMove = (e) => {
      if (!dragging.current) return;
      if (dock === "bottom") {
        const hgt = Math.min(window.innerHeight * 0.9, Math.max(260, window.innerHeight - e.clientY));
        setHeight(hgt);
      } else {
        const w = Math.min(640, Math.max(320, e.clientX > 0 ? window.innerWidth - e.clientX : width));
        setWidth(w);
      }
    };
    const onUp = () => {
      if (!dragging.current) return;
      dragging.current = false;
      if (dock === "bottom") localStorage.setItem("hub_height", String(height));
      else localStorage.setItem("hub_width", String(width));
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, [width, height, dock]);

  // Notify parent of layout changes so the main content can reflow
  useEffect(() => {
    if (onLayoutChange) onLayoutChange({ dock, width, height });
  }, [dock, width, height]);

  const naomiOverride = (customAgents || []).find(a => a.builtin_id === "naomi");
  const popupAgent = (activeAgent?.id === "naomi" && naomiOverride)
    ? { ...activeAgent, ...naomiOverride, is_builtin: true, builtin_id: "naomi", instructions: naomiOverride.instructions || activeAgent.instructions }
    : activeAgent;

  const showLabels = width >= 400;

  const popOut = () => {
    const features = `width=${Math.max(width, 400)},height=${window.innerHeight},scrollbars=no,resizable=yes`;
    window.open("/hub", "commhub", features);
    if (!isStandalone && onToggle) onToggle();
  };

  const closeBtn = isStandalone ? () => window.close() : onToggle;

  // Shared header
  const header = (
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-border flex-shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-6 h-6 rounded bg-primary flex items-center justify-center flex-shrink-0"><Bot className="w-3.5 h-3.5 text-white" /></div>
        <span className="font-medium text-sm">Communication Hub</span>
        {!isStandalone && pageCtx?.contactId ? (
          <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium flex-shrink-0 max-w-[200px]" title={buildContextString(pageCtx)}>
            <span className="truncate">📍 {pageCtx.contactName || "Contact"}{pageCtx.oppStage ? ` · ${pageCtx.oppStage}` : ""}</span>
          </span>
        ) : !isStandalone && pageCtx?.route ? (
          <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-medium flex-shrink-0">📍 {pageCtx.label}</span>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        {voiceOnAir && (
          <button
            onClick={() => window.dispatchEvent(new CustomEvent("voice-end-session"))}
            title="A voice session is live — click to stop the mic immediately"
            className="flex items-center gap-1 px-2 py-1 rounded-full bg-red-500/15 text-red-500 text-[10px] font-bold ring-1 ring-red-500 animate-pulse"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> ON AIR · Stop
          </button>
        )}
        <VoiceCallPicker />
        <button onClick={() => setHubLinked(!getHubLinked())} className={`p-1.5 rounded hover:bg-muted transition-colors ${linked ? "text-primary" : "text-muted-foreground"}`} title={linked ? "Mirroring hub & phone — click for independent" : "Independent — click to mirror hub & phone"}>
          {linked ? <Link2 className="w-4 h-4" /> : <Link2Off className="w-4 h-4" />}
        </button>
        <button onClick={() => setDock(dock === "bottom" ? "right" : "bottom")} className="p-1.5 rounded hover:bg-muted text-muted-foreground transition-colors" title={dock === "bottom" ? "Dock to right side" : "Dock to bottom"}>
          {dock === "bottom" ? <PanelRight className="w-4 h-4" /> : <PanelBottom className="w-4 h-4" />}
        </button>
        <NaomiNotificationCenter />
        {!isStandalone && (
          <button onClick={popOut} className="p-1.5 text-muted-foreground hover:text-foreground rounded hover:bg-muted transition-colors" title="Pop out to new window">
            <ExternalLink className="w-4 h-4" />
          </button>
        )}
        <button onClick={closeBtn} className="p-1.5 text-muted-foreground hover:text-foreground rounded hover:bg-muted transition-colors" title={isStandalone ? "Close window" : "Close panel"}>
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  // Shared tab bar — icons only when narrow, labels appear when wider
  const tabBar = (
    <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-border overflow-x-auto flex-shrink-0 justify-start">
      {TABS.map(t => (
        <button key={t.id} onClick={() => { setTab(t.id); setHubTab(t.id); }} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${tab === t.id ? "bg-primary text-white" : "hover:bg-muted text-muted-foreground"}`}>
          <t.icon className="w-3.5 h-3.5" />
          {showLabels && <span>{t.label}</span>}
        </button>
      ))}
    </div>
  );

  // Shared content area — no more AgentPanel side menu
  const contentArea = (
    <div className="flex-1 flex flex-col min-h-0">
      {scopedContactId && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-primary/10 border-b border-primary/20 flex-shrink-0">
          <span className="text-xs font-medium text-primary flex items-center gap-1.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">Scoped to {scopeContact?.name || "this contact"}{scopeContact?.company ? ` · ${scopeContact.company}` : ""}</span>
          </span>
          <button onClick={() => setOverrideScope(true)} className="text-xs text-primary/80 hover:text-primary flex items-center gap-1 flex-shrink-0">
            <X className="w-3 h-3" /> Show all
          </button>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-hidden">
        {tab === "chat" && <AIChatTab activeAgent={activeAgent} setActiveAgent={setActiveAgent} customAgents={customAgents} scopeCtx={scopeCtx} />}
        {tab === "tools" && <AIToolsTab />}
        {tab === "messages" && <MessagesTab />}
        {tab === "email" && <EmailTab contactFilter={scopedContactId} draft={pendingDraft} onDraftConsumed={() => setPendingDraft(null)} />}
        {tab === "text" && <TextTab contactFilter={scopedContactId} />}
        {tab === "social" && <SocialHubTab />}
        {tab === "team" && <TeamChat />}
      </div>
    </div>
  );

  // Notification bar is now global (pinned to the bottom of the app in
  // Layout), not inside the hub.
  const bottomBar = null;

  // Standalone mode — full-page hub (popped out window)
  if (isStandalone) {
    return (
      <div className="h-full w-full bg-card flex flex-col">
        {header}
        {tabBar}
        {contentArea}
        {bottomBar}
      </div>
    );
  }

  return (
    <>
      {/* Collapsed launcher — vertical tab on the right side */}
      {!open && (
        <>
          <button
            onPointerDown={launcher.onPointerDown}
            onClick={() => { if (!launcher.movedRef.current) { setDock("right"); onToggle(); } }}
            style={{ top: `${launcher.pos.y}px` }}
            className="fixed right-0 z-40 bg-sidebar border border-sidebar-border rounded-l-xl p-2 flex flex-col items-center gap-2 hover:bg-sidebar-accent transition-colors shadow-lg group cursor-grab active:cursor-grabbing touch-none"
            title="Drag up/down · click to open"
          >
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <span className="text-[9px] font-bold text-sidebar-foreground tracking-wider uppercase" style={{ writingMode: "vertical-rl", textOrientation: "mixed" }}>Hub</span>
            <div className="relative">
              <MessageSquare className="w-4 h-4 text-sidebar-foreground/60" />
            </div>
          </button>
          <NaomiPopup active={!open} activeAgent={popupAgent} onOpenHub={onToggle} />
        </>
      )}

      {/* Mobile overlay */}
      {open && (
        <div className="fixed inset-0 bg-black/60 z-40 md:hidden" onClick={onToggle} />
      )}

      {/* Expanded hub — right-side or bottom docked panel */}
      <div
        className={dock === "bottom"
          ? `fixed right-0 bottom-9 z-50 bg-card border-t border-border shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${open ? "translate-y-0" : "translate-y-[calc(100%_+_2.25rem)]"}`
          : `fixed right-0 top-0 bottom-9 z-50 bg-card border-l border-border shadow-2xl flex flex-col transition-transform duration-300 ease-in-out w-full md:w-auto ${open ? "translate-x-0" : "translate-x-full"}`}
        style={dock === "bottom" ? { height: `${height}px`, maxHeight: "90vh", left: `${sidebarOffset}px` } : { width: `${width}px`, maxWidth: "100vw" }}
      >
        {/* Resize handle — top edge (bottom dock) or left edge (right dock) */}
        {dock === "bottom" ? (
          <div
            onMouseDown={() => { dragging.current = true; }}
            onTouchStart={() => { dragging.current = true; }}
            className="absolute left-0 right-0 top-0 h-1.5 cursor-row-resize bg-border hover:bg-primary/40 flex items-center justify-center group z-10"
            title="Drag to resize"
          >
            <div className="w-10 h-0.5 rounded-full bg-muted-foreground/30 group-hover:bg-primary/70 transition-colors" />
          </div>
        ) : (
          <div
            onMouseDown={() => { dragging.current = true; }}
            onTouchStart={() => { dragging.current = true; }}
            className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize bg-border hover:bg-primary/40 flex items-center justify-center group z-10"
            title="Drag to resize"
          >
            <div className="w-0.5 h-10 rounded-full bg-muted-foreground/30 group-hover:bg-primary/70 transition-colors" />
          </div>
        )}

        {header}
        {tabBar}
        {contentArea}
        {bottomBar}
      </div>
    </>
  );
}