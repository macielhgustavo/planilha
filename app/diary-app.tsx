"use client";

import { BookOpenCheck, CalendarDays, CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Cloud, Download, FileSpreadsheet, FolderOpen, LayoutDashboard, MapPin, Menu, School, UsersRound, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { activeClasses, FIRST_MONTH, monthName, months, moveMonth, newDiary, schoolDates, today, type Diary, type SavedReport } from "../lib/school";
import { Dashboard } from "./diary-dashboard";
import { AttendanceView, CalendarView, ClassView, ReportsView, AttendanceCalendarEditor, ClassEditor, ExportEditor, ImportEditor } from "./diary-workflows";
import { downloadWorkbook } from "../lib/workbook";

const navigation = [
  ["dashboard", "Visão geral", LayoutDashboard],
  ["attendance", "Frequência", ClipboardList],
  ["calendar", "Calendário letivo", CalendarDays],
  ["classes", "Turmas", UsersRound],
  ["reports", "Planilhas", FileSpreadsheet],
] as const;

export type PageName = typeof navigation[number][0];
type DialogState =
  { type: "date"; date: string } |
  { type: "class"; id?: string } |
  { type: "export"; id?: string; format?: "xls" | "xlsx"; saved?: boolean } |
  { type: "month" | "import" | "help" | "login" };
export type SaveDiary = (next: Diary, message: string) => Promise<boolean>;

export function Modal({ title, description, children, close }: { title: string; description?: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog className="modal" ref={ref} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.currentTarget === event.target) close(); }} aria-labelledby="dialog-title">
    <div className="modal-inner">
      <div className="modal-head"><div><h2 id="dialog-title">{title}</h2>{description && <p>{description}</p>}</div><button className="icon-button" type="button" onClick={close} aria-label="Fechar"><X size={20}/></button></div>
      {children}
    </div>
  </dialog>;
}

class DiaryRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function responseJson<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new DiaryRequestError(value.error ?? "Não foi possível concluir a operação. Tente novamente.", response.status);
  return value;
}

export function DiaryApp() {
  const [demo, setDemo] = useState(true);
  const [diary, setDiary] = useState(() => newDiary(true));
  const demoDiary = useRef(diary);
  const [revision, setRevision] = useState(0);
  const [month, setMonth] = useState(FIRST_MONTH);
  const [page, setPage] = useState<PageName>("dashboard");
  const [date, setDate] = useState<string | undefined>();
  const [classId, setClassId] = useState<string | undefined>();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [mobile, setMobile] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const dirty = useRef(false);
  const dates = schoolDates(diary, month);
  const classes = activeClasses(diary, month);
  const close = () => { if (!busy) setDialog(null); };
  const notify = (text: string, error = false) => setNotice({ text, error });

  useEffect(() => {
    if (localStorage.getItem("diario-workspace-mode") !== "real") return;
    let alive = true;
    setBusy(true);
    fetch("/api/diario", { cache: "no-store" }).then(responseJson<{ data: Diary; revision: number }>).then(result => {
      if (!alive) return;
      setDiary({ ...result.data, reports: result.data.reports ?? [] });
      setRevision(result.revision);
      setDemo(false);
      setMonth(today().slice(0, 7));
    }).catch(error => {
      if (!alive) return;
      if (error instanceof DiaryRequestError && error.status === 401) {
        localStorage.removeItem("diario-workspace-mode");
        setDialog({ type: "login" });
      } else setNotice({ text: error.message, error: true });
    })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = window.setTimeout(() => setNotice(null), 4700);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) { if (dirty.current) event.preventDefault(); }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  const confirmLeave = () => busy ? false : !dirty.current || window.confirm("Sair sem salvar os lançamentos que você acabou de alterar?");

  function navigate(target: PageName, targetDate?: string, turma?: string) {
    if ((target !== page || targetDate || turma) && !confirmLeave()) return;
    if (target !== page || targetDate || turma) dirty.current = false;
    if (target === "attendance" && targetDate) { setMonth(targetDate.slice(0, 7)); setDate(targetDate); }
    if (target === "attendance") setClassId(turma);
    setPage(target);
    setMobile(false);
    if (page !== target) window.scrollTo({ top: 0 });
  }

  function selectMonth(value: string) {
    if (value < "2000-01" || value > "2100-12" || !confirmLeave()) return;
    dirty.current = false;
    setMonth(value);
    setDate(undefined);
    setClassId(undefined);
    setDialog(null);
  }

  function activateWorkspace(result: { data: Diary; revision: number }) {
    setDiary({ ...result.data, reports: result.data.reports ?? [] });
    setRevision(result.revision);
    setDemo(false);
    setMonth(today().slice(0, 7));
    localStorage.setItem("diario-workspace-mode", "real");
    dirty.current = false;
    setPage("dashboard");
    setDate(undefined);
    setClassId(undefined);
    setMobile(false);
    setDialog(null);
    notify("Seus registros estão prontos para uso.");
  }

  async function changeMode(wantDemo: boolean) {
    if (!confirmLeave()) return;
    setBusy(true);
    try {
      if (wantDemo) {
        await responseJson(await fetch("/api/sessao", { method: "DELETE", headers: { "x-diario-login": "1" } }));
        setDemo(true);
        setDiary(demoDiary.current);
        setMonth(FIRST_MONTH);
        localStorage.setItem("diario-workspace-mode", "demo");
        dirty.current = false;
        setPage("dashboard");
        setDate(undefined);
        setClassId(undefined);
        setMobile(false);
        setDialog(null);
        notify("Espaço de trabalho bloqueado.");
      } else {
        activateWorkspace(await responseJson<{ data: Diary; revision: number }>(await fetch("/api/diario", { cache: "no-store" })));
      }
    } catch (error) {
      if (!wantDemo && error instanceof DiaryRequestError && error.status === 401) {
        setLoginError("");
        setDialog({ type: "login" });
      } else notify(error instanceof Error ? error.message : "Não foi possível mudar de espaço.", true);
    } finally { setBusy(false); }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setLoginError("");
    setBusy(true);
    try {
      await responseJson(await fetch("/api/sessao", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-diario-login": "1" },
        body: JSON.stringify({ code }),
      }));
      const result = await responseJson<{ data: Diary; revision: number }>(await fetch("/api/diario", { cache: "no-store" }));
      if (demo) activateWorkspace(result);
      else {
        setDialog(null);
        notify("Acesso renovado. Você já pode salvar.");
      }
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Não foi possível abrir seus dados.");
    } finally { setBusy(false); }
  }

  const save: SaveDiary = async (next, message) => {
    if (busy) return false;
    if (demo) {
      demoDiary.current = next;
      setDiary(next);
      setNotice({ text: message + " Alteração feita na demonstração.", error: false });
      return true;
    }
    setBusy(true);
    try {
      const result = await responseJson<{ revision: number }>(await fetch("/api/diario", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-diario-save": "1" },
        body: JSON.stringify({ data: next, revision }),
      }));
      setDiary(next);
      setRevision(result.revision);
      notify(message);
      return true;
    } catch (error) {
      if (error instanceof DiaryRequestError && error.status === 401) {
        setLoginError("");
        setDialog({ type: "login" });
      }
      notify(error instanceof Error ? error.message : "Não foi possível salvar.", true);
      return false;
    } finally { setBusy(false); }
  };

  async function download(report: Pick<SavedReport, "classes" | "month" | "format"> & { name?: string }) {
    setBusy(true);
    try {
      if (!activeClasses(diary, report.month).some(turma => report.classes.includes(turma.id))) throw new Error("Selecione pelo menos uma turma ativa no período.");
      await downloadWorkbook(diary, report.month, report.classes, report.format, report.name);
      setDialog(null);
      notify(demo ? "Planilha de demonstração baixada." : "Planilha baixada.");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível baixar a planilha.", true); }
    finally { setBusy(false); }
  }

  let activeDate = date && dates.includes(date) ? date : dates.filter(day => day <= today()).find(day => classes.some(turma => !diary.attendance[day]?.[turma.id])) ?? dates.filter(day => day <= today()).at(-1) ?? dates[0];
  if (demo && !date && month === FIRST_MONTH && dates.includes("2026-11-27")) activeDate = "2026-11-27";

  return <div className="app-shell">
    {mobile && <button className="mobile-scrim" aria-label="Fechar menu" onClick={() => setMobile(false)}/>}
    <aside className={`sidebar ${mobile ? "is-open" : ""}`}>
      <button className="brand" onClick={() => navigate("dashboard")}><span className="brand-logo"><BookOpenCheck size={23}/></span><span><strong>Diário Letivo</strong><small>GESTÃO ESCOLAR</small></span></button>
      <div className="sidebar-inner">
        <div className="nav-label">MENU PRINCIPAL</div>
        <nav aria-label="Menu principal">
          {navigation.map(([target, label, Icon]) => <button key={target} className={`nav-item ${page === target ? "active" : ""}`} aria-current={page === target ? "page" : undefined} onClick={() => navigate(target)}><Icon size={19}/><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item help-link" onClick={() => { setMobile(false); setDialog({ type: "help" }); }}><CircleHelp size={19}/> Como usar</button>
          <div className="location"><span className="location-icon"><MapPin size={17}/></span><span><strong>Ponta Grossa</strong><small>Paraná, Brasil</small></span></div>
        </div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button mobile-menu" aria-label="Abrir menu" onClick={() => setMobile(true)}><Menu size={23}/></button><span className="crumb-home"><School size={17}/> Gestão escolar</span><ChevronRight className="crumb-divider" size={13}/><strong>{navigation.find(([key]) => page === key)?.[1]}</strong></div>
        <div className="top-actions">
          {demo ? <button className="mode-toggle" disabled={busy} onClick={() => void changeMode(false)}><span className="mode-dot"/> <span>{busy ? "Abrindo…" : "Usar meus dados"}</span></button> : <button className="mode-toggle real" disabled={busy} onClick={() => void changeMode(true)} title="Bloquear meus dados"><Cloud size={17}/> <span>Sair dos meus dados</span></button>}
          <button className="avatar" type="button" title="Como usar o Diário Letivo" aria-label="Como usar o Diário Letivo" onClick={() => setDialog({ type: "help" })}>DL</button>
        </div>
      </header>
      <main className="content">
        <div className="period-bar">
          <div className="month-picker" aria-label="Selecionar mês">
            <button type="button" aria-label="Mês anterior" disabled={busy || month === "2000-01"} onClick={() => selectMonth(moveMonth(month, -1))}><ChevronLeft size={18}/></button>
            <button type="button" className="month-name" onClick={() => setDialog({ type: "month" })}><CalendarDays size={16}/><span>{monthName(month)}</span><ChevronDown className="tiny-chevron" size={13}/></button>
            <button type="button" aria-label="Próximo mês" disabled={busy || month === "2100-12"} onClick={() => selectMonth(moveMonth(month, 1))}><ChevronRight size={18}/></button>
          </div>
          <div className="period-actions"><span className={`data-tag ${demo ? "is-demo" : ""}`}>{demo ? "Demonstração · dados fictícios" : "Espaço privado"}</span><button className="button secondary compact" type="button" onClick={() => setDialog({ type: "export" })}><Download size={17}/> <span>Exportar Excel</span></button></div>
        </div>
        {page === "dashboard" && <Dashboard month={month} diary={diary} openAttendance={() => navigate("attendance")} openClasses={() => navigate("classes")} openCalendar={() => navigate("calendar")}/>}
        {page === "attendance" && <AttendanceView key={month} diary={diary} month={month} date={activeDate} setDate={setDate} initialClass={classId} dirty={dirty} confirmLeave={confirmLeave} save={save} busy={busy} openCalendar={() => navigate("calendar")} openClasses={() => navigate("classes")}/>}
        {page === "calendar" && <CalendarView diary={diary} month={month} pickDay={day => setDialog({ type: "date", date: day })} openAttendance={day => navigate("attendance", day)}/>}
        {page === "classes" && <ClassView diary={diary} month={month} openEditor={id => setDialog({ type: "class", id })} launch={id => navigate("attendance", undefined, id)}/>}
        {page === "reports" && <ReportsView diary={diary} month={month} demo={demo} openNew={() => setDialog({ type: "export", saved: true })} openImport={() => setDialog({ type: "import" })} openExport={format => setDialog({ type: "export", format })} edit={id => setDialog({ type: "export", id, saved: true })} download={download} save={save} busy={busy}/>}
      </main>
    </div>
    {dialog?.type === "login" && <Modal title="Acessar meus dados" description="Informe o código de acesso do Diário Letivo." close={close}>
      <form onSubmit={login}>
        <label>Código de acesso<input name="code" type="password" required maxLength={256} autoComplete="current-password"/></label>
        {loginError && <p className="form-error" role="alert">{loginError}</p>}
        <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancelar</button><button type="submit" className="button primary" disabled={busy}>{busy ? "Abrindo…" : "Entrar"}</button></div>
      </form>
    </Modal>}
    {dialog?.type === "month" && <Modal title="Escolher mês" description="Todos os dados da tela passam a acompanhar o mês selecionado." close={close}>
      <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); selectMonth(`${form.get("year")}-${form.get("month")}`); }}>
        <div className="form-grid"><label>Mês<select name="month" defaultValue={month.slice(5)}>{months.map((name, index) => <option key={name} value={String(index + 1).padStart(2, "0")}>{name}</option>)}</select></label><label>Ano<input type="number" name="year" required min="2000" max="2100" defaultValue={month.slice(0, 4)}/></label></div>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancelar</button><button className="button primary" type="submit">Ver mês</button></div>
      </form></Modal>}
    {dialog?.type === "date" && <AttendanceCalendarEditor diary={diary} date={dialog.date} close={close} done={() => setDialog(null)} save={save} busy={busy}/>}
    {dialog?.type === "class" && <ClassEditor diary={diary} id={dialog.id} month={month} close={close} done={() => setDialog(null)} save={save} busy={busy}/>}
    {dialog?.type === "export" && <ExportEditor diary={diary} month={month} id={dialog.id} format={dialog.format} saved={dialog.saved} demo={demo} close={close} done={() => setDialog(null)} busy={busy} download={download} save={save}/>}
    {dialog?.type === "import" && <ImportEditor diary={diary} demo={demo} close={close} busy={busy} save={save} imported={period => { dirty.current = false; setMonth(period); setDialog(null); setPage("attendance"); }}/>}
    {dialog?.type === "help" && <Modal title="Como usar o Diário Letivo" description="O mês escolhido no topo vale para todo o diário." close={close}>
      <div className="help-steps">
        <div><span><CalendarRange size={19}/></span><p><strong>Confira os dias de aula</strong><br/>Em Calendário letivo, toque em uma data para marcar feriado, recesso ou reposição.</p></div>
        <div><span><ClipboardList size={19}/></span><p><strong>Preencha as faltas</strong><br/>Em Frequência, escolha o dia ou a turma. Digite zero se todos compareceram e salve.</p></div>
        <div><span><FolderOpen size={19}/></span><p><strong>Crie ou baixe sua planilha</strong><br/>Em Planilhas, escolha as turmas e o formato. Você também pode importar uma planilha existente.</p></div>
      </div>
      <div className="modal-actions"><button className="button primary" onClick={close}>Entendi</button></div>
    </Modal>}
    {notice && <div className={`toast ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>{notice.error ? <CircleHelp size={19}/> : <Check size={19}/>}<span>{notice.text}</span><button type="button" aria-label="Fechar aviso" onClick={() => setNotice(null)}><X size={17}/></button></div>}
  </div>;
}

