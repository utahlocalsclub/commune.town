import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi, invokeAiExtract, invokeAiImage, invokeAiSpeak, invokeAiVideo } from "@/lib/aiBackend";
import { useAuth } from "@/lib/AuthContext";
import { getPlanGateContext } from "@/lib/planGate";
import { jsPDF } from "jspdf";
import { useNavigate } from "react-router-dom";
import { Copy, FileText, Download, ChevronDown, Check, ExternalLink, HelpCircle } from "lucide-react";
import { BUILTIN_AGENTS } from "./AgentPanel";
import { resolveActiveAgents } from "@/lib/activeAgents";
import VoiceChatMode from "./VoiceChatMode";
import MediaLibraryModal from "./MediaLibraryModal";
import AIHelpModal from "./AIHelpModal";
import AgentAvatar from "./AgentAvatar";
import ChatMessages from "./ChatMessages";
import ChatComposer from "./ChatComposer";
import AIWorkflowBuilder from "@/components/AIWorkflowBuilder";
import { usePageContext, buildContextString } from "@/hooks/usePageContext";
import { useAgentToggles } from "@/lib/agentToggles";
import { getOrCreateAgentConversation, forgetAgentConversation } from "@/lib/agentConversations";
import { parseDirectives, executeDirectives } from "@/lib/agentDirectives";
import { buildFileManifest, extractDocumentText, mediaKind, fileNameFromUrl } from "@/lib/agentFiles";
import { APP_ACTIONS_PROMPT } from "@/lib/agentActionPrompt";
import { logAIInteraction } from "@/lib/aiActivity";

const TOGGLE_DESC = {
  savedOn: { on: "Chat saving enabled — your conversations will be saved automatically.", off: "Chat saving disabled — conversations won't be saved." },
  trainingOn: { on: "AI training enabled — I'll learn from your messages to improve future responses.", off: "AI training disabled — I won't store learning data from this chat." },
  autoRoute: { on: "Auto-Route enabled — messages will be routed to the best AI agent automatically.", off: "Auto-Route disabled — all messages go to the currently selected agent." },
};

const SIZE_MAP = { S: "text-xs", M: "text-sm", L: "text-base" };

export default function AIChatTab({ activeAgent, setActiveAgent, customAgents, scopeCtx = null }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [textSize, setTextSize] = useState("M");
  const [enterToSend, setEnterToSend] = useState(true);
  const [attachedUrl, setAttachedUrl] = useState("");
  const [listening, setListening] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [voiceMode, setVoiceMode] = useState("off");
  const [showLibrary, setShowLibrary] = useState(false);
  const [tool, setTool] = useState("chat");
  const [showWorkflowBuilder, setShowWorkflowBuilder] = useState(false);
  const [showAgentSwitcher, setShowAgentSwitcher] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const convMap = useRef({});
  const customConvMap = useRef({});
  const messagesRef = useRef([]);
  const pending = useRef(null);
  const fileInputRef = useRef(null);
  const lastCtxRef = useRef("");
  const conciseRef = useRef(null);
  const pageCtx = usePageContext();

  // Per-agent AI toggles (Save / Learn / Auto-route) — shared with the agent
  // panel on the left of the Hub, so toggling there updates chat here live.
  const [toggles, setToggle] = useAgentToggles(activeAgent?.id);
  const savedOn = toggles.saveChat;
  const trainingOn = toggles.learn;
  const autoRoute = toggles.autoRoute;
  const concise = toggles.concise ?? true;
  const setSavedOn = (v) => setToggle("saveChat", v);
  const setTrainingOn = (v) => setToggle("learn", v);
  const setAutoRoute = (v) => setToggle("autoRoute", v);

  const isSuperAdmin = user?.role === "admin" || user?.role === "super_admin" || user?.email?.toLowerCase() === "owner@example.com";

  useEffect(() => { messagesRef.current = messages; }, [messages]);

  useEffect(() => {
    if (!activeAgent || !user) return;
    base44.functions.invoke("teamManagement", { action: "get_ai_profile", agent_name: activeAgent.id })
      .then(res => setUserProfile(res.data?.profile || null))
      .catch(() => setUserProfile(null));
  }, [activeAgent?.id, user?.email]);

  // Only AIs that are turned ON — the same shared list everywhere (hub + phone),
  // including the admin's plan/team locks.
  const allAgents = () => resolveActiveAgents(customAgents, {
    includeBuiltin: a => a.id !== "jarvis" || isSuperAdmin,
    userId: user?.id,
    userPlan: user?.plan,
    userTeamId: user?.team_id,
    isAdmin: isSuperAdmin,
  });

  useEffect(() => {
    let unsub = () => {};
    setMessages([]);
    (async () => {
      if (activeAgent?.builtin) {
        try {
          if (!convMap.current[activeAgent.id]) {
            const conv = await getOrCreateAgentConversation(activeAgent.id, activeAgent.name);
            convMap.current[activeAgent.id] = conv;
          }
          const conv = convMap.current[activeAgent.id];
          const data = await base44.agents.getConversation(conv.id);
          setMessages(data?.messages || []);
          messagesRef.current = data?.messages || [];
          unsub = base44.agents.subscribeToConversation(conv.id, (d) => {
            setMessages(d.messages || []);
            const last = (d.messages || [])[(d.messages || []).length - 1];
            if (last && last.role === "assistant" && last.content) {
              setLoading(false);
              // Run app directives (open a page / start a call / open the hub)
              const { directives } = parseDirectives(last.content);
              if (directives.length) executeDirectives(directives);
            }
          });
        } catch (e) { console.error(e); }
      } else {
        try {
          const list = await base44.entities.Conversation.filter({ agent_name: activeAgent.id }, "-updated_date", 1);
          if (list?.[0] && !list[0].deleted_at) {
            customConvMap.current[activeAgent.id] = list[0];
            setMessages(list[0].messages || []);
            messagesRef.current = list[0].messages || [];
          } else { setMessages([]); messagesRef.current = []; }
        } catch { setMessages([]); }
      }
      if (pending.current) { const p = pending.current; pending.current = null; sendTo(activeAgent, p.text); }
    })();
    return () => unsub();
  }, [activeAgent?.id]);

  const addSystemMessage = (content) => {
    setMessages(m => [...m, { role: "system", content, timestamp: new Date().toISOString() }]);
  };

  const handleToggle = (key, currentValue, setter) => {
    const newValue = !currentValue;
    setter(newValue);
    const desc = TOGGLE_DESC[key];
    if (desc) addSystemMessage(newValue ? desc.on : desc.off);
  };

  const routeMessage = async (text) => {
    const agentList = allAgents().map(a => ({ id: a.id, name: a.name, role: a.role }));
    return await invokeAi({
      prompt: "You are a router. Pick the single best agent.\nAgents:\n" + agentList.map(a => "- " + a.id + ": " + a.name + " (" + a.role + ")").join("\n") + "\n\nUser message: \"" + text + "\"\n\nReturn JSON {agent_id, reason}.",
      response_json_schema: { type: "object", properties: { agent_id: { type: "string" }, reason: { type: "string" } } },
    });
  };

  const sendTo = async (agent, text) => {
    try {
      if (agent.builtin) {
        if (!convMap.current[agent.id]) {
          const c = await base44.agents.createConversation({ agent_name: agent.id, metadata: { name: agent.name } });
          convMap.current[agent.id] = c;
          // Inject admin customizations (instructions / personality / training text) saved on the built-in's override record.
          const override = (customAgents || []).find(a => a.builtin_id === agent.id);
          if (override) {
            const extra = [
              override.instructions && String(override.instructions).trim(),
              override.personality && `Your personality: ${override.personality}`,
              override.training_text && `Reference knowledge:\n${override.training_text}`,
            ].filter(Boolean).join("\n\n");
            if (extra) { try { await base44.agents.addMessage(c, { role: "system", content: extra }); } catch (e) {} }
          }
        }
        const ctxStr = buildContextString(pageCtx?.contactId ? pageCtx : (scopeCtx || pageCtx));
        if (ctxStr && ctxStr !== lastCtxRef.current) {
          lastCtxRef.current = ctxStr;
          const ctxMsg = { role: "system", content: ctxStr, timestamp: new Date().toISOString(), _context: true };
          setMessages(m => [...m, ctxMsg]);
          messagesRef.current = [...messagesRef.current, ctxMsg];
          try { await base44.agents.addMessage(convMap.current[agent.id], { role: "system", content: ctxStr }); } catch {}
        }
        if (concise && conciseRef.current !== agent.id + ":on") {
          conciseRef.current = agent.id + ":on";
          try { await base44.agents.addMessage(convMap.current[agent.id], { role: "system", content: "Respond in short, concise sentences. Get the point across with as few words as possible. Avoid multi-paragraph answers unless absolutely necessary." }); } catch {}
        } else if (!concise && conciseRef.current === agent.id + ":on") {
          conciseRef.current = agent.id + ":off";
        }
        const userMsg = { role: "user", content: text, timestamp: new Date().toISOString() };
        setMessages(m => [...m, userMsg]);
        messagesRef.current = [...messagesRef.current, userMsg];
        await base44.agents.addMessage(convMap.current[agent.id], { role: "user", content: text + getPlanGateContext(user), file_urls: attachedUrl ? [attachedUrl] : undefined });
        logAIInteraction({ agentId: agent.id, agentName: agent.name, type: "chat", content: text, mediaUrls: attachedUrl ? [attachedUrl] : [], scope: pageCtx?.route || "" });
      } else {
        await sendCustom(agent.record || agent, text);
      }
      setAttachedUrl("");
    } catch (e) {
      setLoading(false);
      setMessages(m => [...m, { role: "assistant", content: "Sorry, I couldn't process that. " + (e.message || "") }]);
    }
  };

  const runTool = async (toolMode, text) => {
    const labels = { image: "🖼️ Image", video: "🎬 Video", speech: "🔊 Speech", extract: "📊 Extract" };
    const userMsg = { role: "user", content: `${labels[toolMode] || ""}: ${text}`, timestamp: new Date().toISOString() };
    const currentMessages = [...messagesRef.current, userMsg];
    setMessages(currentMessages);
    messagesRef.current = currentMessages;

    try {
      let media = null;
      let content = "";
      if (toolMode === "image") {
        const res = await invokeAiImage({ prompt: text });
        media = { type: "image", url: res.url, prompt: text };
        content = `Here's the image I generated for: "${text}"`;
      } else if (toolMode === "video") {
        const res = await invokeAiVideo({ prompt: text });
        media = { type: "video", url: res.url, prompt: text };
        content = `Here's the video I generated for: "${text}"`;
      } else if (toolMode === "speech") {
        const res = await invokeAiSpeak({ text });
        media = { type: "audio", url: res.url, text };
        content = `Here's the speech audio for your text.`;
      } else if (toolMode === "extract") {
        if (!attachedUrl) {
          const all = [...messagesRef.current, { role: "system", content: "Attach a file first (use the + button), then describe what to extract.", timestamp: new Date().toISOString() }];
          setMessages(all);
          messagesRef.current = all;
          return;
        }
        const schemaRes = await invokeAi({
          prompt: `Create a JSON Schema (draft-07) object for extracting structured data from an uploaded file. The user wants: "${text}". Return only { "schema": <a JSON Schema with type:"object" and a "properties" map of fields to capture> }.`,
          response_json_schema: { type: "object", properties: { schema: { type: "object", additionalProperties: true } } },
        });
        const schema = schemaRes?.schema || { type: "object", properties: { rows: { type: "array", items: { type: "object", additionalProperties: true } } } };
        const res = await invokeAiExtract({ file_url: attachedUrl, json_schema: schema });
        media = { type: "extract", data: res.output, schema };
        content = `Extracted data from your file based on: "${text}".`;
      }

      const assistantMsg = { role: "assistant", content, media, timestamp: new Date().toISOString() };
      const all = [...messagesRef.current, assistantMsg];
      setMessages(all);
      messagesRef.current = all;
      setAttachedUrl("");

      // Record the interaction (stats) + persist generated media into the
      // built-in agent's conversation so images/video/speech survive reloads.
      const mediaUrls = media?.url ? [media.url] : [];
      logAIInteraction({ agentId: activeAgent?.id, agentName: activeAgent?.name, type: toolMode, content: text, mediaUrls, scope: pageCtx?.route || "" });
      if (activeAgent?.builtin && activeAgent.id) {
        try {
          if (!convMap.current[activeAgent.id]) {
            const conv = await getOrCreateAgentConversation(activeAgent.id, activeAgent.name);
            convMap.current[activeAgent.id] = conv;
          }
          await base44.agents.addMessage(convMap.current[activeAgent.id], { role: "assistant", content, media });
        } catch { /* non-critical */ }
      }

      if (savedOn && activeAgent && !activeAgent.builtin && activeAgent.id) {
        const cid = activeAgent.id;
        try {
          if (customConvMap.current[cid]) {
            await base44.entities.Conversation.update(customConvMap.current[cid].id, { messages: all });
          } else {
            const rec = await base44.entities.Conversation.create({ agent_name: cid, title: `${labels[toolMode]}: ${text}`.slice(0, 40), messages: all });
            customConvMap.current[cid] = rec;
          }
        } catch (e) { /* non-critical */ }
      }
    } catch (e) {
      const errMsg = { role: "assistant", content: "Sorry, that tool failed: " + (e.message || ""), timestamp: new Date().toISOString() };
      const all = [...messagesRef.current, errMsg];
      setMessages(all);
      messagesRef.current = all;
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (overrideText) => {
    const text = (typeof overrideText === "string" ? overrideText : input).trim();
    if (!text || loading) return;
    setInput("");
    setLoading(true);
    // Natural-language tool detection — no explicit tool toggle needed. If the
    // user asks to create/generate an image, video, speech, or extract data
    // from an attached file, route to the right tool automatically.
    const lower = text.toLowerCase();
    let detectedTool = null;
    if (/\b(create|generate|make|draw|design)\b.*\b(image|picture|photo|logo|illustration)\b/.test(lower)) detectedTool = "image";
    else if (/\b(create|generate|make|render)\b.*\b(video|clip|animation|movie)\b/.test(lower)) detectedTool = "video";
    else if (/\b(generate|create|make|read)\b.*\b(speech|audio|voice|tts|narration)\b/.test(lower) || /^(say|speak|read aloud)\b/.test(lower)) detectedTool = "speech";
    else if (/\b(extract|parse|pull|read)\b.*\b(data|info|table|fields|invoice|receipt)\b/.test(lower) && attachedUrl) detectedTool = "extract";
    if (detectedTool) { await runTool(detectedTool, text); return; }
    if (tool !== "chat") {
      await runTool(tool, text);
      return;
    }
    let target = activeAgent;
    if (autoRoute) {
      try {
        const r = await routeMessage(text);
        const found = allAgents().find(a => a.id === r.agent_id);
        if (found) {
          if (found.id !== activeAgent.id) { pending.current = { text }; setActiveAgent(found); return; }
          target = found;
        }
      } catch {}
    }
    await sendTo(target, text);
  };

  const sendCustom = async (agent, text) => {
    const userMsg = { role: "user", content: text, timestamp: new Date().toISOString() };
    const currentMessages = [...messagesRef.current];
    const history = [...currentMessages.filter(m => m.role !== "system"), userMsg].slice(-12).map(m => (m.role === "user" ? "User" : "Assistant") + ": " + m.content).join("\n");
    setMessages(m => [...m, userMsg]);
    setLoading(true);
    try {
      const training = agent.training_text ? "\n\nReference knowledge:\n" + agent.training_text : "";
      const personality = agent.personality ? "\n\nYour personality: " + agent.personality : "";
      const userContext = userProfile?.communication_style
        ? "\n\nWhat you know about this user:\nCommunication style: " + userProfile.communication_style + "\n" + (userProfile.learning_notes || []).slice(-5).map(n => "- " + n.note).join("\n") + "\nConversation count: " + (userProfile.conversation_count || 0)
        : "";
      const needsWebSearch = /\b(search|google|latest|current|news|recent|today|now|happening|price|stock|weather|who is|what is|where is)\b/i.test(text);
      const ctxStr = buildContextString(pageCtx?.contactId ? pageCtx : (scopeCtx || pageCtx));
      const ctxBlock = ctxStr ? "\n\n" + ctxStr : "";
      const conciseBlock = concise ? "\n\nIMPORTANT: Respond in short, concise sentences. Get the point across with as few words as possible. Avoid multi-paragraph answers unless absolutely necessary." : "";
      const manifestBlock = buildFileManifest(agent)
        ? buildFileManifest(agent) + "\nIf the user asks you to READ one of these files aloud or PLAY one of the audio/video files, end your reply with a directive on its own line: [[NAOMI:{\"action\":\"read_file\",\"url\":\"<the file url>\"}]] or [[NAOMI:{\"action\":\"play_media\",\"url\":\"<the file url>\"}]]."
        : "";
      const res = await invokeAi({
        prompt: "You are " + agent.name + ". " + (agent.instructions || "") + personality + training + manifestBlock + APP_ACTIONS_PROMPT + userContext + ctxBlock + conciseBlock + "\n\nConversation so far:\n" + history + "\n\nRespond as " + agent.name + ":",
        add_context_from_internet: needsWebSearch,
        model: needsWebSearch ? "gemini_3_flash" : undefined,
        file_urls: [...(agent.training_file_urls || []), ...(agent.shared_file_urls || []), ...(attachedUrl ? [attachedUrl] : [])],
      });
      const raw = typeof res === "string" ? res : JSON.stringify(res);
      const { cleanText, directives } = parseDirectives(raw);
      if (directives.length) executeDirectives(directives);
      const all = [...currentMessages, userMsg, { role: "assistant", content: cleanText, timestamp: new Date().toISOString() }];
      // "Read that file" / "play that video" — pull the content into the chat.
      const readD = directives.find(d => d.action === "read_file" && d.url);
      const mediaD = directives.find(d => d.action === "play_media" && d.url);
      if (readD) {
        try {
          const text = await extractDocumentText(readD.url);
          if (text) all.push({ role: "assistant", content: text.slice(0, 6000), timestamp: new Date().toISOString() });
        } catch (e) { console.error("Read file error:", e); }
      }
      if (mediaD) {
        const kind = mediaKind(mediaD.url);
        all.push({ role: "assistant", content: `Here's ${fileNameFromUrl(mediaD.url)}:`, media: { type: kind === "audio" ? "audio" : "video", url: mediaD.url }, timestamp: new Date().toISOString() });
      }
      setMessages(all);
      messagesRef.current = all;
      logAIInteraction({ agentId: activeAgent.id, agentName: agent.name, type: "chat", content: text, mediaUrls: [], scope: pageCtx?.route || "" });
      if (savedOn) {
        const cid = activeAgent.id;
        if (customConvMap.current[cid]) {
          await base44.entities.Conversation.update(customConvMap.current[cid].id, { messages: all, title: (all.find(m => m.role === "user")?.content || "").slice(0, 40) || agent.name });
        } else {
          const rec = await base44.entities.Conversation.create({ agent_name: cid, title: (all.find(m => m.role === "user")?.content || "").slice(0, 40) || agent.name, messages: all });
          customConvMap.current[cid] = rec;
        }
      }
      if (trainingOn) {
        const isPreference = /\b(remember|note that|keep in mind|my name is|i (like|prefer|work|am)|call me|i'm|my (name|company|role|job)|always|never|i want|i need)\b/i.test(text);
        try {
          await base44.functions.invoke("teamManagement", { action: "save_ai_learning", agent_name: activeAgent.id, agent_id: activeAgent.id, message_text: text, is_preference: isPreference, topic: isPreference ? "preference" : "general", note: isPreference ? text.slice(0, 500) : null, photos_count: attachedUrl ? 1 : 0 });
          if (isPreference) {
            const profileRes = await base44.functions.invoke("teamManagement", { action: "get_ai_profile", agent_name: activeAgent.id });
            if (profileRes.data?.profile) setUserProfile(profileRes.data.profile);
          }
        } catch {}
      }
    } finally { setLoading(false); }
  };

  const handleAttach = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); setAttachedUrl(file_url); } catch {}
  };

  const startVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Voice input isn't supported in this browser."); return; }
    const r = new SR();
    r.onresult = (e) => setInput(prev => prev + e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.start(); setListening(true);
  };

  const cycleVoiceMode = () => {
    setVoiceMode(prev => {
      const next = prev === "twoway" ? "off" : "twoway";
      if (next === "off") setListening(false);
      return next;
    });
  };

  const handleDelete = async () => {
    if (!confirm("Move this chat to trash? It will be permanently deleted in 30 days. You can manage and delete it immediately in AI Tools → Trash.")) return;
    const trashMsg = "Chat history moved to trash. It will be permanently deleted in 30 days. To delete it now, go to [AI Tools → Trash](/ai).";
    if (activeAgent?.builtin) {
      try {
        const conv = await base44.agents.createConversation({ agent_name: activeAgent.id, metadata: { name: activeAgent.name } });
        convMap.current[activeAgent.id] = conv;
        setMessages([{ role: "system", content: trashMsg, timestamp: new Date().toISOString() }]);
      } catch {}
    } else {
      try {
        if (customConvMap.current[activeAgent.id]) {
          await base44.entities.Conversation.update(customConvMap.current[activeAgent.id].id, { deleted_at: new Date().toISOString() });
          delete customConvMap.current[activeAgent.id];
        }
        setMessages([{ role: "system", content: trashMsg, timestamp: new Date().toISOString() }]);
      } catch {}
    }
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    const lines = messages.filter(m => m.role !== "system").map(m => (m.role === "user" ? "You" : activeAgent.name) + ": " + (m.content || "").replace(/[*#`>]/g, ""));
    const wrapped = doc.splitTextToSize(lines.join("\n\n"), 180);
    doc.text(wrapped, 10, 12);
    doc.save(activeAgent.name + "-chat.pdf");
  };

  const exportWord = () => {
    const html = messages.filter(m => m.role !== "system").map(m => "<p><b>" + (m.role === "user" ? "You" : activeAgent.name) + ":</b> " + (m.content || "") + "</p>").join("");
    const blob = new Blob(["<html><head><meta charset='utf-8'></head><body style='font-family:sans-serif'>" + html + "</body></html>"], { type: "application/msword" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = activeAgent.name + "-chat.doc"; a.click();
  };

  const copyConversation = () => {
    const text = messages.filter(m => m.role !== "system").map(m => (m.role === "user" ? "You" : activeAgent.name) + ": " + (m.content || "")).join("\n\n");
    navigator.clipboard.writeText(text);
  };

  if (voiceMode === "twoway") {
    return <VoiceChatMode activeAgent={activeAgent} onClose={() => setVoiceMode("off")} />;
  }

  const switcherAgents = allAgents();

  if (activeAgent?.id === "jarvis" && !isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <p className="text-sm font-semibold">Access Denied</p>
        <p className="text-xs text-muted-foreground mt-1">Jarvis is only available to the Super Admin.</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      {/* Agent switcher bar — clickable dropdown at top */}
      <div className="relative flex items-center justify-between px-3 py-1.5 border-b border-border bg-card flex-shrink-0">
        <button onClick={() => setShowAgentSwitcher(s => !s)} className="flex items-center gap-2 min-w-0 px-1.5 py-1 rounded-lg hover:bg-muted transition-colors">
          <AgentAvatar agent={activeAgent} className="w-7 h-7 rounded-md overflow-hidden flex-shrink-0" iconSize="w-3.5 h-3.5" />
          <div className="min-w-0 text-left">
            <p className="text-xs font-semibold leading-tight truncate flex items-center gap-1">{activeAgent.name} <ChevronDown className="w-3 h-3 text-muted-foreground" /></p>
            <p className="text-[9px] text-muted-foreground leading-tight truncate">{activeAgent.role || ""}</p>
          </div>
        </button>
        <div className="flex items-center gap-1">
          <button onClick={() => setShowHelp(true)} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="What does each AI do?"><HelpCircle className="w-3.5 h-3.5" /></button>
          <div className="flex items-center gap-0.5 bg-muted rounded p-0.5">
            {["S", "M", "L"].map((s) => (
              <button key={s} onClick={() => setTextSize(s)} className={`w-5 h-5 rounded text-[9px] font-bold ${textSize === s ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`}>{s}</button>
            ))}
          </div>
          <button onClick={copyConversation} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="Copy"><Copy className="w-3.5 h-3.5" /></button>
          <button onClick={exportPDF} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="Export PDF"><FileText className="w-3.5 h-3.5" /></button>
          <button onClick={exportWord} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="Export Word"><Download className="w-3.5 h-3.5" /></button>
        </div>

        {/* Agent switcher dropdown */}
        {showAgentSwitcher && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setShowAgentSwitcher(false)} />
            <div className="absolute top-full left-2 mt-1 bg-card border border-border rounded-xl shadow-2xl z-30 max-h-72 overflow-y-auto min-w-56">
              {switcherAgents.map(a => (
                <button key={a.id} onClick={() => { setActiveAgent(a); setShowAgentSwitcher(false); }} className={"w-full flex items-center gap-2 px-2.5 py-2 text-left text-sm " + (activeAgent?.id === a.id ? "bg-primary/10" : "hover:bg-muted")}>
                  <AgentAvatar agent={a} className="w-7 h-7 rounded overflow-hidden flex-shrink-0" iconSize="w-3 h-3" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{a.name}</p>
                    <p className="text-[9px] text-muted-foreground truncate">{a.role}</p>
                  </div>
                  {activeAgent?.id === a.id && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
                </button>
              ))}
              <button onClick={() => { navigate("/ai"); setShowAgentSwitcher(false); }} className="w-full flex items-center gap-2 px-2.5 py-2.5 text-left text-sm border-t border-border hover:bg-muted text-primary">
                <ExternalLink className="w-3.5 h-3.5" /> Manage Agents
              </button>
            </div>
          </>
        )}
      </div>

      {/* Messages */}
      <ChatMessages activeAgent={activeAgent} messages={messages} loading={loading} textSize={textSize} />

      {/* Composer */}
      <ChatComposer
        activeAgent={activeAgent}
        input={input}
        setInput={setInput}
        handleSend={handleSend}
        loading={loading}
        enterToSend={enterToSend}
        setEnterToSend={setEnterToSend}
        savedOn={savedOn}
        setSavedOn={setSavedOn}
        trainingOn={trainingOn}
        setTrainingOn={setTrainingOn}
        autoRoute={autoRoute}
        setAutoRoute={setAutoRoute}
        handleDelete={handleDelete}
        handleAttach={handleAttach}
        fileInputRef={fileInputRef}
        attachedUrl={attachedUrl}
        setAttachedUrl={setAttachedUrl}
        showLibrary={showLibrary}
        setShowLibrary={setShowLibrary}
        startVoice={startVoice}
        listening={listening}
        cycleVoiceMode={cycleVoiceMode}
        voiceMode={voiceMode}
        handleToggle={handleToggle}
        tool={tool}
        setTool={setTool}
        onBuildWorkflow={() => setShowWorkflowBuilder(true)}
        onOpenHelp={() => setShowHelp(true)}
      />

      {showWorkflowBuilder && <AIWorkflowBuilder onClose={() => setShowWorkflowBuilder(false)} />}

      {showLibrary && (
        <MediaLibraryModal
          onSelect={(url) => { setAttachedUrl(url); setShowLibrary(false); }}
          onClose={() => setShowLibrary(false)}
        />
      )}

      {showHelp && <AIHelpModal onClose={() => setShowHelp(false)} onFill={(text) => { setInput(text); setShowHelp(false); }} />}
    </div>
  );
}