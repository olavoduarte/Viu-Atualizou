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
  /** Initial email is only an attribute; the stable identity is authUserId/id. */
  email?: string;
  authUserId?: string | null;
  role?: "admin" | "member";
  facialRegistered?: boolean;
  facialRegisteredAt?: string | null;
  createdAt: string;
  updatedAt?: string;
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
    "tipo" | "aula" | "sala" | "local" | "descricao" | "dataHora"
  >
>;

export interface WarningDraft {
  /** Target member. The actor always comes from the authenticated session. */
  membroId: string;
  motivo: string;
  dataHora?: string;
}

export type WarningChanges = Partial<
  Pick<Warning, "membroId" | "motivo" | "dataHora">
>;

export type SensitiveAction =
  | "CREATE_UPDATE"
  | "UPDATE_UPDATE"
  | "DELETE_UPDATE"
  | "ADD_WARNING"
  | "DELETE_WARNING"
  | "UPDATE_MEMBER_PHOTO"
  | "COCA_REGISTER_PAYMENT"
  | "COCA_DELETE_PAYMENT"
  | "COCA_REORDER"
  | "COCA_ADD_PARTICIPANT"
  | "COCA_REMOVE_PARTICIPANT"
  | "COCA_SCHEDULE_CREATE"
  | "COCA_SCHEDULE_DELETE";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };
export type SensitivePayload = Record<string, JsonValue>;

export interface FaceVerificationRequest {
  action: SensitiveAction;
  payload: SensitivePayload;
}

export interface FaceVerificationProof {
  token: string;
  expiresAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  memberId: string;
  action: SensitiveAction | "REGISTER_FACE" | "REREGISTER_FACE" | "LEGACY_IMPORT";
  entity: string;
  entityId: string | null;
  facialVerified: boolean;
  createdAt: string;
}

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
