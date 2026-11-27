// Shared email-sender classification used by triageEmail (real-time) and
// dailyEmailSweep (nightly). Detects newsletters / marketing / automated
// senders from Gmail category labels, sender domains, and subject/body cues.
export const NEWSLETTER_DOMAINS = [
  'mailchimp', 'mandrill', 'sendgrid', 'hubspot', 'mailgun', 'campaign',
  'constantcontact', 'mailerlite', 'convertkit', 'brevo', 'sendinblue',
  'no-reply', 'noreply', 'donotreply', 'notification', 'notifications',
  'mailer-daemon', 'postmaster', 'amazonses', 'dmarc', 'googlemail',
];
export const NEWSLETTER_SUBJECT = /\b(unsubscribe|manage preferences|digest|weekly roundup|newsletter|deal of the day|your weekly|monthly recap|new subscriber|sponsored)\b/i;

export function isNewsletterLike(fromEmail, subject, body, labelIds = []) {
  const isCategory = (labelIds || []).some(l => ['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL', 'CATEGORY_UPDATES'].includes(l));
  const dom = ((fromEmail || '').split('@')[1] || '');
  return isCategory
    || NEWSLETTER_DOMAINS.some(d => dom.includes(d) || (fromEmail || '').includes(d))
    || NEWSLETTER_SUBJECT.test(subject || '')
    || NEWSLETTER_SUBJECT.test((body || '').slice(0, 200));
}

// Calendar invites, meeting-platform notifications, and other system-generated
// mail — never task-worthy, no matter how "important" they look.
export const NOTIFICATION_DOMAINS = [
  'calendar.google.com', 'calendar-server', 'meet.google.com', 'zoom.us', 'zoom.com',
  'teams.microsoft.com', 'webex.com', 'gotomeeting.com', 'gotowebinar.com',
  'docusign.net', 'docusign.com', 'adobe.com', 'service.microsoft.com',
  'accounts.google.com', 'security-alert', 'mail-noreply',
];
export const NOTIFICATION_SUBJECT = /\b(invitation|updated invitation|invitation updated|declined:|accepted:|reminder:|calendar (notification|reminder|update)|meeting (reminder|update)|join (the )?meeting|has been (rescheduled|cancelled|completed|shared|updated|signed)|action (required|needed).*(verify|confirm your)|security alert|one-time (code|passcode)|verification code|automated message|do not reply)\b/i;

export function isAutomatedNotification(fromEmail, subject) {
  const dom = ((fromEmail || '').split('@')[1] || '');
  return NOTIFICATION_DOMAINS.some(d => dom.includes(d))
    || NOTIFICATION_SUBJECT.test(subject || '');
}