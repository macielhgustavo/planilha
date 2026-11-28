"use client";

import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { band, classSize, percent, schoolWeeks, shortDate, summarize, weekday, weekdays, type Attendance, type SchoolClass } from "../lib/school";

export type AttendanceCell = {
  key: string;
  date: string;
  turma: SchoolClass;
  old: Attendance | undefined;
  value: string;
  total: number;
  entry: Attendance | null;
};

const address = (date: string, classId: string) => `${date}/${classId}`;
const movement: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export function AttendanceGrid({ cells, classes, dates, month, update, busy }: {
  cells: Map<string, AttendanceCell>;
  classes: SchoolClass[];
  dates: string[];
  month: string;
  update: (changes: Record<string, string>) => void;
  busy: boolean;
}) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [focused, setFocused] = useState(() => address(dates[0], classes[0].id));
  const [error, setError] = useState("");
  const weekStarts = new Set(schoolWeeks(dates).slice(1).map(days => days[0]));
  const focusKey = cells.has(focused) ? focused : address(dates[0], classes[0].id);

  function move(row: number, column: number) {
    const day = dates[column];
    const turma = classes[row];
    const next = day && turma ? inputs.current.get(address(day, turma.id)) : undefined;
    if (!next) return false;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>, row: number, column: number) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
    if (event.key === "Tab") {
      const next = row * dates.length + column + (event.shiftKey ? -1 : 1);
      if (next >= 0 && move(Math.floor(next / dates.length), next % dates.length)) event.preventDefault();
      return;
    }
    const delta = event.key === "Enter" ? [event.shiftKey ? -1 : 1, 0] : movement[event.key];
    if (!delta) return;
    event.preventDefault();
    move(row + delta[0], column + delta[1]);
  }

  function paste(event: ClipboardEvent<HTMLInputElement>, row: number, column: number) {
    event.preventDefault();
    if (busy) return;
    const content = event.clipboardData.getData("text/plain");
    if (!content) return;
    const block = content.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n").map(line => line.split("\t"));
    if (block.length > classes.length - row || block.some(line => line.length > dates.length - column)) {
      setError("A área colada ultrapassa as turmas ou os dias disponíveis. Escolha outra célula inicial ou copie um trecho menor.");
      return;
    }
    const next: Record<string, string> = {};
    for (const [i, line] of block.entries()) {
      for (const [j, raw] of line.entries()) {
        const key = address(dates[column + j], classes[row + i].id);
        const cell = cells.get(key)!;
        const value = raw.trim();
        if (value !== "" && (!/^\d+$/.test(value) || Number(value) > cell.total)) {
          setError(`Confira o valor da turma ${cell.turma.name} em ${shortDate(cell.date)}. Use um número inteiro entre 0 e ${cell.total}.`);
          return;
        }
        next[key] = value === "" ? "" : String(Number(value));
      }
    }
    setError("");
    update(next);
  }

  return <>
    {error && <p className="form-error grid-error" role="alert">{error}</p>}
    <div className="frequency-grid-scroll">
      <table className="frequency-grid">
        <caption className="sr-only">Faltas por turma e dia letivo</caption>
        <thead>
          <tr>
            <th scope="col" className="grid-class-heading">Turma</th>
            {dates.map(day => <th key={day} scope="col" className={weekStarts.has(day) ? "week-start" : ""}>
              <span>{day.slice(8)}</span><small>{weekdays[weekday(day)]}</small>
            </th>)}
            <th scope="col" className="grid-total week-start">Faltas</th>
            <th scope="col" className="grid-total">Presença</th>
            <th scope="col" className="grid-total">Dias lançados</th>
          </tr>
        </thead>
        <tbody>{classes.map((turma, row) => {
          const line = dates.map(day => cells.get(address(day, turma.id))!);
          const stats = summarize(line.flatMap(cell => cell.entry ? [cell.entry] : []));
          return <tr key={turma.id}>
            <th scope="row" className="grid-class-heading"><strong>{turma.name}</strong><small>{classSize(turma, month)} alunos</small></th>
            {line.map((cell, column) => {
              const invalid = cell.value !== "" && !cell.entry;
              const edited = cell.value !== (cell.old ? String(cell.old[1]) : "");
              const label = `Faltas · ${turma.name} · ${weekdays[weekday(cell.date)]}, ${shortDate(cell.date)}`;
              const rate = cell.entry ? (cell.entry[0] - cell.entry[1]) / cell.entry[0] : null;
              return <td key={cell.key} className={`grid-cell${weekStarts.has(cell.date) ? " week-start" : ""}${edited ? " is-edited" : ""}`}>
                <input ref={element => { if (element) inputs.current.set(cell.key, element); else inputs.current.delete(cell.key); }}
                  type="text" size={1} inputMode="numeric" autoComplete="off" aria-label={label} aria-describedby="grid-instructions"
                  title={invalid ? `Informe de 0 a ${cell.total} faltas.` : rate === null ? label : `${label} · ${percent(rate)} de presença`}
                  tabIndex={cell.key === focusKey ? 0 : -1} aria-invalid={invalid} readOnly={busy} value={cell.value}
                  onFocus={event => { setFocused(cell.key); event.currentTarget.select(); }}
                  onClick={event => event.currentTarget.select()}
                  onChange={event => { setError(""); update({ [cell.key]: event.target.value }); }}
                  onKeyDown={event => navigate(event, row, column)} onPaste={event => paste(event, row, column)}/>
              </td>;
            })}
            <td className="grid-total week-start">{stats.count ? stats.absences : "—"}</td>
            <td className="grid-total"><span className={`badge ${band(stats.average)}`}>{percent(stats.average)}</span></td>
            <td className="grid-total">{stats.count}/{dates.length}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </>;
}
