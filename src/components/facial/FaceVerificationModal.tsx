import { AlertTriangle, CheckCircle2, RefreshCw, ScanFace, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { AuthMember } from "../../auth/AuthContext";
import { FacialServiceError, verifyFace } from "../../services/facialService";
import type {
  FaceVerificationProof,
  FaceVerificationRequest,
} from "../../types";
import { Button, Modal } from "../ui";
import { CameraCapture, type FaceCapture } from "./CameraCapture";

type VerificationState = "camera" | "validating" | "success" | "error";

const actionDescriptions: Record<FaceVerificationRequest["action"], string> = {
  CREATE_UPDATE: "publicar esta atualização",
  UPDATE_UPDATE: "editar esta atualização",
  DELETE_UPDATE: "excluir esta atualização",
  ADD_WARNING: "aplicar esta advertência",
  DELETE_WARNING: "remover esta advertência",
  UPDATE_MEMBER_PHOTO: "alterar sua foto de perfil",
  COCA_REGISTER_PAYMENT: "registrar este pagamento da Coca",
  COCA_DELETE_PAYMENT: "excluir este pagamento da Coca",
  COCA_REORDER: "alterar a ordem da Coca da Vez",
  COCA_ADD_PARTICIPANT: "adicionar este participante à Coca da Vez",
  COCA_REMOVE_PARTICIPANT: "remover este participante da Coca da Vez",
  COCA_SCHEDULE_CREATE: "programar esta visita da Coca",
  COCA_SCHEDULE_DELETE: "remover esta data da agenda da Coca",
};

export interface FaceVerificationModalProps {
  open: boolean;
  member: AuthMember;
  request: FaceVerificationRequest;
  onVerified: (proof: FaceVerificationProof) => void;
  onCancel: () => void;
  onRegisterFace: () => void;
}

export function FaceVerificationModal({
  open,
  member,
  request,
  onVerified,
  onCancel,
  onRegisterFace,
}: FaceVerificationModalProps) {
  const [state, setState] = useState<VerificationState>("camera");
  const [error, setError] = useState("");
  const successTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const validatingRef = useRef(false);

  useEffect(() => {
    attemptRef.current += 1;
    validatingRef.current = false;
    if (successTimerRef.current !== null) {
      window.clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
    if (open) {
      setState("camera");
      setError("");
    }
    return () => {
      attemptRef.current += 1;
      if (successTimerRef.current !== null) {
        window.clearTimeout(successTimerRef.current);
        successTimerRef.current = null;
      }
    };
  }, [open, request]);

  const handleCapture = async (capture: FaceCapture) => {
    if (validatingRef.current) return;
    validatingRef.current = true;
    const attempt = attemptRef.current;
    setState("validating");
    setError("");

    try {
      const proof = await verifyFace(capture.descriptor, request);
      if (attempt !== attemptRef.current) return;
      setState("success");
      successTimerRef.current = window.setTimeout(() => {
        successTimerRef.current = null;
        onVerified(proof);
      }, 650);
    } catch (verificationError) {
      if (attempt !== attemptRef.current) return;
      validatingRef.current = false;
      setError(
        verificationError instanceof FacialServiceError
          ? verificationError.message
          : "Não conseguimos confirmar sua identidade.",
      );
      setState("error");
    }
  };

  const firstName = member.nome.split(" ")[0] || member.nome;

  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && (state === "camera" || state === "error")) onCancel();
      }}
      title="Confirmar identidade"
      description={`Confirme que é você para ${actionDescriptions[request.action]}.`}
      size="sm"
      closeOnBackdrop={state === "camera" || state === "error"}
    >
      {!member.facialRegistered ? (
        <div className="space-y-5 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <AlertTriangle className="size-7" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-gray-950">Facial não cadastrada</h3>
            <p className="mt-2 text-sm leading-6 text-gray-600">
              Você precisa cadastrar sua facial antes de realizar esta operação.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button fullWidth onClick={onRegisterFace}>Cadastrar facial</Button>
            <Button fullWidth variant="secondary" onClick={onCancel}>Cancelar</Button>
          </div>
        </div>
      ) : state === "camera" ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" />
            <p>Confirmando que é você. A captura será descartada após a análise.</p>
          </div>
          <CameraCapture
            autoCapture
            onCapture={handleCapture}
          />
          <Button fullWidth variant="secondary" onClick={onCancel}>Cancelar</Button>
          <p className="text-center text-[11px] font-medium text-gray-400">
            Reconhecimento facial powered by Viu Liberou
          </p>
        </div>
      ) : state === "validating" ? (
        <div className="flex min-h-72 flex-col items-center justify-center text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <ScanFace className="size-10 animate-pulse" aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-lg font-bold text-gray-950">Validando identidade...</h3>
          <p className="mt-2 max-w-xs text-sm leading-6 text-gray-500">
            Aguarde enquanto comparamos sua facial com o cadastro protegido.
          </p>
        </div>
      ) : state === "success" ? (
        <div className="flex min-h-72 flex-col items-center justify-center text-center" role="status">
          <span className="flex size-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="size-10" aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-xl font-bold text-gray-950">Tudo certo, {firstName}!</h3>
          <p className="mt-2 text-sm text-gray-500">Identidade confirmada pelo Viu Liberou.</p>
        </div>
      ) : (
        <div className="flex min-h-72 flex-col items-center justify-center text-center" role="alert">
          <span className="flex size-20 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle className="size-10" aria-hidden="true" />
          </span>
          <h3 className="mt-5 text-lg font-bold text-gray-950">
            Não foi possível confirmar sua identidade
          </h3>
          <p className="mt-2 max-w-sm text-sm leading-6 text-gray-600">{error}</p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row-reverse">
            <Button
              fullWidth
              leadingIcon={<RefreshCw className="size-4" />}
              onClick={() => setState("camera")}
            >
              Tentar novamente
            </Button>
            <Button fullWidth variant="secondary" onClick={onCancel}>Cancelar</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
