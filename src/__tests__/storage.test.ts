import { describe, expect, it } from "vitest";

import { createInitialState } from "../data/initialData";
import {
  loadAppState,
  normalizeAppState,
  saveAppState,
  type StorageLike,
} from "../data/storage";
import { makeUpdate, makeWarning } from "./fixtures";

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

describe("versioned persistence", () => {
  it("seeds the four required members only once", () => {
    const storage = memoryStorage();
    const initial = loadAppState(storage, new Date("2026-08-28T12:00:00.000Z"));
    expect(initial.members.map((member) => member.nome)).toEqual([
      "Olavo Piloto Groto",
      "Enzo Movimento",
      "Julliano AutoSom",
      "Vinicim Minoria",
    ]);

    expect(saveAppState(initial, storage)).toBe(true);
    expect(loadAppState(storage).members).toHaveLength(4);
  });

  it("restores updates, warnings and photos after a reload", () => {
    const storage = memoryStorage();
    const state = createInitialState(new Date("2026-08-28T12:00:00.000Z"));
    state.members[0].foto = "data:image/jpeg;base64,photo";
    state.updates.push(
      makeUpdate({
        id: "saved-update",
        membroId: state.members[0].id,
        dataHora: "2026-08-28T19:32:00.000Z",
      }),
    );
    state.warnings.push(
      makeWarning({
        id: "saved-warning",
        membroId: state.members[1].id,
        aplicadoPor: state.members[0].id,
        dataHora: "2026-08-28T20:00:00.000Z",
      }),
    );

    saveAppState(state, storage);
    const restored = loadAppState(storage);

    expect(restored.members[0].foto).toBe("data:image/jpeg;base64,photo");
    expect(restored.updates.map((update) => update.id)).toEqual(["saved-update"]);
    expect(restored.warnings.map((warning) => warning.id)).toEqual(["saved-warning"]);
  });

  it("recovers safely from malformed or orphaned records", () => {
    const normalized = normalizeAppState({
      members: [{ id: "custom", nome: "Pessoa", createdAt: "invalid" }],
      updates: [{ id: "orphan", membroId: "missing", tipo: "Aula" }],
      warnings: [{ id: "orphan-warning", membroId: "missing", aplicadoPor: "custom" }],
    });

    expect(normalized.members).toHaveLength(5);
    expect(normalized.updates).toEqual([]);
    expect(normalized.warnings).toEqual([]);
  });
});
