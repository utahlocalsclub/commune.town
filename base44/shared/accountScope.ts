import { APP_OWNER_EMAIL } from './resolveConnection.ts';

// The login this request is allowed to touch.
// A signed-in user is only their own account. A scheduled run with no user
// is only the app owner — never "every account".
export async function actingAccountId(base44): Promise<string | null> {
  try {
    const user = await base44.auth.me();
    if (user?.id) return user.id;
  } catch { /* scheduled */ }
  try {
    const rows = await base44.asServiceRole.entities.User.filter({ email: APP_OWNER_EMAIL });
    const list = Array.isArray(rows) ? rows : (rows?.items || []);
    return list[0]?.id || null;
  } catch {
    return null;
  }
}

export function onlyOwned(rows, userId: string | null) {
  const list = Array.isArray(rows) ? rows : (rows?.items || []);
  if (!userId) return [];
  return list.filter((r) => r && (r.created_by_id === userId || r.user_id === userId || r.owner_user_id === userId));
}
