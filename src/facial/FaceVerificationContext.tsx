import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { FaceVerificationModal } from "../components/facial/FaceVerificationModal";
import type {
  FaceVerificationProof,
  FaceVerificationRequest,
} from "../types";

export class FaceVerificationCancelledError extends Error {
  constructor() {
    super("A confirmação facial foi cancelada.");
    this.name = "FaceVerificationCancelledError";
  }
}

interface PendingVerification {
  request: FaceVerificationRequest;
  resolve: (proof: FaceVerificationProof) => void;
  reject: (error: Error) => void;
}

interface FaceVerificationContextValue {
  requireFaceVerification: (
    request: FaceVerificationRequest,
  ) => Promise<FaceVerificationProof>;
  isVerifying: boolean;
}

const FaceVerificationContext =
  createContext<FaceVerificationContextValue | null>(null);

export function FaceVerificationProvider({ children }: { children: ReactNode }) {
  const { member } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState<PendingVerification | null>(null);
  const pendingRef = useRef<PendingVerification | null>(null);

  const finish = useCallback(() => {
    pendingRef.current = null;
    setPending(null);
  }, []);

  const requireFaceVerification = useCallback(
    (request: FaceVerificationRequest) => {
      if (!member) {
        return Promise.reject(new Error("Usuário autenticado não encontrado."));
      }
      if (pendingRef.current) {
        return Promise.reject(
          new Error("Já existe uma confirmação facial em andamento."),
        );
      }

      return new Promise<FaceVerificationProof>((resolve, reject) => {
        const next = { request, resolve, reject };
        pendingRef.current = next;
        setPending(next);
      });
    },
    [member],
  );

  const cancel = useCallback(() => {
    pendingRef.current?.reject(new FaceVerificationCancelledError());
    finish();
  }, [finish]);

  const register = useCallback(() => {
    pendingRef.current?.reject(new FaceVerificationCancelledError());
    finish();
    navigate("/minha-facial");
  }, [finish, navigate]);

  useEffect(() => {
    if (!member && pendingRef.current) {
      pendingRef.current.reject(new Error("Sua sessão expirou."));
      finish();
    }
  }, [finish, member]);

  useEffect(
    () => () => {
      pendingRef.current?.reject(new FaceVerificationCancelledError());
      pendingRef.current = null;
    },
    [],
  );

  return (
    <FaceVerificationContext.Provider
      value={{ requireFaceVerification, isVerifying: Boolean(pending) }}
    >
      {children}
      {pending && member && (
        <FaceVerificationModal
          open
          member={member}
          request={pending.request}
          onVerified={(proof) => {
            pending.resolve(proof);
            finish();
          }}
          onCancel={cancel}
          onRegisterFace={register}
        />
      )}
    </FaceVerificationContext.Provider>
  );
}

export function useFaceVerification(): FaceVerificationContextValue {
  const context = useContext(FaceVerificationContext);
  if (!context) {
    throw new Error(
      "useFaceVerification deve ser usado dentro de FaceVerificationProvider.",
    );
  }
  return context;
}
