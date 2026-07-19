// Alerta best-effort a ops-notify-bot: si el webhook no está configurado o
// falla, se registra y se sigue — una alerta caída nunca debe tumbar al worker.
// Contrato del bot: POST /webhook + header x-webhook-secret + evento tipado.
export async function notifyOps(event: Record<string, unknown>): Promise<void> {
  const url = process.env.OPS_NOTIFY_WEBHOOK_URL;
  if (!url) return;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = process.env.OPS_NOTIFY_WEBHOOK_SECRET;
  if (secret) headers["x-webhook-secret"] = secret;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(event),
    });
    if (!res.ok) {
      console.error(`ops-notify-bot rechazó la alerta: HTTP ${res.status}`);
    }
  } catch (err) {
    console.error("no se pudo notificar a ops-notify-bot:", (err as Error).message);
  }
}
