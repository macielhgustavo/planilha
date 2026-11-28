import { configuredPassword, matchesLogin, sessionResponse } from "../../../lib/session";

const reply = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
const sameSite = (request: Request) => request.headers.get("x-diario-login") === "1" && request.headers.get("sec-fetch-site") !== "cross-site";

export async function POST(request: Request) {
  if (!sameSite(request)) return reply("Origem inválida.", 403);
  const secret = configuredPassword();
  if (!secret) return reply("O login da escola ainda não foi configurado.", 503);
  const input = await request.text();
  if (input.length > 1024) return reply("Usuário ou senha incorretos.", 400);
  let login: { username?: unknown; password?: unknown; remember?: unknown } | null;
  try { login = JSON.parse(input); }
  catch { return reply("Usuário ou senha incorretos.", 400); }
  if (!matchesLogin(secret, login?.username, login?.password)) return reply("Usuário ou senha incorretos.", 401);
  return sessionResponse(secret, login?.remember === true);
}

export async function DELETE(request: Request) {
  if (!sameSite(request)) return reply("Origem inválida.", 403);
  return sessionResponse(null);
}
