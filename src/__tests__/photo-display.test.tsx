// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CurrentStatusCard } from "../components/features/CurrentStatusCard";
import { InteractiveSelector } from "../components/features/InteractiveSelector";
import { UpdateItem } from "../components/features/UpdateItem";
import type { UpdatePhotoView } from "../services/updatePhotoReadService";
import type { Member, Update } from "../types";

const member: Member = { id: "member-1", nome: "Olavo", foto: null, createdAt: "2026-11-09T10:00:00Z" };
const update: Update = { id: "update-1", membroId: member.id, tipo: "Aviso", aula: "", sala: "", local: "Faculdade", descricao: "Foto de hoje", dataHora: "2026-11-09T10:00:00Z", createdAt: "2026-11-09T10:00:00Z" };
const photo: UpdatePhotoView = { id: "photo-1", updateId: update.id, memberId: member.id, storagePath: "private/full.jpg", thumbnailPath: "private/thumb.jpg", thumbnailUrl: "https://example.test/signed-thumbnail", imageUrl: "https://example.test/signed-full" };
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("visualização de fotos vinculadas", () => {
  it("mostra miniatura no card atual somente quando o ID corresponde", () => {
    const snapshot = { update, aula: "", sala: "", local: update.local };
    const withPhoto = renderToStaticMarkup(<CurrentStatusCard snapshot={snapshot} member={member} photo={photo} onViewPhoto={() => {}} onNewUpdate={() => {}} onCopy={() => {}} />);
    expect(withPhoto).toContain("Ampliar foto");
    expect(withPhoto).toContain(photo.thumbnailUrl);
    const wrong = renderToStaticMarkup(<CurrentStatusCard snapshot={snapshot} member={member} photo={{ ...photo, updateId: "another" }} onViewPhoto={() => {}} onNewUpdate={() => {}} onCopy={() => {}} />);
    expect(wrong).not.toContain("Ampliar foto");
  });

  it("oferece Ver foto no histórico apenas se houver fotografia, sem miniatura", () => {
    const withPhoto = renderToStaticMarkup(<UpdateItem update={update} member={member} photo={photo} onViewPhoto={() => {}} />);
    expect(withPhoto).toContain("Ver foto");
    expect(withPhoto).not.toContain(photo.thumbnailUrl);
    const without = renderToStaticMarkup(<UpdateItem update={update} member={member} onViewPhoto={() => {}} />);
    expect(without).not.toContain("Ver foto");
  });

  it("deixa a galeria vazia sem área reservada", async () => {
    await act(async () => root.render(<InteractiveSelector options={[]} onOpen={() => {}} />));
    expect(container.innerHTML).toBe("");
  });

  it("permite seleção por teclado e abre apenas a foto escolhida", async () => {
    const open = vi.fn();
    const options = [
      { id: "first", title: "Primeira", image: "data:image/png;base64,AA==", meta: "Hoje", type: "Aviso" as const },
      { id: "second", title: "Segunda", image: "data:image/png;base64,AA==", meta: "Ontem", type: "Aula" as const },
    ];
    await act(async () => root.render(<InteractiveSelector options={options} onOpen={open} />));
    const group = container.querySelector('[role="radiogroup"]')!;
    await act(async () => group.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })));
    const radios = container.querySelectorAll('[role="radio"]');
    expect(radios[1].getAttribute("aria-checked")).toBe("true");
    await act(async () => (radios[1] as HTMLButtonElement).click());
    expect(open).toHaveBeenCalledWith("second");
  });

  it("limita a galeria a cinco opções e pausa a rotação durante o foco", async () => {
    vi.useFakeTimers();
    const options = Array.from({ length: 5 }, (_, index) => ({ id: String(index), title: `Foto ${index}`, image: "data:image/png;base64,AA==", meta: "Hoje", type: "Aviso" as const }));
    await act(async () => root.render(<InteractiveSelector options={options} onOpen={() => {}} />));
    const radios = container.querySelectorAll('[role="radio"]');
    expect(radios).toHaveLength(5);
    await act(async () => { vi.advanceTimersByTime(8_000); });
    expect(radios[1].getAttribute("aria-checked")).toBe("true");
    await act(async () => { (radios[1] as HTMLButtonElement).focus(); });
    await act(async () => { vi.advanceTimersByTime(16_000); });
    expect(radios[1].getAttribute("aria-checked")).toBe("true");
  });
});
