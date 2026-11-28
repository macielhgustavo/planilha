"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, Download, FileSpreadsheet, FolderOpen, GraduationCap, Info, Pencil, Plus, Search, Table2, Trash2, Upload, UsersRound } from "lucide-react";
import { useState, type FormEvent, type RefObject } from "react";
import { activeClasses, band, calendarDay, classSize, closeSchoolMonth, dateAdd, defaultDay, kinds, monthDates, monthName, moveMonth, percent, schoolDates, schoolWeeks, shortDate, summarize, weekLabel, weekday, weekdays, type Attendance, type CalendarKind, type Diary, type SavedReport } from "../lib/school";
import { excelLibrary, importToDiary, parseWorkbook, type Imported } from "../lib/workbook";
import { Modal, type SaveDiary } from "./diary-app";
import { AttendanceGrid, type AttendanceCell } from "./attendance-grid";

const holidaySource = "https://pontagrossa.oxy.elotech.com.br/ged-api/api/file/get-file-content?key=oxy_diario_oficial%2Fdiario-oficial-ordinaria-4468-01-30-2026-18%3A27%3A22_signed";
const longDate = (date: string) => `${weekdays[weekday(date)]}, ${shortDate(date)}`;
const normalize = (text: string) => text.trim().toLocaleLowerCase("pt-BR");
const errorText = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

export function AttendanceView({ diary, month, date, setDate, initialClass, initialDay, dirty, save, busy, openCalendar, openClasses }: {
  diary: Diary; month: string; date?: string; setDate: (date: string) => void; initialClass?: string; initialDay?: string; dirty: RefObject<boolean>;
  save: SaveDiary; busy: boolean; openCalendar: () => void; openClasses: () => void;
}) {
  const classes = activeClasses(diary, month);
  const dates = schoolDates(diary, month);
  const [mode, setMode] = useState<"grid" | "date" | "class">(initialClass ? "class" : initialDay ? "date" : "grid");
  const [currentClass, setCurrentClass] = useState(initialClass ?? classes[0]?.id ?? "");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const turma = classes.find(item => item.id === currentClass) ?? classes[0];
  const cells = new Map<string, AttendanceCell>();
  for (const item of classes) {
    const roster = classSize(item, month);
    for (const day of dates) {
      const old = diary.attendance[day]?.[item.id];
      const key = `${day}/${item.id}`;
      const value = draft[key] ?? (old ? String(old[1]) : "");
      const total = old?.[0] ?? roster;
      const absent = Number(value);
      const entry: Attendance | null = /^\d+$/.test(value) && absent <= total && total > 0 ? [total, absent] : null;
      cells.set(key, { key, date: day, turma: item, old, value, total, entry });
    }
  }
  const all = [...cells.values()];
  const visible = all.filter(cell => mode === "grid" || (mode === "date" ? cell.date === date : cell.turma.id === turma?.id));
  const changed = all.filter(cell => cell.value !== (cell.old ? String(cell.old[1]) : ""));
  const invalid = changed.some(cell => cell.value !== "" && !cell.entry);
  const pending = visible.filter(cell => cell.value === "");
  const stats = summarize(visible.flatMap(cell => cell.entry ? [cell.entry] : []));
  const weeks = mode === "class" ? schoolWeeks(dates) : [];
  const modes = [
    { key: "grid", label: "Grade mensal", Icon: Table2 },
    { key: "date", label: "Por dia", Icon: CalendarDays },
    { key: "class", label: "Por turma", Icon: UsersRound },
  ] as const;

  function update(values: Record<string, string>) {
    const next = { ...draft };
    for (const [key, value] of Object.entries(values)) {
      const old = cells.get(key)?.old;
      if (value === (old ? String(old[1]) : "")) delete next[key];
      else next[key] = value;
    }
    dirty.current = Object.keys(next).length > 0;
    setDraft(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed.length || invalid || busy) return;
    if (changed.some(cell => cell.value === "" && cell.old) && !window.confirm("Limpar os lançamentos que ficaram em branco? Essas células voltarão a ficar pendentes.")) return;
    const next = structuredClone(diary);
    for (const cell of changed) {
      if (cell.entry) {
        const records = next.attendance[cell.date] ??= {};
        records[cell.turma.id] = cell.entry;
      } else {
        const records = next.attendance[cell.date];
        if (!records) continue;
        delete records[cell.turma.id];
        if (!Object.keys(records).length) delete next.attendance[cell.date];
      }
    }
    if (await save(next, "Lançamentos de frequência salvos.")) {
      if (mode === "date" && date) setDate(date);
      dirty.current = false;
      setDraft({});
    }
  }

  return <>
    <PageHeading title="Gerenciamento de frequência" description="Preencha as faltas por turma e dia letivo."/>
    {!classes.length || !dates.length ? <section className="surface empty-box"><ClipboardList size={33}/><h2>{classes.length ? "Este mês está sem dias de aula" : "Cadastre a primeira turma"}</h2><p>{classes.length ? "Marque um dia letivo no calendário para começar." : "Adicione o nome e a quantidade de alunos para lançar a frequência."}</p><button className="button primary" onClick={classes.length ? openCalendar : openClasses}>{classes.length ? "Abrir calendário" : "Abrir turmas"}</button></section> :
      <section className="surface table-card">
        <div className="work-control">
          <div className="segmented frequency-modes" aria-label="Organizar lançamentos">{modes.map(({ key, label, Icon }) => <button key={key} type="button" className={mode === key ? "chosen" : ""} aria-pressed={mode === key} onClick={() => setMode(key)}><Icon size={16}/> {label}</button>)}</div>
          {mode === "date" && <div className="day-picker">
            <button type="button" className="icon-button" aria-label="Dia letivo anterior" disabled={!date || dates.indexOf(date) <= 0} onClick={() => setDate(dates[dates.indexOf(date!) - 1])}><ChevronLeft size={19}/></button>
            <select aria-label="Dia letivo" value={date} onChange={event => setDate(event.target.value)}>{dates.map(day => <option key={day} value={day}>{longDate(day)}</option>)}</select>
            <button type="button" className="icon-button" aria-label="Próximo dia letivo" disabled={!date || dates.indexOf(date) >= dates.length - 1} onClick={() => setDate(dates[dates.indexOf(date!) + 1])}><ChevronRight size={19}/></button>
          </div>}
          {mode === "class" && <select aria-label="Turma" value={turma?.id} onChange={event => setCurrentClass(event.target.value)}>{classes.map(item => <option key={item.id} value={item.id}>Turma {item.name}</option>)}</select>}
        </div>
        <div className="attendance-summary" aria-label="Resumo dos lançamentos">
          <div><span>{mode === "date" ? "Presença no dia" : "Presença média no mês"}</span><strong>{percent(mode === "class" ? stats.average : stats.rate)}</strong></div>
          <div><span>Total de faltas</span><strong>{stats.absences}</strong></div>
          <div><span>{mode === "grid" ? "Células preenchidas" : mode === "date" ? "Turmas lançadas" : "Dias lançados"}</span><strong>{stats.count} <small>de {visible.length}</small></strong></div>
        </div>
        <form onSubmit={submit}>
          <div className="table-actions attendance-actions">
            <span role="status">{invalid ? "Revise os valores em vermelho" : changed.length ? `${changed.length} ${changed.length === 1 ? "alteração a salvar" : "alterações a salvar"}` : "Sem alterações a salvar"}</span>
            <div>
              {mode !== "grid" && <button className="button secondary" type="button" disabled={!pending.length || busy} onClick={() => update(Object.fromEntries(pending.map(cell => [cell.key, "0"])))}>Zerar pendentes</button>}
              <button className="button primary" disabled={!changed.length || invalid || busy} type="submit"><Check size={17}/> {busy ? "Salvando…" : "Salvar frequência"}</button>
            </div>
          </div>
          {mode === "grid" ? <>
            <p className="grid-instructions" id="grid-instructions"><span>Digite <strong>0</strong> se todos compareceram. Célula vazia fica pendente.</span><span className="grid-keyboard">Use as setas para navegar e cole um bloco do Excel a partir da célula selecionada.</span></p>
            <AttendanceGrid cells={cells} classes={classes} dates={dates} month={month} update={update} busy={busy}/>
          </> : <>
            <div className="inline-note attendance-note"><Info size={18}/><span>Digite <strong>0</strong> se todos compareceram. Campo em branco fica pendente.</span></div>
            <div className="table-scroll"><table className="attendance-table"><thead><tr><th scope="col">{mode === "date" ? "Turma" : "Data"}</th><th scope="col">Alunos</th><th scope="col">Faltas</th><th scope="col">Presença</th></tr></thead>
            <tbody>{visible.map(cell => {
              const rate = cell.entry ? (cell.entry[0] - cell.entry[1]) / cell.entry[0] : null;
              const label = mode === "date" ? cell.turma.name : longDate(cell.date);
              return <tr key={cell.key}><th scope="row">{label}</th><td>{cell.total}</td><td><input type="number" inputMode="numeric" min="0" max={cell.total} step="1" placeholder="—" aria-label={`Faltas · ${label}`} aria-invalid={cell.value !== "" && !cell.entry} readOnly={busy} value={cell.value} onChange={event => update({ [cell.key]: event.target.value })}/></td><td>{rate === null ? cell.value === "" ? <span className="badge">Pendente</span> : <span className="badge low">Valor inválido</span> : <span className={`badge ${band(rate)}`}>{percent(rate)}</span>}</td></tr>;
            })}</tbody></table></div>
          </>}
        </form>
      </section>}
    {weeks.length > 0 && classes.length > 0 && <section className="surface table-card attendance-weeks">
      <div className="card-head"><div><h2>Resumo semanal</h2><p>Totais da turma {turma?.name} no mês selecionado.</p></div></div>
      <div className="table-scroll"><table><thead><tr><th scope="col">Semana</th><th scope="col">Presença média</th><th scope="col">Faltas</th><th scope="col">Dias lançados</th></tr></thead>
      <tbody>{weeks.map(days => {
        const week = summarize(visible.flatMap(cell => cell.entry && days.includes(cell.date) ? [cell.entry] : []));
        return <tr key={days[0]}><th scope="row">{weekLabel(days)}</th><td>{percent(week.average)}</td><td>{week.count ? week.absences : "—"}</td><td>{week.count} de {days.length}</td></tr>;
      })}</tbody></table></div>
    </section>}
  </>;
}

export function PageHeading({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{children && <div className="page-actions">{children}</div>}</div>;
}

export function CalendarView({ diary, month, pickDay, openAttendance, openClosing }: { diary: Diary; month: string; pickDay: (date: string) => void; openAttendance: (date: string) => void; openClosing: () => void }) {
  const dates = monthDates(month);
  const school = schoolDates(diary, month);
  const events: { date: string; end: string }[] = [];
  for (const date of dates) {
    const { kind, label } = calendarDay(diary, date);
    if (kind === "vacation") {
      const previous = events.at(-1);
      if (previous && dateAdd(previous.end, 1) === date) {
        const event = calendarDay(diary, previous.date);
        if (event.kind === kind && event.label === label) { previous.end = date; continue; }
      }
    }
    if (kind === "holiday" || kind === "break" || kind === "vacation" || (kind === "school" && (label || defaultDay(date).kind !== "school"))) events.push({ date, end: date });
  }
  const offset = weekday(dates[0]);
  const tail = (7 - (offset + dates.length) % 7) % 7;
  return <>
    <PageHeading title="Calendário letivo" description="Toque em um dia para marcar feriado, recesso, férias ou reposição."><button className="button secondary" onClick={() => pickDay(`${month}-01`)}><Plus size={18}/> Alterar datas</button><button className="button primary" onClick={openClosing}><CalendarDays size={18}/> Definir último dia de aula</button></PageHeading>
    <div className="calendar-layout">
      <section className="surface calendar-card">
        <div className="card-head"><div><h2>{monthName(month)}</h2><p>{school.length} dias letivos previstos</p></div><span className="card-icon"><CalendarDays size={21}/></span></div>
        <div className="calendar-grid">
          {weekdays.map(day => <span className="weekday" key={day}>{day}</span>)}
          {Array.from({ length: offset }, (_, i) => <div className="blank-day" aria-hidden="true" key={`pre-${i}`}/>)}
          {dates.map(date => {
            const entry = calendarDay(diary, date);
            const count = Object.keys(diary.attendance[date] ?? {}).length;
            return <button className={`calendar-day ${entry.kind}`} type="button" key={date} onClick={() => pickDay(date)} aria-label={`${longDate(date)} · ${entry.label || kinds[entry.kind]}`}>
              <strong>{date.slice(8)}</strong>
              <span>{entry.label || (entry.kind === "break" || entry.kind === "holiday" || entry.kind === "vacation" ? kinds[entry.kind] : "")}</span>
              {entry.kind === "school" && count > 0 && <small>{count} lanç.</small>}
            </button>;
          })}
          {Array.from({ length: tail }, (_, i) => <div className="blank-day" aria-hidden="true" key={`post-${i}`}/>)}
        </div>
        <div className="calendar-legend">{(Object.keys(kinds) as CalendarKind[]).map(key => <span key={key}><i className={key}/>{kinds[key]}</span>)}</div>
      </section>
      <div className="calendar-side">
        <section className="surface calendar-events">
          <div className="card-head"><div><h2>Datas especiais</h2><p>Feriados, recessos, férias e reposições.</p></div></div>
          {events.length ? <ul className="events-list">{events.map(({ date, end }) => {
            const value = calendarDay(diary, date);
            return <li key={date}><button onClick={() => pickDay(date)}><span className={`event-date ${value.kind}`}>{date === end ? shortDate(date) : `${shortDate(date)}–${shortDate(end)}`}</span><span><strong>{value.label || kinds[value.kind]}</strong><small>{kinds[value.kind]}</small></span><Pencil size={15}/></button></li>;
          })}</ul> : <p className="calendar-empty">Sem datas especiais no período.</p>}
          {school.length > 0 && <button className="button secondary full" onClick={() => openAttendance(school[0])}><ClipboardList size={17}/> Abrir frequência</button>}
        </section>
        <div className="inline-note"><Info size={18}/><div>O calendário inicial usa dias de semana e feriados de referência de Ponta Grossa. Ajuste as férias, os recessos e as reposições da sua escola. <a href={holidaySource} target="_blank" rel="noreferrer">Ver referência de 2026</a></div></div>
      </div>
    </div>
  </>;
}

export function SchoolMonthClosing({ diary, month, close, done, save, busy }: { diary: Diary; month: string; close: () => void; done: () => void; save: SaveDiary; busy: boolean }) {
  const dates = monthDates(month);
  const last = dates.at(-1)!;
  const [date, setDate] = useState(schoolDates(diary, month).at(-1) ?? dates[0]);
  const updated = date >= dates[0] && date <= last ? closeSchoolMonth(diary, date) : null;
  const vacationDays = updated ? dates.filter(day => day > date && calendarDay(updated, day).kind === "vacation").length : 0;
  const affected = updated ? dates.reduce((total, day) => total + (calendarDay(diary, day).kind === "school" && calendarDay(updated, day).kind !== "school" ? Object.keys(diary.attendance[day] ?? {}).length : 0), 0) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (updated && await save(updated, "Fim das aulas atualizado no calendário.")) done();
  }

  return <Modal title="Definir último dia de aula" description={`Escolha a data final das aulas em ${monthName(month).toLowerCase()}. Os dias seguintes do mês serão marcados como férias, com os feriados mantidos.`} close={close}>
    <form onSubmit={submit}>
      <label>Último dia de aula<select value={date} onChange={event => setDate(event.target.value)}>{dates.map(day => <option key={day} value={day}>{longDate(day)}</option>)}</select></label>
      {updated && <p className="body-copy">{vacationDays > 0 ? `${vacationDays} dias de férias até ${shortDate(last)}.` : "Nenhum dia de férias após a data selecionada."}</p>}
      {affected > 0 && <div className="inline-note"><Info size={17}/><span>{affected} lançamentos serão preservados e sairão dos cálculos enquanto as datas estiverem sem aula.</span></div>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancelar</button><button type="submit" className="button primary" disabled={busy || !updated}>Salvar calendário</button></div>
    </form>
  </Modal>;
}

export function AttendanceCalendarEditor({ diary, date, close, done, save, busy }: { diary: Diary; date: string; close: () => void; done: () => void; save: SaveDiary; busy: boolean }) {
  const current = calendarDay(diary, date);
  const [first, setFirst] = useState(date);
  const [range, setRange] = useState(false);
  const [end, setEnd] = useState(date);
  const [kind, setKind] = useState(current.kind);
  const [label, setLabel] = useState(current.label);
  const [message, setMessage] = useState("");
  const covered: string[] = [];
  const last = range ? end : first;
  if (first && last >= first && last <= dateAdd(first, 369)) {
    for (let day = first; day <= last; day = dateAdd(day, 1)) covered.push(day);
  }
  const affected = kind === "school" ? 0 : covered.reduce((total, day) => total + (calendarDay(diary, day).kind === "school" ? Object.keys(diary.attendance[day] ?? {}).length : 0), 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!covered.length) { setMessage("Escolha um intervalo válido de até 370 dias."); return; }
    const next = structuredClone(diary);
    for (const day of covered) {
      const base = defaultDay(day);
      if (base.kind === kind && base.label === label.trim()) delete next.calendar[day];
      else next.calendar[day] = { kind, label: label.trim() };
    }
    if (await save(next, covered.length === 1 ? "Data atualizada no calendário." : `${covered.length} datas atualizadas no calendário.`)) done();
  }

  async function reset() {
    const next = structuredClone(diary);
    delete next.calendar[first];
    if (await save(next, "Regra automática restaurada.")) done();
  }

  return <Modal title="Alterar dias de aula" description="As datas alteradas aparecem imediatamente na tela de frequência e na próxima exportação." close={close}>
    <form onSubmit={submit}>
      <div className="form-grid"><label>{range ? "Data inicial" : "Data"}<input type="date" value={first} required min="2000-01-01" max="2100-12-31" onChange={event => { const day = event.target.value; setFirst(day); if (day && day > end) setEnd(day); if (day && !range) { const info = calendarDay(diary, day); setKind(info.kind); setLabel(info.label); } }}/></label>
      {range && <label>Data final<input type="date" value={end} required min={first} max="2100-12-31" onChange={event => setEnd(event.target.value)}/></label>}</div>
      <label className="check-label"><input type="checkbox" checked={range} onChange={event => setRange(event.target.checked)}/> Alterar vários dias de uma vez</label>
      <label>Como deve aparecer?<select value={kind} onChange={event => { setKind(event.target.value as CalendarKind); if (event.target.value !== current.kind) setLabel(""); }}>{Object.entries(kinds).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      <label>Nome da alteração <small>(opcional)</small><input placeholder="Ex.: Recesso de julho" maxLength={100} value={label} onChange={event => setLabel(event.target.value)}/></label>
      {affected > 0 && <div className="inline-note"><Info size={17}/><span>{affected} lançamentos sairão dos cálculos enquanto a data estiver sem aula. Ao voltar para dia letivo, eles reaparecem.</span></div>}
      {message && <p className="form-error" role="alert">{message}</p>}
      <div className="modal-actions spread">{!range && diary.calendar[first] && <button type="button" className="button plain" disabled={busy} onClick={reset}>Restaurar padrão</button>}<div><button type="button" className="button secondary" onClick={close}>Cancelar</button><button type="submit" className="button primary" disabled={busy}>Salvar calendário</button></div></div>
    </form>
  </Modal>;
}

export function ClassView({ diary, month, openEditor, launch }: { diary: Diary; month: string; openEditor: (id?: string) => void; launch: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [includeArchive, setIncludeArchive] = useState(false);
  const current = activeClasses(diary, month);
  const all = includeArchive ? diary.classes.filter(turma => turma.start <= month) : current;
  const results = all.filter(turma => normalize(turma.name).includes(normalize(search))).sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
  return <>
    <PageHeading title="Turmas" description="Cadastre as turmas e atualize a quantidade de alunos do mês."><button className="button primary" onClick={() => openEditor()}><Plus size={18}/> Nova turma</button></PageHeading>
    <section className="surface table-card">
      <div className="work-control"><label className="search-field"><Search size={18}/><input type="search" placeholder="Buscar turma" aria-label="Buscar turma" value={search} onChange={event => setSearch(event.target.value)}/></label><label className="check-label"><input type="checkbox" checked={includeArchive} onChange={event => setIncludeArchive(event.target.checked)}/> Mostrar arquivadas</label></div>
      {results.length ? <div className="table-scroll"><table><thead><tr><th scope="col">Turma</th><th scope="col">Alunos</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead><tbody>{results.map(item => {
        const active = current.some(turma => turma.id === item.id);
        return <tr key={item.id}><th scope="row"><span className="class-mark">{item.name.slice(0, 4)}</span> {item.name}</th><td>{classSize(item, month)}</td><td><span className={`badge ${active ? "good" : ""}`}>{active ? item.archive ? `Até ${monthName(moveMonth(item.archive, -1)).toLowerCase()}` : "Ativa" : "Arquivada"}</span></td><td><div className="row-actions"><button className="button plain compact" onClick={() => openEditor(item.id)}><Pencil size={16}/> Editar</button>{active && <button className="button plain compact" onClick={() => launch(item.id)}><ClipboardList size={16}/> Frequência</button>}</div></td></tr>;
      })}</tbody></table></div> : <div className="visual-empty"><GraduationCap size={30}/><p>{search ? "Nenhuma turma encontrada com esse nome." : "Nenhuma turma encontrada neste mês."}</p></div>}
    </section>
  </>;
}

export function ClassEditor({ diary, id, month, close, done, save, busy }: { diary: Diary; id?: string; month: string; close: () => void; done: () => void; save: SaveDiary; busy: boolean }) {
  const item = diary.classes.find(turma => turma.id === id);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const hasRecords = item && Object.values(diary.attendance).some(records => records[item.id]);
  const archiveFrom = moveMonth(month, 1);
  const futureRecords = item && Object.entries(diary.attendance).some(([date, records]) => date.slice(0, 7) >= archiveFrom && records[item.id]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name")).trim();
    const size = Number(data.get("size"));
    if (!name || diary.classes.some(turma => turma.id !== id && normalize(turma.name) === normalize(name))) { setError("Escolha um nome diferente das turmas cadastradas."); return; }
    const next = structuredClone(diary);
    const turma = next.classes.find(turma => turma.id === id);
    if (turma) {
      turma.name = name;
      turma.sizes[month] = size;
    } else next.classes.push({ id: crypto.randomUUID(), name, start: month, sizes: { [month]: size } });
    if (await save(next, item ? "Turma atualizada." : "Turma criada.")) done();
  }
  async function remove() {
    if (!item) return;
    const next = structuredClone(diary);
    if (hasRecords) {
      if (futureRecords || archiveFrom > "2100-12") { setError("Há registros em meses posteriores. Abra o último mês com lançamentos para arquivar a turma."); return; }
      next.classes.find(turma => turma.id === item.id)!.archive = archiveFrom;
    } else {
      next.classes = next.classes.filter(turma => turma.id !== item.id);
      next.reports.forEach(report => { report.classes = report.classes.filter(id => id !== item.id); });
    }
    if (await save(next, hasRecords ? "Turma arquivada. O histórico continua disponível." : "Turma excluída.")) done();
  }
  async function restore() {
    if (!item) return;
    const next = structuredClone(diary);
    delete next.classes.find(turma => turma.id === item.id)!.archive;
    if (await save(next, "Turma reativada.")) done();
  }
  return <Modal title={item ? `Editar turma ${item.name}` : "Nova turma"} description={`Quantidade de alunos a partir de ${monthName(month).toLowerCase()}. Os lançamentos já salvos guardam o total usado na época.`} close={close}>
    {confirm ? <div><p className="body-copy">{hasRecords ? `Arquivar a turma a partir de ${monthName(archiveFrom).toLowerCase()}? Os registros anteriores continuam acessíveis.` : `Excluir a turma ${item?.name} do diário e das planilhas salvas?`}</p>
      {error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button className="button secondary" onClick={() => { setError(""); setConfirm(false); }}>Voltar</button><button className="button danger" disabled={busy} onClick={remove}>{hasRecords ? "Arquivar turma" : "Excluir turma"}</button></div></div> :
      <form onSubmit={submit}>
        <label>Nome da turma<input name="name" defaultValue={item?.name} maxLength={30} placeholder="Ex.: 6A" required/></label>
        <label>Quantidade de alunos<input name="size" type="number" inputMode="numeric" min="1" max="999" defaultValue={item ? classSize(item, month) : undefined} required/></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions spread">
          {item && (item.archive ? <button type="button" className="button plain" disabled={busy} onClick={restore}>Reativar turma</button> : <button type="button" className="button plain destructive" onClick={() => setConfirm(true)}><Trash2 size={16}/> {hasRecords ? "Arquivar" : "Excluir"}</button>)}
          <div><button type="button" className="button secondary" onClick={close}>Cancelar</button><button type="submit" className="button primary" disabled={busy}>{item ? "Salvar turma" : "Criar turma"}</button></div>
        </div>
      </form>}
  </Modal>;
}

type ReportDownload = (report: Pick<SavedReport, "classes" | "month" | "format"> & { name?: string }) => Promise<void>;

export function ReportsView({ diary, month, demo, openNew, openImport, openExport, edit, download, save, busy }: {
  diary: Diary; month: string; demo: boolean; openNew: () => void; openImport: () => void; openExport: (format: "xls" | "xlsx") => void;
  edit: (id: string) => void; download: ReportDownload; save: SaveDiary; busy: boolean;
}) {
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const current = diary.reports.find(report => report.id === deleteId);
  const reports = [...diary.reports].sort((a, b) => b.month.localeCompare(a.month) || a.name.localeCompare(b.name));
  async function confirmDelete() {
    const next = { ...diary, reports: diary.reports.filter(report => report.id !== deleteId) };
    if (await save(next, "Planilha excluída. Os lançamentos continuam no diário.")) setDeleteId(null);
  }
  return <>
    <PageHeading title="Planilhas de frequência" description="Exporte os lançamentos do diário ou importe registros de um arquivo existente.">
      <button className="button secondary" onClick={openImport}><Upload size={17}/> Importar planilha</button>
      <button className="button primary" onClick={openNew}><Plus size={18}/> Criar planilha</button>
    </PageHeading>
    <section className="surface export-panel"><span className="export-icon"><FileSpreadsheet size={25}/></span><div><h2>Exportação rápida</h2><p>Baixe {monthName(month).toLowerCase()} com uma aba por turma, calendário e ranking.</p></div><div className="export-buttons"><button className="button primary" onClick={() => openExport("xlsx")}><Download size={16}/> Excel editável (.xlsx)</button><button className="button secondary" onClick={() => openExport("xls")}>Cópia .xls</button></div></section>
    <section className="surface table-card saved-reports">
      <div className="card-head"><div><h2>Planilhas salvas</h2><p>Use uma planilha salva para baixar a versão atualizada sempre que precisar.</p></div></div>
      {reports.length ? <div className="table-scroll"><table><thead><tr><th scope="col">Nome</th><th scope="col">Mês de referência</th><th scope="col">Formato</th><th scope="col">Ações</th></tr></thead><tbody>{reports.map(report => <tr key={report.id}><th scope="row">{report.name}</th><td>{monthName(report.month)}</td><td><span className="badge">{report.format === "xlsx" ? ".xlsx editável" : ".xls consulta"}</span></td><td><div className="row-actions"><button className="button plain compact" onClick={() => void download(report)} disabled={busy}><Download size={16}/> {report.format === "xlsx" ? "Baixar .xlsx" : "Baixar .xls"}</button>{report.format === "xls" && <button className="button plain compact" onClick={() => void download({ ...report, format: "xlsx" })} disabled={busy}>Baixar editável</button>}<button className="button plain compact" onClick={() => edit(report.id)}><Pencil size={16}/> Editar</button><button className="button plain compact destructive" onClick={() => setDeleteId(report.id)}><Trash2 size={16}/> Excluir</button></div></td></tr>)}</tbody></table></div> :
      <div className="visual-empty"><FolderOpen size={30}/><p>{demo ? "Crie uma planilha para experimentar como funciona." : "Você ainda não tem planilhas salvas."}</p></div>}
    </section>
    {current && <Modal title="Excluir planilha?" description={`“${current.name}” sairá da lista de planilhas salvas. Os registros de frequência continuam no diário.`} close={() => { if (!busy) setDeleteId(null); }}><div className="modal-actions"><button className="button secondary" onClick={() => setDeleteId(null)} disabled={busy}>Cancelar</button><button className="button danger" onClick={confirmDelete} disabled={busy}>Excluir planilha</button></div></Modal>}
  </>;
}

export function ExportEditor({ diary, month, id, format, saved, demo, close, done, busy, download, save }: {
  diary: Diary; month: string; id?: string; format?: "xls" | "xlsx"; saved?: boolean; demo: boolean; close: () => void; done: () => void; busy: boolean; download: ReportDownload; save: SaveDiary;
}) {
  const original = diary.reports.find(report => report.id === id);
  const [period, setPeriod] = useState(original?.month ?? month);
  const [name, setName] = useState(original?.name ?? `Frequência - ${monthName(month)}`);
  const [type, setType] = useState(original?.format ?? format ?? "xlsx");
  const [selected, setSelected] = useState(original?.classes ?? activeClasses(diary, month).map(turma => turma.id));
  const classes = period ? activeClasses(diary, period) : [];
  const chosen = classes.filter(turma => selected.includes(turma.id)).map(turma => turma.id);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen.length || (saved && !name.trim())) return;
    const record = { id: id ?? crypto.randomUUID(), name: name.trim(), month: period, classes: chosen, format: type };
    if (!saved) { await download({ month: period, classes: chosen, format: type }); return; }
    const next = { ...diary, reports: id ? diary.reports.map(report => report.id === id ? record : report) : [...diary.reports, record] };
    if (await save(next, id ? "Planilha atualizada." : "Planilha criada. Você pode baixá-la na lista.")) done();
  }
  return <Modal title={saved ? id ? "Editar planilha" : "Criar planilha" : "Exportar para Excel"} description={demo ? "Esta planilha usa os dados fictícios da demonstração." : "Escolha o mês, as turmas e o formato."} close={close}>
    <form onSubmit={submit}>
      {saved && <label>Nome da planilha<input name="name" required maxLength={80} value={name} onChange={event => setName(event.target.value)}/></label>}
      <div className="form-grid"><label>Mês de referência<input type="month" min="2000-01" max="2100-12" required value={period} onChange={event => { const newPeriod = event.target.value; setPeriod(newPeriod); setSelected(activeClasses(diary, newPeriod).map(turma => turma.id)); }}/></label>
        <label>Formato<select value={type} onChange={event => setType(event.target.value as "xls" | "xlsx")}><option value="xlsx">Excel editável (.xlsx)</option><option value="xls">Cópia de consulta (.xls)</option></select></label></div>
      <fieldset className="class-selector"><legend>Turmas da planilha</legend>
        {classes.length ? <><label className="check-label select-all"><input type="checkbox" checked={chosen.length === classes.length} onChange={event => setSelected(event.target.checked ? classes.map(turma => turma.id) : [])}/> Selecionar todas</label><div className="class-options">{classes.map(turma => <label key={turma.id} className="check-label"><input type="checkbox" checked={chosen.includes(turma.id)} onChange={event => setSelected(event.target.checked ? [...chosen, turma.id] : chosen.filter(value => value !== turma.id))}/> {turma.name}</label>)}</div></> : <p className="body-copy">Cadastre uma turma ou escolha um mês com turmas ativas.</p>}
      </fieldset>
      <p className="field-note">{type === "xls" ? "A cópia .xls inclui os valores salvos no site na hora da exportação. Para recalcular ao preencher no Excel, escolha .xlsx." : "A presença, as faltas, o resumo semanal e o ranking recalculam ao editar a coluna Faltas no Excel."}</p>
      <div className="modal-actions"><button className="button secondary" type="button" onClick={close}>Cancelar</button><button className="button primary" type="submit" disabled={busy || !chosen.length}>{saved ? <Check size={17}/> : <Download size={17}/>} {saved ? "Salvar planilha" : "Baixar planilha"}</button></div>
    </form>
  </Modal>;
}

export function ImportEditor({ diary, demo, close, busy, save, imported }: { diary: Diary; demo: boolean; close: () => void; busy: boolean; save: SaveDiary; imported: (month: string) => void }) {
  const [selected, setSelected] = useState<Imported | null>(null);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [match, setMatch] = useState(false);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState("");
  async function read(file?: File) {
    setSelected(null);
    setError("");
    if (!file) return;
    if (file.size > 5_000_000) { setError("Selecione um arquivo de até 5 MB."); return; }
    setLoading(true);
    try {
      const excel = await excelLibrary();
      setSelected(parseWorkbook(excel, await file.arrayBuffer()));
      setFileName(file.name);
    } catch (error) { setError(errorText(error, "Não foi possível ler a planilha.")); }
    finally { setLoading(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const next = importToDiary(diary, selected, match, replace);
    if (await save(next, "Planilha importada.")) imported(selected.periods[0]);
  }
  return <Modal title="Importar planilha" description={demo ? "O arquivo será carregado somente na demonstração." : "Importe uma planilha em .xls ou .xlsx com as colunas Data, Turma, Alunos e Faltas."} close={close}>
    <form onSubmit={submit}>
      <label className="upload-box"><Upload size={22}/><strong>{loading ? "Lendo planilha…" : fileName || "Escolher arquivo do Excel"}</strong><small>.xls ou .xlsx · até 5 MB</small><input type="file" aria-label="Escolher arquivo do Excel" accept=".xls,.xlsx" disabled={loading || busy} onChange={event => void read(event.target.files?.[0])}/></label>
      {selected && <><div className="import-summary"><strong>{new Set(selected.rows.map(row => normalize(row.name))).size} turmas · {selected.rows.filter(row => row.absent !== null).length} lançamentos</strong><span>{selected.periods.map(monthName).join(", ")}</span>{selected.skipped > 0 && <span>{selected.skipped} linhas inválidas ou repetidas serão ignoradas.</span>}</div>
        <label className="check-label"><input type="checkbox" checked={match} onChange={event => setMatch(event.target.checked)}/> Fazer o calendário seguir as datas da planilha</label>
        <label className="check-label"><input type="checkbox" checked={replace} onChange={event => setReplace(event.target.checked)}/> Substituir faltas já lançadas nessas datas</label>
        <p className="field-note">A importação atualiza o total de alunos das turmas nos meses do arquivo.</p></>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button className="button secondary" type="button" onClick={close}>Cancelar</button><button className="button primary" type="submit" disabled={!selected || loading || busy}><Upload size={17}/> Importar dados</button></div>
    </form>
  </Modal>;
}
