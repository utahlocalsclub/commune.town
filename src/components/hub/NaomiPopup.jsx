import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Settings as Gear, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import TipCardHorizontal from "./TipCardHorizontal";

// Page-specific tips — the TRAINING MANAGER'S job (not Naomi). Every page
// gets tips about what to do on THAT page, in plain simple language.
const PAGE_TIPS = {
  "/": ["Welcome back! Ask me \"what should I focus on today?\" and I'll line up your priorities.", "Your daily rundown plays automatically the first login of each day — replay it anytime from the Dashboard briefing card."],
  "/dashboard": ["Welcome back! Ask me \"what should I focus on today?\" and I'll line up your priorities.", "Click \"Daily briefing — hear it again\" on the briefing card and Naomi will read your rundown with her video.", "The number cards at the top jump straight to Contacts, Tasks, Meetings, or Activities."],
  "/contacts": ["Use the Columns button to choose what you see — your layout auto-saves.", "Hit Duplicates to find and merge contacts by phone or name.", "Select several contacts and use Batch Edit to update many at once.", "Click any contact to open their full card — notes, history, and pipeline live there."],
  "/kanban": ["Drag a card to the next stage when a deal moves forward — it saves instantly.", "Click a card to see the full contact + opportunity details.", "Cards with a Demo meeting booked get a highlighted border."],
  "/call-list": ["Start a Call Session to dial through a list with one-tap outcomes (Spoke To, Left VM, etc.).", "Your place in the list is saved — come back anytime and resume.", "Bad numbers and Comm Errors get tracked so you don't waste time."],
  "/calendar": ["Meetings booked here sync to your Google Calendar automatically.", "Click any event to log an outcome, reschedule it, or rebook it."],
  "/activities": ["This feed merges tasks, meetings, and emails across all contacts.", "Filter by due-today or past-due to find what's slipping."],
  "/accounts": ["Move a deal to Won to record a sale and auto-create an account.", "Upload an offerings doc so your AIs can record sales for you."],
  "/ai": ["Create a custom AI trained on your own documents here in AI Tools.", "Everything you chat about with an AI is saved to that AI's profile.", "Lock any default AI to specific plans or teams from the Admin Panel — AI Access Locks."],
  "/ai-tasks": ["Delegate work to your AI workforce here — each task shows its live status.", "Approve AI drafts before anything sends. You always have the final word."],
  "/decks": ["Share a deck link and I'll track who viewed which slides and for how long.", "Build a lead-magnet deck to capture viewer info."],
  "/automations": ["Automations fire on deck views, form submits, or pipeline stage changes.", "Pair an automation with an email template for hands-off follow-up.", "By default every message a workflow writes waits in Today for your approval."],
  "/email-templates": ["Save your best subject + body as a template, then reuse it from any contact."],
  "/groups": ["Groups let you organize contacts and share files across a team."],
  "/today": ["This is your review queue — clear it top to bottom.", "AI-drafted emails wait here for your approval or edits."],
  "/planner": ["Plan your week here — move items between days to rebalance."],
  "/settings": ["Connect your own Gmail, Google Calendar, and Drive under Connected Accounts — everything stays private to you."],
  "/team": ["Invite teammates and set their roles here.", "Share connected accounts with the team — read or write."],
  "/listings": ["Manage your Google Business Profile, reviews, and listings from one place."],
  "/social": ["Draft, schedule, and track posts across your connected social accounts."],
  "/documents": ["Store sales docs and guides here so your AIs can read them when you ask."],
  "/profile": ["Your profile holds your preferences, wallpaper, and personal AI settings."],
};

const GENERAL_TIPS = [
  "Auto-Route is on by default — your messages go to the best AI automatically.",
  "Tap the headphones icon for a live two-way voice call. It stays listening through long pauses.",
  "Use \"Compile my notes\" to speak rambling thoughts and get clean notes back.",
  "I learn from how you use the site — the more you ask, the better my tips get.",
];

const FREQ_THROTTLE = { often: 4000, normal: 8000, rare: 30000 };

export default function NaomiPopup({ active, activeAgent, onOpenHub }) {
  const location = useLocation();
  const [msg, setMsg] = useState(null);
  const shownRoutes = useRef(new Set());
  const lastTipRef = useRef(0);
  const [muted, setMuted] = useState(() => { try { const s = JSON.parse(localStorage.getItem("naomi_notif_settings_v1")) || {}; return !!s.muteTips; } catch { return false; } });
  const [freq, setFreq] = useState(() => { try { return (JSON.parse(localStorage.getItem("naomi_popup_freq")) || {}).frequency || "normal"; } catch { return "normal"; } });
  const [showPopupSettings, setShowPopupSettings] = useState(false);
  // The tips are the TRAINING MANAGER's job (not Naomi) — she pops up in her
  // own face with page-relevant coaching.
  const [tipAgent, setTipAgent] = useState(null);
  useEffect(() => {
    base44.entities.CustomAgent.list("-updated_date", 200).then(list => {
      const t = (list || []).find(a => a.is_master && a.builtin_id === "clippy");
      if (t) setTipAgent(t);
    }).catch(() => {});
  }, []);

  const toggleMuted = () => setMuted(m => {
    const nm = !m;
    try { const s = JSON.parse(localStorage.getItem("naomi_notif_settings_v1")) || {}; s.muteTips = nm; localStorage.setItem("naomi_notif_settings_v1", JSON.stringify(s)); } catch {}
    return nm;
  });
  const changeFreq = (nf) => { setFreq(nf); try { localStorage.setItem("naomi_popup_freq", JSON.stringify({ frequency: nf })); } catch {} };

  useEffect(() => {
    if (!active || muted) return;
    const route = location.pathname;
    if (shownRoutes.current.has(route)) return;
    if (freq === "rare" && Math.random() > 0.4) { shownRoutes.current.add(route); return; }
    shownRoutes.current.add(route);
    const tips = PAGE_TIPS[route] || GENERAL_TIPS;
    const throttle = FREQ_THROTTLE[freq] || 8000;
    const t = setTimeout(() => {
      if (Date.now() - lastTipRef.current < throttle) return;
      lastTipRef.current = Date.now();
      setMsg(tips[Math.floor(Math.random() * tips.length)]);
    }, 1800);
    return () => clearTimeout(t);
  }, [active, location.pathname, muted, freq]);

  // Stay synced with the notification center's "Mute proactive tips" toggle.
  useEffect(() => {
    const h = () => { try { const s = JSON.parse(localStorage.getItem("naomi_notif_settings_v1")) || {}; setMuted(!!s.muteTips); } catch {} };
    window.addEventListener("naomi-notif-settings", h);
    return () => window.removeEventListener("naomi-notif-settings", h);
  }, []);

  useEffect(() => {
    const h = (e) => setMsg(e.detail?.message || e.detail);
    window.addEventListener("naomi-notify", h);
    return () => window.removeEventListener("naomi-notify", h);
  }, []);

  // Pop up about twice as long as before so it's readable before dropping down.
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 14000);
    return () => clearTimeout(t);
  }, [msg]);

  // Tell the floating launcher to hide while the popup card is visible so the
  // card isn't covered by the circle — the circle reappears when the card drops.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("naomi-popup-visibility", { detail: !!msg }));
    return () => { window.dispatchEvent(new CustomEvent("naomi-popup-visibility", { detail: false })); };
  }, [msg]);

  // Pick a random tall 9:16 profile media item each time the popup shows.
  const media = useMemo(() => {
    const src = tipAgent || activeAgent;
    const arr = (src?.profile_media || []).filter(m => m?.url);
    if (arr.length) return arr[Math.floor(Math.random() * arr.length)];
    if (src?.profile_video_url) return { url: src.profile_video_url, type: src.profile_media_type || "video" };
    if (src?.headshot_url) return { url: src.headshot_url, type: "image" };
    return null;
  }, [activeAgent, tipAgent, msg]);

  if (!active) return null;
  const name = tipAgent?.name || activeAgent?.name || "Training Manager";
  const isVideo = media && (media.type === "video" || media.type === "gif");

  return (
    <AnimatePresence>
      {msg && (
        <motion.div
          initial={{ y: 440, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 440, opacity: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 22 }}
          key="tip-tall"
          className="fixed bottom-14 right-4 z-50 w-[170px] h-[302px] rounded-2xl overflow-hidden group hidden lg:block"
        >
          <button onClick={() => window.dispatchEvent(new CustomEvent("open-floating-chat", { detail: {} }))} className="absolute inset-0 w-full h-full block text-left" title="Open quick chat">
            {media ? (
              isVideo ? (
                <video src={media.url} autoPlay loop muted playsInline className="w-full h-full object-cover" />
              ) : (
                <img src={media.url} alt={name} className="w-full h-full object-cover" />
              )
            ) : (
              <div className="w-full h-full bg-muted flex items-center justify-center">
                <span className="text-4xl font-bold text-muted-foreground">{(name || "A").charAt(0)}</span>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent">
              <p className="text-xs font-bold text-white flex items-center gap-1 mb-0.5 drop-shadow"><Sparkles className="w-3 h-3" /> {name}</p>
              <p className="text-[11px] text-white/95 leading-snug line-clamp-4 drop-shadow">{msg}</p>
            </div>
          </button>
          {/* Settings toggle — top-left of the card */}
          <button
            onClick={(e) => { e.stopPropagation(); setShowPopupSettings(s => !s); }}
            className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white/90 z-10"
            title="Tip settings"
          >
            <Gear className="w-3.5 h-3.5" />
          </button>
          {showPopupSettings && (
            <div className="absolute top-9 left-1.5 w-[156px] bg-card border border-border rounded-lg shadow-2xl p-2 z-20" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Tip settings</p>
                <button onClick={() => setShowPopupSettings(false)} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>
              </div>
              <label className="flex items-center justify-between text-[11px] mb-1.5 cursor-pointer">
                <span>Show tips</span>
                <input type="checkbox" checked={!muted} onChange={toggleMuted} className="w-3.5 h-3.5" />
              </label>
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span>Frequency</span>
                <select value={freq} onChange={(e) => changeFreq(e.target.value)} className="text-[10px] bg-background border border-border rounded px-1 py-0.5">
                  <option value="rare">Rare</option>
                  <option value="normal">Normal</option>
                  <option value="often">Often</option>
                </select>
              </label>
            </div>
          )}
        </motion.div>
      )}
      {msg && <TipCardHorizontal key="tip-wide" media={media} isVideo={isVideo} name={name} msg={msg} onClose={() => setMsg(null)} />}
    </AnimatePresence>
  );
}