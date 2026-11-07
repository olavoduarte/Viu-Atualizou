import type {
  AppState,
  CurrentSnapshot,
  Member,
  MemberMonthlyStats,
  MemberStats,
  MonthlyStats,
  RankedMember,
  RoomHistoryEntry,
  Update,
  UpdateFilters,
  Warning,
} from "../types";
import {
  formatMonthLabel,
  toLocalDateKey,
  toLocalMonthKey,
  toValidDate,
} from "./date";

function timestamp(value: string): number {
  return toValidDate(value)?.getTime() ?? 0;
}

/**
 * Pontuação acumulada antes do histórico atualmente armazenado no sistema.
 * Não são registros de atividade: servem apenas como saldo inicial do ranking.
 */
const INITIAL_MEMBER_SCORES: Record<string, { atualizacoes: number; advertencias: number }> = {
  "julliano autosom": { atualizacoes: 5, advertencias: 5 },
  "olavo piloto groto": { atualizacoes: 17, advertencias: 4 },
  "enzo movimento": { atualizacoes: 25, advertencias: 5 },
  "vinicim minoria": { atualizacoes: 6, advertencias: 7 },
};

function initialScoreFor(memberName: string): { atualizacoes: number; advertencias: number } {
  const key = memberName.trim().toLocaleLowerCase("pt-BR");
  return INITIAL_MEMBER_SCORES[key] ?? { atualizacoes: 0, advertencias: 0 };
}

export function sortUpdatesNewest(updates: Update[]): Update[] {
  return [...updates].sort(
    (left, right) =>
      timestamp(right.dataHora) - timestamp(left.dataHora) ||
      timestamp(right.createdAt) - timestamp(left.createdAt),
  );
}

export function sortUpdatesByCreation(updates: Update[]): Update[] {
  return updates
    .map((update, index) => ({ update, index }))
    .sort(
      (left, right) =>
        timestamp(right.update.createdAt) - timestamp(left.update.createdAt) ||
        timestamp(right.update.dataHora) - timestamp(left.update.dataHora) ||
        right.index - left.index,
    )
    .map(({ update }) => update);
}

export function getCurrentUpdate(updates: Update[]): Update | null {
  return sortUpdatesByCreation(updates)[0] ?? null;
}

function latestPopulatedValue(
  updates: Update[],
  field: "aula" | "sala" | "local",
): string {
  return sortUpdatesByCreation(updates).find((update) => update[field].trim())?.[
    field
  ] ?? "";
}

export function getCurrentSnapshot(updates: Update[]): CurrentSnapshot {
  return {
    update: getCurrentUpdate(updates),
    aula: latestPopulatedValue(updates, "aula"),
    sala: latestPopulatedValue(updates, "sala"),
    local: latestPopulatedValue(updates, "local"),
  };
}

export function getRoomHistory(updates: Update[]): RoomHistoryEntry[] {
  return sortUpdatesByCreation(updates)
    .filter((update) => update.sala.trim().length > 0)
    .map((update) => ({
      updateId: update.id,
      membroId: update.membroId,
      sala: update.sala,
      dataHora: update.dataHora,
    }));
}

export function getMemberStats(
  memberId: string,
  updates: Update[],
  warnings: Warning[],
  memberName?: string,
): MemberStats {
  const memberUpdates = updates.filter((update) => update.membroId === memberId);
  const initial = memberName
    ? initialScoreFor(memberName)
    : { atualizacoes: 0, advertencias: 0 };
  return {
    memberId,
    totalAtualizacoes: initial.atualizacoes + memberUpdates.length,
    totalAdvertencias: warnings.filter((warning) => warning.membroId === memberId)
      .length + initial.advertencias,
    ultimaAtualizacao: getCurrentUpdate(memberUpdates),
  };
}

export function getRanking(
  members: Member[],
  updates: Update[],
  warnings: Warning[],
): RankedMember[] {
  const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
  return members
    .map((member) => ({ ...member, ...getMemberStats(member.id, updates, warnings, member.nome) }))
    .sort(
      (left, right) =>
        right.totalAtualizacoes - left.totalAtualizacoes ||
        left.totalAdvertencias - right.totalAdvertencias ||
        collator.compare(left.nome, right.nome),
    )
    .map((member, index) => ({ ...member, posicao: index + 1 }));
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export function filterUpdates(
  updates: Update[],
  filters: UpdateFilters,
  members: Member[] = [],
): Update[] {
  const memberNames = new Map(members.map((member) => [member.id, member.nome]));
  const aulaFilter = normalizeSearch(filters.aula ?? "");
  const search = normalizeSearch(filters.busca ?? "");

  return sortUpdatesNewest(updates).filter((update) => {
    const dateKey = toLocalDateKey(update.dataHora);
    if (filters.membroId && update.membroId !== filters.membroId) return false;
    if (filters.tipo && update.tipo !== filters.tipo) return false;
    if (filters.data && dateKey !== filters.data) return false;
    if (filters.de && dateKey < filters.de) return false;
    if (filters.ate && dateKey > filters.ate) return false;
    if (aulaFilter && !normalizeSearch(update.aula).includes(aulaFilter)) return false;

    if (search) {
      const haystack = normalizeSearch(
        [
          memberNames.get(update.membroId) ?? "",
          update.tipo,
          update.aula,
          update.sala,
          update.local,
          update.descricao,
        ].join(" "),
      );
      if (!haystack.includes(search)) return false;
    }

    return true;
  });
}

export function getMonthlyStats(
  members: Member[],
  updates: Update[],
  warnings: Warning[],
  referenceDate: Date = new Date(),
): MonthlyStats {
  const monthKey = toLocalMonthKey(referenceDate);
  const monthlyUpdates = updates.filter(
    (update) => toLocalMonthKey(update.dataHora) === monthKey,
  );
  const monthlyWarnings = warnings.filter(
    (warning) => toLocalMonthKey(warning.dataHora) === monthKey,
  );
  const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

  const porMembro: MemberMonthlyStats[] = members
    .map((member) => ({
      member,
      totalAtualizacoes: monthlyUpdates.filter(
        (update) => update.membroId === member.id,
      ).length,
      totalAdvertencias: monthlyWarnings.filter(
        (warning) => warning.membroId === member.id,
      ).length,
    }))
    .sort(
      (left, right) =>
        right.totalAtualizacoes - left.totalAtualizacoes ||
        left.totalAdvertencias - right.totalAdvertencias ||
        collator.compare(left.member.nome, right.member.nome),
    );

  const warningRanking = [...porMembro].sort(
    (left, right) =>
      right.totalAdvertencias - left.totalAdvertencias ||
      right.totalAtualizacoes - left.totalAtualizacoes ||
      collator.compare(left.member.nome, right.member.nome),
  );

  return {
    monthKey,
    label: formatMonthLabel(referenceDate),
    totalAtualizacoes: monthlyUpdates.length,
    totalAdvertencias: monthlyWarnings.length,
    porMembro,
    membroQueMaisAtualizou:
      porMembro[0]?.totalAtualizacoes > 0 ? porMembro[0] : null,
    membroComMaisAdvertencias:
      warningRanking[0]?.totalAdvertencias > 0 ? warningRanking[0] : null,
  };
}

export function selectDerivedState(state: AppState, referenceDate = new Date()) {
  return {
    currentUpdate: getCurrentUpdate(state.updates),
    currentSnapshot: getCurrentSnapshot(state.updates),
    roomHistory: getRoomHistory(state.updates),
    ranking: getRanking(state.members, state.updates, state.warnings),
    monthlyStats: getMonthlyStats(
      state.members,
      state.updates,
      state.warnings,
      referenceDate,
    ),
  };
}
