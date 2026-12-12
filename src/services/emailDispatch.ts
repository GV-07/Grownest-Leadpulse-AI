export const DISPATCH_RECIPIENT_EMAIL = 'gvking064@gmail.com';
const APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyHJX-28quqrg1iBN3LDIl5TSuhIgH3bUUs2u7vSEeO6VKybIMoWqkDaX8zUAbvqKe-/exec';

export function buildGmailComposeUrl(subject: string, body: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${DISPATCH_RECIPIENT_EMAIL}&su=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export function sendEmailViaAppsScript(subject: string, message: string): void {
  void fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      subject,
      message,
    }),
  }).catch(() => {
    // Ignore opaque/no-cors transport rejections
  });
}
