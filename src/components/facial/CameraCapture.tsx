import { Camera, CameraOff, RefreshCw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../ui/Button";
import {
  detectFaceDescriptor,
  type FaceDescriptor,
} from "../../services/faceDescriptorService";

export interface FaceCapture {
  image: Blob;
  descriptor: FaceDescriptor;
}

export interface CameraCaptureProps {
  onCapture: (capture: FaceCapture) => void | Promise<void>;
  onError?: (message: string) => void;
  disabled?: boolean;
  captureLabel?: string;
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Não foi possível acessar sua câmera. Verifique a permissão do navegador.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Nenhuma câmera frontal compatível foi encontrada neste dispositivo.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "A câmera está ocupada por outro aplicativo. Feche-o e tente novamente.";
  }
  return "Não foi possível iniciar a câmera. Verifique a permissão e tente novamente.";
}

export function CameraCapture({
  onCapture,
  onError,
  disabled = false,
  captureLabel = "Capturar facial",
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [starting, setStarting] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStarting(true);
    setError("");

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        const message =
          "Este navegador não oferece suporte ao acesso seguro à câmera.";
        setError(message);
        setStarting(false);
        onError?.(message);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "user" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStarting(false);
      } catch (cameraError) {
        const message = cameraErrorMessage(cameraError);
        setError(message);
        setStarting(false);
        onError?.(message);
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [attempt, onError, stopCamera]);

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      const message = "A câmera ainda está inicializando. Aguarde um instante.";
      setError(message);
      onError?.(message);
      return;
    }

    setCapturing(true);
    setError("");
    try {
      const maxDimension = 960;
      const scale = Math.min(
        1,
        maxDimension / Math.max(video.videoWidth, video.videoHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas indisponível");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const descriptor = await detectFaceDescriptor(video);
      const image = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) =>
            blob
              ? resolve(blob)
              : reject(new Error("Não foi possível gerar a captura.")),
          "image/jpeg",
          0.88,
        );
      });

      await onCapture({ image, descriptor });
    } catch (captureError) {
      const message =
        captureError instanceof Error
          ? captureError.message
          : "Não foi possível capturar a imagem.";
      setError(message);
      onError?.(message);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-3xl bg-gray-950 shadow-inner ring-1 ring-black/10">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Prévia da câmera frontal"
          className="h-full w-full scale-x-[-1] object-cover"
        />

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_50%_44%,transparent_0,transparent_33%,rgb(3_7_18/0.62)_34%,rgb(3_7_18/0.62)_100%)]">
          <div className="mt-[-12%] aspect-square h-[53%] w-auto rounded-full border-2 border-white/95 shadow-[0_0_0_1px_rgb(255_255_255/0.18),0_0_24px_rgb(255_255_255/0.12)] sm:border-[3px]" />
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-4 px-4 text-center sm:bottom-5">
          <span className="inline-flex rounded-full bg-gray-950/70 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur sm:text-sm">
            {starting ? "Inicializando câmera..." : "Posicione seu rosto"}
          </span>
        </div>

        {(starting || error) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gray-950/85 px-6 text-center text-white">
            {error ? (
              <CameraOff className="size-9 text-amber-300" aria-hidden="true" />
            ) : (
              <Camera className="size-9 animate-pulse text-emerald-300" aria-hidden="true" />
            )}
            <p className="text-sm leading-6">
              {error || "Inicializando câmera..."}
            </p>
            {error && (
              <Button
                size="sm"
                variant="secondary"
                leadingIcon={<RefreshCw className="size-4" />}
                onClick={() => setAttempt((current) => current + 1)}
              >
                Tentar novamente
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2 text-center text-sm text-gray-600">
        <p>Olhe diretamente para a câmera e mantenha o rosto iluminado.</p>
        <p className="text-xs text-gray-500">
          Não use óculos escuros nem objetos cobrindo o rosto.
        </p>
      </div>

      <Button
        fullWidth
        size="lg"
        leadingIcon={<Camera className="size-5" />}
        loading={capturing}
        disabled={disabled || starting || Boolean(error)}
        onClick={() => void capture()}
      >
        {capturing ? "Capturando..." : captureLabel}
      </Button>
    </div>
  );
}
