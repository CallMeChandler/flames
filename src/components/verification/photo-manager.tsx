"use client";
import { X } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { api, ApiClientError } from "@/lib/client/api";
import { Button, IconButton, Spinner } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { PHOTO_MAX, PHOTO_MIN } from "@/lib/validation/domain";
import { cn } from "@/components/ui/cn";

type Photo = {
  id: string;
  url: string;
  status: string;
  verificationState: string;
  faceMatch: boolean | null;
};

const STATE_LABEL: Record<string, string> = {
  PENDING: "Not checked yet",
  REVIEW_REQUIRED: "In review",
  PASSED: "Verified",
  FAILED: "Didn't match",
};

export function usePhotos() {
  return useQuery({ queryKey: ["photos"], queryFn: () => api<{ items: Photo[] }>("/api/photos") });
}

/** Upload: intent → direct PUT to a short-lived URL → server validation & EXIF stripping. */
export function PhotoManager() {
  const { data, isLoading } = usePhotos();
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const photos = data?.items ?? [];

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const room = PHOTO_MAX - photos.length;
    for (const file of Array.from(files).slice(0, room)) {
      setUploading((n) => n + 1);
      try {
        const intent = await api<{
          photoId: string;
          uploadUrl: string;
          headers: Record<string, string>;
        }>("/api/media/upload-intent", {
          body: { mimeType: file.type, sizeBytes: file.size },
        });
        const put = await fetch(intent.uploadUrl, {
          method: "PUT",
          headers: intent.headers,
          body: file,
        });
        if (!put.ok)
          throw new ApiClientError("UPLOAD", "Upload failed. Please try again.", put.status);
        await api("/api/media/finalize", { body: { photoId: intent.photoId } });
      } catch (e) {
        toast(e instanceof Error ? e.message : "Upload failed", "error");
      } finally {
        setUploading((n) => n - 1);
        qc.invalidateQueries({ queryKey: ["photos"] });
      }
    }
    if (input.current) input.current.value = "";
  }

  async function remove(id: string) {
    try {
      await api(`/api/photos/${id}`, { method: "DELETE" });
      qc.invalidateQueries({ queryKey: ["photos"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't remove photo", "error");
    }
  }

  const slots = Array.from({ length: PHOTO_MAX }, (_, i) => photos[i] ?? null);
  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {slots.map((p, i) => (
          <div
            key={p?.id ?? `slot-${i}`}
            className="bg-surface shadow-soft-2 rounded-paper relative aspect-[4/5] overflow-hidden"
          >
            <AnimatePresence>
              {p ? (
                <motion.div
                  className="absolute inset-0"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {}
                  <img src={p.url} alt={`Your photo ${i + 1}`} className="size-full object-cover" />
                  <span
                    className={cn(
                      "absolute bottom-1.5 left-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur",
                      p.verificationState === "PASSED"
                        ? "text-success-ink bg-white/90"
                        : "bg-black/60 text-white",
                    )}
                  >
                    {STATE_LABEL[p.verificationState] ?? p.verificationState}
                  </span>
                  <IconButton
                    label={`Remove photo ${i + 1}`}
                    tone="raised"
                    className="absolute top-1 right-1 size-9 !min-h-9 !min-w-9 text-sm"
                    onClick={() => remove(p.id)}
                  >
                    <X size={16} weight="bold" aria-hidden />
                  </IconButton>
                </motion.div>
              ) : i === photos.length ? (
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  className="text-ink-2 hover:bg-surface-3 absolute inset-0 grid place-items-center transition"
                  aria-label="Add a photo"
                >
                  {uploading ? (
                    <Spinner className="size-6" />
                  ) : (
                    <span className="text-3xl font-light">+</span>
                  )}
                </button>
              ) : (
                <div className="text-ink-3 absolute inset-0 grid place-items-center text-xs">
                  {i < PHOTO_MIN ? "Required" : ""}
                </div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        onChange={(e) => upload(e.target.files)}
        aria-label="Choose photos"
      />
      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="text-ink-2 text-sm">
          {isLoading
            ? "Loading…"
            : `${photos.length}/${PHOTO_MAX} photos. Add at least ${PHOTO_MIN}, including one clear solo photo of you.`}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => input.current?.click()}
          disabled={photos.length >= PHOTO_MAX || uploading > 0}
        >
          Add photos
        </Button>
      </div>
      <p className="text-ink-3 mt-3 text-xs">
        We remove location and camera data from every photo. New photos stay hidden until they pass
        verification. Group photos are reviewed by a person; we never try to identify anyone else in
        them.
      </p>
    </div>
  );
}
