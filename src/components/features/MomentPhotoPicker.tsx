import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { processMomentPhoto, type MomentPhoto } from "../../utils/momentPhoto";

interface Props {
  onChange: (photo: MomentPhoto | null) => void;
  onProcessingChange?: (processing: boolean) => void;
}

/** Seletor local; o envio e a confirmação devem ser feitos pelo fluxo protegido. */
export function MomentPhotoPicker({ onChange, onProcessingChange }: Props) {
  const id = useId();
  const request = useRef(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { request.current += 1; }, []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const attempt = ++request.current;
    setProcessing(true);
    onProcessingChange?.(true);
    onChange(null);
    setPreview(null);
    setError("");
    try {
      const photo = await processMomentPhoto(file);
      if (attempt !== request.current) return;
      setPreview(URL.createObjectURL(photo.image));
      onChange(photo);
    } catch (cause) {
      if (attempt === request.current) setError(cause instanceof Error ? cause.message : "Não foi possível abrir a foto.");
    } finally {
      if (attempt === request.current) {
        setProcessing(false);
        onProcessingChange?.(false);
      }
    }
  }

  function remove() {
    request.current += 1;
    setProcessing(false);
    onProcessingChange?.(false);
    setPreview(null);
    setError("");
    onChange(null);
  }

  return <fieldset className="space-y-3" disabled={processing}>
    <legend className="text-sm font-semibold">Foto do momento <span className="font-normal">(opcional)</span></legend>
    <div className="flex flex-wrap gap-2">
      <label htmlFor={`${id}-camera`} className="cursor-pointer rounded-lg border border-gray-200 px-3 py-2 text-sm">Tirar foto</label>
      <input id={`${id}-camera`} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={select} />
      <label htmlFor={`${id}-gallery`} className="cursor-pointer rounded-lg border border-gray-200 px-3 py-2 text-sm">Escolher da galeria</label>
      <input id={`${id}-gallery`} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={select} />
    </div>
    {processing && <p role="status" className="text-sm">Preparando foto...</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {preview && <div className="space-y-2"><img src={preview} alt="Prévia da foto selecionada" className="max-h-64 w-full rounded-lg object-contain" /><button type="button" onClick={remove} className="text-sm underline">Remover foto</button></div>}
  </fieldset>;
}
