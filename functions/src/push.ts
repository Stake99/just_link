/** Sends an Expo push notification; failures are logged by the caller, never fatal. */
export async function sendExpoPush(token: string, title: string, body: string, data: Record<string, string>) {
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ to: token, title, body, data, sound: 'default' }),
  });
  if (!res.ok) throw new Error(`Expo push ${res.status}: ${await res.text()}`);
}
