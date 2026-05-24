import { useEffect, useState, useCallback } from "react";
import Cropper, { type Area } from "react-easy-crop";

const OUTPUT_SIZE = 480;
const MAX_SOURCE_WIDTH = 1200;

interface Props {
  file: File;
  onConfirm: (blob: Blob) => void;
  onCancel: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img));
    img.addEventListener("error", reject);
    img.src = src;
  });
}

/**
 * Downscale the source file to MAX_SOURCE_WIDTH before passing it to the
 * cropper. Reduces memory pressure and speeds up the canvas export step.
 * Returns a data URL so there are no object-URL lifetime concerns.
 */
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

/**
 * Extract the circular crop region from imageSrc using the pixel coordinates
 * returned by react-easy-crop's onCropComplete callback, then export at
 * OUTPUT_SIZE × OUTPUT_SIZE, JPEG 0.88.
 */
async function getCroppedBlob(imageSrc: string, pixels: Area): Promise<Blob> {
  const img = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(
    img,
    pixels.x,
    pixels.y,
    pixels.width,
    pixels.height,
    0,
    0,
    OUTPUT_SIZE,
    OUTPUT_SIZE,
  );
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))),
      "image/jpeg",
      0.88,
    );
  });
}

// ── Component ──────────────────────────────────────────────────────────

export default function PhotoCropModal({ file, onConfirm, onCancel }: Props) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ── Lock body scroll + disable Safari pinch-zoom while open ──────────
  useEffect(() => {
    // Capture scroll position BEFORE applying position:fixed.
    // Without this, Safari instantly collapses scrollY to 0 when
    // position:fixed is set, which snaps the page to the top and produces
    // the black-flash / freeze users see on iPhone.
    const scrollY = window.scrollY;

    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.width = "100%";

    // Patch viewport meta to prevent pinch-zoom of the page behind the overlay.
    const viewportMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="viewport"]',
    );
    const prevViewport = viewportMeta?.content ?? null;
    if (viewportMeta) {
      viewportMeta.content =
        "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
    }

    return () => {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.left = "";
      document.body.style.width = "";
      // Restore the scroll position that was active before the modal opened.
      window.scrollTo(0, scrollY);
      if (viewportMeta && prevViewport !== null) {
        viewportMeta.content = prevViewport;
      }
    };
  }, []);

  // ── Compress source on mount ─────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    compressSource(file)
      .then((src) => {
        if (!cancelled) setImageSrc(src);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(
            "This photo format can't be loaded. Please choose a JPEG, PNG, or WebP image.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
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
     * The outer overlay sets touch-action:none so Safari never interprets a
     * two-finger gesture inside this element as a page zoom.
     * react-easy-crop also attaches its own non-passive touchstart/touchmove
     * listeners, which is what actually fires preventDefault() correctly.
     */
    <div
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-end sm:items-center justify-center"
      style={{ touchAction: "none" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-scale-in">

        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              Profile Photo
            </p>
            <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Crop Photo
            </h2>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface transition-colors text-lg leading-none"
          >
            ×
          </button>
        </div>

        <div className="px-5 pt-4 pb-5 flex flex-col items-center gap-4">
          <p className="text-xs text-muted-foreground/70 text-center">
            Drag to reposition · Pinch or use slider to zoom
          </p>

          {/* ── Crop area ────────────────────────────────────────── */}
          {/*
           * touch-action:none on this container is the second line of defence
           * in addition to the overlay. react-easy-crop also sets it internally.
           */}
          <div
            className="relative w-full rounded-xl overflow-hidden bg-black ring-2 ring-primary/30 flex-shrink-0"
            style={{ height: 280, touchAction: "none" }}
          >
            {loadError ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 px-5">
                <p className="text-sm text-destructive text-center leading-relaxed">
                  {loadError}
                </p>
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
                    border: "2px solid hsl(75 100% 50% / 0.9)",
                    boxShadow: "0 0 0 9999px rgba(0,0,0,0.65)",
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

          {/* ── Zoom slider ──────────────────────────────────────── */}
          <div className="w-full flex items-center gap-3 px-1">
            <span className="text-sm text-muted-foreground/40 w-5 text-center select-none">−</span>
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
            <span className="text-sm text-muted-foreground/40 w-5 text-center select-none">+</span>
          </div>

          {/* ── Action buttons ───────────────────────────────────── */}
          <div className="w-full grid grid-cols-2 gap-3">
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
    </div>
  );
}
