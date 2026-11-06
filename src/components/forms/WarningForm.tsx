import { ShieldAlert } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import type { Member, WarningDraft } from "../../types";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Field, Select, Textarea, TextInput } from "./FormControls";

interface WarningFormProps {
  members: Member[];
  actor: Pick<Member, "id" | "nome" | "foto">;
  memberId?: string;
  onSubmit: (warning: WarningDraft) => void | Promise<void>;
  onCancel?: () => void;
}

function nowForInput(): string {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function WarningForm({ members, actor, memberId, onSubmit, onCancel }: WarningFormProps) {
  const formId = useId();
  const [targetId, setTargetId] = useState(memberId ?? members[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [dateTime, setDateTime] = useState(nowForInput);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!targetId || !reason.trim()) {
      setError("Preencha o motivo e selecione quem receberá a advertência.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onSubmit({
        membroId: targetId,
        motivo: reason.trim(),
        dataHora: new Date(dateTime).toISOString(),
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Não foi possível adicionar a advertência.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Advertência para" htmlFor={`${formId}-target`}>
          <Select id={`${formId}-target`} value={targetId} onChange={(event) => setTargetId(event.target.value)}>
            {members.map((member) => <option key={member.id} value={member.id}>{member.nome}</option>)}
          </Select>
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-gray-800">Aplicada por</p>
          <div className="flex min-h-11 items-center gap-3 rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2">
            <Avatar name={actor.nome} src={actor.foto} size="xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{actor.nome}</p>
              <p className="text-xs text-emerald-700">Usuário conectado</p>
            </div>
          </div>
        </div>
      </div>

      <Field label="Motivo" htmlFor={`${formId}-reason`} error={error || undefined}>
        <Textarea
          id={`${formId}-reason`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ex.: Não avisou que a aula mudou de sala."
          maxLength={280}
          required
        />
      </Field>

      <Field label="Data e horário" htmlFor={`${formId}-date`}>
        <TextInput id={`${formId}-date`} type="datetime-local" value={dateTime} onChange={(event) => setDateTime(event.target.value)} required />
      </Field>

      <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>}
        <Button type="submit" variant="danger" loading={submitting} leadingIcon={<ShieldAlert className="size-4" aria-hidden="true" />}>
          Adicionar advertência
        </Button>
      </div>
    </form>
  );
}
