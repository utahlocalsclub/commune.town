// Daily send limits — enforced server-side in every email/SMS send path so one
// user can't blast thousands of messages (spam filters, provider costs,
// platform load). Phone calls are intentionally unlimited.

export const DAILY_LIMITS = { emails: 100, texts: 100 };

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function getTodayUsage(svc, userId) {
  const rows = await svc.entities.DailyUsage
    .filter({ user_id: userId, date: today() })
    .catch(() => []);
  return (rows || [])[0] || null;
}

/**
 * Check whether the user may still send `n` more of `kind` ("emails" | "texts")
 * today. Never throws — on counting errors it allows the send.
 */
export async function checkDailyLimit(svc, userId, kind, n = 1) {
  const limit = DAILY_LIMITS[kind] ?? 0;
  if (!limit || !userId) return { ok: true, limit, used: 0, remaining: limit };
  try {
    const usage = await getTodayUsage(svc, userId);
    const field = kind === 'emails' ? 'emails_sent' : 'texts_sent';
    const used = usage?.[field] || 0;
    const remaining = Math.max(0, limit - used);
    if (used + n > limit) return { ok: false, limit, used, remaining };
    return { ok: true, limit, used, remaining };
  } catch (e) {
    console.error('checkDailyLimit error:', e?.message || e);
    return { ok: true, limit, used: 0, remaining: limit };
  }
}

/** Record that the user sent `n` of `kind` today. Never throws. */
export async function incrementDailyUsage(svc, user, kind, n = 1) {
  const userId = typeof user === 'string' ? user : user?.id;
  const userEmail = typeof user === 'string' ? null : user?.email;
  if (!userId) return;
  try {
    const usage = await getTodayUsage(svc, userId);
    const field = kind === 'emails' ? 'emails_sent' : 'texts_sent';
    if (usage) {
      await svc.entities.DailyUsage.update(usage.id, { [field]: (usage[field] || 0) + n });
    } else {
      await svc.entities.DailyUsage.create({
        user_id: userId,
        user_email: userEmail || null,
        date: today(),
        emails_sent: kind === 'emails' ? n : 0,
        texts_sent: kind === 'texts' ? n : 0,
      });
    }
  } catch (e) {
    console.error('incrementDailyUsage error:', e?.message || e);
  }
}