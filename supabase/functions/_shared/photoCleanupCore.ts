/** Only remove metadata after the Storage API confirms both objects were removed. */
export async function removePhotoObjects(
  remove: (paths: string[]) => Promise<{ error: unknown }>,
  finalize: () => Promise<void>,
  paths: [string, string],
): Promise<void> {
  const result = await remove(paths);
  if (result.error) throw result.error;
  await finalize();
}

export function nextRetryDelayMs(attempts: number): number {
  return Math.min(30 * 60_000, 30_000 * 2 ** Math.min(Math.max(attempts, 0), 6));
}
