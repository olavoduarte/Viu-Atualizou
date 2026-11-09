import { describe, expect, it, vi } from "vitest";
import { nextRetryDelayMs, removePhotoObjects } from "../../supabase/functions/_shared/photoCleanupCore";

describe("limpeza física de fotografias", () => {
  it("mantém metadados para retry quando Storage falha e só finaliza após remover os dois caminhos", async () => {
    const finalize = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn()
      .mockResolvedValueOnce({ error: new Error("Storage indisponível") })
      .mockResolvedValueOnce({ error: null });
    const paths: [string, string] = ["private/photo.jpg", "private/thumb.jpg"];
    await expect(removePhotoObjects(remove, finalize, paths)).rejects.toThrow("Storage indisponível");
    expect(finalize).not.toHaveBeenCalled();
    await removePhotoObjects(remove, finalize, paths);
    expect(remove).toHaveBeenNthCalledWith(2, paths);
    expect(finalize).toHaveBeenCalledTimes(1);
  });

  it("limita o intervalo entre tentativas", () => {
    expect(nextRetryDelayMs(0)).toBe(30_000);
    expect(nextRetryDelayMs(1)).toBe(60_000);
    expect(nextRetryDelayMs(20)).toBe(30 * 60_000);
  });
});
