import { configuredCode, matchesCode, sessionResponse } from "../../../lib/session";

const reply = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
const sameSite = (request: Request) => request.headers.get("x-diario-login") === "1" && request.headers.get("sec-fetch-site") !== "cross-site";

export async function POST(request: Request) {
  if (!sameSite(request)) return reply("Origem inválida.", 403);
  const secret = configuredCode();
  if (!secret) return reply("O acesso privado ainda não foi configurado.", 503);
  const input = await request.text();
  if (input.length > 1024) return reply("Código inválido.", 400);
  let value: unknown;
  try { value = JSON.parse(input)?.code; }
  catch { return reply("Código inválido.", 400); }
  if (!matchesCode(secret, value)) return reply("Código incorreto. Confira e tente novamente.", 401);
  return sessionResponse(secret);
}

export async function DELETE(request: Request) {
  if (!sameSite(request)) return reply("Origem inválida.", 403);
  return sessionResponse(null);
}
