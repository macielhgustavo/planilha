"use client";

import { Activity, CalendarDays, ClipboardList } from "lucide-react";
import { annualStats, combinedStats } from "../lib/annual";
import { percent, type Diary } from "../lib/school";
import { PageHeading } from "./diary-workflows";

export function AnnualView({ diary, year, setYear, openMonth }: {
  diary: Diary; year: string; setYear: (year: string) => void; openMonth: (month: string) => void;
}) {
  const annual = annualStats(diary, year);
  const recordedYears = [...new Set(Object.keys(diary.attendance).map(day => day.slice(0, 4)))].sort().reverse();
  const history = recordedYears.map(value => value === year ? annual : annualStats(diary, value)).filter(item => item.count > 0);
  const overall = combinedStats(history);
  const metrics = [
    { label: "Presença no ano", value: percent(annual.rate), caption: "Considera os lançamentos realizados", Icon: Activity, color: "violet" },
    { label: "Faltas no ano", value: annual.count ? annual.absences.toLocaleString("pt-BR") : "—", caption: `${annual.count} lançamentos por turma e dia`, Icon: ClipboardList, color: "amber" },
    { label: "Meses com registros", value: `${annual.monthsWithData} de 12`, caption: `Janeiro a dezembro de ${year}`, Icon: CalendarDays, color: "teal" },
  ];

  return <>
    <PageHeading title="Visão anual" description="Confira a frequência mês a mês e o total de cada ano.">
      <label className="year-select">Ano letivo<select value={year} onChange={event => setYear(event.target.value)}>
        {Array.from({ length: 101 }, (_, index) => 2100 - index).map(option => <option key={option}>{option}</option>)}
      </select></label>
    </PageHeading>
    <div className="metrics annual-metrics">
      {metrics.map(({ label, value, caption, Icon, color }) => <article className="metric surface" key={label}>
        <div className="metric-head"><span className={`metric-icon ${color}`}><Icon size={19}/></span><h3>{label}</h3></div>
        <strong>{value}</strong><p>{caption}</p>
      </article>)}
    </div>
    <section className="surface table-card annual-breakdown">
      <div className="card-head"><div><h2>Frequência mês a mês</h2><p>Toque no nome do mês para ver os detalhes.</p></div></div>
      <div className="table-scroll"><table><thead><tr><th scope="col">Mês</th><th scope="col">Presença</th><th scope="col">Faltas</th><th scope="col">Lançamentos</th></tr></thead><tbody>
        {annual.monthly.map(row => <tr key={row.month}><th scope="row"><button type="button" className="month-link" onClick={() => openMonth(row.month)}>{row.name}</button></th><td><div className="annual-rate"><span className="leader-track" aria-hidden="true"><span style={{ width: `${(row.rate ?? 0) * 100}%` }}/></span><strong>{percent(row.rate)}</strong></div></td><td>{row.count ? row.absences : "—"}</td><td>{row.count}</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="surface table-card annual-breakdown">
      <div className="card-head"><div><h2>Histórico por ano</h2><p>A presença geral divide o total de presenças pelo total de presenças esperadas nos lançamentos preenchidos.</p></div>{history.length > 0 && <span className="badge good">{percent(overall.rate)} geral</span>}</div>
      {history.length > 0 ? <div className="table-scroll"><table><thead><tr><th scope="col">Ano</th><th scope="col">Presença anual</th><th scope="col">Faltas</th><th scope="col">Meses com registros</th></tr></thead><tbody>
        {history.map(item => <tr key={item.year}><th scope="row"><button type="button" className="month-link" onClick={() => setYear(item.year)}>{item.year}</button></th><td>{percent(item.rate)}</td><td>{item.absences}</td><td>{item.monthsWithData}</td></tr>)}
      </tbody></table></div> : <p className="visual-empty">O histórico aparece após o primeiro lançamento de frequência.</p>}
    </section>
  </>;
}
