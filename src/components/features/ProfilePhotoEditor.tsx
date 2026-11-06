import { useEffect, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Button, Modal } from "../ui";
import { cropProfilePhoto, validateProfilePhoto } from "../../utils/image";

interface Props {
  file: File | null;
  onCancel: () => void;
  onSave: (photo: string) => Promise<void>;
}

export function ProfilePhotoEditor({ file, onCancel, onSave }: Props) {
  const [source, setSource] = useState("");
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [area, setArea] = useState<Area | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) return;
    setCrop({ x: 0, y: 0 }); setZoom(1); setRotation(0); setArea(null); setError("");
    try { validateProfilePhoto(file); } catch (reason) { setError(reason instanceof Error ? reason.message : "Foto inválida."); return; }
    const url = URL.createObjectURL(file); setSource(url);
    return () => { URL.revokeObjectURL(url); setSource(""); };
  }, [file]);

  const save = async () => {
    if (!area) return;
    setSaving(true); setError("");
    try { await onSave(await cropProfilePhoto(source, area, rotation)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível salvar a foto."); }
    finally { setSaving(false); }
  };

  return <Modal open={Boolean(file)} onOpenChange={(open) => { if (!open && !saving) onCancel(); }} title="Editar foto de perfil" description="Arraste a foto e ajuste o enquadramento. No celular, use dois dedos para ampliar.">
    <div className="space-y-4">
      {source && <div className="relative h-64 w-full overflow-hidden rounded-xl bg-gray-900 sm:h-80"><Cropper image={source} crop={crop} zoom={zoom} rotation={rotation} aspect={1} cropShape="round" onCropChange={setCrop} onZoomChange={setZoom} onRotationChange={setRotation} onCropComplete={(_, pixels) => setArea(pixels)} /></div>}
      <label className="block text-sm font-semibold">Zoom <input className="mt-2 w-full" type="range" min="1" max="3" step="0.01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
      <label className="block text-sm font-semibold">Rotação <input className="mt-2 w-full" type="range" min="-180" max="180" step="1" value={rotation} onChange={(event) => setRotation(Number(event.target.value))} /></label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" disabled={saving} onClick={() => { setCrop({ x: 0, y: 0 }); setZoom(1); setRotation(0); }}>Restaurar</Button><Button variant="secondary" disabled={saving} onClick={onCancel}>Cancelar</Button><Button loading={saving} disabled={!source || !area} onClick={() => void save()}>Salvar foto</Button></div>
    </div>
  </Modal>;
}
