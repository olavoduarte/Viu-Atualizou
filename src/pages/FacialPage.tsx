import {
  CalendarClock,
  CheckCircle2,
  KeyRound,
  LockKeyhole,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import { useAuth } from "../auth/AuthContext";
import { CameraCapture, FacialStatus, type FaceCapture } from "../components/facial";
import { Field, TextInput } from "../components/forms/FormControls";
import { PageHeader } from "../components/layout";
import { Button, Card, CardContent, Modal, useToast } from "../components/ui";
import { FacialServiceError, registerFace } from "../services/facialService";
import { formatDateTime } from "../utils";

export function FacialPage() {
  const { member, refreshUser, revalidatePassword } = useAuth();
  const toast = useToast();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [reauthenticating, setReauthenticating] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState("");

  if (!member) return null;

  const openEnrollment = () => {
    setError("");
    if (member.facialRegistered) {
      setPassword("");
      setReauthOpen(true);
    } else {
      setCameraOpen(true);
    }
  };

  const handleReauthentication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password) return;
    setReauthenticating(true);
    setError("");
    try {
      await revalidatePassword(password);
      setPassword("");
      setReauthOpen(false);
      setCameraOpen(true);
    } catch (reauthError) {
      setError(
        reauthError instanceof Error
          ? reauthError.message
          : "A senha informada não pôde ser confirmada.",
      );
    } finally {
      setReauthenticating(false);
    }
  };

  const handleEnrollment = async (capture: FaceCapture) => {
    setEnrolling(true);
    setError("");
    try {
      await registerFace(capture.descriptor);
      await refreshUser();
      setCameraOpen(false);
      toast.success(
        member.facialRegistered
          ? "Facial recadastrada com sucesso."
          : "Facial cadastrada com sucesso.",
      );
    } catch (registrationError) {
      const message =
        registrationError instanceof FacialServiceError
          ? registrationError.message
          : "Não foi possível cadastrar sua facial.";
      setError(message);
      toast.error("Cadastro facial não concluído", message);
      throw registrationError;
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Minha facial"
        description="Confirme sua identidade antes de alterações importantes."
      />

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-emerald-800 p-6 text-white shadow-lg sm:p-8">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/20">
            <CheckCircle2 className="size-4" /> Proteção de identidade
          </div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Sua facial, suas confirmações.</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50 sm:text-base">Use o reconhecimento facial para confirmar atualizações e advertências com rapidez e segurança.</p>
        </div>
        <ScanFace className="absolute -bottom-8 -right-3 size-44 text-white/10 sm:right-8" aria-hidden="true" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden shadow-soft">
          <CardContent className="space-y-6">
            <div className="flex flex-col items-center gap-4 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-center sm:flex-row sm:text-left">
              <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-8 ring-emerald-50/60">
                <ScanFace className="size-8" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Status</p>
                <div className="mt-2"><FacialStatus registered={member.facialRegistered} /></div>
                {member.facialRegisteredAt && (
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-gray-500 sm:justify-start">
                    <CalendarClock className="size-3.5" />
                    Cadastrada em {formatDateTime(member.facialRegisteredAt)}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50 p-5">
              <h2 className="font-bold text-gray-950">
                {member.facialRegistered
                  ? "Sua identidade está protegida"
                  : "Configure sua facial"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-gray-600">
                {member.facialRegistered
                  ? "O sistema solicitará uma confirmação facial antes de publicar, editar, excluir ou aplicar advertências."
                  : "Precisamos cadastrar seu rosto para confirmar sua identidade nas operações do sistema. Você ainda pode consultar todas as informações."}
              </p>
            </div>

            <Button
              size="lg"
              fullWidth
              leadingIcon={
                member.facialRegistered
                  ? <ShieldCheck className="size-5" />
                  : <ScanFace className="size-5" />
              }
              onClick={openEnrollment}
            >
              {member.facialRegistered
                ? "Recadastrar facial"
                : "Cadastrar minha facial"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-5">
            <div className="flex items-center gap-2 font-bold text-gray-950">
              <LockKeyhole className="size-5 text-emerald-700" />
              Privacidade e segurança
            </div>
            <ul className="space-y-3 text-sm leading-6 text-gray-600">
              <li>• A captura de verificação não é salva no histórico.</li>
              <li>• A comparação é feita somente com a facial da sua sessão.</li>
              <li>• Uma confirmação vale para uma única operação e expira rapidamente.</li>
              <li>• Foto de perfil e cadastro facial são dados diferentes.</li>
            </ul>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm leading-6 text-gray-600">
              <p className="font-semibold text-gray-800">Como funciona?</p>
              <p className="mt-1">A câmera analisa apenas o rosto capturado e o compara com o cadastro protegido.</p>
            </div>
            <p className="border-t border-gray-100 pt-4 text-center text-[11px] font-medium text-gray-400">
              Reconhecimento facial powered by Viu Liberou
            </p>
          </CardContent>
        </Card>
      </div>

      <Modal
        open={reauthOpen}
        onOpenChange={(open) => !reauthenticating && setReauthOpen(open)}
        title="Confirme sua senha"
        description="Por segurança, confirme sua senha atual antes de substituir a facial cadastrada."
        size="sm"
        closeOnBackdrop={!reauthenticating}
      >
        <form className="space-y-5" onSubmit={handleReauthentication}>
          <Field label="Senha atual" htmlFor="facial-current-password" error={error || undefined}>
            <TextInput
              id="facial-current-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={reauthenticating} onClick={() => setReauthOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={reauthenticating} leadingIcon={<KeyRound className="size-4" />}>
              Confirmar senha
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={cameraOpen}
        onOpenChange={(open) => !enrolling && setCameraOpen(open)}
        title={member.facialRegistered ? "Recadastrar facial" : "Cadastrar facial"}
        description="Posicione seu rosto dentro da área indicada."
        size="sm"
        closeOnBackdrop={!enrolling}
      >
        <div className="space-y-4">
          <CameraCapture
            disabled={enrolling}
            captureLabel={member.facialRegistered ? "Recadastrar minha facial" : "Cadastrar minha facial"}
            onCapture={handleEnrollment}
          />
          {error && <p className="text-center text-sm text-red-600" role="alert">{error}</p>}
          <p className="text-center text-[11px] font-medium text-gray-400">
            Reconhecimento facial powered by Viu Liberou
          </p>
        </div>
      </Modal>
    </div>
  );
}
