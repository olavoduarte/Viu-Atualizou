import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GripVertical,
  History,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useFaceVerification } from "../facial/FaceVerificationContext";
import { Avatar, Button, Card, CardContent, EmptyState, Modal, useToast } from "../components/ui";
import { PageHeader } from "../components/layout";
import { useAppStore } from "../hooks/useAppStore";
import {
  cocaParticipantRequest,
  cocaPaymentRequest,
  cocaPaymentDeleteRequest,
  cocaReorderRequest,
  cocaSetCurrentRequest,
  cocaScheduleCreateRequest,
    cocaScheduleDeleteRequest,
} from "../services/operationService";
import { executeCocaOperation, getCocaDashboard, type CocaDashboard, type CocaScheduleItem } from "../services/cocaService";
import type { FaceVerificationRequest } from "../types";
import { CocaCalendarAvatar } from "../components/features/CocaCalendarAvatar";
import { forecastCocaMember } from "../utils/cocaCalendar";

function MoneyBillIcon({ className }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 64 38" fill="none" className={className}>
    <rect x="2" y="2" width="60" height="34" rx="4" fill="currentColor" />
    <rect x="6" y="6" width="52" height="26" rx="2" className="fill-lime-100" />
    <path d="M7 13c4 0 6-2 6-6m38 0c0 4 2 6 6 6M7 25c4 0 6 2 6 6m38 0c0-4 2-6 6-6" stroke="currentColor" strokeWidth="2.5" />
    <circle cx="32" cy="19" r="9" fill="currentColor" />
    <path d="M34.8 15.5c-.7-.7-1.6-1-2.8-1-1.8 0-3 1-3 2.3 0 3.5 6 1.5 6 4.8 0 1.4-1.2 2.4-3.1 2.4-1.2 0-2.4-.4-3.3-1.3M32 12.8v12.4" stroke="#ecfccb" strokeWidth="1.8" strokeLinecap="round" />
  </svg>;
}

function localDateTimeValue(date = new Date()): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function dateKey(value: string): string {
  return value.slice(0, 10);
}

function brazilDateKey(value: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function formatDate(value: string): string {
  const localDate = value.length === 10 ? `${value}T12:00:00` : value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(new Date(localDate));
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export function CocaPage() {
  const { members } = useAppStore();
  const { requireFaceVerification } = useFaceVerification();
  const toast = useToast();
  const [dashboardData, setDashboard] = useState<CocaDashboard | null>(null);
  const dashboard = useMemo(() => {
    if (!dashboardData) return null;
    const photo = (id: string, fallback: string | null) => {
      const member = members.find((item) => item.id === id);
      return member ? member.foto : fallback;
    };
    return {
      ...dashboardData,
      current: { ...dashboardData.current, photo: photo(dashboardData.current.memberId, dashboardData.current.photo) },
      next: { ...dashboardData.next, photo: photo(dashboardData.next.memberId, dashboardData.next.photo) },
      order: dashboardData.order.map((item) => ({ ...item, photo: photo(item.memberId, item.photo) })),
      payments: dashboardData.payments.map((item) => ({ ...item, memberPhoto: photo(item.memberId, item.memberPhoto) })),
    };
  }, [dashboardData, members]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [month, setMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [selectingDates, setSelectingDates] = useState(false);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [currentMemberOpen, setCurrentMemberOpen] = useState(false);
  const [participantOpen, setParticipantOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(localDateTimeValue());
  const [paymentNote, setPaymentNote] = useState("");
  const [payerId, setPayerId] = useState("");
  const [scheduleNote, setScheduleNote] = useState("");
  const [participantId, setParticipantId] = useState("");
  const [orderDraft, setOrderDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const next = await getCocaDashboard();
      setDashboard(next);
      setOrderDraft(next.order.map((item) => item.memberId));
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Não foi possível carregar a Coca da Vez.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  const runProtected = async (request: FaceVerificationRequest, success: string) => {
    setSaving(true);
    try {
      const proof = await requireFaceVerification(request);
      await executeCocaOperation(request, proof);
      await refresh();
      toast.success("Coca da Vez atualizada", success);
    } catch (operationError) {
      if (operationError instanceof Error && operationError.message !== "A confirmação facial foi cancelada.") {
        toast.error("Alteração não realizada", operationError.message);
      }
      throw operationError;
    } finally {
      setSaving(false);
    }
  };

  const monthData = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const cells: Array<number | null> = Array.from({ length: firstDay.getDay() }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
    while (cells.length % 7 !== 0) cells.push(null);
    return { year, monthIndex, cells };
  }, [month]);

  const scheduleByDate = useMemo(() => {
    const map = new Map<string, CocaScheduleItem>();
    dashboard?.schedule.forEach((item) => map.set(item.scheduledFor, item));
    return map;
  }, [dashboard?.schedule]);

  const paymentByDate = useMemo(() => {
    const map = new Map<string, CocaDashboard["payments"][number]>();
    dashboard?.payments.forEach((payment) => {
      const key = brazilDateKey(payment.paidAt);
      if (!map.has(key)) map.set(key, payment);
    });
    return map;
  }, [dashboard?.payments]);

  const selectedSchedule = selectedDate ? scheduleByDate.get(selectedDate) : undefined;
  const selectedPayment = selectedDate ? paymentByDate.get(selectedDate) : undefined;
  const currentMonthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(month);
  const today = dashboard?.today ?? dateKey(new Date().toISOString());
  const participantOptions = members.filter((member) => !dashboard?.order.some((item) => item.memberId === member.id));
  const draftChanged = dashboard ? orderDraft.join(",") !== dashboard.order.map((item) => item.memberId).join(",") : false;

  const moveOrder = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= orderDraft.length) return;
    setOrderDraft((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const submitPayment = async () => {
    if (!dashboard) return;
    const selectedPayer = payerId || dashboard.current.memberId;
    const outOfTurn = selectedPayer !== dashboard.current.memberId;
    await runProtected(cocaPaymentRequest(selectedPayer, paymentDate, paymentNote, outOfTurn), "Pagamento registrado e a vez avançou.");
    setPaymentOpen(false);
    setPaymentNote("");
    setPaymentDate(localDateTimeValue());
    setPayerId("");
  };

  const openPaymentForDate = (date: string) => {
    setPaymentDate(`${date}T12:00`);
    setPayerId(selectedPayment?.memberId ?? dashboard?.current.memberId ?? "");
    setPaymentNote("");
    setPaymentOpen(true);
  };

  const deletePayment = async (paymentId: string) => {
    if (!window.confirm("Excluir este registro de pagamento? A confirmação facial será exigida.")) return;
    await runProtected(cocaPaymentDeleteRequest(paymentId), "Registro de pagamento excluído.");
    if (selectedPayment?.id === paymentId) setSelectedDate("");
  };

  const submitSchedule = async () => {
    if (!selectedDates.length) return;
    const request = cocaScheduleCreateRequest(selectedDates, scheduleNote);
    await runProtected(request, `${selectedDates.length} visitas adicionadas à agenda em ordem de data.`);
    setScheduleOpen(false);
    setSelectingDates(false);
    setSelectedDates([]);
    setScheduleNote("");
  };

  const setCurrentMember = async (memberId: string) => {
    if (!dashboard) return;
    const request = cocaSetCurrentRequest(memberId, orderDraft);
    await runProtected(request, `${dashboard.order.find((item) => item.memberId === memberId)?.name ?? "Responsável"} agora está na vez.`);
    setCurrentMemberOpen(false);
  };

  const saveOrder = async () => {
    const request = cocaReorderRequest(orderDraft);
    await runProtected(request, "A ordem do rodízio foi atualizada.");
  };

  if (loading && !dashboard) {
    return <div data-coca-loading="true" role="status" aria-busy="true" className="flex min-h-[calc(100dvh-8rem)] w-full items-center justify-center px-6 text-center text-sm text-gray-500"><span className="inline-flex items-center"><RefreshCw className="mr-2 size-4 animate-spin" /> Carregando a Coca da Vez...</span></div>;
  }

  return (
    <div className="min-w-0 w-full space-y-6">
      <PageHeader title="Coca da Vez" description="O rodízio oficial da salgadaria." actions={<Button variant="secondary" leadingIcon={<RefreshCw className="size-4" />} onClick={() => void refresh()}>Atualizar</Button>} />
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      {dashboard && (
        <>
          <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Card className="flex min-h-40 flex-col overflow-hidden border-emerald-200 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-white shadow-lg sm:col-span-2 lg:col-span-1">
              <CardContent className="flex flex-1 flex-col justify-between gap-5 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-200/75">Quem paga agora</p><h2 className="mt-2 break-words text-xl font-bold sm:text-2xl">{dashboard.current.name}</h2><p className="mt-1 text-sm text-emerald-100/70">Responsável pela próxima Coca</p><button type="button" className="mt-2 min-h-9 rounded-md border border-emerald-200/70 bg-emerald-950/50 px-3 text-sm font-semibold text-white transition hover:bg-emerald-800 active:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-50" disabled={saving} onClick={() => setCurrentMemberOpen(true)}>Alterar responsável</button></div><Avatar name={dashboard.current.name} src={dashboard.current.photo} size="lg" className="shrink-0 bg-white/15 text-white ring-white/20" /></div>
                <Button fullWidth className="bg-emerald-400 text-emerald-950 hover:bg-emerald-300" leadingIcon={<ClipboardCheck className="size-5" />} onClick={() => { setPayerId(dashboard.current.memberId); setPaymentOpen(true); }}>Registrar pagamento</Button>
              </CardContent>
            </Card>
            <Card className="flex min-h-40 flex-col"><CardContent className="flex flex-1 flex-col p-5"><p className="text-xs font-bold uppercase tracking-wide text-gray-400">Último pagamento</p>{dashboard.payments[0] ? <div className="mt-4 flex items-center gap-3"><Avatar name={dashboard.payments[0].memberName} src={dashboard.payments[0].memberPhoto} /><div className="min-w-0"><p className="break-words font-bold text-gray-950">{dashboard.payments[0].memberName}</p><p className="mt-1 text-sm text-gray-500">{formatDate(dashboard.payments[0].paidAt)}</p></div></div> : <p className="mt-4 text-sm text-gray-500">Nenhum pagamento registrado ainda.</p>}</CardContent></Card>
            <Card className="flex min-h-40 flex-col"><CardContent className="flex flex-1 flex-col p-5"><p className="text-xs font-bold uppercase tracking-wide text-gray-400">Próximo da fila</p><div className="mt-4 flex items-center gap-3"><Avatar name={dashboard.next.name} src={dashboard.next.photo} /><div className="min-w-0"><p className="break-words font-bold text-gray-950">{dashboard.next.name}</p><p className="mt-1 text-sm text-gray-500">Depois de {dashboard.current.name}</p></div></div></CardContent></Card>
          </section>

          <Card>
            <CardContent className="space-y-5 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-gray-950">Agenda da Coca</h2><p className="mt-1 text-sm text-gray-500">Selecione várias datas; os responsáveis seguem a fila na ordem do calendário.</p></div><Button size="sm" leadingIcon={<Plus className="size-4" />} onClick={() => { setSelectingDates(true); setSelectedDates([]); }}>Selecionar dias</Button></div>
              <div className="flex items-center justify-between"><Button variant="ghost" size="sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Mês anterior"><ChevronLeft className="size-5" /></Button><h3 className="text-base font-bold capitalize text-gray-950">{currentMonthLabel}</h3><Button variant="ghost" size="sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Próximo mês"><ChevronRight className="size-5" /></Button></div>
              <div className="grid min-w-0 grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wide text-gray-400 sm:gap-2">
                {["D", "S", "T", "Q", "Q", "S", "S"].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}
                {monthData.cells.map((day, index) => {
                  const date = day ? `${monthData.year}-${String(monthData.monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : `empty-${index}`;
                  const item = day ? scheduleByDate.get(date) : undefined;
                  const payment = day ? paymentByDate.get(date) : undefined;
                  const chosen = selectedDates.includes(date);
                  const forecast = day && dashboard ? forecastCocaMember(date, today, dashboard.order, dashboard.currentPosition, dashboard.schedule) : null;
                  const person = forecast ? members.find((member) => member.id === forecast.memberId) : null;
                  const statusClass = payment
                    ? "border-2 border-emerald-600 bg-emerald-100 text-emerald-950 shadow-sm"
                    : chosen
                      ? "bg-emerald-600 text-white"
                      : date === today
                        ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-300"
                        : date < today
                          ? "bg-gray-100 text-gray-400"
                          : item
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-gray-50 text-gray-700";
                  return <button type="button" key={date} disabled={!day} aria-label={day ? `${formatDate(date)}${payment ? `, pagamento confirmado por ${payment.memberName}` : item ? ", visita agendada" : ", sem agendamento"}${!payment && item && forecast ? `, ${forecast.name}` : ""}` : undefined} title={payment ? `Coca paga por ${payment.memberName}` : item ? "Visita agendada" : "Sem visita agendada"} onClick={() => { if (!day) return; setSelectedDate(date); if (selectingDates && !item && !payment) setSelectedDates((dates) => dates.includes(date) ? dates.filter((value) => value !== date) : [...dates, date].sort()); }} className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1 text-xs transition ${!day ? "bg-transparent" : statusClass} ${selectedDate === date ? "ring-2 ring-emerald-500" : ""}`}><span>{day}</span>{payment ? <MoneyBillIcon className="h-7 w-10 text-emerald-600" /> : <CocaCalendarAvatar item={item} forecast={forecast} photo={person?.foto}/>} {item && !payment && <span className="size-1 rounded-full bg-emerald-600" />}</button>;
                })}
              </div>
              {selectingDates && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-3"><span className="text-sm font-medium text-emerald-900">{selectedDates.length} dia(s) selecionado(s)</span><div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => { setSelectingDates(false); setSelectedDates([]); }}>Cancelar</Button><Button size="sm" disabled={!selectedDates.length} onClick={() => setScheduleOpen(true)}>Agendar em lote</Button></div></div>}
              <div className="flex flex-wrap gap-4 text-xs text-gray-500"><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-500" /> Visita agendada (com avatar)</span><span className="flex items-center gap-2"><MoneyBillIcon className="h-4 w-6 text-emerald-600" /> Coca paga</span><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-gray-400" /> Data passada</span><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-300 ring-2 ring-emerald-100" /> Hoje</span></div>
              {selectedDate && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/70 p-4"><div className="min-w-0"><p className="break-words text-sm font-bold text-gray-950">{formatDate(selectedDate)} · {selectedPayment ? `${selectedPayment.memberName} pagou` : forecastCocaMember(selectedDate, today, dashboard.order, dashboard.currentPosition, dashboard.schedule)?.name ?? "Sem previsão histórica"}</p><p className="text-xs text-gray-500">{selectedPayment ? `Pagamento confirmado em ${formatDateTime(selectedPayment.paidAt)}${selectedPayment.note ? ` · ${selectedPayment.note}` : ""}` : selectedSchedule ? selectedSchedule.note || "Visita agendada" : "Simulação: nenhuma visita agendada."}</p></div><div className="flex flex-wrap gap-2">{!selectedPayment && <Button size="sm" leadingIcon={<ClipboardCheck className="size-4" />} onClick={() => openPaymentForDate(selectedDate)}>Registrar pagador</Button>}{selectedPayment && <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" disabled={saving} leadingIcon={<Trash2 className="size-4" />} onClick={() => void deletePayment(selectedPayment.id).catch(() => undefined)}>Excluir pagamento</Button>}{selectedSchedule && !selectedPayment && <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" leadingIcon={<Trash2 className="size-4" />} onClick={() => { if (!window.confirm("Remover esta marcação da agenda? O histórico de pagamentos será mantido.")) return; const request = cocaScheduleDeleteRequest(selectedSchedule.id); void runProtected(request, "Data removida da agenda.").then(() => setSelectedDate("")).catch(() => undefined); }}>Remover marcação</Button>}</div></div>}
            </CardContent>
          </Card>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
            <Card><CardContent className="space-y-4 p-4 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-gray-950">Ordem do rodízio</h2><p className="mt-1 text-sm text-gray-500">A ordem é global e compartilhada entre todos.</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" leadingIcon={<Users className="size-4" />} onClick={() => setParticipantOpen(true)}>Participantes</Button><Button size="sm" leadingIcon={<Save className="size-4" />} disabled={!draftChanged} loading={saving} onClick={() => void saveOrder().catch(() => undefined)}>Salvar ordem</Button></div></div>{orderDraft.map((memberId, index) => { const item = dashboard.order.find((candidate) => candidate.memberId === memberId); if (!item) return null; return <div key={memberId} className={`flex items-center gap-2 rounded-xl border p-2.5 sm:gap-3 sm:p-3 ${item.isCurrent ? "border-emerald-200 bg-emerald-50/60" : "border-gray-100 bg-white"}`}><GripVertical className="size-4 shrink-0 text-gray-300" /><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-600">{index + 1}</span><Avatar name={item.name} src={item.photo} size="sm" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-gray-950">{item.name}</p>{item.isCurrent && <p className="text-xs text-emerald-700">Paga agora</p>}</div><div className="flex shrink-0 gap-0.5"><Button variant="ghost" size="sm" onClick={() => moveOrder(index, -1)} disabled={index === 0 || saving} aria-label={`Mover ${item.name} para cima`}><ArrowLeft className="size-4" /></Button><Button variant="ghost" size="sm" onClick={() => moveOrder(index, 1)} disabled={index === orderDraft.length - 1 || saving} aria-label={`Mover ${item.name} para baixo`}><ArrowRight className="size-4" /></Button></div></div>; })}</CardContent></Card>
            <Card><CardContent className="space-y-4 p-4 sm:p-6"><div><h2 className="font-bold text-gray-950">Histórico da Coca</h2><p className="mt-1 text-sm text-gray-500">Registros mais recentes primeiro.</p></div>{dashboard.payments.length === 0 ? <EmptyState icon={History} title="Nenhum pagamento ainda" description="O primeiro registro aparecerá aqui." /> : <div className="space-y-3">{dashboard.payments.slice(0, 8).map((payment) => <div key={payment.id} className="flex items-start gap-3 border-b border-gray-100 pb-3 last:border-0"><Avatar name={payment.memberName} src={payment.memberPhoto} size="sm" /><div className="min-w-0 flex-1"><p className="text-sm font-bold text-gray-950">{payment.memberName}</p><p className="text-xs text-gray-500">{formatDateTime(payment.paidAt)} · lançado por {payment.recordedByName}</p>{payment.note && <p className="mt-1 text-xs text-gray-600">{payment.note}</p>}</div><Check className="size-4 shrink-0 text-emerald-600" /><Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" disabled={saving} aria-label={`Excluir pagamento de ${payment.memberName}`} onClick={() => void deletePayment(payment.id).catch(() => undefined)}><Trash2 className="size-4" /></Button></div>)}</div>}</CardContent></Card>
          </div>
        </>
      )}

      <Modal open={paymentOpen} onOpenChange={setPaymentOpen} title="Registrar pagamento" description={`A vez atual é de ${dashboard?.current.name ?? ""}. A confirmação facial será exigida antes de salvar.`}>
        <div className="space-y-4"><label className="block text-sm font-semibold text-gray-700">Quem pagou<select value={payerId || dashboard?.current.memberId} onChange={(event) => setPayerId(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm">{dashboard?.order.map((item) => <option key={item.memberId} value={item.memberId}>{item.name}{item.memberId === dashboard.current.memberId ? " · vez atual" : ""}</option>)}</select></label>{payerId !== dashboard?.current.memberId && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">Este lançamento é fora da vez atual e avançará o rodízio a partir de quem efetivamente pagou.</p>}<label className="block text-sm font-semibold text-gray-700">Data e horário<input type="datetime-local" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm" /></label><label className="block text-sm font-semibold text-gray-700">Observação <span className="font-normal text-gray-400">(opcional)</span><textarea value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm" placeholder="Ex.: Coca paga na visita de hoje" /></label><div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setPaymentOpen(false)}>Cancelar</Button><Button loading={saving} leadingIcon={<ClipboardCheck className="size-4" />} onClick={() => void submitPayment().catch(() => undefined)}>Confirmar com facial</Button></div></div>
      </Modal>

      <Modal open={scheduleOpen} onOpenChange={setScheduleOpen} title={`Agendar ${selectedDates.length} visitas`} description="As visitas serão salvas juntas e ordenadas pelas datas selecionadas. Os responsáveis seguirão a ordem atual do rodízio.">
        <div className="space-y-4"><div className="flex flex-wrap gap-2">{selectedDates.map((date) => <span key={date} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">{formatDate(date)}</span>)}</div><label className="block text-sm font-semibold text-gray-700">Observação <span className="font-normal text-gray-400">(opcional)</span><textarea value={scheduleNote} onChange={(event) => setScheduleNote(event.target.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm" /></label><div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button variant="secondary" onClick={() => setScheduleOpen(false)}>Cancelar</Button><Button loading={saving} leadingIcon={<CalendarDays className="size-4" />} onClick={() => void submitSchedule().catch(() => undefined)}>Confirmar com facial</Button></div></div>
      </Modal>

      <Modal open={currentMemberOpen} onOpenChange={setCurrentMemberOpen} title="Alterar quem está na vez" description="A pessoa escolhida será movida para o início da fila. A mudança exige confirmação facial.">
        <div className="space-y-2">{dashboard?.order.map((member) => <Button key={member.memberId} variant={member.memberId === dashboard.current.memberId ? "secondary" : "ghost"} fullWidth disabled={member.memberId === dashboard.current.memberId || saving} onClick={() => void setCurrentMember(member.memberId).catch(() => undefined)}>{member.name}{member.memberId === dashboard.current.memberId ? " · atual" : ""}</Button>)}</div>
      </Modal>

      <Modal open={participantOpen} onOpenChange={setParticipantOpen} title="Participantes da Coca" description="Adicionar ou remover alguém altera a fila global e exige confirmação facial.">
        <div className="space-y-4">{participantOptions.length > 0 ? <div className="flex gap-2"><select value={participantId} onChange={(event) => setParticipantId(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2.5 text-sm"><option value="">Escolha um membro...</option>{participantOptions.map((member) => <option key={member.id} value={member.id}>{member.nome}</option>)}</select><Button disabled={!participantId} loading={saving} onClick={() => { if (!participantId) return; const request = cocaParticipantRequest("COCA_ADD_PARTICIPANT", participantId); void runProtected(request, "Participante adicionado à fila.").then(() => setParticipantId("")).catch(() => undefined); }}>Adicionar</Button></div> : <p className="text-sm text-gray-500">Todos os membros ativos já participam.</p>}<div className="divide-y divide-gray-100 rounded-xl border border-gray-100">{dashboard?.order.map((item) => <div key={item.memberId} className="flex items-center gap-3 p-3"><Avatar name={item.name} src={item.photo} size="sm" /><span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">{item.name}</span><Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" disabled={(dashboard?.order.length ?? 0) <= 1} leadingIcon={<Trash2 className="size-4" />} onClick={() => { const request = cocaParticipantRequest("COCA_REMOVE_PARTICIPANT", item.memberId); void runProtected(request, "Participante removido da fila.").catch(() => undefined); }}>Remover</Button></div>)}</div></div>
      </Modal>
    </div>
  );
}
