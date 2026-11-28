import { activeClasses, calendarDay, classSize, classStats, dateAdd, defaultDay, kinds, monthDates, monthName, schoolDates, shortDate, weekday, type CalendarKind, type Diary, type SchoolClass } from "./school";

type Cell = { t: "n" | "s"; v: number | string; z?: string; f?: string };
type Sheet = { [key: string]: unknown };
type Book = { SheetNames: string[]; Sheets: Record<string, Sheet> };
type Excel = {
  read(input: ArrayBuffer | Uint8Array, options?: Record<string, unknown>): Book;
  writeFile(workbook: Book, filename: string, options: Record<string, unknown>): void;
  write(workbook: Book, options: Record<string, unknown>): Uint8Array;
  SSF: { parse_date_code(value: number): { y: number; m: number; d: number } | null };
  utils: {
    book_new(): Book;
    book_append_sheet(book: Book, sheet: Sheet, name: string): void;
    aoa_to_sheet(data: unknown[][]): Sheet;
    sheet_to_json(sheet: Sheet, options: Record<string, unknown>): unknown[][];
  };
};

let pending: Promise<Excel> | null = null;
export function excelLibrary(): Promise<Excel> {
  if (pending) return pending;
  pending = new Promise<Excel>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vendor/xlsx-0.20.3.min.js";
    script.onload = () => {
      const library = (window as Window & { XLSX?: Excel }).XLSX;
      if (library) resolve(library);
      else reject(new Error("O leitor de Excel não iniciou. Tente novamente."));
    };
    script.onerror = () => reject(new Error("Não foi possível abrir o leitor de Excel. Tente novamente."));
    document.head.appendChild(script);
  }).catch(error => { pending = null; throw error; });
  return pending;
}

const text = (value: string, formula?: string): Cell => ({ t: "s", v: value, f: formula });
const number = (value: number, z?: string, formula?: string): Cell => ({ t: "n", v: value, z, f: formula });
const ratio = (value: number | null, formula?: string) => value === null ? (formula ? text("", formula) : null) : number(value, "0.0%", formula);
const serialDate = (date: string) => number(Date.parse(`${date}T00:00:00Z`) / 86_400_000 + 25569, "dd/mm/yyyy");
const normalized = (value: unknown) => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
const dateWeek = (date: string) => dateAdd(date, -((weekday(date) + 6) % 7));

export function makeWorkbook(excel: Excel, diary: Diary, month: string, ids: string[], formulas = true) {
  const classes = activeClasses(diary, month).filter(turma => ids.includes(turma.id));
  const dates = schoolDates(diary, month);
  const weeks = [...new Set(dates.map(dateWeek))].map(key => dates.filter(date => dateWeek(date) === key));
  const labels = weeks.map(days => `${shortDate(days[0])} a ${shortDate(days[days.length - 1])}`);
  const lastRow = dates.length + 2;
  const book = excel.utils.book_new();

  function add(name: string, data: unknown[][], widths: number[]) {
    const sheet = excel.utils.aoa_to_sheet(data);
    sheet["!cols"] = widths.map(wch => ({ wch }));
    excel.utils.book_append_sheet(book, sheet, name);
    return sheet;
  }

  const stats = classes.map(turma => classStats(diary, turma, dates));
  const sheetNames = new Set(["calendário", "ranking", "config"]);
  const uniqueSheet = (label: string) => {
    const base = label.replace(/[\\/?*\[\]:]/g, "-").replace(/^'+|'+$/g, "").slice(0, 25) || "Turma";
    let name = base;
    for (let suffix = 2; sheetNames.has(name.toLowerCase()); suffix++) name = `${base} (${suffix})`;
    sheetNames.add(name.toLowerCase());
    return name;
  };
  const names = classes.map(turma => uniqueSheet(turma.name));

  add("Config", [
    ["Frequência escolar", monthName(month), "Ponta Grossa / PR"],
    [],
    ["Turma", "Total de alunos", null, "Faixas de presença"],
    ...classes.map((turma, i) => [turma.name, classSize(turma, month), null, ["> 85% · Verde", "75% a 85% · Amarelo", "< 75% · Vermelho"][i] ?? null]),
  ], [24, 22, 22, 27]);

  add("Ranking", [
    [`Ranking de presença · ${monthName(month)}`],
    ["Turma", "Alunos", "Média de presença", "Total de faltas", "Dias lançados", "Posição", ...labels],
    ...classes.map((turma, i) => {
      const current = stats[i];
      const other = stats.filter(item => item.average !== null && current.average !== null && item.average > current.average);
      const row = i + 3;
      const sheet = `'${names[i].replaceAll("'", "''")}'!`;
      const formula = (reference: string) => formulas ? reference : undefined;
      return [turma.name, classSize(turma, month), ratio(current.average, formula(`IF(ISNUMBER(${sheet}H3),${sheet}H3,"")`)),
        number(current.absences, undefined, formula(`${sheet}H4`)),
        number(current.count, undefined, formula(`${sheet}H5`)),
        current.average === null && !formulas ? null : current.average === null
          ? text("", formula(`IF(C${row}="","",RANK(C${row},$C$3:$C$${classes.length + 2},0))`))
          : number(other.length + 1, undefined, formula(`IF(C${row}="","",RANK(C${row},$C$3:$C$${classes.length + 2},0))`)),
        ...weeks.map((days, index) => ratio(classStats(diary, turma, days).average, formula(`IF(ISNUMBER(${sheet}H${index + 8}),${sheet}H${index + 8},"")`))),
      ];
    }),
  ], [17, 13, 23, 18, 18, 12, ...weeks.map(() => 20)]);

  add("Calendário", [
    [`Calendário letivo · ${monthName(month)}`],
    ["Data", "Tipo", "Descrição"],
    ...monthDates(month).map(date => [serialDate(date), kinds[calendarDay(diary, date).kind], calendarDay(diary, date).label]),
  ], [18, 24, 43]);

  classes.forEach((turma, index) => {
    const statsForClass = stats[index];
    const data: unknown[][] = [
      [`Presença diária — Turma ${turma.name}`],
      ["Data", "Turma", "Alunos", "Faltas", "Presença %", null, "Resumo do mês"],
    ];
    const range = (column: string) => `${column}3:${column}${lastRow}`;
    const summary: unknown[][] = [
      ["Média de presença", ratio(statsForClass.average, formulas && dates.length ? `IF(COUNT(${range("E")})=0,"",AVERAGE(${range("E")}))` : undefined)],
      ["Total de faltas", number(statsForClass.absences, undefined, formulas && dates.length ? `SUM(${range("D")})` : undefined)],
      ["Dias lançados", number(statsForClass.count, undefined, formulas && dates.length ? `COUNT(${range("D")})` : undefined)],
      [],
      ["Resumo semanal"],
      ...weeks.map((days, i) => {
        const first = dates.indexOf(days[0]) + 3;
        const last = first + days.length - 1;
        return [labels[i], ratio(classStats(diary, turma, days).average, formulas ? `IF(COUNT(E${first}:E${last})=0,"",AVERAGE(E${first}:E${last}))` : undefined)];
      }),
    ];
    for (let i = 0; i < Math.max(dates.length, summary.length); i++) {
      const date = dates[i];
      const entry = date ? diary.attendance[date]?.[turma.id] : undefined;
      const row = i + 3;
      const attendance = entry ? (entry[0] - entry[1]) / entry[0] : null;
      data.push([
        date ? serialDate(date) : null, date ? turma.name : null, date ? entry?.[0] ?? classSize(turma, month) : null,
        entry?.[1] ?? null, date ? ratio(attendance, formulas ? `IF(OR(C${row}=0,D${row}=""),"",(C${row}-D${row})/C${row})` : undefined) : null,
        null, ...(summary[i] ?? []),
      ]);
    }
    const sheet = add(names[index], data, [16, 15, 12, 12, 16, 4, 24, 15]);
    sheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];
    if (dates.length) sheet["!autofilter"] = { ref: `A2:E${lastRow}` };
  });
  return book;
}

export async function downloadWorkbook(diary: Diary, month: string, ids: string[], format: "xls" | "xlsx", filename = `Frequencia_Escolar_${month}`) {
  const excel = await excelLibrary();
  const book = makeWorkbook(excel, diary, month, ids, format === "xlsx");
  excel.writeFile(book, `${filename.replace(/[\\/:*?"<>|]/g, "_")}.${format}`, { bookType: format === "xls" ? "biff8" : "xlsx", compression: true });
}

type ImportRow = { name: string; date: string; students: number; absent: number | null };
export type Imported = { rows: ImportRow[]; skipped: number; periods: string[]; calendar: Record<string, { kind: CalendarKind; label: string }> };

function parseDateCell(excel: Excel, value: unknown): string | null {
  let date: string;
  if (value instanceof Date && Number.isFinite(value.getTime())) date = value.toISOString().slice(0, 10);
  else if (typeof value === "number") {
    const parsed = excel.SSF.parse_date_code(value);
    if (!parsed) return null;
    date = [parsed.y, parsed.m, parsed.d].map(piece => String(piece).padStart(2, "0")).join("-");
  } else {
    const raw = String(value ?? "").trim();
    const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
    date = local ? `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}` : raw;
  }
  if (!/^(20\d\d|2100)-\d\d-\d\d$/.test(date)) return null;
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

export function parseWorkbook(excel: Excel, bytes: ArrayBuffer | Uint8Array): Imported {
  const book = excel.read(bytes, { dense: true, sheetRows: 10000, cellDates: true, cellFormula: false });
  const rows = new Map<string, ImportRow>();
  const calendar: Imported["calendar"] = {};
  let skipped = 0;
  for (const sheetName of book.SheetNames) {
    const table = excel.utils.sheet_to_json(book.Sheets[sheetName], { header: 1, defval: null, blankrows: false, raw: true });
    const headerIndex = table.slice(0, 10).findIndex(row => row.some(cell => normalized(cell) === "data") && (row.some(cell => normalized(cell) === "faltas") || normalized(sheetName) === "calendario"));
    if (headerIndex < 0) continue;
    const headers = table[headerIndex].map(normalized);
    const get = (row: unknown[], key: string) => row[headers.indexOf(key)];
    for (const row of table.slice(headerIndex + 1)) {
      const rawDate = get(row, "data");
      if (rawDate === null || rawDate === undefined || rawDate === "") continue;
      const date = parseDateCell(excel, rawDate);
      if (normalized(sheetName) === "calendario") {
        const kind = (Object.keys(kinds) as CalendarKind[]).find(type => normalized(kinds[type]) === normalized(get(row, "tipo")));
        if (date && kind) calendar[date] = { kind, label: String(get(row, "descricao") ?? "").trim().slice(0, 100) };
        continue;
      }
      const name = String(get(row, "turma") ?? sheetName).trim().slice(0, 30);
      const students = Number(get(row, "alunos") ?? get(row, "total de alunos"));
      const absentRaw = get(row, "faltas");
      const absent = absentRaw === null || String(absentRaw).trim() === "" ? null : Number(absentRaw);
      if (!date || !name || !Number.isInteger(students) || students < 1 || students > 999 || (absent !== null && (!Number.isInteger(absent) || absent < 0 || absent > students))) {
        skipped++;
        continue;
      }
      const key = `${date}/${normalized(name)}`;
      if (rows.has(key)) { skipped++; continue; }
      rows.set(key, { date, name, students, absent });
    }
  }
  if (!rows.size) throw new Error("Nenhuma linha válida. Use abas com as colunas Data, Turma, Alunos e Faltas.");
  const records = [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
  const periods = [...new Set(records.map(row => row.date.slice(0, 7)))];
  if (periods.length > 24 || records.length > 15000) throw new Error("Envie até 24 meses e 15.000 linhas por arquivo.");
  return { rows: records, periods, skipped, calendar };
}

export function importToDiary(current: Diary, file: Imported, matchCalendar: boolean, replace: boolean) {
  const next: Diary = structuredClone(current);
  const existing = new Map(next.classes.map(turma => [normalized(turma.name), turma]));
  const days = new Set(file.rows.map(row => row.date));
  const rosters = new Set<string>();
  for (const row of file.rows) {
    const month = row.date.slice(0, 7);
    const name = normalized(row.name);
    let turma: SchoolClass | undefined = existing.get(name);
    if (!turma) {
      turma = { id: crypto.randomUUID(), name: row.name, start: month, sizes: {} };
      next.classes.push(turma);
      existing.set(name, turma);
    }
    if (turma.start > month) turma.start = month;
    if (turma.archive && turma.archive <= month) delete turma.archive;
    const rosterKey = `${turma.id}/${month}`;
    if (!rosters.has(rosterKey)) turma.sizes[month] = row.students;
    rosters.add(rosterKey);
    if (row.absent === null) continue;
    const records = next.attendance[row.date] ??= {};
    if (replace || !records[turma.id]) records[turma.id] = [row.students, row.absent];
  }
  if (matchCalendar) {
    for (const month of file.periods) {
      for (const date of monthDates(month)) {
        const base = defaultDay(date);
        const value = file.calendar[date] ?? (days.has(date)
          ? { kind: "school", label: "" } as const
          : base.kind === "school" ? { kind: "break", label: "Sem aula na planilha importada" } as const : base);
        if (value.kind === base.kind && value.label === base.label) delete next.calendar[date];
        else next.calendar[date] = value;
      }
    }
  }
  return next;
}
