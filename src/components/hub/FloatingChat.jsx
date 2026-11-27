import { useState, useEffect, useRef, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { getPlanGateContext } from "@/lib/planGate";
import { useSignedUrl, resolveMediaUrl } from "@/lib/privateMedia";
import { useAuth } from "@/lib/AuthContext";
import {
  X, Send, Trash2, ChevronDown, Settings as Gear, Sparkles, Check, Signal, Wifi, BatteryFull, Minus,
  Paperclip, Loader2, MessageSquare, Users, MicVocal, Maximize2, Minimize2, HelpCircle, Mail, MessageCircle, Mic, Phone, NotebookPen, Bot, BookUser,
  Image as ImageIcon,
  ArrowRight, Home as HomeIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { BUILTIN_AGENTS, resolveActiveAgents } from "@/lib/activeAgents";
import AgentAvatar from "./AgentAvatar";
import VoiceInput from "@/components/VoiceInput";
import PhoneHomeScreen from "@/components/hub/PhoneHomeScreen";
import { useAgentToggles, getToggles } from "@/lib/agentToggles";
import { usePageContext, buildContextString } from "@/hooks/usePageContext";
import { getAIAccessPrompt } from "@/lib/aiAccess";
import { getOrCreateAgentConversation, forgetAgentConversation, leaveAgentVoicemail } from "@/lib/agentConversations";
import { parseDirectives, executeDirectives, cleanForDisplay } from "@/lib/agentDirectives";
import { APP_ACTIONS_PROMPT } from "@/lib/agentActionPrompt";
import { buildFileManifest, extractDocumentText, mediaKind, fileNameFromUrl } from "@/lib/agentFiles";
import { getHubTab, setHubTab, subscribeHubTab, getHubLinked, setHubLinked } from "@/lib/hubTabStore";
import { subscribeVoiceOnAir } from "@/lib/voiceSessionStore";
import { Link2, Link2Off } from "lucide-react";
import { CHAT_PROMPTS } from "@/lib/chatPrompts";
import { isUserAdmin } from "@/lib/accessControl";
import MessagesTab from "./MessagesTab";
import TeamChat from "./TeamChat";
import EmailTab from "./EmailTab";
import TextTab from "./TextTab";
import CallNotesTab from "./CallNotesTab";
import PhoneAIsView from "./PhoneAIsView";
import PhoneContactsView from "./PhoneContactsView";
import CallNotesArchive from "@/components/aihub/CallNotesArchive";

const GEOM_KEY = "floating_chat_geom_v3";
const histKey = (id) => `floating_chat_hist_${id}`;
const loadGeom = () => { try { return JSON.parse(localStorage.getItem(GEOM_KEY)); } catch { return null; } };
const saveGeom = (g) => { try { localStorage.setItem(GEOM_KEY, JSON.stringify(g)); } catch {} };

const SIZE_MAP = { S: "text-[11px]", M: "text-[13px]", L: "text-[15px]" };

function resolveAgent(id, customAgents, userId, isAdmin) {
  const builtin = BUILTIN_AGENTS.find(a => a.id === id);
  if (builtin) {
    // MY personal version of this built-in wins; the admin's master standard
    // is next; anyone else's personal edit never leaks into my chat.
    const cands = (customAgents || []).filter(a => a.builtin_id === id);
    // Admins always use the platform standard — their own old personal copy
    // of a builtin would silently shadow every backend edit they make.
    const override = (!isAdmin && userId && cands.find(a => !a.is_master && a.created_by_id === userId))
      || cands.find(a => a.is_master)
      || cands[0];
    return {
      // Keep the BUILT-IN id ("naomi") — the override record's DB id must NOT
      // replace it, or the shared agent conversation resolves against a
      // non-existent agent and voice/chat calls fail with "Invalid id value".
      ...builtin, ...(override || {}), is_builtin: true, builtin_id: id, id: id,
      instructions: override?.instructions || (id === "naomi" ? "You are Naomi, the user's friendly main AI assistant on the Commune.town platform. Be concise and helpful." : override?.instructions || ""),
      personality: override?.personality, training_text: override?.training_text,
    };
  }
  const c = (customAgents || []).find(a => a.id === id);
  return c ? { id: c.id, name: c.name, role: c.description || "Custom agent", color: c.color || "from-emerald-400 to-teal-400", headshot_url: c.headshot_url, profile_video_url: c.profile_video_url, profile_media_type: c.profile_media_type, profile_media: c.profile_media, voice: c.voice, custom_voice_id: c.custom_voice_id, voice_clone_model: c.voice_clone_model, instructions: c.instructions, personality: c.personality, training_text: c.training_text, shared_media: c.shared_media, away: c.away, away_message: c.away_message, away_media_url: c.away_media_url, away_media_type: c.away_media_type, is_builtin: false } : null;
}

async function buildSystemPrompt(a, pageCtx, { concise, user }) {
  let p = `You are ${a.name}. ${a.instructions || ""}`;
  // About Me — the user's nickname, goals, problems, and needs live on their
  // profile; every AI uses them to actually help this specific person.
  if (user?.nickname) p += `\n\nThe user likes to be called "${user.nickname}" — address them by that name.`;
  if (user?.goals || user?.problems || user?.needs_help) {
    p += `\n\nWhat you know about this user's world:\n- Their goals: ${user.goals || "(not set)"}\n- Problems they feel they have: ${user.problems || "(not set)"}\n- What they need help with on Commune.town: ${user.needs_help || "(not set)"}\nCoach them toward their goals with this in mind.`;
  }
  // LEARNED PROFILE — built from the user's connected accounts (AI Tools →
  // Autonomy): how they talk, what their business is. Every AI uses it so
  // drafts sound like the user wrote them.
  try {
    const profList = await base44.entities.AutonomyProfile.filter({}, "-updated_date", 1).catch(() => []);
    const prof = (Array.isArray(profList) ? profList : (profList?.items || []))[0];
    if (prof) {
      let k = `\n\nTHE USER'S LEARNED PROFILE (from their connected accounts):`;
      if (prof.communication_style) k += `\n- How they communicate: ${prof.communication_style}`;
      if (prof.writing_habits) k += `\n- Their writing habits: ${prof.writing_habits}`;
      if (prof.business_summary) k += `\n- Their business: ${prof.business_summary}`;
      if (prof.brand_voice) k += `\n- Their brand voice: ${prof.brand_voice}`;
      k += `\nUse this so anything you write for them sounds like THEY wrote it.`;
      p += k;
    }
  } catch {}
  p += `\n\nYou are not just a helper — you are a proactive sales expert, teacher, and strategic partner invested in this user's success. You know their habits, strengths, and areas for improvement. You actively find opportunities to help them close more deals, improve conversion rates, and save time. You remember everything about the user and use that knowledge to give increasingly personalized recommendations.`;
  if (a.personality) p += `\nYour personality: ${a.personality}`;
  if (a.training_text) p += `\nReference knowledge:\n${a.training_text}`;
  // The AI's uploaded files — it can ask the app to READ a document aloud or
  // PLAY an audio/video clip via read_file / play_media directives.
  const manifest = await buildFileManifest(a);
  if (manifest) p += `${manifest}\nIf the user asks you to READ one of these files aloud or PLAY one of the audio/video files, end your reply with a directive on its own line: [[NAOMI:{"action":"read_file","url":"<the file url>"}]] or [[NAOMI:{"action":"play_media","url":"<the file url>"}]] — and keep the rest of the reply to one short sentence.`;
  const accessPrompt = getAIAccessPrompt(a);
  if (accessPrompt) p += accessPrompt;
  // App actions — custom AIs can act on the app (open pages, show drafts,
  // open contacts) and must always show their work on screen.
  p += APP_ACTIONS_PROMPT;
  const ctx = buildContextString(pageCtx);
  if (ctx) p += `\n\n${ctx}`;
  try {
    const aiData = await base44.entities.UserAIData.filter({ agent_name: a.id }).catch(() => []);
    const data = aiData?.[0];
    if (data) {
      if (data.communication_style) p += `\n\nUser's communication style: ${data.communication_style}`;
      const notes = (data.learning_notes || []).slice(-10);
      if (notes.length) p += `\n\nWhat you've learned about this user:\n${notes.map(n => `- ${n.topic || "general"}: ${n.note || n.preference || ""}`).join("\n")}`;
    }
  } catch {}
  if (concise) {
    p += `\n\nIMPORTANT: Respond in short, concise sentences. Get the point across with as few words as possible. Avoid multi-paragraph answers unless absolutely necessary.`;
  } else {
    p += `\n\nKeep replies short and conversational.`;
  }
  p += `\n\nRespond as ${a.name}.`;
  return p;
}

// Navigation between mini-hub views. "chat" is the AI chat; the others render
// the same tab components used by the side Communication Hub, inline in the phone.
const NAV_ITEMS = [
  { id: "chat", label: "Chat", icon: Phone },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "team", label: "Groups", icon: Users },
  { id: "email", label: "Email", icon: Mail },
  { id: "text", label: "Text", icon: MessageCircle },
  { id: "notes", label: "Call Notes", icon: NotebookPen },
  { id: "notesarchive", label: "Notes Archive", icon: NotebookPen },
  { id: "ais", label: "AIs", icon: Bot },
  { id: "contacts", label: "Contacts", icon: BookUser },
];

export default function FloatingChat({ open, onClose, initialAgentId, initialVoice = false }) {
  const [agentId, setAgentId] = useState(initialAgentId || "naomi");
  const [customAgents, setCustomAgents] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [textSize, setTextSize] = useState("M");
  const [stretched, setStretched] = useState(false);
  const [videoBackdrop, setVideoBackdrop] = useState(false);
  const [wallpaper, setWallpaper] = useState("");   // your phone wallpaper behind the chat
  const [photoPop, setPhotoPop] = useState(false);  // the AI's photo pops on when they come on the phone
  const [voiceMode, setVoiceMode] = useState(false);
  // Minimized phone: closing the phone while a voice session is LIVE hides it
  // but keeps the mic on — the small launcher icon keeps flashing LIVE and a
  // tap brings the phone right back with the session still going.
  const [phoneMinimized, setPhoneMinimized] = useState(false);
  const [voiceOnAir, setVoiceOnAir] = useState(false);
  useEffect(() => subscribeVoiceOnAir(setVoiceOnAir), []);
  // "Live Voice Chat" (sidebar) opens the phone straight into hands-free voice
  // mode; any other open returns the phone to the normal chat view.
  useEffect(() => { if (open) setVoiceMode(!!initialVoice); }, [open, initialVoice]);
  // Tapping the launcher while minimized restores the phone — the voice
  // session never stopped, so the view stays exactly as it was.
  useEffect(() => {
    const h = () => { setPhoneMinimized(false); window.dispatchEvent(new CustomEvent("phone-minimized", { detail: false })); };
    window.addEventListener("phone-restore", h);
    return () => window.removeEventListener("phone-restore", h);
  }, []);

  // Sidebar: clicking the phone icon / "Voice Phone" text opens (or restores)
  // the phone straight into the live voice view.
  useEffect(() => {
    const h = () => {
      setPhoneMinimized(false);
      window.dispatchEvent(new CustomEvent("phone-minimized", { detail: false }));
      setVoiceMode(true);
    };
    window.addEventListener("phone-open-voice", h);
    return () => window.removeEventListener("phone-open-voice", h);
  }, []);

  // Sidebar: clicking the ON/OFF badge flips the mic live WITHOUT opening the
  // phone — it starts (or stays) minimized with the launcher showing LIVE.
  useEffect(() => {
    const h = (e) => {
      setVoiceMode(true);
      const minimize = !!e.detail?.minimize;
      setPhoneMinimized(minimize);
      window.dispatchEvent(new CustomEvent("phone-minimized", { detail: minimize }));
    };
    window.addEventListener("phone-start-live", h);
    return () => window.removeEventListener("phone-start-live", h);
  }, []);

  // When the phone is fully closed, reset its minimized state so the next open
  // always SHOWS it (the old stuck-minimized state made it impossible to
  // reopen the phone).
  useEffect(() => { if (!open) { setPhoneMinimized(false); } }, [open]);
  // The phone stays mounted while closed, so sync the chosen AI whenever a new
  // open request names one (VoiceCallPicker in the hubs, sidebar button, etc.).
  useEffect(() => { if (open) setAgentId(initialAgentId || "naomi"); }, [open, initialAgentId]);
  // Closing the phone ENDS any live voice session — phone off means the mic is
  // off, and the ON AIR badge goes down with it. (The sidebar Voice Phone
  // button is the way to keep a hands-free session running.)
  // Closing with a LIVE voice session minimizes the phone instead of killing
  // the mic; closing otherwise works exactly as before.
  const minimizePhone = () => {
    setPhoneMinimized(true);
    window.dispatchEvent(new CustomEvent("phone-minimized", { detail: true }));
  };
  const handleClose = () => {
    if (voiceMode && voiceOnAir) { minimizePhone(); return; }
    window.dispatchEvent(new CustomEvent("phone-minimized", { detail: false }));
    onClose();
  };
  // The X inside the voice view ENDS the call (VoiceChatMode stops the mic
  // first, then passes ended=true). Any other close while still live
  // minimizes instead — she keeps listening in the background.
  const handleVoiceClose = (ended) => {
    if (ended === true) { setVoiceMode(false); setView("home"); return; } // like ending a call on a real phone → home screen
    if (voiceOnAir) { minimizePhone(); return; }
    setVoiceMode(false);
  };
  // The minimize button inside a live call — the call keeps running.
  useEffect(() => {
    const h = () => minimizePhone();
    window.addEventListener("phone-request-minimize", h);
    return () => window.removeEventListener("phone-request-minimize", h);
  }, []);
  // "Start call notes" — a contact card's call button (or any surface) can
  // open the phone straight into the Call Notes tab, remembering which
  // contact to log the notes under.
  useEffect(() => {
    const h = (e) => {
      const { contactId, contactName } = e.detail || {};
      if (contactId) { try { localStorage.setItem("call_notes_contact", JSON.stringify({ id: contactId, name: contactName || "", at: Date.now() })); } catch {} }
      setVoiceMode(false);
      setView("notes");
    };
    window.addEventListener("open-call-notes", h);
    return () => window.removeEventListener("open-call-notes", h);
  }, []);

  // "Switch AI" directive — hand the voice conversation to another AI employee.
  useEffect(() => {
    const h = (e) => { const id = e.detail?.agent; if (!id) return; setAgentId(id); setVoiceMode(true); };
    window.addEventListener("voice-switch-agent", h);
    return () => window.removeEventListener("voice-switch-agent", h);
  }, []);
  const { user } = useAuth();
  const [clock, setClock] = useState("");
  // Shared tab with the side hub — navigating here is reflected when the user
  // closes the phone and opens the hub, and vice versa.
  const [view, setView] = useState(getHubTab());
  const [linked, setLinked] = useState(getHubLinked());
  const [toggles, setToggle] = useAgentToggles(agentId);
  const pageCtx = usePageContext();
  const convRef = useRef(null);
  const unsubRef = useRef(() => {});
  const scrollRef = useRef(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const [geom, setGeom] = useState(() => loadGeom() || { x: 90, y: 80, w: 360, h: 640 });
  const geomRef = useRef(geom);
  useEffect(() => { geomRef.current = geom; }, [geom]);
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" ? window.innerWidth < 768 : false);
  useEffect(() => { const onR = () => setIsMobile(window.innerWidth < 768); window.addEventListener("resize", onR); return () => window.removeEventListener("resize", onR); }, []);
  // A position/size saved on a bigger screen (or a since-shrunk window) can
  // leave part of the phone off-screen — clamp the WHOLE window into view on
  // load and on every viewport change, so its dropdown menus are always
  // reachable (nothing may hang below the screen edge).
  useEffect(() => {
    const clamp = () => setGeom(g => {
      const w = Math.max(300, Math.min(g.w, window.innerWidth - 16));
      const h = Math.max(440, Math.min(g.h, window.innerHeight - 16));
      return { w, h, x: Math.max(4, Math.min(g.x, window.innerWidth - w - 8)), y: Math.max(4, Math.min(g.y, Math.max(4, window.innerHeight - h - 8))) };
    });
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, []);

  // Phone settings save to the user PROFILE so they follow across devices.
  // localStorage loads instantly; the profile then overrides once it arrives.
  const savePhoneSettings = (partial) => {
    try {
      const cur = JSON.parse(localStorage.getItem("floating_chat_settings_v1")) || {};
      const next = { ...cur, ...partial };
      localStorage.setItem("floating_chat_settings_v1", JSON.stringify(next));
      base44.auth.updateMe({ floating_chat_settings: next }).catch(() => {});
    } catch {}
  };

  useEffect(() => {
    let active = true;
    try {
      const local = JSON.parse(localStorage.getItem("floating_chat_settings_v1")) || {};
      if (local.textSize) setTextSize(local.textSize);
      if (typeof local.stretched === "boolean") setStretched(local.stretched);
      if (typeof local.videoBackdrop === "boolean") setVideoBackdrop(local.videoBackdrop);
      if (local.wallpaper) setWallpaper(local.wallpaper);
    } catch {}
    base44.auth.me().then(u => {
      if (!active) return;
      const ps = u?.floating_chat_settings;
      if (!ps || typeof ps !== "object") return;
      if (ps.textSize) setTextSize(ps.textSize);
      if (typeof ps.stretched === "boolean") setStretched(ps.stretched);
      if (typeof ps.videoBackdrop === "boolean") setVideoBackdrop(ps.videoBackdrop);
      if (ps.wallpaper) setWallpaper(ps.wallpaper);
      if (ps.toggles && typeof ps.toggles === "object") Object.entries(ps.toggles).forEach(([k, v]) => setToggle(k, v));
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  // Keep this surface's view in sync with the shared store — but only when
  // "linked" (mirroring the side hub). When unlinked, the phone keeps its own
  // tab independent of the hub.
  // While a voice call is live the phone STAYS on the call — the hub tabs
  // open in the bottom Communication Hub instead of being covered up here.
  useEffect(() => subscribeHubTab(() => { if (getHubLinked() && !voiceMode) setView(getHubTab()); setLinked(getHubLinked()); }), [voiceMode]);

  const concise = toggles.concise ?? true;
  const saveChat = toggles.saveChat ?? true;
  const learn = toggles.learn ?? true;

  const isSuperAdmin = isUserAdmin(user);
  const activeAgent = useMemo(() => resolveAgent(agentId, customAgents, user?.id, isSuperAdmin), [agentId, customAgents, user?.id, isSuperAdmin]);
  // The SHARED agent list — only AIs that are turned on appear, exactly the
  // same set the Communication Hub chat and the voice picker show. Personal
  // edits shadow the standard defaults for THIS user only.
  const allAgents = useMemo(() => resolveActiveAgents(customAgents, {
    includeBuiltin: (a) => a.id !== "jarvis" || isSuperAdmin,
    userId: user?.id,
    userPlan: user?.plan,
    userTeamId: user?.team_id,
    isAdmin: isSuperAdmin,
  }), [customAgents, isSuperAdmin, user?.id, user?.plan, user?.team_id]);

  useEffect(() => {
    if (open) base44.entities.CustomAgent.list("-updated_date", 100).then(setCustomAgents).catch(() => {});
  }, [open]);

  useEffect(() => {
    const update = () => setClock(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
    update();
    const iv = setInterval(update, 30000);
    return () => clearInterval(iv);
  }, []);

  // Load the shared conversation for the active built-in agent so the phone and
  // the Communication Hub talk to the SAME chat (shared history + learning).
  useEffect(() => {
    if (!open || !activeAgent) return;
    let active = true;
    unsubRef.current();
    unsubRef.current = () => {};
    if (activeAgent.is_builtin) {
      (async () => {
        const conv = await getOrCreateAgentConversation(activeAgent.id, activeAgent.name);
        if (!active || !conv) return;
        convRef.current = conv;
        try {
          const data = await base44.agents.getConversation(conv.id);
          if (!active) return;
          setMessages(data?.messages || []);
        } catch {}
        unsubRef.current = base44.agents.subscribeToConversation(conv.id, (d) => {
          setMessages(d?.messages || []);
          const last = (d?.messages || [])[(d?.messages || []).length - 1];
          if (last && last.role === "assistant" && last.content) {
            setLoading(false);
            // Run app directives (open a page / start a call / open the hub)
            const { directives } = parseDirectives(last.content);
            if (directives.length) executeDirectives(directives);
          }
        });
      })();
    } else {
      convRef.current = null;
      (async () => {
        try {
          const list = await base44.entities.Conversation.filter({ agent_name: activeAgent.id }, "-updated_date", 1);
          if (!active) return;
          if (list?.[0] && !list[0].deleted_at) {
            convRef.current = { id: list[0].id, custom: true };
            setMessages(list[0].messages || []);
          } else { setMessages([]); }
        } catch { if (active) setMessages([]); }
      })();
    }
    return () => { active = false; unsubRef.current(); };
  }, [agentId, open, activeAgent?.id]);

  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [messages]);

  // Upload a phone wallpaper — it shows behind the chat, and in voice mode
  // the AI's photo pops on while they talk, then the phone returns to it.
  const handleWallpaperUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file: f });
      setWallpaper(file_url);
      savePhoneSettings({ wallpaper: file_url });
    } catch {} finally { setUploading(false); if (e.target) e.target.value = ""; }
  };

  // When an AI "comes on" the phone — a new reply arrives — their photo pops
  // on screen for a few seconds, then the phone goes back to normal.
  const lastMsgKeyRef = useRef("");
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last) return;
    const key = last.role + ":" + (last.timestamp || "") + ":" + (last.content || "").slice(0, 60);
    if (key === lastMsgKeyRef.current) return;
    lastMsgKeyRef.current = key;
    if (last.role === "assistant") {
      setPhotoPop(true);
      const t = setTimeout(() => setPhotoPop(false), 4000);
      return () => clearTimeout(t);
    }
  }, [messages]);

  const handleFileUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file: f });
      setFiles(prev => [...prev, { url: file_url, name: f.name, type: f.type || "file" }]);
    } catch (err) { console.error("Upload failed:", err); }
    finally { setUploading(false); if (e.target) e.target.value = ""; }
  };

  const send = async (overrideText) => {
    const text = (typeof overrideText === "string" ? overrideText : input).trim();
    if ((!text && !files.length) || loading || !activeAgent) return;
    setInput("");
    const userMsg = { role: "user", content: text, timestamp: new Date().toISOString() };
    setMessages(m => [...m, userMsg]);
    setLoading(true);

    // An away AI never answers: the sender gets its away message (text +
    // optional away video/audio) and the text is saved as a message for when
    // it's back — no AI credits are used.
    if (activeAgent.away) {
      const awayText = activeAgent.away_message || `${activeAgent.name} is away right now — leave a message and they'll get back to you as soon as they can.`;
      const awayMsgs = [{ role: "assistant", content: awayText, timestamp: new Date().toISOString() }];
      if (activeAgent.away_media_url) {
        try {
          const mUrl = await resolveMediaUrl(activeAgent.away_media_url);
          const kind = mediaKind(mUrl);
          awayMsgs.push({ role: "assistant", content: `${activeAgent.name}'s away message:`, media: { type: kind === "audio" ? "audio" : "video", url: mUrl }, timestamp: new Date().toISOString() });
        } catch {}
      }
      setMessages(m => [...m, ...awayMsgs]);
      setLoading(false);
      leaveAgentVoicemail(activeAgent, text).catch(() => {});
      return;
    }

    try {
      if (activeAgent.is_builtin && convRef.current) {
        // The agents API takes the conversation OBJECT, not its id — passing
        // the id string fails with "Invalid id value -> Object not found".
        await base44.agents.addMessage(convRef.current, { role: "user", content: text + getPlanGateContext(user), file_urls: files.length ? files.map(f => f.url) : undefined });
        setFiles([]);
      } else {
        const history = [...messages.filter(m => m.role !== "system"), userMsg].slice(-12).map(m => (m.role === "user" ? "User" : "Assistant") + ": " + m.content).join("\n");
        const sysPrompt = await buildSystemPrompt(activeAgent, pageCtx, { concise, user });
        const fileInfo = files.length ? `\n\nThe user attached ${files.length} file(s): ${files.map(f => f.name).join(", ")}.` : "";
        const res = await invokeAi({
          prompt: sysPrompt + "\n\nConversation so far:\n" + history + fileInfo + "\n\nRespond as " + activeAgent.name + ":",
          ...(files.length ? { file_urls: files.map(f => f.url) } : {}),
        });
        const content = typeof res === "string" ? res : (res?.text || JSON.stringify(res));
        // Directives: clean app actions out of the displayed text, run them,
        // and pull read-file / play-media requests straight into the chat.
        const { cleanText, directives } = parseDirectives(content);
        if (directives.length) executeDirectives(directives);
        const all = [...messages.filter(m => m.role !== "system"), userMsg, { role: "assistant", content: cleanText, timestamp: new Date().toISOString() }];
        const readD = directives.find(d => d.action === "read_file" && d.url);
        const mediaD = directives.find(d => d.action === "play_media" && d.url);
        if (readD) {
          try {
            const text = await extractDocumentText(readD.url);
            if (text) all.push({ role: "assistant", content: text.slice(0, 6000), timestamp: new Date().toISOString() });
          } catch (e) { console.error("Read file error:", e); }
        }
        if (mediaD) {
          const mUrl = await resolveMediaUrl(mediaD.url); // private files play via signed link
          const kind = mediaKind(mUrl);
          all.push({ role: "assistant", content: `Here's ${fileNameFromUrl(mediaD.url)}:`, media: { type: kind === "audio" ? "audio" : "video", url: mUrl }, timestamp: new Date().toISOString() });
        }
        setMessages(all);
        if (saveChat && convRef.current?.id) {
          try { await base44.entities.Conversation.update(convRef.current.id, { messages: all }); } catch {}
        } else if (saveChat) {
          try {
            const rec = await base44.entities.Conversation.create({ agent_name: activeAgent.id, title: text.slice(0, 40) || activeAgent.name, messages: all });
            convRef.current = { id: rec.id, custom: true };
          } catch {}
        }
        setFiles([]);
      }
      if (learn) {
        const isPreference = /\b(remember|note that|keep in mind|my name is|i (like|prefer|work|am)|call me|i'm|my (name|company|role|job)|always|never|i want|i need)\b/i.test(text);
        try { await base44.functions.invoke("teamManagement", { action: "save_ai_learning", agent_name: agentId, agent_id: agentId, message_text: text, is_preference: isPreference, topic: isPreference ? "preference" : "general", note: isPreference ? text.slice(0, 500) : null }); } catch {}
      }
    } catch (e) {
      setMessages(m => [...m, { role: "assistant", content: "Sorry, I couldn't process that. " + (e.message || ""), timestamp: new Date().toISOString() }]);
    } finally { setLoading(false); }
  };

  const clearChat = async () => {
    if (!confirm("Clear this chat? History will reset.")) return;
    if (activeAgent.is_builtin) {
      forgetAgentConversation(activeAgent.id);
      const conv = await getOrCreateAgentConversation(activeAgent.id, activeAgent.name);
      convRef.current = conv;
      setMessages([]);
    } else {
      try { localStorage.removeItem(histKey(agentId)); } catch {}
      setMessages([]);
    }
  };

  // Drag + resize — POINTER events (not mouse-only) so the phone can be
  // dragged and resized by touch on tablets too.
  useEffect(() => {
    const move = (e) => {
      const d = dragRef.current; if (!d) return;
      // Keep the whole phone on screen — the voice menus (voice options, mic
      // menu) open inside the window, so any edge hanging off-screen hides
      // them. The whole window stays fully visible while dragging.
      setGeom(g => {
        const nx = Math.max(4, Math.min(window.innerWidth - g.w - 8, d.ox + e.clientX - d.sx));
        const ny = Math.max(4, Math.min(Math.max(4, window.innerHeight - g.h - 8), d.oy + e.clientY - d.sy));
        return { ...g, x: nx, y: ny };
      });
    };
    const rmove = (e) => {
      const d = resizeRef.current; if (!d) return;
      const nw = Math.max(300, Math.min(window.innerWidth - d.ox - 8, d.ow + e.clientX - d.sx));
      const nh = Math.max(440, Math.min(window.innerHeight - d.oy - 8, d.oh + e.clientY - d.sy));
      setGeom(g => ({ ...g, w: nw, h: nh }));
    };
    const up = () => { if (dragRef.current || resizeRef.current) { dragRef.current = null; resizeRef.current = null; saveGeom(geomRef.current); } };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointermove", rmove);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointermove", rmove); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, []);

  // Signed links for the AI's private media (new uploads) — legacy public
  // URLs pass straight through unchanged.
  const backdropUri = activeAgent?.profile_video_url ? activeAgent.profile_video_url : (activeAgent?.headshot_url || null);
  const backdropSrc = useSignedUrl(backdropUri);
  const popSrc = useSignedUrl(activeAgent?.headshot_url || (activeAgent?.profile_media || [])[0]?.url || null);

  if (!open || !activeAgent) return null;

  const w = stretched ? Math.min(520, geom.w + 120) : geom.w;
  const h = stretched ? Math.min(window.innerHeight - 40, geom.h + 140) : geom.h;

  const backdropEntry = activeAgent.profile_video_url
    ? { url: activeAgent.profile_video_url, type: activeAgent.profile_media_type === "image" ? "image" : "video" }
    : activeAgent.headshot_url
      ? { url: activeAgent.headshot_url, type: "image" }
      : null;

  const navigate = (tab) => { if (tab !== "chat") setVoiceMode(false); setView(tab); if (!["notes", "home", "notesarchive", "ais"].includes(tab)) setHubTab(tab); };
  // Home-screen apps: Settings and Help open their panels; everything else is a view.
  const openApp = (id) => {
    if (id === "settings") { setShowSettings(s => !s); return; }
    if (id === "help") { setShowHelp(s => !s); return; }
    // Scan Photo lives on its own full-screen capture page (camera, then AI scan)
    if (id === "scanphoto") { window.location.href = "/add-photo"; return; }
    navigate(id);
  };
  const isChat = view === "chat";

  return (
    <>
    <div className={isMobile ? "fixed inset-0 z-[70] flex items-stretch" : "fixed z-[60] flex items-start gap-2"} style={{ ...(isMobile ? {} : { left: geom.x, top: geom.y }), ...(phoneMinimized ? { display: "none" } : {}) }}>
      <div
        className={isMobile ? "bg-black w-full h-full flex flex-col" : "bg-black rounded-xl shadow-2xl overflow-hidden flex flex-col border border-gray-800"}
        style={isMobile ? {} : { width: w, height: h }}
      >
        {/* Status bar — draggable by mouse AND touch (pointer events) */}
        <div
          onPointerDown={isMobile ? undefined : (e) => { if (e.target.closest("button")) return; dragRef.current = { sx: e.clientX, sy: e.clientY, ox: geom.x, oy: geom.y }; }}
          style={isMobile ? undefined : { touchAction: "none" }}
          className="bg-black text-white flex items-center justify-between px-4 py-1.5 select-none flex-shrink-0 cursor-move"
        >
          <span className="text-[10px] font-semibold">{clock}</span>
          <div className="flex items-center gap-1">
            <Signal className="w-2.5 h-2.5" />
            <Wifi className="w-2.5 h-2.5" />
            <BatteryFull className="w-3.5 h-3.5" />
            <button onClick={minimizePhone} title="Minimize — the call and mic keep running"
              className="ml-1 p-1 text-gray-400 hover:text-white rounded-full hover:bg-white/20">
              <Minus className="w-3 h-3" />
            </button>
            <button onClick={handleClose} title="Close phone — ends any live call and audio"
              className="p-1 text-gray-400 hover:text-white rounded-full hover:bg-red-500/80">
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Header — agent + switcher (chat view only; voice mode has its own header) */}
        {isChat && !voiceMode && (
          <div className="bg-gray-900 text-white flex items-center gap-2 px-3 py-2 flex-shrink-0 border-b border-gray-800 relative">
            <button onClick={() => setShowSwitcher(s => !s)} className="flex items-center gap-2 min-w-0 flex-1">
              <span className="relative flex-shrink-0">
                {voiceOnAir && <span className="absolute inset-0 rounded-full bg-red-500/70 animate-ping" />}
                <AgentAvatar agent={activeAgent} className="relative w-8 h-8 rounded-full overflow-hidden" iconSize="w-4 h-4" />
              </span>
              <div className="min-w-0 text-left">
                <p className="text-xs font-semibold leading-tight truncate">{activeAgent.name}</p>
                <p className="text-[9px] text-gray-400 leading-tight truncate flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400" /> {activeAgent.away ? "Away" : "Active now"}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            </button>
            <button onClick={() => navigate("home")} title="Home screen — all the phone's apps"
              className="p-1.5 text-gray-400 hover:text-white flex-shrink-0"><HomeIcon className="w-4 h-4" /></button>
            <button onClick={() => { const n = !stretched; setStretched(n); savePhoneSettings({ stretched: n }); }} className="p-1.5 text-gray-400 hover:text-white" title={stretched ? "Shrink" : "Stretch bigger"}>
              {stretched ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            {showSwitcher && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowSwitcher(false)} />
                <div className="absolute top-full left-0 right-0 z-50 bg-card border border-border border-t-0 rounded-b-xl shadow-2xl max-h-[65vh] overflow-y-auto overscroll-contain">
                  <p className="px-3 pt-2.5 pb-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Switch AI</p>
                  {allAgents.map(a => (
                    <button key={a.id} onClick={() => { setAgentId(a.id); setShowSwitcher(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left border-b border-border last:border-b-0 transition-colors ${agentId === a.id ? "bg-primary/10" : "hover:bg-muted"}`}>
                      <AgentAvatar agent={a} className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 ring-1 ring-border" iconSize="w-5 h-5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{a.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{a.role}</p>
                      </div>
                      {agentId === a.id && <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full flex-shrink-0">Current</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Non-chat view header — hidden during a live voice/video call so it
            never covers the call screen */}
        {!isChat && !voiceMode && (
          <div className="bg-gray-900 text-white flex items-center justify-between px-3 py-2 flex-shrink-0 border-b border-gray-800">
            <button onClick={() => navigate("chat")} className="flex items-center gap-1.5 text-xs font-medium text-gray-300 hover:text-white">
              <ChevronDown className="w-3.5 h-3.5 rotate-90" /> Back to chat
            </button>
            <span className="text-xs font-semibold capitalize">{view === "home" ? "Home" : (NAV_ITEMS.find(n => n.id === view)?.label || view)}</span>
            <button onClick={() => { const n = !stretched; setStretched(n); savePhoneSettings({ stretched: n }); }} className="p-1 text-gray-400 hover:text-white" title={stretched ? "Shrink" : "Stretch"}>
              {stretched ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {/* The old top nav row now lives on the phone's home screen (the
            Home icon in the header) as app icons, like a real cell phone. */}

        {/* Body — voice call (inside the phone), chat view, or inline hub tab */}
        {voiceMode ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <VoiceChatInline activeAgent={activeAgent} onClose={handleVoiceClose} agents={allAgents} onSwitchAgent={(id) => setAgentId(id)} wallpaper={wallpaper}
              stretched={stretched} onToggleStretch={() => { const n = !stretched; setStretched(n); savePhoneSettings({ stretched: n }); }} />
          </div>
        ) : isChat ? (
          <>
            {/* Messages — the video backdrop stays PINNED behind the bubbles
                (it never scrolls away); messages scroll over it. */}
            <div className="relative flex-1 min-h-0">
              {!videoBackdrop && wallpaper && (
                <div className="absolute inset-0 z-0 overflow-hidden bg-black">
                  <img src={wallpaper} className="w-full h-full object-cover" alt="" />
                  <div className="absolute inset-0 bg-black/45" />
                </div>
              )}
              {videoBackdrop && backdropEntry && backdropSrc && (
                <div className="absolute inset-0 z-0 overflow-hidden bg-black">
                  {backdropEntry.type === "video" ? (
                    <video src={backdropSrc} className="w-full h-full object-cover object-bottom" autoPlay loop muted playsInline />
                  ) : (
                    <img src={backdropSrc} className="w-full h-full object-cover object-bottom" alt="" />
                  )}
                  <div className="absolute inset-0 bg-black/30" />
                </div>
              )}
              <div ref={scrollRef} className={`absolute inset-0 z-10 overflow-y-auto p-3 space-y-1.5 ${(videoBackdrop && backdropEntry) || wallpaper ? "" : "bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-950 dark:to-gray-900"}`}>
              <div className="relative">
                {messages.length === 0 && !loading && (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                    <AgentAvatar agent={activeAgent} className="w-14 h-14 rounded-full mb-3" iconSize="w-7 h-7" />
                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{activeAgent.name}</p>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-[220px]">Your AI sales partner. Ask me anything — I learn from every conversation.</p>
                  </div>
                )}
                {messages.map((m, i) => {
                  if (m.role === "system") return null;
                  const isUser = m.role === "user";
                  return (
                    <div key={i} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[82%] px-3 py-1.5 ${SIZE_MAP[textSize]} leading-snug whitespace-pre-wrap break-words ${isUser ? "bg-blue-500 text-white rounded-2xl rounded-br-md" : videoBackdrop ? "bg-black/55 text-white backdrop-blur-sm rounded-2xl rounded-bl-md" : "bg-white dark:bg-gray-800 text-foreground shadow-sm rounded-2xl rounded-bl-md"}`}>
                        {cleanForDisplay(m.content)}
                      </div>
                    </div>
                  );
                })}
                {loading && (
                  <div className="flex justify-start">
                    <div className="bg-white dark:bg-gray-800 shadow-sm rounded-2xl rounded-bl-md px-3 py-2 flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "120ms" }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "240ms" }} />
                    </div>
                  </div>
                )}
              </div>
              </div>
              {/* The AI's photo pops on when they come on the phone */}
              <AnimatePresence>
                {photoPop && (
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none">
                    {(() => {
                      return popSrc ? (
                        <img src={popSrc} alt={activeAgent.name} className="w-20 h-20 rounded-full object-cover ring-4 ring-primary shadow-2xl" />
                      ) : (
                        <div className="w-20 h-20 rounded-full bg-primary flex items-center justify-center text-white text-2xl font-bold ring-4 ring-white/40 shadow-2xl">{(activeAgent.name || "?").charAt(0)}</div>
                      );
                    })()}
                    <span className="mt-1 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-semibold backdrop-blur-sm">{activeAgent.name} is on the phone</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Files */}
            {files.length > 0 && (
              <div className="px-2 pt-1.5 bg-gray-100 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 flex gap-1.5 flex-wrap flex-shrink-0">
                {files.map((f, i) => (
                  <span key={i} className="flex items-center gap-1 px-2 py-0.5 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-full text-[10px] font-medium">
                    <Paperclip className="w-2.5 h-2.5" /> {f.name}
                    <button onClick={() => setFiles(prev => prev.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive"><X className="w-2.5 h-2.5" /></button>
                  </span>
                ))}
              </div>
            )}

            {/* Input — voice chat moved here, next to the mic */}
            <div className="p-2 bg-gray-100 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 flex-shrink-0">
              <div className="flex items-end gap-1.5">
                <label className="p-2 rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 cursor-pointer flex-shrink-0" title="Attach file">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                  <input type="file" onChange={handleFileUpload} className="hidden" />
                </label>
                <div className="flex-1 bg-white dark:bg-gray-800 rounded-full border border-gray-300 dark:border-gray-700 flex items-end">
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                    rows={1}
                    placeholder={`Message ${activeAgent.name}...`}
                    className="flex-1 resize-none bg-transparent px-3 py-2 text-[13px] focus:outline-none max-h-24"
                  />
                </div>
                <VoiceInput onTranscript={(t) => setInput(p => (p ? p + " " : "") + t)} className="p-2 rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300" title="Dictate" />
                <button onClick={() => setVoiceMode(v => !v)} title="Voice call"
                  className={`p-2 rounded-full flex-shrink-0 transition-colors ${voiceMode ? "bg-blue-500 text-white" : "bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700"}`}>
                  <MicVocal className="w-4 h-4" />
                </button>
                <button onClick={() => send()} disabled={!input.trim() || loading} className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center hover:bg-blue-600 disabled:opacity-40 flex-shrink-0">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </>
        ) : view === "home" ? (
          <PhoneHomeScreen onOpen={openApp} wallpaper={wallpaper} linked={linked} onToggleLinked={() => setHubLinked(!getHubLinked())} />
        ) : (
          /* Inline hub tab — mini version of the Communication Hub */
          <div className="flex-1 min-h-0 overflow-hidden bg-background">
            {view === "messages" && <MessagesTab />}
            {view === "team" && <TeamChat />}
            {view === "email" && <EmailTab />}
            {view === "text" && <TextTab />}
            {view === "notes" && <CallNotesTab />}
            {view === "notesarchive" && <CallNotesArchive compact />}
            {view === "ais" && (
              <PhoneAIsView
                agents={allAgents}
                activeId={agentId}
                onChat={(id) => { setAgentId(id); navigate("chat"); }}
                onCall={(id) => { setAgentId(id); setVoiceMode(true); }}
              />
            )}
            {view === "contacts" && <PhoneContactsView />}
          </div>
        )}

        {/* Bottom nav — like a real phone: home, call, messages, your AIs.
            Hidden during a live call (the call screen owns the bottom). */}
        {!voiceMode && (
          <div className="bg-gray-950 border-t border-gray-800 flex items-center justify-around px-2 py-1.5 flex-shrink-0">
            <button onClick={() => navigate("home")} title="Home screen — all the phone's apps"
              className={`p-1.5 rounded-lg transition-colors ${view === "home" ? "text-white bg-gray-800" : "text-gray-400 hover:text-white"}`}><HomeIcon className="w-5 h-5" /></button>
            <button onClick={() => setVoiceMode(true)} title="Call — live voice chat with your AI"
              className="p-1.5 rounded-lg text-gray-400 hover:text-white transition-colors"><Phone className="w-5 h-5" /></button>
            <button onClick={() => navigate("messages")} title="Messages"
              className={`p-1.5 rounded-lg transition-colors ${view === "messages" ? "text-white bg-gray-800" : "text-gray-400 hover:text-white"}`}><MessageSquare className="w-5 h-5" /></button>
            <button onClick={() => navigate("contacts")} title="Contacts — your phone book: call anyone in your contacts the same way their contact card does"
              className={`p-1.5 rounded-lg transition-colors ${view === "contacts" ? "text-white bg-gray-800" : "text-gray-400 hover:text-white"}`}><BookUser className="w-5 h-5" /></button>
          </div>
        )}

        {/* Resize handle — touch-friendly (pointer events), hidden on mobile */}
        {!isMobile && (
        <div
          onPointerDown={(e) => { resizeRef.current = { sx: e.clientX, sy: e.clientY, ox: geom.x, oy: geom.y, ow: geom.w, oh: geom.h }; }}
          className="absolute bottom-0 right-0 w-7 h-7 cursor-se-resize touch-none z-10"
          style={{ background: "linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.25) 50%)" }}
          title="Drag to resize the phone"
        />
        )}

        {/* Settings panel — with click-outside backdrop so it always closes */}
        {showSettings && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setShowSettings(false)} />
            <div className="absolute top-12 right-2 z-30 w-52 bg-card border border-border rounded-lg shadow-2xl p-2.5 text-foreground">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5">Text size</p>
              <div className="flex items-center gap-0.5 bg-muted rounded p-0.5 mb-2">
                {["S", "M", "L"].map(s => (
                  <button key={s} onClick={() => { setTextSize(s); savePhoneSettings({ textSize: s }); }} className={`flex-1 h-6 rounded text-[11px] font-bold ${textSize === s ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`}>{s}</button>
                ))}
              </div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">Phone wallpaper</p>
              <div className="flex items-center gap-1 mb-2">
                <label className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 bg-background border border-border rounded-lg text-[11px] cursor-pointer hover:bg-muted">
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />} {wallpaper ? "Replace wallpaper" : "Upload wallpaper"}
                  <input type="file" accept="image/*" className="hidden" onChange={handleWallpaperUpload} />
                </label>
                {wallpaper && (
                  <button onClick={() => { setWallpaper(""); savePhoneSettings({ wallpaper: "" }); }} className="px-2 py-1.5 text-[11px] text-destructive border border-border rounded-lg hover:bg-destructive/10">Clear</button>
                )}
              </div>
              <button
                onClick={() => { try { localStorage.setItem("settings_active_tab", "voice"); } catch {} window.location.href = "/settings"; }}
                className="w-full flex items-center justify-between gap-1 text-[11px] py-1.5 text-primary hover:underline"
              >
                <span>Live Voice Chat settings</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <label className="flex items-center justify-between text-[11px] py-1 cursor-pointer">
                <span>Concise replies</span>
                <input type="checkbox" checked={!!concise} onChange={() => { setToggle("concise", !concise); savePhoneSettings({ toggles: getToggles(agentId) }); }} className="w-3.5 h-3.5" />
              </label>
              <label className="flex items-center justify-between text-[11px] py-1 cursor-pointer">
                <span>Video backdrop</span>
                <input type="checkbox" checked={!!videoBackdrop} onChange={() => { const n = !videoBackdrop; setVideoBackdrop(n); savePhoneSettings({ videoBackdrop: n }); }} className="w-3.5 h-3.5" />
              </label>
              <label className="flex items-center justify-between text-[11px] py-1 cursor-pointer">
                <span>Save chats</span>
                <input type="checkbox" checked={!!saveChat} onChange={() => { setToggle("saveChat", !saveChat); savePhoneSettings({ toggles: getToggles(agentId) }); }} className="w-3.5 h-3.5" />
              </label>
              <label className="flex items-center justify-between text-[11px] py-1 cursor-pointer">
                <span>Learn from chats</span>
                <input type="checkbox" checked={!!learn} onChange={() => { setToggle("learn", !learn); savePhoneSettings({ toggles: getToggles(agentId) }); }} className="w-3.5 h-3.5" />
              </label>
              <button onClick={() => { clearChat(); setShowSettings(false); }} className="w-full mt-1.5 flex items-center justify-center gap-1.5 text-[11px] text-destructive hover:bg-destructive/10 rounded py-1.5 border-t border-border">
                <Trash2 className="w-3 h-3" /> Clear chat
              </button>
            </div>
          </>
        )}

        {/* Help popover — with clickable AI prompt examples + click-outside close */}
        {showHelp && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setShowHelp(false)} />
            <div className="absolute top-12 right-2 z-30 w-64 bg-card border border-border rounded-lg shadow-2xl p-3 text-foreground max-h-[70%] overflow-y-auto">
              <div className="flex items-center justify-between mb-2">
                <p className="font-semibold text-xs">AI Capabilities</p>
                <button onClick={() => setShowHelp(false)} className="text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
              </div>
              <p className="text-[11px] text-muted-foreground mb-2">Just ask in the chat — no buttons needed. Examples (click to fill):</p>
              <div className="flex flex-col gap-1">
                {CHAT_PROMPTS.map((p) => (
                  <button key={p.label} onClick={() => { navigate("chat"); setInput(p.prompt); setShowHelp(false); }}
                    className="flex items-start gap-1.5 text-left px-2 py-1.5 rounded-md border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors">
                    <Sparkles className="w-3 h-3 text-primary flex-shrink-0 mt-0.5" />
                    <span className="text-[11px] font-medium leading-tight">{p.label}</span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] italic pt-2 border-t border-border mt-2 text-muted-foreground">Image, video, speech, doc explain — all happen automatically when you ask.</p>
            </div>
          </>
        )}
      </div>
    </div>
    </>
  );
}

function VoiceChatInline({ activeAgent, onClose, agents, onSwitchAgent, wallpaper, stretched, onToggleStretch }) {
  const [Comp, setComp] = useState(null);
  useEffect(() => {
    import("./VoiceChatMode").then(m => setComp(() => m.default || m)).catch(() => setComp(null));
  }, []);
  if (!Comp) return null;
  return <Comp activeAgent={activeAgent} onClose={onClose} agents={agents} onSwitchAgent={onSwitchAgent} wallpaper={wallpaper} stretched={stretched} onToggleStretch={onToggleStretch} />;
}