import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  FileImage,
  Layers,
  MapPin,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { EvidenceMedia, SpatialDetection } from '../types/investigation';

interface SpatialEvidenceCanvasProps {
  media: EvidenceMedia | null;
  referenceMedia: EvidenceMedia | null;
  supportsBeforeAfter: boolean;
  allowVideo: boolean;
  detections: SpatialDetection[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string | null) => void;
  onOpenCamera: () => void;
  onUploadMedia: (file: File) => void;
  onUploadReference: (file: File) => void;
  onClearReference: () => void;
  onLoadSample: () => void;
  sampleLabel: string;
  locationLabel: string;
  coords: { lat: number; lng: number } | null;
  onLocate: () => void;
  locating: boolean;
  isAnalyzing: boolean;
}

const SEVERITY_COLORS: Record<
  SpatialDetection['severity'],
  { border: string; bg: string; labelBg: string }
> = {
  critical: {
    border: 'border-red-600',
    bg: 'bg-red-600/15',
    labelBg: 'bg-red-700 text-white',
  },
  high: {
    border: 'border-orange-500',
    bg: 'bg-orange-500/15',
    labelBg: 'bg-orange-700 text-white',
  },
  medium: {
    border: 'border-amber-500',
    bg: 'bg-amber-500/15',
    labelBg: 'bg-amber-700 text-white',
  },
  low: {
    border: 'border-sky-500',
    bg: 'bg-sky-500/15',
    labelBg: 'bg-sky-700 text-white',
  },
  info: {
    border: 'border-emerald-500',
    bg: 'bg-emerald-500/15',
    labelBg: 'bg-emerald-700 text-white',
  },
};

export const SpatialEvidenceCanvas: React.FC<SpatialEvidenceCanvasProps> = ({
  media,
  referenceMedia,
  supportsBeforeAfter,
  allowVideo,
  detections,
  selectedDetectionId,
  onSelectDetection,
  onOpenCamera,
  onUploadMedia,
  onUploadReference,
  onClearReference,
  onLoadSample,
  sampleLabel,
  locationLabel,
  coords,
  onLocate,
  locating,
  isAnalyzing,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  const [imgDims, setImgDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [stageDims, setStageDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [showOverlays, setShowOverlays] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setStageDims({
        w: entry.contentRect.width,
        h: entry.contentRect.height,
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [media?.dataUrl]);

  // Compute exact object-contain image rectangle inside stage so overlays stay pixel-aligned
  const fittedRect = (() => {
    if (!imgDims.w || !imgDims.h || !stageDims.w || !stageDims.h) {
      return null;
    }
    const stageRatio = stageDims.w / stageDims.h;
    const imgRatio = imgDims.w / imgDims.h;
    let width = stageDims.w;
    let height = stageDims.h;
    if (imgRatio > stageRatio) {
      height = stageDims.w / imgRatio;
    } else {
      width = stageDims.h * imgRatio;
    }
    return {
      width,
      height,
      left: (stageDims.w - width) / 2,
      top: (stageDims.h - height) / 2,
    };
  })();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadMedia(file);
    e.target.value = '';
  };

  const handleRefChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadReference(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept={allowVideo ? 'image/*,video/*' : 'image/*'}
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={refInputRef}
        type="file"
        accept="image/*"
        onChange={handleRefChange}
        className="hidden"
      />

      {/* Primary Visual Viewport */}
      <div
        ref={stageRef}
        className="relative w-full aspect-[4/3] bg-slate-950 flex items-center justify-center overflow-hidden select-none"
      >
        {!media ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-10 max-w-md">
            <FileImage className="w-10 h-10 text-slate-500 mb-3" />
            <h3 className="font-display text-lg font-semibold text-white">
              Capture or Load Field Evidence
            </h3>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Use your phone camera, upload a photo{allowVideo ? ' or short video clip' : ''}, or test immediately with a documentary field sample.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenCamera}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Media</span>
              </button>
              <button
                type="button"
                onClick={onLoadSample}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load Sample: {sampleLabel}
              </button>
            </div>
          </div>
        ) : media.kind === 'video' ? (
          <video
            src={media.dataUrl}
            controls
            playsInline
            className="w-full h-full object-contain"
          />
        ) : (
          <>
            <img
              src={media.dataUrl}
              alt="Primary field evidence"
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                setImgDims({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                });
              }}
              className="w-full h-full object-contain"
            />

            {/* Spatial Bounding Boxes & Point Markers */}
            {showOverlays && fittedRect && detections.length > 0 && (
              <div
                className="absolute pointer-events-none"
                style={{
                  left: `${fittedRect.left}px`,
                  top: `${fittedRect.top}px`,
                  width: `${fittedRect.width}px`,
                  height: `${fittedRect.height}px`,
                }}
              >
                {detections.map((det, idx) => {
                  const palette = SEVERITY_COLORS[det.severity] || SEVERITY_COLORS.medium;
                  const isSelected = selectedDetectionId === det.id;
                  const hasSelection = selectedDetectionId !== null;
                  const dimmed = hasSelection && !isSelected;

                  const hasBox =
                    Array.isArray(det.box_2d) &&
                    det.box_2d.length === 4 &&
                    det.box_2d.every((n) => typeof n === 'number' && !Number.isNaN(n));

                  const hasPoint =
                    Array.isArray(det.point) &&
                    det.point.length === 2 &&
                    det.point.every((n) => typeof n === 'number' && !Number.isNaN(n));

                  return (
                    <React.Fragment key={det.id || idx}>
                      {hasBox && det.box_2d && (
                        <button
                          type="button"
                          onClick={() => onSelectDetection(isSelected ? null : det.id)}
                          aria-label={`Select finding ${idx + 1}: ${det.label}`}
                          className={`absolute pointer-events-auto border-2 transition-opacity cursor-pointer text-left ${palette.border} ${
                            isSelected ? `${palette.bg} ring-2 ring-white z-20` : 'hover:bg-white/10 z-10'
                          } ${dimmed ? 'opacity-30' : 'opacity-100'}`}
                          style={{
                            top: `${Math.max(0, Math.min(100, det.box_2d[0] / 10))}%`,
                            left: `${Math.max(0, Math.min(100, det.box_2d[1] / 10))}%`,
                            height: `${Math.max(2, Math.min(100, (det.box_2d[2] - det.box_2d[0]) / 10))}%`,
                            width: `${Math.max(2, Math.min(100, (det.box_2d[3] - det.box_2d[1]) / 10))}%`,
                          }}
                        >
                          {showLabels && (
                            <span
                              className={`absolute -top-5 left-0 px-1.5 py-0.5 text-[10px] font-mono font-semibold leading-none whitespace-nowrap max-w-[180px] truncate shadow-sm ${palette.labelBg}`}
                            >
                              {idx + 1}. {det.label}
                            </span>
                          )}
                        </button>
                      )}

                      {hasPoint && !hasBox && det.point && (
                        <button
                          type="button"
                          onClick={() => onSelectDetection(isSelected ? null : det.id)}
                          aria-label={`Select marker ${idx + 1}: ${det.label}`}
                          className={`absolute pointer-events-auto -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center font-mono text-[10px] font-bold shadow-md transition-transform cursor-pointer ${palette.labelBg} ${
                            isSelected ? 'scale-125 z-20' : 'z-10'
                          } ${dimmed ? 'opacity-35' : 'opacity-100'}`}
                          style={{
                            top: `${Math.max(0, Math.min(100, det.point[0] / 10))}%`,
                            left: `${Math.max(0, Math.min(100, det.point[1] / 10))}%`,
                          }}
                        >
                          {idx + 1}
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Analyzing Progress Scrim */}
        {isAnalyzing && (
          <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center text-white px-6 text-center z-30">
            <div className="w-8 h-8 border-2 border-white/30 border-t-red-500 rounded-full animate-spin mb-3" />
            <p className="text-sm font-semibold">Running Spatial Forensics &amp; Decisions Audit</p>
            <p className="mt-1 text-xs text-slate-300">
              Locating visual evidence and scoring calibrated compliance probabilities...
            </p>
          </div>
        )}
      </div>

      {/* Optional Reference / Before Image Slot (for Before-vs-After Lens #07) */}
      {supportsBeforeAfter && (
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Layers className="w-4 h-4 text-slate-500 shrink-0" />
            {referenceMedia ? (
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={referenceMedia.dataUrl}
                  alt="Reference completion photo"
                  referrerPolicy="no-referrer"
                  className="w-12 h-9 object-cover rounded border border-slate-300 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Reference / Claimed Photo: {referenceMedia.fileName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Compared directly against primary field image above
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Add Official &ldquo;Completed&rdquo; or Earlier Photo (Optional)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Upload a second image to run side-by-side spatial claim verification
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-slate-900 dark:hover:border-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {referenceMedia ? 'Replace Reference' : 'Upload Reference'}
            </button>
            {referenceMedia && (
              <button
                type="button"
                onClick={onClearReference}
                aria-label="Remove reference image"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Stage Controls Toolbar */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCamera}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Camera</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{allowVideo ? 'Photo / Video' : 'Photo'}</span>
          </button>
          <button
            type="button"
            onClick={onLoadSample}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Field Sample
          </button>
          <button
            type="button"
            onClick={onLocate}
            disabled={locating}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{locating ? 'Locating...' : coords ? 'GPS Tagged' : 'Tag GPS'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {detections.length > 0 && media?.kind === 'image' && (
            <>
              <button
                type="button"
                onClick={() => setShowOverlays((v) => !v)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showOverlays ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showOverlays ? 'Hide Boxes' : 'Show Boxes'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>{showLabels ? 'Labels On' : 'Labels Off'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quiet Metadata Line */}
      {(locationLabel || coords || media) && (
        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
          {media && <span className="truncate max-w-[200px]">{media.fileName}</span>}
          {locationLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[260px]">{locationLabel}</span>
            </>
          )}
          {coords && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
};
