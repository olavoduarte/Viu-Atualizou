import type { AppState, Member } from "../types";

export const INITIAL_MEMBER_NAMES = [
  "Olavo Piloto Groto",
  "Enzo Movimento",
  "Julliano AutoSom",
  "Vinicim Minoria",
] as const;

const INITIAL_MEMBER_IDS = [
  "olavo-piloto-groto",
  "enzo-movimento",
  "julliano-autosom",
  "vinicim-minoria",
] as const;

const INITIAL_MEMBER_EMAILS = [
  "olavo@viuliberou.com.br",
  "enzo@viuliberou.com.br",
  "julliano@viuliberou.com.br",
  "vinicim@viuliberou.com.br",
] as const;

export function createInitialMembers(
  createdAt = new Date().toISOString(),
): Member[] {
  return INITIAL_MEMBER_NAMES.map((nome, index) => ({
    id: INITIAL_MEMBER_IDS[index],
    nome,
    foto: null,
    email: INITIAL_MEMBER_EMAILS[index],
    role: index === 0 ? "admin" : "member",
    facialRegistered: false,
    facialRegisteredAt: null,
    createdAt,
  }));
}

export const INITIAL_MEMBERS: ReadonlyArray<Member> = createInitialMembers(
  "2026-08-28T00:00:00.000Z",
);

export function createInitialState(now = new Date()): AppState {
  return {
    members: createInitialMembers(now.toISOString()),
    updates: [],
    warnings: [],
  };
}
