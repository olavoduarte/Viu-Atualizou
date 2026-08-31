import { createInitialMembers, createInitialState } from "./initialData";
import { UPDATE_TYPES } from "../types";
import type {
  AppState,
  Member,
  PersistedAppState,
  Update,
  UpdateType,
  Warning,
} from "../types";

export const STORAGE_KEY = "viu-atualizou:app-state";
export const STORAGE_VERSION = 2;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function nullableString(value: unknown): string | null {
  const result = stringValue(value);
  return result || null;
}

function isoDateValue(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function updateTypeValue(value: unknown): UpdateType {
  const legacyValue = value === "Localizacao" ? "Localização" : value;
  return UPDATE_TYPES.includes(legacyValue as UpdateType)
    ? (legacyValue as UpdateType)
    : "Outro";
}

function normalizeMember(value: unknown, fallbackDate: string): Member | null {
  if (!isRecord(value)) {
    return null;
  }

  const id = stringValue(value.id);
  const nome = stringValue(value.nome ?? value.name);

  if (!id || !nome) {
    return null;
  }

  return {
    id,
    nome,
    foto: nullableString(value.foto ?? value.photo),
    email: stringValue(value.email) || undefined,
    authUserId: nullableString(value.authUserId ?? value.auth_user_id),
    role: value.role === "admin" ? "admin" : "member",
    facialRegistered:
      typeof value.facialRegistered === "boolean"
        ? value.facialRegistered
        : Boolean(value.facial_registered_at),
    facialRegisteredAt: value.facialRegisteredAt || value.facial_registered_at
      ? isoDateValue(
          value.facialRegisteredAt ?? value.facial_registered_at,
          fallbackDate,
        )
      : null,
    createdAt: isoDateValue(value.createdAt, fallbackDate),
    updatedAt: value.updatedAt
      ? isoDateValue(value.updatedAt, fallbackDate)
      : undefined,
  };
}

function normalizeUpdate(value: unknown, fallbackDate: string): Update | null {
  if (!isRecord(value)) {
    return null;
  }

  const id = stringValue(value.id);
  const membroId = stringValue(value.membroId ?? value.memberId);

  if (!id || !membroId) {
    return null;
  }

  const dataHora = isoDateValue(
    value.dataHora ?? value.dateTime,
    isoDateValue(value.createdAt, fallbackDate),
  );
  const updatedAtValue = value.updatedAt
    ? isoDateValue(value.updatedAt, dataHora)
    : undefined;

  return {
    id,
    membroId,
    tipo: updateTypeValue(value.tipo ?? value.type),
    aula: stringValue(value.aula ?? value.className),
    sala: stringValue(value.sala ?? value.room),
    local: stringValue(value.local ?? value.location),
    descricao: stringValue(value.descricao ?? value.description),
    dataHora,
    createdAt: isoDateValue(value.createdAt, dataHora),
    ...(updatedAtValue ? { updatedAt: updatedAtValue } : {}),
  };
}

function normalizeWarning(value: unknown, fallbackDate: string): Warning | null {
  if (!isRecord(value)) {
    return null;
  }

  const id = stringValue(value.id);
  const membroId = stringValue(value.membroId ?? value.memberId);
  const aplicadoPor = stringValue(value.aplicadoPor ?? value.appliedBy);

  if (!id || !membroId || !aplicadoPor) {
    return null;
  }

  const dataHora = isoDateValue(
    value.dataHora ?? value.dateTime,
    isoDateValue(value.createdAt, fallbackDate),
  );

  return {
    id,
    membroId,
    aplicadoPor,
    motivo: stringValue(value.motivo ?? value.reason),
    dataHora,
    createdAt: isoDateValue(value.createdAt, dataHora),
  };
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) {
      return false;
    }
    seen.add(item.id);
    return true;
  });
}

function includeRequiredMembers(members: Member[], fallbackDate: string): Member[] {
  const requiredMembers = createInitialMembers(fallbackDate);
  const normalizedNames = new Set(members.map((member) => member.nome.toLocaleLowerCase("pt-BR")));
  const ids = new Set(members.map((member) => member.id));

  const missing = requiredMembers.filter(
    (member) =>
      !ids.has(member.id) &&
      !normalizedNames.has(member.nome.toLocaleLowerCase("pt-BR")),
  );

  const enriched = members.map((member) => {
    const required = requiredMembers.find(
      (candidate) =>
        candidate.id === member.id ||
        candidate.nome.toLocaleLowerCase("pt-BR") ===
          member.nome.toLocaleLowerCase("pt-BR"),
    );

    return required
      ? {
          ...required,
          ...member,
          email: member.email || required.email,
          role: member.role ?? required.role,
          facialRegistered: member.facialRegistered ?? false,
          facialRegisteredAt: member.facialRegisteredAt ?? null,
        }
      : member;
  });

  return [...enriched, ...missing];
}

function extractData(parsed: unknown): unknown {
  if (!isRecord(parsed)) {
    return null;
  }

  // The second branch accepts an early development format used before v1.
  if (isRecord(parsed.data)) {
    return parsed.data;
  }
  if (isRecord(parsed.state)) {
    return parsed.state;
  }
  return parsed;
}

export function normalizeAppState(rawState: unknown, now = new Date()): AppState {
  const fallbackDate = now.toISOString();
  const value = extractData(rawState);

  if (!isRecord(value)) {
    return createInitialState(now);
  }

  const rawMembers = Array.isArray(value.members) ? value.members : [];
  const members = includeRequiredMembers(
    uniqueById(
      rawMembers
        .map((member) => normalizeMember(member, fallbackDate))
        .filter((member): member is Member => member !== null),
    ),
    fallbackDate,
  );
  const memberIds = new Set(members.map((member) => member.id));

  const rawUpdates = Array.isArray(value.updates) ? value.updates : [];
  const updates = uniqueById(
    rawUpdates
      .map((update) => normalizeUpdate(update, fallbackDate))
      .filter(
        (update): update is Update =>
          update !== null && memberIds.has(update.membroId),
      ),
  );

  const rawWarnings = Array.isArray(value.warnings) ? value.warnings : [];
  const warnings = uniqueById(
    rawWarnings
      .map((warning) => normalizeWarning(warning, fallbackDate))
      .filter(
        (warning): warning is Warning =>
          warning !== null &&
          memberIds.has(warning.membroId) &&
          memberIds.has(warning.aplicadoPor),
      ),
  );

  return { members, updates, warnings };
}

export function serializeAppState(state: AppState): string {
  const payload: PersistedAppState = {
    version: STORAGE_VERSION,
    data: state,
  };
  return JSON.stringify(payload);
}

export function parseAppState(serialized: string, now = new Date()): AppState {
  return normalizeAppState(JSON.parse(serialized) as unknown, now);
}

export function getBrowserStorage(): StorageLike | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadAppState(
  storage: StorageLike | undefined = getBrowserStorage(),
  now = new Date(),
): AppState {
  if (!storage) {
    return createInitialState(now);
  }

  try {
    const stored = storage.getItem(STORAGE_KEY);
    return stored ? parseAppState(stored, now) : createInitialState(now);
  } catch {
    return createInitialState(now);
  }
}

export function saveAppState(
  state: AppState,
  storage: StorageLike | undefined = getBrowserStorage(),
): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(STORAGE_KEY, serializeAppState(state));
    return true;
  } catch {
    // Quota and privacy-mode errors must not break the UI session.
    return false;
  }
}
