"use client";

import { Activity, CalendarDays, Check, ClipboardList, Clock3, GraduationCap, ListChecks, UsersRound } from "lucide-react";
import { useState } from "react";
import { activeClasses, band, classSize, classStats, dateAdd, monthName, percent, schoolDates, schoolStats, shortDate, weekday, type Diary } from "../lib/school";

export function Dashboard({ month, diary, openAttendance, openClasses, openCalendar, openAnnual }: { month: string; diary: Diary; openAttendance: () => void; openClasses: () => void; openCalendar: () => void; openAnnual: () => void }) {
  const classes = activeClasses(diary, month);
  const days = schoolDates(diary, month);
  const stats = schoolStats(diary, classes, days);
  const ranking = classes.map(turma => ({ ...turma, ...classStats(diary, turma, days) })).sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
  const students = classes.reduce((sum, turma) => sum + classSize(turma, month), 0);
  const expected = days.length * classes.length;
  const open = Math.max(expected - stats.count, 0);
  const coverage = expected ? Math.round(stats.count * 100 / expected) : 0;
  const [granularity, setGranularity] = useState<"day" | "week">("day");
  const weekStarts = [...new Set(days.map(date => dateAdd(date, -((weekday(date) + 6) % 7))))];
  const groups = granularity === "day" ? days.map(date => [date]) : weekStarts.map(start => days.filter(date => date >= start && date < dateAdd(start, 7)));
  const trend = groups.map(group => ({ label: shortDate(group[0]), value: schoolStats(diary, classes, group).rate }));
  const leaders = ranking.filter(item => item.average !== null);
  const metrics = [
    ["Presença média", percent(stats.rate), stats.count ? "Nos lançamentos do mês" : "Aguardando lançamentos", Activity, "violet"],
    ["Alunos ativos", students.toLocaleString("pt-BR"), `${classes.length} turmas no período`, UsersRound, "blue"],
    ["Dias letivos", days.length, "No calendário do mês", CalendarDays, "teal"],
    ["Lançamentos pendentes", open, `${coverage}% dos lançamentos concluídos`, Clock3, "amber"],
  ] as const;

  return <>
    <section className="hero">
      <div className="hero-grid" aria-hidden="true"/>
      <svg className="hero-art" width="480" height="194" viewBox="0 0 480 194" aria-hidden="true">
        <defs><linearGradient id="hero-fill" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#a1aaff" stopOpacity=".24"/><stop offset="1" stopColor="#989fff" stopOpacity="0"/></linearGradient></defs>
        <path d="M0 161 C30 159 45 141 79 138 S122 155 158 142 S199 86 229 96 S264 130 294 107 S328 67 357 77 S394 97 418 72 S458 39 480 27 V194H0Z" fill="url(#hero-fill)"/>
        <path d="M0 161 C30 159 45 141 79 138 S122 155 158 142 S199 86 229 96 S264 130 294 107 S328 67 357 77 S394 97 418 72 S458 39 480 27" fill="none" stroke="#a0a8ff" strokeWidth="2" opacity=".68"/>
        <circle cx="357" cy="77" r="6" fill="#b5bdff"/><circle cx="357" cy="77" r="13" fill="#c4c9ff" opacity=".19"/>
        <path d="M357 77v117" stroke="#c0c6ff" strokeOpacity=".35" strokeDasharray="4 6"/>
        <path d="M27 113h19m-9.5-9.5v19M425 119h12m-6-6v12M304 32h14m-7-7v14" stroke="#c0c6ff" strokeOpacity=".32" strokeWidth="1.2"/>
      </svg>
      <div className="hero-content"><h1>Frequência escolar</h1><p>Acompanhe a presença das turmas e organize os dias de aula em um só lugar.</p>
        <div className="hero-actions"><button className="button hero-button" onClick={openAttendance}><ClipboardList size={18}/> Lançar faltas</button><button className="button hero-secondary" onClick={openCalendar}><CalendarDays size={17}/> Ver calendário</button></div>
      </div>
    </section>

    <div className="section-heading"><div><h2>Resumo do mês</h2><p>Indicadores de {monthName(month).toLowerCase()}</p></div><button className="button secondary compact" onClick={openAnnual}>Ver ano</button></div>
    <section className="metrics" aria-label="Indicadores do mês">
      {metrics.map(([label, value, description, Icon, color]) => <article className="metric surface" key={label}>
        <div className="metric-head"><span className={`metric-icon ${color}`}><Icon size={19}/></span><h3>{label}</h3></div>
        <strong>{value}</strong><p>{description}</p>
      </article>)}
    </section>

    <div className="chart-grid">
      <section className="surface chart-card">
        <div className="card-head"><div><h2>Evolução da presença</h2><p>Percentual de presença nos dias com lançamento.</p></div>
          <select className="small-select" aria-label="Intervalo do gráfico" value={granularity} onChange={event => setGranularity(event.target.value as "day" | "week")}><option value="day">Por dia</option><option value="week">Por semana</option></select></div>
        <TrendChart samples={trend}/>
      </section>
      <section className="surface chart-card ranking-card">
        <div className="card-head"><div><h2>Presença por turma</h2><p>As cinco melhores médias no período.</p></div><span className="card-icon"><GraduationCap size={20}/></span></div>
        {leaders.length ? <div className="leader-list">
          {leaders.slice(0, 5).map((turma, i) => <div className="leader" key={turma.id}><span className="leader-name">{turma.name}</span><div className="leader-track" role="img" aria-label={percent(turma.average)}><span style={{ width: `${(turma.average ?? 0) * 100}%`, opacity: 1 - i * .14 }}/></div><strong>{percent(turma.average)}</strong></div>)}
        </div> : <div className="visual-empty"><GraduationCap size={28}/><p>As médias aparecem após o primeiro lançamento.</p></div>}
      </section>
    </div>

    <section className="surface table-card dashboard-table">
      <div className="card-head"><div><h2>Frequência por turma</h2><p>Acompanhe as presenças e os dias já preenchidos.</p></div><button className="button secondary compact" onClick={openClasses}><UsersRound size={16}/> Ver turmas</button></div>
      {ranking.length ? <div className="table-scroll"><table><thead><tr><th scope="col">Turma</th><th scope="col">Alunos</th><th scope="col">Presença média</th><th scope="col">Faltas</th><th scope="col">Dias lançados</th></tr></thead><tbody>
        {ranking.map(turma => <tr key={turma.id}><th scope="row"><span className="class-mark">{turma.name.slice(0, 4)}</span> {turma.name}</th><td>{classSize(turma, month)}</td><td><span className={`badge ${band(turma.average)}`}>{percent(turma.average)}</span></td><td>{turma.count ? turma.absences : "—"}</td><td>{turma.count} de {days.length} {turma.count > 0 && turma.count === days.length && <Check size={15} className="inline-check" aria-label="Concluído"/>}</td></tr>)}
      </tbody></table></div> : <div className="visual-empty"><ListChecks size={28}/><p>Cadastre uma turma para acompanhar a frequência.</p></div>}
    </section>
  </>;
}

function TrendChart({ samples }: { samples: { label: string; value: number | null }[] }) {
  const points = samples.flatMap((sample, i) => sample.value === null ? [] : [{ i, label: sample.label, value: sample.value * 100 }]);
  if (!points.length) return <div className="visual-empty trend-empty"><Activity size={28}/><p>O gráfico aparece quando você lançar as faltas de um dia.</p></div>;
  const minValue = Math.min(...points.map(point => point.value));
  const min = Math.max(0, Math.min(80, Math.floor((minValue - 1) / 20) * 20));
  const labels = Array.from({ length: 5 }, (_, i) => 100 - (100 - min) * i / 4);
  const left = 47, right = 610, top = 18, bottom = 181;
  const x = (index: number) => samples.length <= 1 ? (left + right) / 2 : left + index * (right - left) / (samples.length - 1);
  const y = (value: number) => top + (100 - value) * (bottom - top) / (100 - min);
  const dots = points.map(point => ({ ...point, x: x(point.i), y: y(point.value) }));
  const segments: (typeof dots)[] = [];
  for (const dot of dots) {
    const previous = segments.at(-1);
    if (previous?.at(-1)?.i === dot.i - 1) previous.push(dot);
    else segments.push([dot]);
  }
  const tickIndices = [...new Set(Array.from({ length: Math.min(5, samples.length) }, (_, index) => index))];
  const tickCount = tickIndices.length;
  const ticks = tickIndices.map(index => Math.round(index * (samples.length - 1) / Math.max(1, tickCount - 1)));

  return <div className="trend-wrap">
    <svg viewBox="0 0 628 218" className="trend" role="img" aria-label="Gráfico da evolução da presença ao longo do mês">
      <defs><linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#756afb" stopOpacity=".23"/><stop offset="1" stopColor="#756afb" stopOpacity=".035"/></linearGradient></defs>
      {labels.map(label => <g key={label}><text x={37} y={y(label) + 4} textAnchor="end">{Math.round(label)}%</text><line x1={left} x2={right} y1={y(label)} y2={y(label)} stroke="#eceef6" strokeDasharray={label === min ? "0" : "4 4"}/></g>)}
      {segments.map(run => {
        const line = run.map(point => `${point.x},${point.y}`).join(" ");
        return <g key={run[0].i}>{run.length > 1 && <polygon points={`${run[0].x},${bottom} ${line} ${run.at(-1)!.x},${bottom}`} fill="url(#trend-fill)"/>}<polyline points={line} fill="none" stroke="#5857eb" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/></g>;
      })}
      {dots.map(point => <circle key={point.i} cx={point.x} cy={point.y} r="4.3" stroke="#5857eb" strokeWidth="2.3" fill="#fff"><title>{`${point.label} · ${percent(point.value / 100)}`}</title></circle>)}
      {ticks.map(index => <text key={index} x={x(index)} y={208} textAnchor="middle">{samples[index].label}</text>)}
    </svg>
    <div className="chart-legend"><span/> Presença média</div>
  </div>;
}
