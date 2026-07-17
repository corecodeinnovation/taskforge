// Alerta best-effort a ops-notify-bot: si el webhook no está configurado o
// falla, se registra y se sigue — una alerta caída nunca debe tumbar al worker.
export async function notifyOps(event: Record<string, unknown>): Promise<void> {
  const url = process.env.OPS_NOTIFY_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
  } catch (err) {
    console.error("no se pudo notificar a ops-notify-bot:", (err as Error).message);
  }
}
