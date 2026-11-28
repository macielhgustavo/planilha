import { activeClasses, months, schoolDates, schoolStats, type Diary } from "./school";

type MonthlyTotal = { students: number; absences: number; count: number };

export function combinedStats(rows: MonthlyTotal[]) {
  const totals = rows.reduce((sum, row) => ({
    students: sum.students + row.students,
    absences: sum.absences + row.absences,
    count: sum.count + row.count,
  }), { students: 0, absences: 0, count: 0 });
  return { ...totals, rate: totals.students ? (totals.students - totals.absences) / totals.students : null };
}

export function annualStats(diary: Diary, year: string) {
  const monthly = months.map((name, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    return { month, name, ...schoolStats(diary, activeClasses(diary, month), schoolDates(diary, month)) };
  });
  return { year, monthly, ...combinedStats(monthly), monthsWithData: monthly.filter(row => row.count > 0).length };
}
