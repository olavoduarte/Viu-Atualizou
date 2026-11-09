import { CalendarClock, Check } from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";

import { UPDATE_TYPES, type Member, type Update, type UpdateDraft } from "../../types";
import { Avatar } from "../ui/Avatar";
import { MomentPhotoPicker } from "../features/MomentPhotoPicker";
import type { MomentPhoto } from "../../utils/momentPhoto";
import { Button } from "../ui/Button";
import { Field, Select, Textarea, TextInput } from "./FormControls";

function toDatetimeLocal(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function nowForInput(): string {
  return toDatetimeLocal(new Date().toISOString());
}

export type UpdateFormValues = Omit<UpdateDraft, "dataHora"> & { dataHora: string; photo?: MomentPhoto | null };

interface UpdateFormProps {
  member: Pick<Member, "id" | "nome" | "foto">;
  initialValues?: Partial<UpdateDraft>;
  update?: Update | null;
  compact?: boolean;
  submitLabel?: string;
  onSubmit: (values: UpdateFormValues) => void | Promise<void>;
  onCancel?: () => void;
}

export function UpdateForm({
  member,
  initialValues,
  update,
  compact = false,
  submitLabel,
  onSubmit,
  onCancel,
}: UpdateFormProps) {
  const formId = useId();
  const defaults = useMemo(
    () => ({
      tipo: update?.tipo ?? initialValues?.tipo ?? UPDATE_TYPES[0],
      aula: update?.aula ?? initialValues?.aula ?? "",
      sala: update?.sala ?? initialValues?.sala ?? "",
      local: update?.local ?? initialValues?.local ?? "",
      descricao: update?.descricao ?? initialValues?.descricao ?? "",
      dataHora: toDatetimeLocal(update?.dataHora ?? initialValues?.dataHora ?? "") || nowForInput(),
    }),
    [initialValues, update],
  );

  const [values, setValues] = useState(defaults);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<MomentPhoto | null>(null);
  const [photoProcessing, setPhotoProcessing] = useState(false);

  useEffect(() => setValues(defaults), [defaults]);

  const set = (key: keyof typeof values, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({
        ...values,
        photo: update ? null : photo,
        dataHora: new Date(values.dataHora).toISOString(),
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Não foi possível registrar a atualização.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-sm font-semibold text-gray-800">
            Publicada por
          </p>
          <div className="flex min-h-11 items-center gap-3 rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2">
            <Avatar name={member.nome} src={member.foto} size="xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">
                {member.nome}
              </p>
              <p className="text-xs text-emerald-700">Usuário conectado</p>
            </div>
          </div>
        </div>

        <Field label="Tipo" htmlFor={`${formId}-type`} error={error || undefined}>
          <Select
            id={`${formId}-type`}
            value={values.tipo}
            onChange={(event) => set("tipo", event.target.value)}
          >
            {UPDATE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Professor ou aula" htmlFor={`${formId}-class`} optional>
          <TextInput
            id={`${formId}-class`}
            value={values.aula}
            onChange={(event) => set("aula", event.target.value)}
            placeholder="Ex.: Eliandro"
            maxLength={80}
          />
        </Field>

        <Field label="Sala" htmlFor={`${formId}-room`} optional>
          <TextInput
            id={`${formId}-room`}
            value={values.sala}
            onChange={(event) => set("sala", event.target.value)}
            placeholder="Ex.: Lab 32"
            maxLength={60}
          />
        </Field>
      </div>

      <Field label="Local" htmlFor={`${formId}-location`} optional>
        <TextInput
          id={`${formId}-location`}
          value={values.local}
          onChange={(event) => set("local", event.target.value)}
          placeholder="Ex.: Faculdade, salgadaria..."
          maxLength={80}
        />
      </Field>

      <Field label="Descrição" htmlFor={`${formId}-description`} optional>
        <Textarea
          id={`${formId}-description`}
          value={values.descricao}
          onChange={(event) => set("descricao", event.target.value)}
          placeholder="O que está acontecendo?"
          maxLength={280}
          rows={compact ? 2 : 3}
        />
      </Field>

      {!update && <MomentPhotoPicker onChange={setPhoto} onProcessingChange={setPhotoProcessing} />}

      {!compact && (
        <Field label="Data e horário" htmlFor={`${formId}-date`}>
          <TextInput
            id={`${formId}-date`}
            type="datetime-local"
            value={values.dataHora}
            onChange={(event) => set("dataHora", event.target.value)}
            required
          />
        </Field>
      )}

      {compact && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <CalendarClock className="size-4" aria-hidden="true" />
          Horário atual selecionado.
        </div>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          disabled={photoProcessing}
          loading={submitting}
          leadingIcon={<Check className="size-4" aria-hidden="true" />}
          className="sm:min-w-44"
        >
          {submitLabel ?? (update ? "Salvar alterações" : "Registrar atualização")}
        </Button>
      </div>
    </form>
  );
}
