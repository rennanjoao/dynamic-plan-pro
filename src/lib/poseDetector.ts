/**
 * Acha os pontos do corpo numa foto, NO APARELHO do treinador (MediaPipe).
 * A foto não sai do navegador; o que vem de fora é só o modelo (~9 MB, baixado
 * no primeiro uso). Carrega sob demanda: quem não usa não paga o peso.
 */
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { PhotoBody } from "@/lib/postureMarkers";

const MODEL_URLS = [
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  // Endereço reserva, o mesmo da documentação oficial.
  "https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task",
];

let loading: Promise<PoseLandmarker> | null = null;
const cache = new Map<string, PhotoBody | null>();

async function fetchModel(): Promise<Uint8Array> {
  for (const url of MODEL_URLS) {
    try {
      const res = await fetch(url);
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
    } catch {
      // tenta o próximo endereço
    }
  }
  throw new Error("modelo indisponível");
}

async function create(): Promise<PoseLandmarker> {
  const [vision, loader, binary, model] = await Promise.all([
    import("@mediapipe/tasks-vision"),
    import("@mediapipe/tasks-vision/vision_wasm_internal.js?url"),
    import("@mediapipe/tasks-vision/vision_wasm_internal.wasm?url"),
    fetchModel(),
  ]);
  return vision.PoseLandmarker.createFromOptions(
    { wasmLoaderPath: loader.default, wasmBinaryPath: binary.default },
    { baseOptions: { modelAssetBuffer: model, delegate: "CPU" }, runningMode: "IMAGE", numPoses: 1 },
  );
}

function detector(): Promise<PoseLandmarker> {
  loading ??= create().catch((e) => {
    loading = null; // sem internet agora não impede tentar depois
    throw e;
  });
  return loading;
}

/** `null` = não achou um corpo na foto. Erro = não deu para abrir o detector ou a foto. */
export async function detectBody(url: string): Promise<PhotoBody | null> {
  const known = cache.get(url);
  if (known !== undefined) return known;
  const landmarker = await detector();
  // "reload": a foto já está em cache sem permissão de leitura (CORS).
  const res = await fetch(url, { mode: "cors", cache: "reload" });
  if (!res.ok) throw new Error("foto indisponível");
  const image = await createImageBitmap(await res.blob());
  const landmarks = landmarker.detect(image).landmarks[0];
  const body = landmarks ? { landmarks, width: image.width, height: image.height } : null;
  image.close();
  cache.set(url, body);
  return body;
}
