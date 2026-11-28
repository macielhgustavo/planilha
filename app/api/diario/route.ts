import { z } from "zod";
import { hasSession } from "../../../lib/session";
import { loadDiary, saveDiary } from "../../../lib/storage";
import { newDiary, parseDate } from "../../../lib/school";

export const dynamic = "force-dynamic";

const month = z.string().regex(/^(20\d\d|2100)-(0[1-9]|1[0-2])$/);
const date = z.string().date();
const id = z.string().regex(/^[\p{L}\d-]{1,40}$/u);
const calendarKind = z.enum(["school", "holiday", "break", "vacation", "weekend"]);
const size = z.number().int().min(1).max(999);
const attendance = z.tuple([size, z.number().int().min(0).max(999)]).refine(([total, absent]) => absent <= total);
const payload = z.object({
  revision: z.number().int().nonnegative(),
  data: z.object({
    reports: z.array(z.object({ id, name: z.string().trim().min(1).max(80), month, classes: z.array(id).max(500), format: z.enum(["xls", "xlsx"]) })).max(200).default([]),
    classes: z.array(z.object({
      id,
      name: z.string().trim().min(1).max(30),
      start: month,
      sizes: z.record(month, size),
      archive: month.optional(),
    })).max(500),
    calendar: z.record(date, z.object({
      kind: calendarKind,
      source: z.literal("month-end").optional(),
      previous: z.object({ kind: calendarKind, label: z.string().max(100) }).optional(),
      label: z.string().max(100),
    })),
    attendance: z.record(date, z.record(id, attendance)),
  }),
}).superRefine(({ data }, ctx) => {
  const classes = new Map(data.classes.map(turma => [turma.id, turma]));
  if (classes.size !== data.classes.length || data.classes.some(turma => !turma.sizes[turma.start] || (turma.archive && turma.archive <= turma.start))) {
    ctx.addIssue({ code: "custom", message: "Turmas inválidas" });
  }
  for (const [day, records] of Object.entries(data.attendance)) {
    if (!Number.isFinite(parseDate(day).getTime()) || Object.keys(records).some(key => !classes.has(key))) {
      ctx.addIssue({ code: "custom", message: "Lançamentos inválidos" });
      break;
    }
  }
});

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  if (!await hasSession()) return reply({ error: "Entre com seu usuário e sua senha para abrir o diário." }, 401);
  try {
    const snapshot = await loadDiary();
    return reply(snapshot ? { data: snapshot.data, revision: snapshot.revision } : { data: newDiary(), revision: 0 });
  } catch {
    return reply({ error: "Não foi possível carregar os registros. Tente novamente." }, 503);
  }
}

export async function PUT(request: Request) {
  if (request.headers.get("x-diario-save") !== "1" || request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "Origem inválida." }, 403);
  if (!await hasSession()) return reply({ error: "Sua sessão expirou. Abra novamente seus dados para salvar." }, 401);
  const body = await request.text();
  if (new TextEncoder().encode(body).length > 900_000) return reply({ error: "O arquivo excede o limite de armazenamento deste diário." }, 413);
  let result;
  try { result = payload.safeParse(JSON.parse(body)); }
  catch { return reply({ error: "O registro enviado é inválido." }, 400); }
  if (!result.success) return reply({ error: "Confira as turmas, datas e totais antes de salvar." }, 400);
  const { revision, data } = result.data;
  try {
    if (!await saveDiary(revision, data)) return reply({ error: "O diário foi atualizado por outra sessão. Confira os dados mais recentes antes de salvar." }, 409);
    return reply({ revision: revision + 1 });
  } catch {
    return reply({ error: "Não foi possível salvar. Tente novamente." }, 503);
  }
}
