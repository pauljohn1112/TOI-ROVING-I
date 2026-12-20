import exifr from 'exifr';

export interface ForensicSignal {
  severity: 'warning' | 'caution' | 'info' | 'verified';
  title: string;
  detail: string;
}

export interface MediaForensicReport {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  lastModifiedIso: string;
  width?: number;
  height?: number;
  cameraMake?: string;
  cameraModel?: string;
  lensModel?: string;
  software?: string;
  dateTimeOriginal?: string;
  modifyDate?: string;
  gps?: {
    lat: number;
    lng: number;
    altitude?: number;
  };
  c2paDetected: boolean;
  c2paClaimGenerator?: string;
  aiMetadataMarkers: string[];
  signals: ForensicSignal[];
  rawSummary: Record<string, string>;
}

const MAX_FORENSIC_FILE_BYTES = 25 * 1024 * 1024;
const AI_GENERATOR_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Adobe Firefly / Generative Fill', regex: /adobe\s*firefly|generative\s*fill|com\.adobe\.firefly/i },
  { label: 'Midjourney', regex: /\bmidjourney\b/i },
  { label: 'OpenAI / DALL-E', regex: /\bdall[- ]?e\b|openai|chatgpt\s*image/i },
  { label: 'Stable Diffusion / ComfyUI', regex: /stable\s*diffusion|automatic1111|comfyui|invokeai/i },
  { label: 'Google Imagen / Gemini SynthID Metadata', regex: /made\s*with\s*google\s*ai|trainedalgorithmicmedia|digitalSourceType.*trainedAlgorithmicMedia/i },
  { label: 'Adobe Photoshop', regex: /adobe\s*photoshop/i },
  { label: 'Canva / Snapseed / PicsArt', regex: /\b(canva|snapseed|picsart|lightroom|gimp)\b/i },
];

function formatDateValue(val: unknown): string | undefined {
  if (!val) return undefined;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString();
  }
  const s = String(val).trim();
  return s || undefined;
}

function getImageDimensions(file: File): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({});
    };
    img.src = url;
  });
}

/**
 * Scans the leading and trailing header bytes of an image for C2PA / JUMBF Content Credentials
 * boxes and XMP / PNG text chunks referencing AI generators or editing pipelines.
 */
function scanBinaryHeadersForProvenance(bytes: Uint8Array): {
  c2paDetected: boolean;
  c2paClaimGenerator?: string;
  aiMarkers: string[];
} {
  // Inspect first 512 KB and last 128 KB (C2PA JUMBF & XMP blocks reside in headers or trailing chunks)
  const headSlice = bytes.subarray(0, Math.min(bytes.length, 524_288));
  const tailStart = Math.max(headSlice.length, bytes.length - 131_072);
  const tailSlice = tailStart < bytes.length ? bytes.subarray(tailStart) : new Uint8Array(0);

  const decoder = new TextDecoder('latin1');
  const textChunk = decoder.decode(headSlice) + '\n' + decoder.decode(tailSlice);

  const c2paDetected =
    textChunk.includes('c2pa.assertions') ||
    textChunk.includes('c2pa.claim') ||
    textChunk.includes('jumb') && textChunk.includes('c2pa');

  let c2paClaimGenerator: string | undefined;
  if (c2paDetected) {
    const genMatch = textChunk.match(/claim_generator["'\s:=]+([A-Za-z0-9._\-\/ ()]{3,80})/);
    if (genMatch?.[1]) {
      c2paClaimGenerator = genMatch[1].trim();
    }
  }

  const aiMarkers: string[] = [];
  for (const pat of AI_GENERATOR_PATTERNS) {
    if (pat.regex.test(textChunk)) {
      aiMarkers.push(pat.label);
    }
  }

  return { c2paDetected, c2paClaimGenerator, aiMarkers };
}

export async function analyzeMediaForensics(file: File): Promise<MediaForensicReport> {
  if (file.size > MAX_FORENSIC_FILE_BYTES) {
    throw new Error('Image exceeds the 25 MB client forensic inspection cap.');
  }

  const [buffer, dimensions, exifData] = await Promise.all([
    file.arrayBuffer(),
    getImageDimensions(file),
    exifr
      .parse(file, {
        tiff: true,
        exif: true,
        gps: true,
        xmp: true,
        iptc: true,
        jfif: true,
      })
      .catch(() => null),
  ]);

  const bytes = new Uint8Array(buffer);
  const provenance = scanBinaryHeadersForProvenance(bytes);

  const cameraMake = exifData?.Make ? String(exifData.Make).trim() : undefined;
  const cameraModel = exifData?.Model ? String(exifData.Model).trim() : undefined;
  const lensModel = exifData?.LensModel ? String(exifData.LensModel).trim() : undefined;
  const software = exifData?.Software || exifData?.CreatorTool
    ? String(exifData.Software || exifData.CreatorTool).trim()
    : undefined;
  const dateTimeOriginal = formatDateValue(exifData?.DateTimeOriginal || exifData?.CreateDate);
  const modifyDate = formatDateValue(exifData?.ModifyDate);

  const lat = typeof exifData?.latitude === 'number' && Number.isFinite(exifData.latitude)
    ? exifData.latitude
    : undefined;
  const lng = typeof exifData?.longitude === 'number' && Number.isFinite(exifData.longitude)
    ? exifData.longitude
    : undefined;
  const altitude = typeof exifData?.GPSAltitude === 'number' && Number.isFinite(exifData.GPSAltitude)
    ? Math.round(exifData.GPSAltitude)
    : undefined;
  const gps = lat !== undefined && lng !== undefined ? { lat, lng, altitude } : undefined;

  const aiMetadataMarkers = new Set<string>(provenance.aiMarkers);
  if (software) {
    for (const pat of AI_GENERATOR_PATTERNS) {
      if (pat.regex.test(software)) {
        aiMetadataMarkers.add(pat.label);
      }
    }
  }

  const signals: ForensicSignal[] = [];

  if (provenance.c2paDetected) {
    signals.push({
      severity: 'verified',
      title: 'C2PA Content Credentials Detected',
      detail: provenance.c2paClaimGenerator
        ? `Cryptographic provenance box found (Claim Generator: ${provenance.c2paClaimGenerator}). Verify full signature chain on contentcredentials.org/verify.`
        : 'Embedded C2PA / JUMBF provenance manifest detected in image bytes. Inspect full signing certificate on contentcredentials.org/verify.',
    });
  }

  if (aiMetadataMarkers.size > 0) {
    signals.push({
      severity: 'warning',
      title: 'Editing or AI Pipeline Software Signature Found',
      detail: `Metadata references: ${Array.from(aiMetadataMarkers).join(', ')}. Request the original unedited camera file (RAW/original JPEG) before publishing.`,
    });
  }

  if (!cameraMake && !cameraModel && !dateTimeOriginal) {
    const looksWhatsApp = /^whatsapp image/i.test(file.name) || /^img-\d{8}-wa\d+/i.test(file.name);
    signals.push({
      severity: 'caution',
      title: looksWhatsApp
        ? 'WhatsApp Forward Detected — Original EXIF Stripped'
        : 'Camera EXIF Metadata Missing or Stripped',
      detail: looksWhatsApp
        ? 'Filename matches WhatsApp re-compressed media. Ask the source to send the photo as a "Document" (not Gallery photo) to preserve original camera timestamp and GPS.'
        : 'No camera make, model, or capture timestamp found. Common on screenshots, messaging-app forwards, social media downloads, or AI-generated images.',
    });
  } else {
    signals.push({
      severity: 'verified',
      title: 'Original Camera EXIF Present',
      detail: `Captured on ${[cameraMake, cameraModel].filter(Boolean).join(' ') || 'Unlisted device'}${
        dateTimeOriginal ? ` · Original capture time: ${new Date(dateTimeOriginal).toLocaleString()}` : ''
      }.`,
    });
  }

  if (dateTimeOriginal && modifyDate) {
    const origMs = new Date(dateTimeOriginal).getTime();
    const modMs = new Date(modifyDate).getTime();
    if (!Number.isNaN(origMs) && !Number.isNaN(modMs) && Math.abs(modMs - origMs) > 10 * 60 * 1000) {
      signals.push({
        severity: 'caution',
        title: 'Capture vs. File Modification Time Gap',
        detail: `Original capture (${new Date(origMs).toLocaleString()}) differs from EXIF ModifyDate (${new Date(modMs).toLocaleString()}). Indicates later re-saving or editing.`,
      });
    }
  }

  if (gps) {
    signals.push({
      severity: 'info',
      title: 'Embedded GPS Coordinates Extracted',
      detail: `Lat ${gps.lat.toFixed(5)}, Lng ${gps.lng.toFixed(5)}${
        gps.altitude !== undefined ? ` (Alt ~${gps.altitude}m)` : ''
      }. Cross-check against Google Earth & ISRO Bhuvan below to verify site matches official claim.`,
    });
  } else {
    signals.push({
      severity: 'info',
      title: 'No Embedded GPS Coordinates',
      detail: 'Location tagging was off or stripped during transfer. Verify landmarks manually against Google Street View or ISRO Bhuvan.',
    });
  }

  const rawSummary: Record<string, string> = {};
  const candidateKeys = [
    'Make',
    'Model',
    'LensModel',
    'Software',
    'DateTimeOriginal',
    'ModifyDate',
    'ExposureTime',
    'FNumber',
    'ISO',
    'FocalLength',
    'ColorSpace',
    'Orientation',
    'Artist',
    'Copyright',
  ];
  if (exifData && typeof exifData === 'object') {
    for (const k of candidateKeys) {
      const v = (exifData as Record<string, unknown>)[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        rawSummary[k] = v instanceof Date ? v.toISOString() : String(v).slice(0, 140);
      }
    }
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    mimeType: file.type || 'image/unknown',
    lastModifiedIso: new Date(file.lastModified).toISOString(),
    width: dimensions.width,
    height: dimensions.height,
    cameraMake,
    cameraModel,
    lensModel,
    software,
    dateTimeOriginal,
    modifyDate,
    gps,
    c2paDetected: provenance.c2paDetected,
    c2paClaimGenerator: provenance.c2paClaimGenerator,
    aiMetadataMarkers: Array.from(aiMetadataMarkers),
    signals,
    rawSummary,
  };
}

export function buildVerificationLinks(coords?: { lat: number; lng: number } | null) {
  const hasCoords =
    coords &&
    typeof coords.lat === 'number' &&
    typeof coords.lng === 'number' &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng);

  const lat = hasCoords ? coords.lat.toFixed(6) : null;
  const lng = hasCoords ? coords.lng.toFixed(6) : null;

  return {
    synthIdPortal: 'https://synthid.com/',
    contentCredentialsVerify: 'https://contentcredentials.org/verify',
    googleLens: 'https://lens.google.com/',
    tinEye: 'https://tineye.com/',
    yandexImages: 'https://yandex.com/images/',
    googleEarth:
      lat && lng
        ? `https://earth.google.com/web/@${lat},${lng},450a,800d,35y,0h,0t,0r`
        : 'https://earth.google.com/web/',
    googleMapsSatellite:
      lat && lng
        ? `https://www.google.com/maps/@?api=1&map_action=map&center=${lat},${lng}&zoom=18&basemap=satellite`
        : 'https://www.google.com/maps/',
    googleStreetView:
      lat && lng
        ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`
        : null,
    isroBhuvan:
      lat && lng
        ? `https://bhuvan-app1.nrsc.gov.in/bhuvan2d/bhuvan/bhuvan2d.php?l=en&lat=${lat}&lon=${lng}&z=17`
        : 'https://bhuvan-app1.nrsc.gov.in/bhuvan2d/bhuvan/bhuvan2d.php',
  };
}
