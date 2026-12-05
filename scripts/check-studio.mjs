// Read-only account check. Does not call any email-sending endpoint.
import { loadEnv } from 'vite';
const env = { ...process.env, ...loadEnv('development', process.cwd(), ['ASP_', 'SENDGRID_']) };
const origin = process.env.STUDIO_CHECK_ORIGIN || 'http://localhost:5173';
let cookie = '', csrf = '';
async function request(action, body) {
  const response = await fetch(`${origin}/api/studio.php?action=${action}`, {
    headers: { Origin: origin, Cookie: cookie, 'X-Studio-CSRF': csrf, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
  });
  if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || `Studio HTTP ${response.status}`);
  return data;
}
try {
  if (!env.ASP_STUDIO_PASSWORD) throw new Error('Set ASP_STUDIO_PASSWORD privately before checking the studio.');
  csrf = (await request('session')).csrf;
  csrf = (await request('login', { password: env.ASP_STUDIO_PASSWORD })).csrf;
  const { meta, defaults } = await request('boot');
  console.log(`Studio login works. Connected account: ${meta.lists.length} mailing lists, ${meta.senders.length} verified senders, ${meta.groups.length} unsubscribe groups.`);
  console.log(`Default subject: ${defaults.subject}. Academy mailing list selected: ${defaults.settings.listIds.length > 0}.`);
  const scopesResponse = await fetch('https://api.sendgrid.com/v3/scopes', { headers: { Authorization: `Bearer ${env.SENDGRID_API_KEY}` } });
  if (scopesResponse.ok) {
    const { scopes = [] } = await scopesResponse.json();
    const canSend = scopes.includes('mail.send');
    console.log(`SendGrid Mail Send permission: ${canSend ? 'enabled' : 'MISSING'}.`);
    if (!canSend) process.exitCode = 1;
  } else console.log('API key scope inspection unavailable; provider permissions must be checked in SendGrid.');
  await request('logout', {});
  console.log('No newsletters or test emails were sent.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
