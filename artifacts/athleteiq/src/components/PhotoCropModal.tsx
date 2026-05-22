import { useEffect, useRef, useState, useMemo, useCallback } from "react";

const CANVAS_SIZE = 320; // internal canvas resolution (px)
const OUTPUT_SIZE = 480; // exported image resolution (px)

interface Props {
  file: File;
  onConfirm: (blob: Blob) => void;
  onCancel: () => void;
}

export default function PhotoCropModal({ file, onConfirm, onCancel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);
  const pinchState = useRef<{ dist: number; scale: number } | null>(null);

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create an object URL for the file
  const imgSrc = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(imgSrc), [imgSrc]);

  // Load image into memory
  useEffect(() => {
    setImgLoaded(false);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      // Auto-scale so the image fills the crop circle
      const fitScale =
        Math.max(CANVAS_SIZE / img.naturalWidth, CANVAS_SIZE / img.naturalHeight) * 1.05;
      setScale(fitScale);
      setOffset({ x: 0, y: 0 });
      setImgLoaded(true);
    };
    img.src = imgSrc;
  }, [imgSrc]);

  // Redraw canvas whenever scale/offset/imgLoaded changes
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !imgLoaded) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const x = CANVAS_SIZE / 2 - w / 2 + offset.x;
    const y = CANVAS_SIZE / 2 - h / 2 + offset.y;
    ctx.drawImage(img, x, y, w, h);
  }, [scale, offset, imgLoaded]);

  useEffect(() => { draw(); }, [draw]);

  // ── Mouse handlers ────────────────────────────────────────────────
  function onMouseDown(e: React.MouseEvent) {
    dragState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
    };
  }
  function onMouseMove(e: React.MouseEvent) {
    if (!dragState.current?.active) return;
    setOffset({
      x: dragState.current.baseX + e.clientX - dragState.current.startX,
      y: dragState.current.baseY + e.clientY - dragState.current.startY,
    });
  }
  function onMouseUp() {
    if (dragState.current) dragState.current.active = false;
  }
  function onWheel(e: React.WheelEvent) {
    e.preventDefault();
    setScale((s) => Math.max(0.1, Math.min(10, s * (e.deltaY > 0 ? 0.92 : 1.08))));
  }

  // ── Touch handlers ────────────────────────────────────────────────
  function onTouchStart(e: React.TouchEvent) {
    e.preventDefault();
    if (e.touches.length === 1) {
      dragState.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        baseX: offset.x,
        baseY: offset.y,
      };
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchState.current = { dist: Math.hypot(dx, dy), scale };
    }
  }
  function onTouchMove(e: React.TouchEvent) {
    e.preventDefault();
    if (e.touches.length === 1 && dragState.current?.active) {
      setOffset({
        x: dragState.current.baseX + e.touches[0].clientX - dragState.current.startX,
        y: dragState.current.baseY + e.touches[0].clientY - dragState.current.startY,
      });
    } else if (e.touches.length === 2 && pinchState.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const newDist = Math.hypot(dx, dy);
      setScale(
        Math.max(0.1, Math.min(10, pinchState.current.scale * (newDist / pinchState.current.dist))),
      );
    }
  }
  function onTouchEnd() {
    if (dragState.current) dragState.current.active = false;
  }

  // ── Save ──────────────────────────────────────────────────────────
  function handleSave() {
    const canvas = canvasRef.current;
    if (!canvas || !imgLoaded) return;
    setSaving(true);

    // Render at higher resolution for export
    const out = document.createElement("canvas");
    out.width = OUTPUT_SIZE;
    out.height = OUTPUT_SIZE;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(canvas, 0, 0, CANVAS_SIZE, CANVAS_SIZE, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    out.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) onConfirm(blob);
      },
      "image/jpeg",
      0.93,
    );
  }

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div className="bg-card border border-border rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-scale-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Profile Photo</p>
          <h2 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Crop Photo</h2>
        </div>

        <div className="px-5 pt-4 pb-5 flex flex-col items-center gap-5">
          <p className="text-xs text-muted-foreground text-center">
            Drag to reposition · Scroll or pinch to zoom
          </p>

          {/* Crop circle */}
          <div
            className="relative overflow-hidden rounded-full bg-black ring-4 ring-primary/30 cursor-grab active:cursor-grabbing select-none flex-shrink-0"
            style={{ width: CANVAS_SIZE, height: CANVAS_SIZE, maxWidth: "min(100%, 300px)", aspectRatio: "1" }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
            onWheel={onWheel}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              style={{ display: "block", width: "100%", height: "100%" }}
            />
            {/* Grid overlay to show drag area */}
            {!imgLoaded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>

          {/* Zoom slider */}
          <div className="w-full flex items-center gap-3 px-1">
            <span className="text-base text-muted-foreground leading-none select-none">−</span>
            <input
              type="range"
              min={0.1}
              max={6}
              step={0.01}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              className="flex-1 h-1.5 rounded-full appearance-none bg-border accent-primary cursor-pointer"
              style={{ accentColor: "hsl(var(--primary))" }}
            />
            <span className="text-base text-muted-foreground leading-none select-none">+</span>
          </div>

          {/* Buttons */}
          <div className="w-full grid grid-cols-2 gap-3">
            <button
              onClick={onCancel}
              className="py-3 rounded-xl border border-border bg-surface text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!imgLoaded || saving}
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
