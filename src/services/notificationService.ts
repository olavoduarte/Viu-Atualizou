import type { Update } from "../types";

/**
 * Future official WhatsApp/outbox boundary.
 * These functions intentionally do not contact any unofficial provider yet.
 */
export async function sendWhatsAppMessage(message: string): Promise<void> {
  void message;
  throw new Error("A integração oficial com WhatsApp ainda não foi configurada.");
}

export async function scheduleMessage(
  message: string,
  scheduledAt: string,
): Promise<void> {
  void message;
  void scheduledAt;
  throw new Error("O agendamento de mensagens ainda não foi habilitado.");
}

export async function sendUpdateNotification(update: Update): Promise<void> {
  void update;
  // Intentionally a no-op until the official provider and transactional outbox exist.
}
