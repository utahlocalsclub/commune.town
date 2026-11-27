import { base44 } from "@/api/base44Client";

/**
 * Email signature management — persists on the user record via updateMe.
 * Loaded by ComposeEmail, SendMessageModal, and email templates.
 */

export async function loadEmailSignature() {
  try {
    const user = await base44.auth.me();
    return user?.email_signature || "";
  } catch { return ""; }
}

export async function saveEmailSignature(signature) {
  try {
    await base44.auth.updateMe({ email_signature: signature });
    return true;
  } catch { return false; }
}

/** Append a signature block below the email body with a divider line. */
export function appendSignature(body, signature) {
  if (!signature?.trim()) return body;
  const sig = signature.trim();
  const divider = '<div style="margin-top:20px;border-top:1px solid #e0e0e0;padding-top:12px;font-size:13px;color:#555;">';
  return `${body || ""}${divider}${sig}</div>`;
}