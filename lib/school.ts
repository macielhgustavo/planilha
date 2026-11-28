export type SchoolClass = {
  id: string;
  name: string;
  start: string;
  sizes: Record<string, number>;
  archive?: string;
};

export type CalendarKind = "school" | "holiday" | "break" | "vacation" | "weekend";
export type CalendarChange = { kind: CalendarKind; label: string; source?: "month-end"; previous?: { kind: CalendarKind; label: string } };
export type Attendance = [students: number, absent: number];
export type SavedReport = { id: string; name: string; month: string; classes: string[]; format: "xls" | "xlsx" };
export type Diary = {
  reports: SavedReport[];
  classes: SchoolClass[];
  calendar: Record<string, CalendarChange>;
  attendance: Record<string, Record<string, Attendance>>;
};

export const FIRST_MONTH = "2026-11";
export const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const kinds: Record<CalendarKind, string> = { school: "Dia letivo", holiday: "Feriado", break: "Recesso / sem aula", vacation: "Férias", weekend: "Fim de semana" };
export const monthName = (month: string) => `${months[Number(month.slice(5)) - 1]} de ${month.slice(0, 4)}`;
export const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
export const parseDate = (date: string) => new Date(`${date}T12:00:00Z`);
export const iso = (date: Date) => date.toISOString().slice(0, 10);
export const weekday = (date: string) => parseDate(date).getUTCDay();
export const dateAdd = (date: string, amount: number) => {
  const value = parseDate(date);
  value.setUTCDate(value.getUTCDate() + amount);
  return iso(value);
};
export function moveMonth(month: string, amount: number) {
  const date = parseDate(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return iso(date).slice(0, 7);
}
export function monthDates(month: string) {
  const next = `${moveMonth(month, 1)}-01`;
  const dates: string[] = [];
  for (let date = `${month}-01`; date !== next; date = dateAdd(date, 1)) dates.push(date);
  return dates;
}
export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const fixed: Record<string, string> = {
  "01-01": "Confraternização Universal", "04-21": "Tiradentes", "05-01": "Dia do Trabalho",
  "07-26": "Nossa Senhora Sant’Ana", "09-07": "Independência do Brasil",
  "09-15": "Aniversário de Ponta Grossa", "10-12": "Nossa Senhora Aparecida",
  "11-02": "Finados", "11-15": "Proclamação da República", "11-20": "Consciência Negra", "12-25": "Natal",
};

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const result = h + l - 7 * m + 114;
  return iso(new Date(Date.UTC(y, Math.floor(result / 31) - 1, result % 31 + 1, 12)));
}

export function defaultDay(date: string): CalendarChange {
  const pascoa = easter(Number(date.slice(0, 4)));
  const label = fixed[date.slice(5)] || (date === dateAdd(pascoa, -2) ? "Sexta-feira Santa" : date === dateAdd(pascoa, 60) ? "Corpus Christi" : "");
  if (label) return { kind: "holiday", label };
  return { kind: weekday(date) % 6 === 0 ? "weekend" : "school", label: "" };
}

export const calendarDay = (diary: Diary, date: string) => diary.calendar[date] ?? defaultDay(date);
export const schoolDates = (diary: Diary, month: string) => monthDates(month).filter(date => calendarDay(diary, date).kind === "school");

export function schoolWeeks(dates: string[]) {
  const weeks = new Map<string, string[]>();
  for (const date of dates) {
    const monday = dateAdd(date, -((weekday(date) + 6) % 7));
    const days = weeks.get(monday) ?? [];
    days.push(date);
    weeks.set(monday, days);
  }
  return [...weeks.values()];
}

export const weekLabel = (dates: string[]) => dates.length === 1
  ? shortDate(dates[0])
  : `${shortDate(dates[0])} a ${shortDate(dates[dates.length - 1])}`;


export function closeSchoolMonth(diary: Diary, lastSchoolDay: string) {
  const calendar = { ...diary.calendar };
  const month = lastSchoolDay.slice(0, 7);
  for (const date of monthDates(month)) {
    const existing = calendar[date];
    if (existing?.source === "month-end") {
      if (existing.previous) calendar[date] = existing.previous;
      else delete calendar[date];
    }
    const previous = calendar[date];
    const effective = previous ?? defaultDay(date);
    if (date > lastSchoolDay && effective.kind !== "holiday" && effective.kind !== "vacation") {
      calendar[date] = { kind: "vacation", label: "Férias", source: "month-end",
        ...(previous ? { previous: { kind: previous.kind, label: previous.label } } : {}) };
    }
  }
  return { ...diary, calendar };
}

const baseline = [["6A",31],["6B",32],["7A",29],["7B",29],["8A",23],["8B",26],["9A",29],["9B",29],["1A",27],["2A",22],["3A",13]] as const;
export function newDiary(demo = false): Diary {
  const diary: Diary = {
    reports: [],
    classes: baseline.map(([name, size]) => ({ id: name, name, start: FIRST_MONTH, sizes: { [FIRST_MONTH]: size } })),
    calendar: {},
    attendance: {},
  };
  if (demo) {
    const pattern = [96, 93, 94, 90, 91, 95, 98, 94, 95, 90, 93, 91, 95, 97, 94, 96, 95, 89, 95];
    schoolDates(diary, FIRST_MONTH).forEach((date, day) => {
      diary.attendance[date] = Object.fromEntries(baseline.flatMap(([name, size], turma) => {
        if (day === 18 || (day === 17 && turma >= 8)) return [];
        const noise = ((day * 5 + turma * 7) % 7) - 3;
        return [[name, [size, Math.max(0, Math.round(size * (100 - pattern[day] + (turma - 5) * .85 + noise) / 100))]]];
      }));
    });
  }
  return diary;
}

export function classSize(turma: SchoolClass, month: string) {
  const effective = Object.keys(turma.sizes).sort().reverse().find(period => period <= month);
  return effective ? turma.sizes[effective] : 0;
}

export function activeClasses(diary: Diary, month: string) {
  return diary.classes.filter(turma => turma.start <= month && (!turma.archive || turma.archive > month));
}

export function summarize(records: Attendance[]) {
  const students = records.reduce((total, entry) => total + entry[0], 0);
  const absences = records.reduce((total, entry) => total + entry[1], 0);
  const average = records.length ? records.reduce((total, [size, absent]) => total + (size - absent) / size, 0) / records.length : null;
  return { students, absences, average, rate: students ? (students - absences) / students : null, count: records.length };
}

export function classStats(diary: Diary, turma: SchoolClass, dates: string[]) {
  return summarize(dates.flatMap(date => diary.attendance[date]?.[turma.id] ? [diary.attendance[date][turma.id]] : []));
}

export function schoolStats(diary: Diary, classes: SchoolClass[], dates: string[]) {
  return summarize(dates.flatMap(date => classes.flatMap(turma => diary.attendance[date]?.[turma.id] ? [diary.attendance[date][turma.id]] : [])));
}

export const percent = (value: number | null) => value === null ? "—" : value.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const band = (value: number | null) => value === null ? "" : value > .85 ? "good" : value >= .75 ? "warning" : "low";
