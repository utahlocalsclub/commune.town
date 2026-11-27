// The platform rate limits entity reads (140 list/filter calls per 60s per
// caller) and answers 429 with "Retry after 1s". Page loads that fire several
// reads at once can trip it for a moment, so the initial loads retry once
// after a short pause instead of failing the whole page.
export async function retryOn429(fn, attempts = 5, delayMs = 1500) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      const msg = String(e?.message || e || "");
      const limited = e?.status === 429 || /rate limit|too many requests|429/i.test(msg);
      if (!limited || attempt === attempts - 1) throw e;
      // Back off a little more each time so a busy minute can clear.
      await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
    }
  }
  throw lastError;
}