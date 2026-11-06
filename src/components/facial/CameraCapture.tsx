import {
  Camera,
  CameraOff,
  CircleCheck,
  LoaderCircle,
  RefreshCw,
  ScanFace,
  UsersRound,
} from "lucide-react";
import {
  FaceLandmarker,
  FilesetResolver,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "../ui/Button";
import { advanceAutoCapture } from "../../facial/autoCaptureGate";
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
  autoCapture?: boolean;
}

type TrackingState =
  | "idle"
  | "loading"
  | "no-face"
  | "multiple"
  | "aligning"
  | "tracking"
  | "capturing"
  | "error";

type Point = { x: number; y: number };
type Connection = { start: number; end: number };

const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.0/wasm";
const MEDIAPIPE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const DETECTION_INTERVAL_MS = 40;

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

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

function loadLandmarker(): Promise<FaceLandmarker> {
  landmarkerPromise ??= (async () => {
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    try {
      return await FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MEDIAPIPE_MODEL_URL, delegate: "GPU" },
        runningMode: "VIDEO",
        numFaces: 2,
        minFaceDetectionConfidence: 0.55,
        minFacePresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
    } catch {
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MEDIAPIPE_MODEL_URL, delegate: "CPU" },
        runningMode: "VIDEO",
        numFaces: 2,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    }
  })();

  return landmarkerPromise;
}

function isFaceCentered(face: NormalizedLandmark[]): boolean {
  if (!face.length) return false;
  const xs = face.map((point) => point.x);
  const ys = face.map((point) => point.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const width = right - left;
  const height = bottom - top;
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;

  return (
    centerX > 0.28 &&
    centerX < 0.72 &&
    centerY > 0.27 &&
    centerY < 0.73 &&
    width > 0.18 &&
    height > 0.24 &&
    left > 0.02 &&
    right < 0.98 &&
    top > 0.01 &&
    bottom < 0.99
  );
}

function drawConnections(
  context: CanvasRenderingContext2D,
  face: NormalizedLandmark[],
  connections: Connection[],
  toCanvasPoint: (landmark: NormalizedLandmark) => Point,
  color: string,
  width: number,
  alpha: number,
) {
  context.beginPath();
  for (const connection of connections) {
    const start = face[connection.start];
    const end = face[connection.end];
    if (!start || !end) continue;
    const from = toCanvasPoint(start);
    const to = toCanvasPoint(end);
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
  }
  context.strokeStyle = color;
  context.lineWidth = width;
  context.globalAlpha = alpha;
  context.stroke();
  context.globalAlpha = 1;
}

function stateCopy(state: TrackingState): { title: string; detail: string; label: string } {
  switch (state) {
    case "loading":
      return { title: "Preparando análise facial", detail: "Solicitando acesso à câmera e carregando o rastreamento.", label: "INICIALIZANDO" };
    case "no-face":
      return { title: "Posicione seu rosto na câmera", detail: "Olhe diretamente para a câmera para iniciar o escaneamento.", label: "AGUARDANDO ROSTO" };
    case "multiple":
      return { title: "Apenas uma pessoa por vez", detail: "Deixe somente um rosto visível na área da câmera.", label: "MÚLTIPLOS ROSTOS" };
    case "aligning":
      return { title: "Centralize seu rosto", detail: "Aproxime-se ou afaste-se até preencher a área indicada.", label: "AJUSTE A POSIÇÃO" };
    case "tracking":
      return { title: "Analisando seus pontos faciais", detail: "Mantenha o rosto centralizado para capturar.", label: "RASTREANDO" };
    case "capturing":
      return { title: "Capturando sua facial", detail: "Aguarde enquanto preparamos a confirmação segura.", label: "PROCESSANDO" };
    case "error":
      return { title: "Câmera indisponível", detail: "Confira a permissão e tente novamente.", label: "ERRO" };
    default:
      return { title: "Ative sua câmera", detail: "A análise visual acontece no dispositivo antes da confirmação no servidor.", label: "AGUARDANDO" };
  }
}

export function CameraCapture({
  onCapture,
  onError,
  disabled = false,
  captureLabel = "Capturar facial",
  autoCapture = false,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const landmarksRef = useRef<NormalizedLandmark[][]>([]);
  const animationRef = useRef<number | null>(null);
  const lastDetectionRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const captureRef = useRef(onCapture);
  const aliveRef = useRef(false);
  const generationRef = useRef(0);
  const busyRef = useRef(false);
  const stableRef = useRef<{ since: number; x: number; y: number } | null>(null);
  const autoActionRef = useRef<() => void>(() => undefined);
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const onErrorRef = useRef(onError);
  const [state, setState] = useState<TrackingState>("idle");
  const [error, setError] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    captureRef.current = onCapture;
    onErrorRef.current = onError;
  }, [onCapture, onError]);

  const stopCamera = useCallback(() => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    landmarksRef.current = [];
    lastVideoTimeRef.current = -1;
    setCameraActive(false);
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; generationRef.current += 1; stopCamera(); };
  }, [stopCamera]);

  const setCameraError = useCallback(
    (message: string) => {
      stopCamera();
      setError(message);
      setState("error");
      onErrorRef.current?.(message);
    },
    [stopCamera],
  );

  const startCamera = useCallback(async () => {
    const generation = ++generationRef.current;
    busyRef.current = false;
    stableRef.current = null;
    setError("");
    setState("loading");
    try {
      if (!window.isSecureContext) throw new Error("Abra o projeto em localhost ou HTTPS para usar a câmera.");
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador não oferece suporte ao acesso seguro à câmera.");

      const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      if (!aliveRef.current || generation !== generationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const landmarker = await loadLandmarker();
      if (!aliveRef.current || generation !== generationRef.current) return;

      landmarkerRef.current = landmarker;
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Prévia da câmera indisponível.");
      video.srcObject = stream;
      await video.play();
      if (!aliveRef.current || generation !== generationRef.current) return;
      setCameraActive(true);
      setState("no-face");
    } catch (cameraError) {
      if (!aliveRef.current || generation !== generationRef.current) return;
      setCameraError(
        cameraError instanceof Error && !(cameraError instanceof DOMException)
          ? cameraError.message
          : cameraErrorMessage(cameraError),
      );
    }
  }, [setCameraError]);

  useEffect(() => { if (autoCapture) void startCamera(); }, [autoCapture, startCamera]);

  const renderFrame = useCallback(
    (now: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!video || !canvas || !context || !cameraActive) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.clearRect(0, 0, width, height);

      const videoWidth = video.videoWidth || 1280;
      const videoHeight = video.videoHeight || 720;
      const scale = Math.max(width / videoWidth, height / videoHeight);
      const offsetX = (width - videoWidth * scale) / 2;
      const offsetY = (height - videoHeight * scale) / 2;
      const toCanvasPoint = (landmark: NormalizedLandmark): Point => ({
        x: offsetX + (1 - landmark.x) * videoWidth * scale,
        y: offsetY + landmark.y * videoHeight * scale,
      });

      if (
        landmarkerRef.current &&
        video.readyState >= 2 &&
        now - lastDetectionRef.current >= DETECTION_INTERVAL_MS &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        lastDetectionRef.current = now;
        lastVideoTimeRef.current = video.currentTime;
        const result = landmarkerRef.current.detectForVideo(video, now);
        landmarksRef.current = result.faceLandmarks;
        if (result.faceLandmarks.length === 0) setState("no-face");
        else if (result.faceLandmarks.length > 1) setState("multiple");
        else if (!isFaceCentered(result.faceLandmarks[0] ?? [])) setState("aligning");
        else setState("tracking");
        const face = result.faceLandmarks[0];
        if (autoCapture && !busyRef.current && !disabledRef.current && result.faceLandmarks.length === 1 && isFaceCentered(face)) {
          const gate = advanceAutoCapture(stableRef.current,now,result.faceLandmarks.length,true,face[4]);
          stableRef.current = gate.stable;
          if(gate.ready) autoActionRef.current();
        } else stableRef.current = null;
      }

      const face = landmarksRef.current[0];
      if (face) {
        const pulse = 0.72 + Math.sin(now / 280) * 0.16;
        drawConnections(context, face, FaceLandmarker.FACE_LANDMARKS_TESSELATION, toCanvasPoint, "#ffffff", Math.max(0.55, dpr * 0.65), 0.34 + pulse * 0.14);
        drawConnections(context, face, FaceLandmarker.FACE_LANDMARKS_CONTOURS, toCanvasPoint, "#f8fffd", Math.max(1, dpr * 1.25), 0.84);
        drawConnections(context, face, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, toCanvasPoint, "#ffffff", Math.max(1.2, dpr * 1.55), 0.94);

        const keyPoints = [4, 33, 61, 133, 152, 168, 263, 291, 362];
        context.shadowColor = "#ffffff";
        context.shadowBlur = 9 * dpr;
        context.fillStyle = "#ffffff";
        context.globalAlpha = pulse;
        for (const index of keyPoints) {
          const landmark = face[index];
          if (!landmark) continue;
          const point = toCanvasPoint(landmark);
          context.beginPath();
          context.arc(point.x, point.y, 1.6 * dpr, 0, Math.PI * 2);
          context.fill();
        }
        context.shadowBlur = 0;
        context.globalAlpha = 1;

        const xs = face.map((landmark) => toCanvasPoint(landmark).x);
        const ys = face.map((landmark) => toCanvasPoint(landmark).y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const scanY = minY + (maxY - minY) * ((now % 2100) / 2100);
        context.save();
        const oval = FaceLandmarker.FACE_LANDMARKS_FACE_OVAL;
        const first = oval[0];
        if (first) {
          const start = face[first.start];
          if (start) {
            const startPoint = toCanvasPoint(start);
            context.beginPath();
            context.moveTo(startPoint.x, startPoint.y);
            for (const edge of oval) {
              const landmark = face[edge.end];
              if (landmark) {
                const point = toCanvasPoint(landmark);
                context.lineTo(point.x, point.y);
              }
            }
            context.closePath();
            context.clip();
          }
        }
        const gradient = context.createLinearGradient(0, scanY - 52 * dpr, 0, scanY + 12 * dpr);
        gradient.addColorStop(0, "rgba(255, 255, 255, 0)");
        gradient.addColorStop(0.75, "rgba(255, 255, 255, 0.08)");
        gradient.addColorStop(1, "rgba(255, 255, 255, 0.42)");
        context.fillStyle = gradient;
        context.fillRect(minX - 20 * dpr, scanY - 52 * dpr, maxX - minX + 40 * dpr, 64 * dpr);
        context.shadowColor = "#ffffff";
        context.shadowBlur = 14 * dpr;
        context.strokeStyle = "#ffffff";
        context.lineWidth = Math.max(1, dpr);
        context.beginPath();
        context.moveTo(minX - 4 * dpr, scanY);
        context.lineTo(maxX + 4 * dpr, scanY);
        context.stroke();
        context.restore();
      }

      animationRef.current = requestAnimationFrame(renderFrame);
    },
    [cameraActive, autoCapture],
  );

  useEffect(() => {
    if (!cameraActive) return undefined;
    animationRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    };
  }, [cameraActive, renderFrame]);

  const capture = async () => {
    if (busyRef.current || disabledRef.current || !aliveRef.current) return;
    const generation = generationRef.current;
    const video = videoRef.current;
    const face = landmarksRef.current[0];
    if (!video || !video.videoWidth || !video.videoHeight || !face || !isFaceCentered(face)) {
      const message = "Posicione seu rosto dentro da área indicada antes de capturar.";
      setError(message);
      onErrorRef.current?.(message);
      return;
    }

    busyRef.current = true;
    setCapturing(true);
    setState("capturing");
    setError("");
    try {
      const maxDimension = 960;
      const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
      const imageCanvas = document.createElement("canvas");
      imageCanvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      imageCanvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const imageContext = imageCanvas.getContext("2d");
      if (!imageContext) throw new Error("Canvas indisponível.");
      imageContext.drawImage(video, 0, 0, imageCanvas.width, imageCanvas.height);

      const descriptor = await detectFaceDescriptor(video);
      const image = await new Promise<Blob>((resolve, reject) => {
        imageCanvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("Não foi possível gerar a captura."))),
          "image/jpeg",
          0.88,
        );
      });
      if (!aliveRef.current || generation !== generationRef.current) return;
      stopCamera();
      await captureRef.current({ image, descriptor });
    } catch (captureError) {
      if (!aliveRef.current || generation !== generationRef.current) return;
      stopCamera();
      const message = captureError instanceof Error ? captureError.message : "Não foi possível capturar a imagem.";
      setError(message);
      setState("error");
      onErrorRef.current?.(message);
    } finally {
      if (aliveRef.current) setCapturing(false);
    }
  };
  autoActionRef.current = () => { void capture(); };

  const copy = stateCopy(state);

  return (
    <div className="space-y-4">
      <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-[2rem] bg-[#071b1e] shadow-[0_24px_70px_rgb(6_78_59/0.16)] ring-1 ring-emerald-200/40">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgb(16_185_129/0.16),transparent_55%)]" />
        <div className="relative aspect-[4/5] w-full overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Prévia da câmera frontal"
            className={`absolute inset-0 h-full w-full scale-x-[-1] object-cover transition-opacity duration-500 ${cameraActive ? "opacity-100" : "opacity-0"}`}
          />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center text-white">
              <div className="mb-5 flex size-20 items-center justify-center rounded-full border border-emerald-200/30 bg-emerald-300/10 text-emerald-200 shadow-[0_0_48px_rgb(52_211_153/0.16)]">
                {state === "error" ? <CameraOff className="size-9" /> : <ScanFace className="size-9" />}
              </div>
              <p className="text-sm font-semibold tracking-wide text-emerald-50">{state === "error" ? "Câmera não disponível" : "Sua câmera está pronta"}</p>
              <p className="mt-2 max-w-xs text-xs leading-5 text-emerald-100/70">{error || "A análise visual acompanha seu rosto em tempo real e a identidade só é confirmada pelo servidor."}</p>
            </div>
          )}
          {cameraActive && (
            <>
              <div className="pointer-events-none absolute inset-5 sm:inset-7">
                <span className="absolute left-0 top-0 size-7 rounded-tl-2xl border-l-2 border-t-2 border-white/90 sm:size-8" />
                <span className="absolute right-0 top-0 size-7 rounded-tr-2xl border-r-2 border-t-2 border-white/90 sm:size-8" />
                <span className="absolute bottom-0 left-0 size-7 rounded-bl-2xl border-b-2 border-l-2 border-white/90 sm:size-8" />
                <span className="absolute bottom-0 right-0 size-7 rounded-br-2xl border-b-2 border-r-2 border-white/90 sm:size-8" />
              </div>
              <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-[#051416]/75 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur sm:bottom-7">
                {copy.title}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-center dark:border-emerald-900/70 dark:bg-emerald-950/30" role="status" aria-live="polite">
        <div className="flex items-center justify-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-100">
          {state === "loading" || capturing ? <LoaderCircle className="size-4 animate-spin" /> : state === "multiple" ? <UsersRound className="size-4" /> : state === "error" ? <CameraOff className="size-4" /> : state === "tracking" ? <CircleCheck className="size-4" /> : <Camera className="size-4" />}
          {copy.title}
        </div>
        <p className="mt-1 text-xs leading-5 text-emerald-800/75 dark:text-emerald-200/75">{error || copy.detail}</p>
        {cameraActive && <div className="mt-3 h-1 overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-900"><div className={`h-full rounded-full bg-emerald-500 transition-[width] duration-150 ${state === "tracking" ? "w-2/3" : "w-1/4"}`} /></div>}
      </div>

      {!autoCapture && <Button
        fullWidth
        size="lg"
        leadingIcon={cameraActive ? <Camera className="size-5" /> : <ScanFace className="size-5" />}
        loading={state === "loading" || capturing}
        disabled={disabled}
        onClick={() => {
          if (!cameraActive) void startCamera();
          else void capture();
        }}
      >
        {!cameraActive ? "Ativar câmera" : capturing ? "Capturando..." : captureLabel}
      </Button>}

      {cameraActive && !autoCapture && (
        <button type="button" className="mx-auto flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-gray-500 transition hover:bg-gray-100 hover:text-gray-800 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white" onClick={() => { stopCamera(); setState("idle"); setError(""); }}>
          <RefreshCw className="size-4" /> Desligar câmera
        </button>
      )}
      {state === "error" && !cameraActive && (
        <button type="button" className="mx-auto block min-h-10 rounded-lg px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40" onClick={() => void startCamera()}>
          Tentar novamente
        </button>
      )}
      <p className="text-center text-xs leading-5 text-gray-500 dark:text-gray-400">A detecção é local. A identidade só é validada após a resposta positiva do serviço biométrico.</p>
    </div>
  );
}
