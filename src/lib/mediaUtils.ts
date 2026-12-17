import { EvidenceMedia, FieldCaseRecord } from '../types/investigation';

export async function fileToOptimizedMedia(file: File): Promise<EvidenceMedia> {
  const isVideo = file.type.startsWith('video/');

  if (isVideo) {
    if (file.size > 24 * 1024 * 1024) {
      throw new Error('Video clip exceeds 24 MB. Record or upload a shorter clip (5–20 seconds) for fast field analysis.');
    }
    const dataUrl = await readAsDataUrl(file);
    const base64 = dataUrl.split(',')[1] || '';
    return {
      dataUrl,
      base64,
      mimeType: file.type || 'video/mp4',
      kind: 'video',
      fileName: file.name,
    };
  }

  const rawDataUrl = await readAsDataUrl(file);
  const resized = await resizeImageDataUrl(rawDataUrl, 1280, 0.82);
  return {
    dataUrl: resized,
    base64: resized.split(',')[1] || '',
    mimeType: 'image/jpeg',
    kind: 'image',
    fileName: file.name,
  };
}

export async function urlToEvidenceMedia(url: string, fileName: string): Promise<EvidenceMedia> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to load sample evidence image.');
  }
  const blob = await response.blob();
  const dataUrl = await readAsDataUrl(blob);
  const resized = await resizeImageDataUrl(dataUrl, 1280, 0.82);
  return {
    dataUrl: resized,
    base64: resized.split(',')[1] || '',
    mimeType: 'image/jpeg',
    kind: 'image',
    fileName,
  };
}

export async function createThumbnailDataUrl(dataUrl: string): Promise<string> {
  return resizeImageDataUrl(dataUrl, 360, 0.72);
}

export async function pdfFileToBase64(file: File): Promise<{ base64: string; fileName: string; mimeType: string }> {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('PDF exceeds 20 MB limit. Upload a smaller tender/circular file or paste the relevant clauses.');
  }
  const dataUrl = await readAsDataUrl(file);
  return {
    base64: dataUrl.split(',')[1] || '',
    fileName: file.name,
    mimeType: file.type || 'application/pdf',
  };
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(blob);
  });
}

function resizeImageDataUrl(dataUrl: string, maxDim: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = dataUrl;
  });
}

export function captureCurrentCoords(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(err.message || 'Location permission denied.')),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

export function buildCaseMarkdownReport(record: FieldCaseRecord): string {
  const { result } = record;
  const lines: string[] = [
    `# Field Inspection Dossier: ${result.spatial.headline}`,
    '',
    `- **Lens:** ${record.lensTitle}`,
    `- **Captured:** ${new Date(record.createdAt).toLocaleString()}`,
    record.locationLabel ? `- **Location:** ${record.locationLabel}` : '',
    record.coords ? `- **GPS:** ${record.coords.lat.toFixed(5)}, ${record.coords.lng.toFixed(5)}` : '',
    record.documentName ? `- **Reference Document:** ${record.documentName}` : '',
    `- **Overall Verdict:** ${result.spatial.overallVerdict.replace(/_/g, ' ')}`,
    '',
    '## Executive Summary',
    result.spatial.executiveSummary,
    '',
    '## Calibrated Decisions API Audit',
    ...result.decisions.map((d) => {
      if (d.type === 'noul' && typeof d.noul === 'number') {
        return `- **${d.label}**${d.clauseRef ? ` (${d.clauseRef})` : ''}: ${(d.noul * 100).toFixed(1)}% breach probability (confidence ${(d.confidence * 100).toFixed(0)}%)`;
      }
      if (d.type === 'choice' && d.choice) {
        return `- **${d.label}**: ${d.choice.replace(/_/g, ' ')} (confidence ${(d.confidence * 100).toFixed(0)}%)`;
      }
      if (d.type === 'score' && typeof d.score === 'number') {
        return `- **${d.label}**: ${d.score.toFixed(2)} / ${d.maxScore ?? 4} (confidence ${(d.confidence * 100).toFixed(0)}%)`;
      }
      return '';
    }),
    '',
    '## Spatial Evidence Findings',
    ...result.spatial.detections.map(
      (det, idx) =>
        `${idx + 1}. **${det.label}** [${det.severity.toUpperCase()} · ${det.legalReference}]\n   - Observation: ${det.explanation}\n   - On-site Corroboration: ${det.evidenceNote}`
    ),
    '',
    '## Right-of-Reply Questions',
    ...result.spatial.followUpQuestions.map((q, i) => `${i + 1}. ${q}`),
    '',
    '## Draft RTI / Official Query',
    result.spatial.rtiDraft,
    '',
    '---',
    `*Editorial Notice: ${result.spatial.legalDisclaimer}*`,
  ];
  return lines.filter(Boolean).join('\n');
}

export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
