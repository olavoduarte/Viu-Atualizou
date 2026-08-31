export type FaceDescriptor = number[];

interface FaceApiDetection {
  descriptor: Float32Array | number[];
}

interface FaceApi {
  nets: {
    tinyFaceDetector: { loadFromUri: (uri: string) => Promise<void> };
    faceLandmark68Net: { loadFromUri: (uri: string) => Promise<void> };
    faceRecognitionNet: { loadFromUri: (uri: string) => Promise<void> };
  };
  TinyFaceDetectorOptions: new (options: {
    inputSize: number;
    scoreThreshold: number;
  }) => unknown;
  detectAllFaces: (
    input: HTMLVideoElement,
    options: unknown,
  ) => {
    withFaceLandmarks: () => {
      withFaceDescriptors: () => Promise<FaceApiDetection[]>;
    };
  };
}

declare global {
  interface Window {
    faceapi?: FaceApi;
  }
}

let modelsPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.faceapi) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-face-api="true"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Nao foi possivel carregar a API facial.")),
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
    script.async = true;
    script.dataset.faceApi = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Nao foi possivel carregar a API facial."));
    document.head.appendChild(script);
  });
}

async function loadModels(): Promise<FaceApi> {
  await loadScript();
  const faceapi = window.faceapi;
  if (!faceapi) throw new Error("API facial indisponivel.");

  modelsPromise ??= Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
    faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
    faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
  ]).then(() => undefined);

  await modelsPromise;
  return faceapi;
}

export async function detectFaceDescriptor(
  video: HTMLVideoElement,
): Promise<FaceDescriptor> {
  const faceapi = await loadModels();
  const detections = await faceapi
    .detectAllFaces(
      video,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 224,
        scoreThreshold: 0.5,
      }),
    )
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    throw new Error("Nao conseguimos encontrar um rosto. Posicione-se melhor e tente novamente.");
  }
  if (detections.length > 1) {
    throw new Error("Detectamos mais de uma pessoa na camera. Deixe apenas voce visivel.");
  }

  return Array.from(detections[0].descriptor);
}
