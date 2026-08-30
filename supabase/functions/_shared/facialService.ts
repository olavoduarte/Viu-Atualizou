import { AppError } from "./errors.ts";

export type FaceDescriptor = number[];

export interface ProviderReference {
  provider: "face-api-descriptor";
  personId: string;
  persistedFaceId: string;
  descriptor: FaceDescriptor;
}

export interface VerificationResult {
  matched: boolean;
  confidence: number;
  distance: number;
}

export interface MatchCandidate {
  member_id?: string;
  provider_person_id?: string;
  distance?: number;
}

function boundedNumber(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = Number(Deno.env.get(name));
  return Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

async function sha256Hex(value: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function parseFaceDescriptor(value: unknown): FaceDescriptor {
  if (!Array.isArray(value) || value.length !== 128) {
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "A captura facial enviada e invalida.",
    );
  }

  const descriptor = value.map((item) => Number(item));
  if (
    descriptor.some((item) => !Number.isFinite(item) || Math.abs(item) > 10)
  ) {
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "A captura facial enviada e invalida.",
    );
  }

  return descriptor;
}

export function euclideanDistance(
  left: FaceDescriptor,
  right: FaceDescriptor,
): number {
  if (left.length !== right.length) {
    throw new AppError(
      400,
      "INVALID_IMAGE",
      "As faciais comparadas sao incompativeis.",
    );
  }

  let sum = 0;
  for (let index = 0; index < left.length; index += 1) {
    sum += (left[index] - right[index]) ** 2;
  }
  return Math.sqrt(sum);
}

export class DescriptorFacialService {
  readonly provider = "face-api-descriptor" as const;
  readonly modelVersion = "face-api.js@0.22.2";
  private readonly threshold = boundedNumber(
    "FACIAL_MATCH_THRESHOLD",
    0.55,
    0.1,
    2,
  );

  async enroll(
    authUserId: string,
    descriptor: FaceDescriptor,
  ): Promise<ProviderReference> {
    const digest = await sha256Hex(JSON.stringify(descriptor));
    return {
      provider: this.provider,
      personId: `member-${authUserId}`,
      persistedFaceId: digest.slice(0, 64),
      descriptor,
    };
  }

  verify(
    descriptor: FaceDescriptor,
    registeredDescriptor: FaceDescriptor,
  ): VerificationResult {
    const distance = euclideanDistance(descriptor, registeredDescriptor);
    return {
      matched: distance <= this.threshold,
      confidence: Math.max(0, 1 - distance / this.threshold),
      distance,
    };
  }

  isMatch(distance: number): boolean {
    return distance <= this.threshold;
  }
}
