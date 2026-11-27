import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, CalendarCheck, Video, CheckCircle2, AlertCircle } from "lucide-react";

const SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16]; // 9am–5pm local, 30-min slots

function overlapsBusy(start, end, busy) {
  return (busy || []).some(b => {
    const bs = new Date(b.start);
    const be = new Date(b.end || b.start);
    return start < be && end > bs;
  });
}

function buildDaySlots(busy) {
  const days = [];
  const now = new Date();
  for (let offset = 0; offset < 8 && days.length < 4; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (day.getDay() === 0 || day.getDay() === 6) continue; // skip weekends
    const slots = [];
    for (const hour of SLOT_HOURS) {
      for (const half of [0, 30]) {
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, half);
        const end = new Date(start.getTime() + 30 * 60000);
        if (start.getTime() < now.getTime() + 60 * 60000) continue; // at least 1h lead time
        if (overlapsBusy(start, end, busy)) continue;
        slots.push(start);
        if (slots.length >= 5) break;
      }
      if (slots.length >= 5) break;
    }
    if (slots.length) days.push({ day, slots });
  }
  return days;
}

// End-of-deck call booking — shows real free slots from the deck owner's
// Google Calendar and books a 30-minute call with a Google Meet link.
export default function DeckBookingModal({ deck, leadForm, onClose }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: leadForm?.name || "",
    email: leadForm?.email || "",
    phone: leadForm?.phone || "",
  });
  const [selected, setSelected] = useState(null);
  const [booking, setBooking] = useState(false);
  const [done, setDone] = useState(null);

  const accent = deck?.brand_color || "#0ea5e9";

  useEffect(() => {
    base44.functions.invoke("deckBooking", { action: "slots", deck_id: deck.id })
      .then(res => setBusy(res.data?.busy || []))
      .catch(() => { setBusy([]); setError("Couldn't load available times — please try again."); });
  }, [deck.id]);

  const daySlots = useMemo(() => (busy ? buildDaySlots(busy) : []), [busy]);

  const book = async () => {
    if (!selected || !form.email.trim()) return;
    setBooking(true);
    setError("");
    try {
      const res = await base44.functions.invoke("deckBooking", {
        action: "book",
        deck_id: deck.id,
        slot: selected.toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
        ...form,
      });
      if (res.data?.error) {
        setError(res.data.error);
      } else {
        setDone(res.data);
      }
    } catch (e) {
      setError(e?.response?.data?.error || "Booking failed — please try another slot.");
    } finally {
      setBooking(false);
    }
  };

  const fmtSlot = (d) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  return (
    <div className="fixed inset-0 bg-black/70 z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        {done ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: accent }}>
              <CheckCircle2 className="w-8 h-8 text-white" />
            </div>
            <h3 className="font-syne font-bold text-2xl mb-1">You're booked! 🎉</h3>
            <p className="text-sm text-gray-500 mb-4">
              {new Date(done.when).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </p>
            <p className="text-xs text-gray-400 mb-5">A calendar invite with all the details is on its way to {form.email}.</p>
            {done.meetLink && (
              <a href={done.meetLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-white font-semibold hover:opacity-90 transition-opacity" style={{ backgroundColor: accent }}>
                <Video className="w-4 h-4" /> Join via Google Meet
              </a>
            )}
            <button onClick={onClose} className="block mx-auto mt-5 text-sm text-gray-400 hover:text-gray-600">Close</button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between p-5 border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: accent }}>
                  <CalendarCheck className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-syne font-bold text-lg leading-tight">Book a call</h3>
                  <p className="text-[11px] text-gray-500">30 minutes · pick a time that works for you</p>
                </div>
              </div>
              <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {busy === null ? (
                <div className="flex items-center justify-center py-10 text-gray-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
              ) : (
                <>
                  <div className="space-y-3">
                    {daySlots.map(({ day, slots }) => (
                      <div key={day.toDateString()}>
                        <p className="text-[11px] font-semibold text-gray-500 uppercase mb-1.5">
                          {day.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {slots.map(s => {
                            const active = selected && selected.getTime() === s.getTime();
                            return (
                              <button
                                key={s.getTime()}
                                type="button"
                                onClick={() => setSelected(s)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${active ? "text-white border-transparent shadow" : "text-gray-700 border-gray-200 hover:border-gray-400"}`}
                                style={active ? { backgroundColor: accent } : undefined}
                              >
                                {fmtSlot(s)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {daySlots.length === 0 && <p className="text-xs text-gray-400 text-center py-3">No open slots in the next few days — reach out directly.</p>}
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Your name" className="w-full px-3 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-200" />
                    <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="Email (required for the invite)" type="email" className="w-full px-3 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-200" />
                    <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="Phone (optional)" className="w-full px-3 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-200" />
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg p-2.5">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
                    </div>
                  )}

                  <button
                    onClick={book}
                    disabled={!selected || !form.email.trim() || booking}
                    className="w-full py-3 rounded-xl text-white font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center justify-center gap-2"
                    style={{ backgroundColor: accent }}
                  >
                    {booking && <Loader2 className="w-4 h-4 animate-spin" />}
                    {booking ? "Booking…" : selected ? `Book ${fmtSlot(selected)}` : "Pick a time to book"}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}