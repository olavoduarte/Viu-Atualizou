import type { Member, Update, Warning } from "../types";

export function makeMember(id: string, nome: string): Member {
  return {
    id,
    nome,
    foto: null,
    createdAt: "2026-08-01T12:00:00.000Z",
  };
}

type UpdateFixture = Pick<Update, "id" | "membroId" | "dataHora"> &
  Partial<Omit<Update, "id" | "membroId" | "dataHora">>;

export function makeUpdate(overrides: UpdateFixture): Update {
  return {
    tipo: "Outro",
    aula: "",
    sala: "",
    local: "",
    descricao: "",
    createdAt: overrides.dataHora,
    ...overrides,
  };
}

type WarningFixture = Pick<Warning, "id" | "membroId" | "dataHora"> &
  Partial<Omit<Warning, "id" | "membroId" | "dataHora">>;

export function makeWarning(overrides: WarningFixture): Warning {
  return {
    aplicadoPor: "aplicador",
    motivo: "Motivo de teste",
    createdAt: overrides.dataHora,
    ...overrides,
  };
}

export function localIso(day: number, hour: number, minute = 0): string {
  return new Date(2026, 7, day, hour, minute).toISOString();
}
