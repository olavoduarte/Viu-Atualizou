import type { CurrentSnapshot, Member, RankedMember, Update } from "../types";
import { formatTime } from "./date";

export function formatStatusForClipboard(
  snapshot: CurrentSnapshot,
  member?: Member | null,
): string {
  const { update } = snapshot;
  if (!update) {
    return "📢 Viu? Atualizou.\n\nNenhuma atualização registrada.";
  }

  const lines = ["📢 Viu? Atualizou.", ""];
  if (snapshot.aula) lines.push(`📚 Aula: ${snapshot.aula}`);
  if (snapshot.sala) lines.push(`🚪 Sala: ${snapshot.sala}`);
  if (snapshot.local) lines.push(`📍 ${snapshot.local}`);
  if (update.descricao) lines.push(`📝 ${update.descricao}`);
  lines.push("");
  lines.push(
    `Atualizado por ${member?.nome ?? "membro do grupo"} às ${formatTime(update.dataHora)}.`,
  );
  return lines.join("\n");
}

export function formatUpdateForClipboard(
  update: Update | null,
  member?: Member | null,
): string {
  return formatStatusForClipboard(
    {
      update,
      aula: update?.aula ?? "",
      sala: update?.sala ?? "",
      local: update?.local ?? "",
    },
    member,
  );
}

export function formatRankingForClipboard(ranking: RankedMember[]): string {
  const lines = ranking.map(
    (member) =>
      `${member.nome} - ${member.totalAtualizacoes} ATT / ${member.totalAdvertencias} ${
        member.totalAdvertencias === 1 ? "advertência" : "advertências"
      }`,
  );
  return ["🏆 PLACAR ATUAL", "", ...lines].join("\n");
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    if (typeof document === "undefined") {
      return false;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}

export const buildStatusClipboardText = formatStatusForClipboard;
export const buildRankingClipboardText = formatRankingForClipboard;
