// Простой health-чек для мониторинга/балансировщика. Проверяет живость + наличие БД.
export async function GET() {
  return Response.json({
    ok: true,
    service: "ryadom-web",
    db: process.env.DATABASE_URL ? "configured" : "missing",
    ts: new Date().toISOString(),
  });
}
