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

export default function PhotoCropModal({ file, onConfirm, onCancel }: Props) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Lock background scroll without using position:fixed on body — that
  // collapses scrollY on Safari and causes the black-flash.  Instead we
  // overflow:hidden the body and restore on unmount.
  useEffect(() => {
    const scrollY = window.scrollY;

    document.body.style.overflow = "hidden";
    // Do NOT set position:fixed — it collapses scrollY on iOS Safari.
    // overflow:hidden alone is enough to stop background scroll while
    // letting the modal container scroll internally.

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
      window.scrollTo(0, scrollY);
      if (viewportMeta && prevViewport !== null) {
        viewportMeta.content = prevViewport;
      }
    };
  }, []);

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
     * Outer overlay: no touchAction here — we need the modal sheet itself
     * to be scrollable on short viewports.  touch-action:none is scoped
     * only to the crop canvas below.
     */
    <div
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      {/*
       * Modal sheet.
       *
       * Layout: flex-col with a fixed header, scrollable middle, and a
       * sticky footer that always stays above the bottom nav / home bar.
       *
       * max-height uses 100dvh (dynamic viewport height) so it correctly
       * accounts for Safari's collapsible address bar in both portrait
       * and landscape.  On browsers that don't support dvh we fall back
       * to -webkit-fill-available then 100vh via the style prop.
       */}
      <div
        className="bg-card border border-border rounded-t-2xl sm:rounded-2xl w-full max-w-sm shadow-2xl animate-scale-in flex flex-col"
        style={{
          maxHeight: "min(100dvh, 100vh)",
          // Fallback chain for older Safari
          WebkitOverflowScrolling: "touch",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header (flex-shrink-0) ──────────────────────────────── */}
        <div className="flex-shrink-0 px-5 py-4 border-b border-border flex items-center justify-between">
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

        {/* ── Scrollable body ────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-2 flex flex-col items-center gap-4">
          <p className="text-xs text-muted-foreground/70 text-center flex-shrink-0">
            Drag to reposition · Pinch or use slider to zoom
          </p>

          {/* ── Crop canvas ──────────────────────────────────────── */}
          {/*
           * touch-action:none is scoped ONLY to this container so the
           * react-easy-crop gesture handlers fire correctly, while the
           * rest of the modal sheet remains scrollable.
           *
           * Height: 240px on narrow mobile, 280px on wider/desktop.
           * We use a CSS clamp via the style prop to avoid needing a
           * custom Tailwind config entry.
           */}
          <div
            className="relative w-full rounded-xl overflow-hidden bg-black ring-2 ring-primary/30 flex-shrink-0"
            style={{
              height: "clamp(200px, 44svh, 280px)",
              touchAction: "none",
            }}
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
          <div className="w-full flex items-center gap-3 px-1 flex-shrink-0">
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
        </div>

        {/* ── Sticky footer — always visible above home bar ──────── */}
        {/*
         * padding-bottom uses env(safe-area-inset-bottom) so the buttons
         * sit above the iPhone home indicator.  The extra 8px (0.5rem) is
         * breathing room above that inset.
         */}
        <div
          className="flex-shrink-0 px-5 pt-3 border-t border-border/50 bg-card grid grid-cols-2 gap-3"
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
