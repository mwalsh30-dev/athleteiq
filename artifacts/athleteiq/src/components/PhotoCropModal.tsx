import { useEffect, useState, useCallback } from "react";
import Cropper, { type Area } from "react-easy-crop";

const OUTPUT_SIZE = 480;
const MAX_SOURCE_WIDTH = 1200;

interface Props {
  file: File;
  onConfirm: (blob: Blob) => void;
  onCancel: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img));
    img.addEventListener("error", reject);
    img.src = src;
  });
}

async function compressSource(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await loadImage(url);
  URL.revokeObjectURL(url);
  const scale = Math.min(1, MAX_SOURCE_WIDTH / img.naturalWidth);
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.9);
}

async function getCroppedBlob(imageSrc: string, pixels: Area): Promise<Blob> {
  const img = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d")!;
  // Circular clip so the exported blob is already circular
  ctx.beginPath();
  ctx.arc(OUTPUT_SIZE / 2, OUTPUT_SIZE / 2, OUTPUT_SIZE / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, pixels.x, pixels.y, pixels.width, pixels.height, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))),
      "image/jpeg",
      0.88,
    );
  });
}

export default function PhotoCropModal({ file, onConfirm, onCancel }: Props) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Lock background scroll without position:fixed (collapses scrollY on Safari).
  useEffect(() => {
    const scrollY = window.scrollY;
    document.body.style.overflow = "hidden";

    const viewportMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const prevViewport = viewportMeta?.content ?? null;
    if (viewportMeta) {
      viewportMeta.content =
        "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
    }

    return () => {
      document.body.style.overflow = "";
      window.scrollTo(0, scrollY);
      if (viewportMeta && prevViewport !== null) viewportMeta.content = prevViewport;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    compressSource(file)
      .then((src) => { if (!cancelled) setImageSrc(src); })
      .catch(() => { if (!cancelled) setLoadError("This photo format can't be loaded. Please choose a JPEG, PNG, or WebP image."); });
    return () => { cancelled = true; };
  }, [file]);

  const onCropComplete = useCallback((_area: Area, pixels: Area) => {
    setCroppedPixels(pixels);
  }, []);

  async function handleSave() {
    if (!imageSrc || !croppedPixels) return;
    setSaving(true);
    try {
      const blob = await getCroppedBlob(imageSrc, croppedPixels);
      onConfirm(blob);
    } catch {
      setSaving(false);
    }
  }

  return (
    /*
     * Outer overlay — top-aligned on mobile (items-start), centered on sm+.
     * paddingTop = safe-area-inset-top + 6px breathing room from notch.
     * env() resolves to 0 on desktop so the 6px is negligible there.
     */
    <div
      className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex items-start sm:items-center justify-center"
      style={{ paddingTop: "calc(env(safe-area-inset-top) + 6px)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      {/*
       * Modal card — flex-col: compact header · crop canvas · zoom slider · sticky footer.
       * maxHeight = full dvh minus the top gap so the modal never clips below viewport.
       */}
      <div
        className="bg-card border border-border/50 rounded-2xl w-full max-w-sm shadow-2xl animate-scale-in flex flex-col"
        style={{ maxHeight: "calc(100dvh - env(safe-area-inset-top) - 6px)" }}
        onClick={(e) => e.stopPropagation()}
      >

        {/* ── Compact header ──────────────────────────────────────── */}
        <div className="flex-shrink-0 px-4 py-3 border-b border-border/50 flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-base text-foreground tracking-wide leading-none">
              Crop Photo
            </h2>
            <p className="text-[9px] font-mono uppercase tracking-widest text-primary/70 mt-0.5">
              Profile Photo · Circular
            </p>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface transition-colors text-xl leading-none"
          >
            ×
          </button>
        </div>

        {/* ── Body: crop canvas + hint + slider ───────────────────── */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-3 flex flex-col items-center gap-3">

          {/*
           * Crop canvas wrapper.
           * — overflow:hidden contains the Cropper component (required).
           * — box-shadow on the wrapper (not inside overflow:hidden) provides
           *   the neon green glow ring visible AROUND the crop container.
           * — Height: clamp to keep the circle comfortably large without
           *   pushing buttons off screen even on iPhone SE (568px dvh).
           */}
          <div
            className="relative w-full rounded-2xl overflow-hidden bg-black flex-shrink-0"
            style={{
              height: "clamp(220px, 48dvh, 320px)",
              touchAction: "none",
              boxShadow: "0 0 0 1.5px hsl(75 100% 50% / 0.35), 0 0 28px hsl(75 100% 50% / 0.12)",
            }}
          >
            {loadError ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 px-5">
                <p className="text-sm text-destructive text-center leading-relaxed">{loadError}</p>
              </div>
            ) : imageSrc ? (
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                minZoom={1}
                maxZoom={4}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
                style={{
                  containerStyle: {
                    background: "#000",
                    touchAction: "none",
                  },
                  cropAreaStyle: {
                    // Neon green circle border — the definitive "this is your avatar" ring
                    border: "2.5px solid hsl(75 100% 50%)",
                    // 9999px spread = dark overlay outside the circle.
                    // Inner glow (inset) is NOT clipped by overflow:hidden — it stays inside.
                    boxShadow:
                      "0 0 0 9999px rgba(0,0,0,0.82), " +
                      "inset 0 0 18px hsl(75 100% 50% / 0.10), " +
                      "inset 0 0 4px hsl(75 100% 50% / 0.06)",
                  },
                  mediaStyle: {
                    touchAction: "none",
                  },
                }}
              />
            ) : (
              <div className="flex items-center justify-center h-full">
                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>

          {/* Hint */}
          <p className="text-[10px] font-mono text-muted-foreground/50 text-center flex-shrink-0 leading-relaxed">
            Drag to reposition · Pinch or slide to zoom
            <br />
            <span className="text-primary/50">Photo will appear as a circle</span>
          </p>

          {/* ── Zoom slider ────────────────────────────────────────── */}
          <div className="w-full flex items-center gap-3 px-1 flex-shrink-0">
            <span className="text-sm text-muted-foreground/35 w-5 text-center select-none">−</span>
            <input
              type="range"
              min={1}
              max={4}
              step={0.02}
              value={zoom}
              disabled={!imageSrc}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 h-1.5 rounded-full accent-primary cursor-pointer disabled:opacity-30"
              style={{ touchAction: "none" }}
            />
            <span className="text-sm text-muted-foreground/35 w-5 text-center select-none">+</span>
          </div>
        </div>

        {/* ── Sticky footer — always above home indicator ─────────── */}
        <div
          className="flex-shrink-0 px-4 pt-3 border-t border-border/50 bg-card grid grid-cols-2 gap-3"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
        >
          <button
            onClick={onCancel}
            className="py-3 rounded-xl border border-border bg-surface text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!imageSrc || saving || !!loadError}
            className="py-3 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 active:scale-[0.98] transition-all disabled:opacity-50 shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
          >
            {saving && (
              <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
            )}
            {saving ? "Saving…" : "Save Photo"}
          </button>
        </div>
      </div>
    </div>
  );
}
