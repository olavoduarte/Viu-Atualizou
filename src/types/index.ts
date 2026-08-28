export const UPDATE_TYPES = [
  "Aula",
  "Sala",
  "Localização",
  "Lanchonete",
  "Intervalo",
  "Aula cancelada",
  "Indo embora",
  "Aviso",
  "Outro",
] as const;

export type UpdateType = (typeof UPDATE_TYPES)[number];

export interface Member {
  id: string;
  nome: string;
  foto: string | null;
  createdAt: string;
}

export interface Update {
  id: string;
  membroId: string;
  tipo: UpdateType;
  aula: string;
  sala: string;
  local: string;
  descricao: string;
  dataHora: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Warning {
  id: string;
  membroId: string;
  /** Member id of the person who applied the warning. */
  aplicadoPor: string;
  motivo: string;
  dataHora: string;
  createdAt: string;
}

export interface AppState {
  members: Member[];
  updates: Update[];
  warnings: Warning[];
}

export interface PersistedAppState {
  version: number;
  data: AppState;
}

export interface UpdateDraft {
  membroId: string;
  tipo: UpdateType;
  aula?: string;
  sala?: string;
  local?: string;
  descricao?: string;
  dataHora?: string;
}

export type UpdateChanges = Partial<
  Pick<
    Update,
    "membroId" | "tipo" | "aula" | "sala" | "local" | "descricao" | "dataHora"
  >
>;

export interface WarningDraft {
  membroId: string;
  aplicadoPor: string;
  motivo: string;
  dataHora?: string;
}

export type WarningChanges = Partial<
  Pick<Warning, "membroId" | "aplicadoPor" | "motivo" | "dataHora">
>;

export interface MemberStats {
  memberId: string;
  totalAtualizacoes: number;
  totalAdvertencias: number;
  ultimaAtualizacao: Update | null;
}

export interface RankedMember extends Member, MemberStats {
  posicao: number;
}

export interface RoomHistoryEntry {
  updateId: string;
  membroId: string;
  sala: string;
  dataHora: string;
}

export interface CurrentSnapshot {
  update: Update | null;
  aula: string;
  sala: string;
  local: string;
}

export interface UpdateFilters {
  membroId?: string;
  tipo?: UpdateType;
  /** A local calendar date in YYYY-MM-DD format. */
  data?: string;
  /** Inclusive local calendar date in YYYY-MM-DD format. */
  de?: string;
  /** Inclusive local calendar date in YYYY-MM-DD format. */
  ate?: string;
  aula?: string;
  busca?: string;
}

export interface MemberMonthlyStats {
  member: Member;
  totalAtualizacoes: number;
  totalAdvertencias: number;
}

export interface MonthlyStats {
  monthKey: string;
  label: string;
  totalAtualizacoes: number;
  totalAdvertencias: number;
  porMembro: MemberMonthlyStats[];
  membroQueMaisAtualizou: MemberMonthlyStats | null;
  membroComMaisAdvertencias: MemberMonthlyStats | null;
}
