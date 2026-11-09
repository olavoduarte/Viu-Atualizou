import type { UpdateFormValues } from "../components/forms/UpdateForm";
import type { FaceVerificationProof, FaceVerificationRequest } from "../types";
import { discardMomentPhoto, stageMomentPhoto } from "./momentPhotoService";
import { createUpdateRequest } from "./operationService";

export async function publishUpdate(
  values: UpdateFormValues,
  requireFaceVerification: (request: FaceVerificationRequest) => Promise<FaceVerificationProof>,
  performVerifiedOperation: (request: FaceVerificationRequest, proof: FaceVerificationProof) => Promise<unknown>,
): Promise<void> {
  const photoId = values.photo ? await stageMomentPhoto(values.photo) : undefined;
  let completed = false;
  try {
    const request = createUpdateRequest(values, photoId);
    const proof = await requireFaceVerification(request);
    await performVerifiedOperation(request, proof);
    completed = true;
  } finally {
    if (photoId && !completed) {
      // The backend only discards pending photos. A successful operation cannot be undone here.
      await discardMomentPhoto(photoId).catch(() => {
        // Expired pending uploads are also cleaned on the next staging request.
      });
    }
  }
}
