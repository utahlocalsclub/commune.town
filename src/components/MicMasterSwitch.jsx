/**
 * MicMasterSwitch — the master microphone switch at the very top of every
 * page (left of the menu button, by the Welcome back greeting).
 *
 * The mic goes to SCRIBE first — a restricted passive listener that can ONLY
 * take notes (amber pulsating dot). Nothing it hears can create, update, or
 * delete anything; the full-power AI (Naomi) is summoned by an explicit ask
 * ("grab Naomi") and takes the mic then. While a full AI session is live the
 * dot is RED. One click, anywhere on the site:
 *  - mic ON  → stops ALL AI listening, no matter which surface owns the mic.
 *  - mic OFF → Scribe starts listening (notes only) — say "grab Naomi" to
 *              bring the full AI on.
 * Hovering tells the user exactly what it does.
 */
export default function MicMasterSwitch({ onAir, passive, onTurnOn, onTurnOff }) {
  const dotCls = passive ? "bg-amber-500" : "bg-red-500";
  const ringCls = passive ? "ring-amber-300/40" : "ring-red-300/40";
  return (
    <button
      onClick={onAir ? onTurnOff : onTurnOn}
      title={passive
        ? "Scribe is listening — a restricted AI that can ONLY take notes. Nothing it hears can change your data. Say \"grab Naomi\" to bring the full AI on — or click to turn the mic off."
        : onAir
        ? "ON AIR — the mic is listening. Click to turn ALL listening off, from anywhere on the site."
        : "Master mic switch — click to turn the mic ON. Scribe, the passive listener, starts: it can ONLY take notes. Say \"grab Naomi\" to talk to the full AI."}
      aria-label={onAir ? "Turn microphone off" : "Turn microphone on — passive listening, notes only"}
      className="relative flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center hover:bg-muted transition-colors"
    >
      {onAir ? (
        <>
          <span className={`absolute w-3.5 h-3.5 rounded-full ${dotCls} animate-ping`} />
          <span className={`relative w-2.5 h-2.5 rounded-full ${dotCls} ring-2 ${ringCls}`} />
        </>
      ) : (
        <span className="w-2.5 h-2.5 rounded-full bg-muted-foreground/40" />
      )}
    </button>
  );
}