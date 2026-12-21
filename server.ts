/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { LENSES, LENS_MAP } from './src/data/lenses';
import type { LensDefinition, LensId } from './src/types/investigation';

const PRIMARY_INTERACTIONS_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_INTERACTIONS_MODEL = 'gemini-4-hydrogen';
const DECISIONS_MODEL = 'gemini-decision-2';

const ALL_LENS_IDS: LensId[] = LENSES.map((l) => l.id);
const LENS_DIRECTORY_SUMMARY = LENSES.map(
  (l) => `- ${l.id} (Lens ${l.number}: ${l.title}) — ${l.summary} [Statutes: ${l.legalFramework}]`
).join('\n');

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
]);
const MAX_BASE64_MEDIA_CHARS = 35_000_000;
const MAX_BASE64_AUDIO_CHARS = 22_000_000;
const MAX_BASE64_PDF_CHARS = 28_000_000;
const MAX_VAULT_TEXT_DOCS = 20;
const MAX_TOTAL_VAULT_TEXT_CHARS = 64_000;
const MAX_VAULT_BINARY_PDFS = 2;
const MAX_TOTAL_VAULT_PDF_BASE64_CHARS = 10_000_000;

function isAllowedMediaMime(mime: unknown, kind: unknown): boolean {
  if (typeof mime !== 'string') return false;
  const normalized = mime.split(';')[0].trim().toLowerCase();
  if (kind === 'video' || normalized.startsWith('video/')) {
    return ALLOWED_VIDEO_MIMES.has(normalized);
  }
  return ALLOWED_IMAGE_MIMES.has(normalized);
}

function normalizeAllowedAudioMime(mime: unknown): string | null {
  if (typeof mime !== 'string') return null;
  const normalized = mime.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(normalized)) return null;
  if (normalized === 'audio/m4a' || normalized === 'audio/x-m4a') return 'audio/mp4';
  if (normalized === 'audio/x-wav') return 'audio/wav';
  return normalized;
}

function clampString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function getApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.API_KEY;
}

function createInteractionsClient(apiKey: string) {
  return new GoogleGenAI({ apiKey });
}

let cachedV1BetaKey: string | undefined;
let cachedV1BetaClient: GoogleGenAI | null = null;

function getV1BetaClient(apiKey: string): GoogleGenAI {
  if (!cachedV1BetaClient || cachedV1BetaKey !== apiKey) {
    cachedV1BetaKey = apiKey;
    cachedV1BetaClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedV1BetaClient;
}

function createDecisionsClient(apiKey: string) {
  return getV1BetaClient(apiKey);
}

function createAudioClient(apiKey: string) {
  return getV1BetaClient(apiKey);
}

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  params: {
    input: any;
    system_instruction?: string;
    generation_config?: { thinking_level?: 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' };
    response_format?: any;
    store?: boolean;
  }
): Promise<{ interaction: any; modelUsed: string }> {
  try {
    const interaction = await ai.interactions.create({
      ...params,
      model: PRIMARY_INTERACTIONS_MODEL,
    } as any);
    return { interaction, modelUsed: PRIMARY_INTERACTIONS_MODEL };
  } catch (primaryErr: any) {
    const msg = String(primaryErr?.message || '');
    const status = primaryErr?.status || primaryErr?.statusCode;
    const isTransient =
      status === 503 ||
      status === 429 ||
      status === 500 ||
      status === 504 ||
      /\b(503|429|500|504|overloaded|high demand|temporarily unavailable)\b/i.test(msg);

    if (!isTransient) {
      throw primaryErr;
    }

    console.warn(
      `[Backend] ${PRIMARY_INTERACTIONS_MODEL} transient error (${status || msg.slice(0, 80)}); failing over to ${FALLBACK_INTERACTIONS_MODEL}`
    );
    const interaction = await ai.interactions.create({
      ...params,
      model: FALLBACK_INTERACTIONS_MODEL,
    } as any);
    return { interaction, modelUsed: FALLBACK_INTERACTIONS_MODEL };
  }
}

function safeParseJson(raw: string): any {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]);
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Model returned non-JSON structured output.');
  }
}

function sanitizeDecisionKey(raw: string, fallbackIdx: number): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
  return cleaned.length > 0 ? cleaned : `clause_${fallbackIdx}`;
}

function buildMultimodalBlocks(payload: {
  media?: { base64: string; mimeType: string; kind: 'image' | 'video' };
  referenceMedia?: { base64: string; mimeType: string };
  document?: { base64?: string; mimeType?: string; pastedText?: string; fileName?: string };
  vaultDocuments?: Array<{
    title: string;
    category?: string;
    authority?: string;
    contentText?: string;
    pdfBase64?: string;
    mimeType?: string;
  }>;
  contextText: string;
}) {
  const blocks: any[] = [];
  blocks.push({ type: 'text', text: payload.contextText + '\n' });

  if (Array.isArray(payload.vaultDocuments) && payload.vaultDocuments.length > 0) {
    const textDocs = payload.vaultDocuments
      .filter((vdoc) => typeof vdoc?.contentText === 'string' && vdoc.contentText.trim().length > 0)
      .slice(0, MAX_VAULT_TEXT_DOCS);

    const perDocCharBudget =
      textDocs.length > 0
        ? Math.min(8000, Math.max(2500, Math.floor(MAX_TOTAL_VAULT_TEXT_CHARS / textDocs.length)))
        : 8000;

    const textVaultParts: string[] = [];
    for (const vdoc of textDocs) {
      const title = clampString(vdoc.title, 180) || 'Vault Reference';
      const category = clampString(vdoc.category, 80) || 'Rulebook';
      const authority = clampString(vdoc.authority, 140);
      const excerpt = vdoc.contentText!.trim().slice(0, perDocCharBudget);
      textVaultParts.push(
        `[PERMANENT VAULT REFERENCE — ${category}: ${title}${authority ? ` (${authority})` : ''}]\n${excerpt}`
      );
    }

    if (textVaultParts.length > 0) {
      blocks.push({
        type: 'text',
        text: `\n=== PERMANENT VAULT LAWS, NOTIFICATIONS & UNIVERSAL TENDER BASELINES (${textVaultParts.length} active) ===\nApply all relevant statutory clauses and universal tender conditions below alongside any site-specific tender uploaded for this inspection:\n\n${textVaultParts.join('\n\n')}\n`,
      });
    }

    // Binary PDF fallback is strictly limited to scanned PDFs without extracted text (max 2 docs / ~7.5 MB total)
    const binaryPdfDocs = payload.vaultDocuments.filter(
      (vdoc) =>
        (!vdoc?.contentText || !vdoc.contentText.trim()) &&
        typeof vdoc?.pdfBase64 === 'string' &&
        vdoc.pdfBase64.length > 0 &&
        vdoc.mimeType === 'application/pdf'
    );

    let attachedBinaryCount = 0;
    let totalBinaryChars = 0;
    for (const vdoc of binaryPdfDocs) {
      if (attachedBinaryCount >= MAX_VAULT_BINARY_PDFS) break;
      if (totalBinaryChars + vdoc.pdfBase64!.length > MAX_TOTAL_VAULT_PDF_BASE64_CHARS) continue;
      attachedBinaryCount++;
      totalBinaryChars += vdoc.pdfBase64!.length;
      blocks.push({
        type: 'text',
        text: `\nPermanent Vault Scanned PDF Attached: ${clampString(vdoc.title, 180)} (${clampString(vdoc.authority || vdoc.category, 140) || 'Official Reference'}):\n`,
      });
      blocks.push({
        type: 'document',
        data: vdoc.pdfBase64,
        mime_type: 'application/pdf',
      });
    }
  }

  if (payload.document?.pastedText?.trim()) {
    blocks.push({
      type: 'text',
      text: `\nSite-Specific Attached Tender / Circular (${payload.document.fileName || 'Pasted Clauses'}):\n${payload.document.pastedText.trim().slice(0, 24000)}\n`,
    });
  }

  if (payload.document?.base64 && payload.document?.mimeType === 'application/pdf') {
    blocks.push({
      type: 'document',
      data: payload.document.base64,
      mime_type: 'application/pdf',
    });
  }

  if (payload.media?.base64 && payload.media?.mimeType) {
    if (payload.media.kind === 'video' || payload.media.mimeType.startsWith('video/')) {
      blocks.push({
        type: 'video',
        data: payload.media.base64,
        mime_type: payload.media.mimeType,
      });
    } else {
      blocks.push({
        type: 'image',
        data: payload.media.base64,
        mime_type: payload.media.mimeType,
      });
    }
  }

  if (payload.referenceMedia?.base64 && payload.referenceMedia?.mimeType) {
    blocks.push({
      type: 'text',
      text: '\nSecond image below is the Reference / Before / Official Completion Claim image for comparison:\n',
    });
    blocks.push({
      type: 'image',
      data: payload.referenceMedia.base64,
      mime_type: payload.referenceMedia.mimeType,
    });
  }

  return blocks;
}

const SPATIAL_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string', description: 'Crisp newsroom-style finding headline (max 14 words).' },
    executiveSummary: {
      type: 'string',
      description: '3 to 4 concise factual sentences summarizing what is visually verified and what loopholes or risks stand out.',
    },
    overallVerdict: {
      type: 'string',
      enum: ['critical_breach', 'probable_violation', 'needs_corroboration', 'largely_compliant'],
    },
    legalDisclaimer: {
      type: 'string',
      description: 'Short journalistic verification guardrail appropriate to the lens.',
    },
    detectedSceneType: {
      type: 'string',
      description:
        'Concise 3-8 word factual description of the actual visible scene/setting (e.g. "Indoor Office Fire Extinguisher Station", "Urban Asphalt Road Sinkhole", "School Bus Boarding Gate").',
    },
    recommendedLensId: {
      type: 'string',
      enum: ALL_LENS_IDS,
      description:
        'Single best-matching lens ID from the 12 investigative lenses based strictly on what is actually visible in the uploaded media.',
    },
    contextMatchedOriginalLens: {
      type: 'boolean',
      description:
        'True if the visible scene genuinely matches the journalist-selected lens domain; false if the photo/video belongs to a different subject or setting.',
    },
    dynamicDecisionQuestions: {
      type: 'array',
      description:
        '3 to 4 concise yes/no VIOLATION/HAZARD audit questions tailored STRICTLY to what is visibly present in this exact scene and its applicable Indian laws/standards. CRITICAL POLARITY RULE: Every item MUST be phrased as a BREACH/DEFECT/HAZARD check (where YES/true = violation or missing safeguard, NO/false = compliant) because the UI renders high probabilities as "Likely Breach". NEVER phrase a question or label as positive compliance (e.g. write "Obstructed Extinguisher Access" or "Inadequate Safety Barricading", NEVER "Clear Access" or "Adequate Barricades"). Never ask road/drainage/lane questions on indoor or non-road photos.',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Short snake_case violation identifier e.g. extinguisher_on_floor, inadequate_barricading' },
          label: { type: 'string', description: 'Crisp 4-8 word VIOLATION/LAPSE title shown in UI (e.g. "Extinguisher Placed on Floor", "Obstructed Access or Signage", "Missing Safety Barricades").' },
          clauseRef: {
            type: 'string',
            description: 'Exact Indian standard or statute section e.g. IS 2190 / NBC 2016 Pt 4.',
          },
          instructions: {
            type: 'string',
            description:
              'Yes/No question strictly asking whether a VIOLATION, DEFECT, or MISSING SAFEGUARD is visible ("Does the evidence show a breach/hazard/absence of ...?") so higher probability ALWAYS means higher breach likelihood.',
          },
          trueDescription: {
            type: 'string',
            description: 'Concrete visible evidence confirming the VIOLATION, defect, hazard, or missing safeguard.',
          },
          falseDescription: {
            type: 'string',
            description: 'Concrete visible evidence confirming COMPLIANCE or absence of this violation/hazard.',
          },
        },
        required: ['key', 'label', 'clauseRef', 'instructions', 'trueDescription', 'falseDescription'],
      },
    },
    detections: {
      type: 'array',
      description: 'Spatially localized visual findings, violations, compliance markers, or count points.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string', description: 'Short 2-6 word label for overlay tag.' },
          category: {
            type: 'string',
            enum: ['violation', 'hazard', 'count_point', 'compliance', 'gesture_cue', 'change_diff'],
          },
          severity: {
            type: 'string',
            enum: ['critical', 'high', 'medium', 'low', 'info'],
          },
          box_2d: {
            type: 'array',
            items: { type: 'number' },
            description: 'Tight 2D bounding box [ymin, xmin, ymax, xmax] normalized 0 to 1000 on primary image.',
          },
          point: {
            type: 'array',
            items: { type: 'number' },
            description: 'Optional [y, x] point coordinate normalized 0 to 1000.',
          },
          legalReference: {
            type: 'string',
            description: 'Exact Indian law section, IRC/CMVR/CBSE/ECI rule, or tender clause number.',
          },
          explanation: {
            type: 'string',
            description: 'Concrete observable evidence visible in the image/video justifying this finding.',
          },
          evidenceNote: {
            type: 'string',
            description: 'Specific on-site corroboration step or measurement the reporter should record.',
          },
        },
        required: ['id', 'label', 'category', 'severity', 'legalReference', 'explanation', 'evidenceNote'],
      },
    },
    countSummary: {
      type: 'object',
      properties: {
        totalCount: { type: 'number' },
        breakdown: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              count: { type: 'number' },
            },
            required: ['label', 'count'],
          },
        },
        estimationMethod: { type: 'string' },
      },
      required: ['totalCount', 'breakdown', 'estimationMethod'],
    },
    lipGestureCandidates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          phraseOrGesture: { type: 'string' },
          cueType: {
            type: 'string',
            enum: ['lip_movement', 'hand_gesture', 'sign_language', 'posture_cue'],
          },
          likelihoodLabel: { type: 'string' },
          visualBasis: { type: 'string' },
          cautionNote: { type: 'string' },
        },
        required: ['phraseOrGesture', 'cueType', 'likelihoodLabel', 'visualBasis', 'cautionNote'],
      },
    },
    beforeAfterDiffs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          area: { type: 'string' },
          claimedOrBefore: { type: 'string' },
          observedNow: { type: 'string' },
          status: {
            type: 'string',
            enum: ['verified_done', 'partial_or_substandard', 'missing_or_unchanged', 'suspected_recycled'],
          },
        },
        required: ['area', 'claimedOrBefore', 'observedNow', 'status'],
      },
    },
    followUpQuestions: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 pointed right-of-reply questions for officials, police, or contractors.',
    },
    rtiDraft: {
      type: 'string',
      description: 'Concise ready-to-file RTI / Official Right-of-Reply query draft citing the observed gaps and clauses.',
    },
  },
  required: [
    'headline',
    'executiveSummary',
    'overallVerdict',
    'legalDisclaimer',
    'detectedSceneType',
    'recommendedLensId',
    'contextMatchedOriginalLens',
    'dynamicDecisionQuestions',
    'detections',
    'followUpQuestions',
    'rtiDraft',
  ],
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 2);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Baseline security headers (iframe-compatible; omits X-Frame-Options for AI Studio preview)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(self)');
    const normalizedPath = req.path.toLowerCase();
    if (
      normalizedPath === '/server.ts' ||
      normalizedPath === '/server.cjs' ||
      normalizedPath === '/server.cjs.map' ||
      normalizedPath.startsWith('/.env')
    ) {
      return res.status(404).json({ error: 'Not found.' });
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', hasApiKey: Boolean(getApiKey()) });
  });

  // 1. Extract visually verifiable clauses from an uploaded Tender / Circular PDF or text
  app.post('/api/extract-clauses', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
      }

      const { document, lensTitle, legalFramework } = req.body || {};
      if (!document?.base64 && !document?.pastedText?.trim()) {
        return res.status(400).json({ error: 'Provide a PDF document or pasted tender/rule text.' });
      }
      if (document?.base64) {
        if (typeof document.base64 !== 'string' || document.base64.length > MAX_BASE64_PDF_CHARS) {
          return res.status(413).json({ error: 'Attached PDF exceeds the maximum allowed size.' });
        }
        if (document.mimeType !== 'application/pdf') {
          return res.status(400).json({ error: 'Only PDF files are supported for binary document extraction.' });
        }
      }

      const ai = createInteractionsClient(apiKey);
      const blocks: any[] = [
        {
          type: 'text',
          text: `You are an investigative journalism audit assistant working under the "${lensTitle || 'Civic Inspection'}" lens (${legalFramework || 'Indian Civic Norms'}). Extract up to 6 concise, VISUALLY VERIFIABLE inspection rules or clauses from the attached tender, work order, or circular so a field reporter can verify them on-site with photos or video.\n`,
        },
      ];

      if (document.pastedText?.trim()) {
        blocks.push({ type: 'text', text: document.pastedText.trim().slice(0, 45000) });
      } else if (document.base64 && document.mimeType === 'application/pdf') {
        blocks.push({
          type: 'document',
          data: document.base64,
          mime_type: 'application/pdf',
        });
      }

      const { interaction } = await createInteractionWithFallback(ai, {
        input: blocks,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'Extract concrete, visually inspectable compliance checks only. Phrase each question as a positive yes/no violation check ("Does the evidence show a breach of ...?") so probability scores represent breach likelihood.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              clauses: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    clauseRef: { type: 'string', description: 'Clause/section number e.g. Cl. 4.1' },
                    title: { type: 'string', description: 'Short 3-6 word checklist title' },
                    question: {
                      type: 'string',
                      description: 'Yes/No question checking whether this clause is VIOLATED in visual evidence.',
                    },
                    trueDescription: { type: 'string', description: 'What visual evidence confirms a breach.' },
                    falseDescription: { type: 'string', description: 'What visual evidence confirms compliance.' },
                  },
                  required: ['clauseRef', 'title', 'question', 'trueDescription', 'falseDescription'],
                },
              },
            },
            required: ['clauses'],
          },
        },
        store: false,
      });

      const parsed = safeParseJson(interaction.output_text || '{"clauses":[]}');
      const clauses = Array.isArray(parsed.clauses)
        ? parsed.clauses.slice(0, 6).map((c: any, idx: number) => ({
            id: sanitizeDecisionKey(`doc_${c.clauseRef || idx}_${idx}`, idx),
            clauseRef: String(c.clauseRef || `Clause ${idx + 1}`),
            title: String(c.title || `Extracted Clause ${idx + 1}`),
            question: String(c.question || ''),
            trueDescription: String(c.trueDescription || 'Visible breach of clause.'),
            falseDescription: String(c.falseDescription || 'Visible compliance with clause.'),
            enabled: true,
          }))
        : [];

      return res.json({ clauses });
    } catch (error: any) {
      console.error('[Backend] /api/extract-clauses error:', error);
      return res.status(500).json({ error: error?.message || 'Failed to extract tender clauses.' });
    }
  });

  // 2. Dual-Engine Field Inspection: Spatial Vision (Interactions API) + Calibrated Audit (Decisions API)
  app.post('/api/inspect', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
      }

      const {
        lens,
        media,
        referenceMedia,
        document,
        vaultDocuments = [],
        reporterNotes,
        locationLabel,
        customClauses = [],
        autoDetectScene = true,
      } = req.body || {};

      if (!lens || typeof lens !== 'object' || !media?.base64 || typeof media.base64 !== 'string') {
        return res.status(400).json({ error: 'Lens definition and field image/video are required.' });
      }
      if (!isAllowedMediaMime(media.mimeType, media.kind)) {
        return res.status(400).json({ error: 'Unsupported media type. Use JPEG, PNG, WebP, MP4, or WebM.' });
      }
      if (media.base64.length > MAX_BASE64_MEDIA_CHARS) {
        return res.status(413).json({ error: 'Uploaded media exceeds the maximum allowed size.' });
      }
      if (referenceMedia?.base64) {
        if (
          typeof referenceMedia.base64 !== 'string' ||
          referenceMedia.base64.length > MAX_BASE64_MEDIA_CHARS ||
          !isAllowedMediaMime(referenceMedia.mimeType, 'image')
        ) {
          return res.status(400).json({ error: 'Reference comparison file must be a valid JPEG, PNG, or WebP image.' });
        }
      }
      if (document?.base64) {
        if (
          typeof document.base64 !== 'string' ||
          document.base64.length > MAX_BASE64_PDF_CHARS ||
          document.mimeType !== 'application/pdf'
        ) {
          return res.status(400).json({ error: 'Site-specific binary document must be a valid PDF under 20 MB.' });
        }
      }

      const useAutoDetect = autoDetectScene !== false;
      const requestedLens: LensDefinition =
        (typeof lens.id === 'string' && LENS_MAP[lens.id as LensId]) || (lens as LensDefinition);

      const safeLocation = clampString(locationLabel, 240);
      const safeNotes = clampString(reporterNotes, 2000);
      const safeLensTitle = clampString(requestedLens.title, 160) || 'Field Inspection';
      const safeLensBeat = clampString(requestedLens.beat, 120);
      const safeLegalFramework = clampString(requestedLens.legalFramework, 300);
      const safeSpatialInstructions = clampString(requestedLens.spatialInstructions, 2500);

      const enabledCustomClauses = Array.isArray(customClauses)
        ? customClauses
            .filter((c: any) => c && c.enabled && typeof c.question === 'string' && c.question.trim())
            .slice(0, 8)
        : [];

      const clauseContext = enabledCustomClauses.length
        ? `\nSpecific Tender / Vault Clauses to audit (apply ONLY if relevant to the actual visible scene):\n${enabledCustomClauses
            .map((c: any) => `- [${clampString(c.clauseRef, 40)}] ${clampString(c.title, 120)}: ${clampString(c.question, 300)}`)
            .join('\n')}`
        : '';

      const autoDetectGuidance = useAutoDetect
        ? `\nCONTEXT-AWARE AUTO-DETECT SCENE MODE IS ENABLED:
1. First inspect what is ACTUALLY visible in the image/video and classify \`detectedSceneType\` and \`recommendedLensId\` from the 12 available investigative lenses below:
${LENS_DIRECTORY_SUMMARY}
2. Set \`contextMatchedOriginalLens\` to true ONLY if the visible media genuinely belongs to the currently selected lens ("${requestedLens.id}"). If the photo clearly belongs to a different domain (for example, an indoor office fire extinguisher or blocked fire exit photographed while Public Works / Tender Auditor is open -> choose "fire-safety"; a school bus -> "school-safety"; road traffic -> "traffic-violations"), set \`contextMatchedOriginalLens\` to false, set \`recommendedLensId\` to the matching lens, and conduct your ENTIRE spatial analysis, detections, legal citations, follow-up questions, and RTI draft using that matching lens's Indian legal framework!
3. Generate 3 to 4 \`dynamicDecisionQuestions\` tailored STRICTLY to what is visibly present in this exact scene (never generate road, lane-marking, or drainage checks for indoor/non-road scenes, and never generate indoor checks for road scenes). EVERY dynamic question and label MUST test for a VIOLATION/HAZARD/MISSING SAFEGUARD (where YES/true = breach, NO/false = compliant)—never write positive compliance checks like "Clear Access" or "Adequate Barricades".`
        : `\nMANUAL LENS MODE (Auto-Detect disabled):
1. Classify \`detectedSceneType\`, \`recommendedLensId\`, and \`contextMatchedOriginalLens\` honestly against the 12 lenses below:
${LENS_DIRECTORY_SUMMARY}
2. Keep your primary audit anchored to the journalist's chosen lens ("${requestedLens.id}" — ${safeLensTitle}), while generating 3 to 4 \`dynamicDecisionQuestions\` grounded strictly in what is visibly present in the photo/video (always framed as VIOLATION/HAZARD checks where YES/true = breach, NO/false = compliant).`;

      const spatialContextText = [
        `Journalist-Selected Mode: ${safeLensTitle}${safeLensBeat ? ` (${safeLensBeat})` : ''} [lensId: ${requestedLens.id}]`,
        safeLegalFramework ? `Selected Lens Legal / Regulatory Framework: ${safeLegalFramework}` : '',
        safeLocation ? `Field Location: ${safeLocation}` : '',
        safeNotes ? `Reporter Field Notes: ${safeNotes}` : '',
        clauseContext,
        safeSpatialInstructions ? `\nSelected Lens Task Instructions: ${safeSpatialInstructions}` : '',
        autoDetectGuidance,
        `\nIMPORTANT: Apply relevant attached Permanent Vault rulebooks and any site-specific uploaded tender ONLY where applicable to the actual visible scene. Return accurate 2D bounding boxes [ymin, xmin, ymax, xmax] normalized 0-1000 on the primary field image (and [y, x] points when counting people/vehicles). Never fabricate objects or cite unrelated road/drainage rules on indoor scenes.`,
      ]
        .filter(Boolean)
        .join('\n');

      const spatialBlocks = buildMultimodalBlocks({
        media,
        referenceMedia,
        document,
        vaultDocuments,
        contextText: spatialContextText,
      });

      const ai = createInteractionsClient(apiKey);
      const decisionsAi = createDecisionsClient(apiKey);

      // STAGE 1: Spatial Vision + Context Detection + Scene-Specific Dynamic Rubrics
      const { interaction: spatialInteraction } = await createInteractionWithFallback(ai, {
        input: spatialBlocks,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'You are a veteran Indian investigative journalism visual forensics assistant. Be rigorous, factual, non-sensational, and precise with spatial coordinates [ymin, xmin, ymax, xmax] (0-1000). Always respect the actual visual context of the scene and distinguish visually observed facts from legal determinations.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SPATIAL_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const spatialRaw = spatialInteraction.output_text || '';
      const spatial = safeParseJson(spatialRaw);

      // Determine the effective lens after Stage 1 scene classification
      const recommendedId =
        typeof spatial?.recommendedLensId === 'string' && LENS_MAP[spatial.recommendedLensId as LensId]
          ? (spatial.recommendedLensId as LensId)
          : requestedLens.id;

      const autoSwitched = useAutoDetect && recommendedId !== requestedLens.id;
      const effectiveLens: LensDefinition = autoSwitched ? LENS_MAP[recommendedId] : requestedLens;
      const detectedSceneType = clampString(spatial?.detectedSceneType, 140) || undefined;
      const contextMatched = spatial?.contextMatchedOriginalLens !== false && !autoSwitched;

      // STAGE 2: Assemble Context-Aware Batched Decisions 2 Questions
      const decisionsQuestions: Record<string, any> = {};
      const decisionMeta: Record<
        string,
        { label: string; clauseRef?: string; type: 'noul' | 'choice' | 'score'; maxScore?: number }
      > = {};

      const validDynamicNoul = Array.isArray(spatial?.dynamicDecisionQuestions)
        ? spatial.dynamicDecisionQuestions
            .filter(
              (q: any) =>
                q &&
                typeof q.label === 'string' &&
                q.label.trim().length > 0 &&
                typeof q.instructions === 'string' &&
                q.instructions.trim().length > 0 &&
                typeof q.trueDescription === 'string' &&
                q.trueDescription.trim().length > 0 &&
                typeof q.falseDescription === 'string' &&
                q.falseDescription.trim().length > 0
            )
            .slice(0, 4)
        : [];

      const useDynamicNoul = validDynamicNoul.length >= 2;

      if (useDynamicNoul) {
        // Prioritize Stage 1's scene-grounded Yes/No checks so irrelevant rubrics are never scored
        validDynamicNoul.forEach((q: any, idx: number) => {
          const key = sanitizeDecisionKey(`scene_${q.key || idx}`, idx);
          decisionsQuestions[key] = {
            type: 'noul',
            instructions: clampString(q.instructions, 400),
            criteria: {
              true_description: clampString(q.trueDescription, 280),
              false_description: clampString(q.falseDescription, 280),
            },
          };
          decisionMeta[key] = {
            label: clampString(q.label, 120),
            clauseRef: clampString(q.clauseRef, 80) || undefined,
            type: 'noul',
          };
        });

        // Pair scene-grounded checks with the effective lens's calibrated choice & severity score rubrics
        for (const q of (effectiveLens.decisionQuestions || []).filter(
          (item) => item.type === 'choice' || item.type === 'score'
        )) {
          const key = sanitizeDecisionKey(q.key, Object.keys(decisionsQuestions).length);
          if (q.type === 'choice') {
            decisionsQuestions[key] = {
              type: 'choice',
              instructions: q.instructions,
              criteria: q.criteria,
            };
            decisionMeta[key] = { label: q.label, type: 'choice' };
          } else if (q.type === 'score') {
            decisionsQuestions[key] = {
              type: 'score',
              instructions: q.instructions,
              criteria: q.criteria,
            };
            decisionMeta[key] = {
              label: q.label,
              type: 'score',
              maxScore: Array.isArray(q.criteria) ? q.criteria.length - 1 : 4,
            };
          }
        }
      } else {
        // Fallback to the effective lens's full calibrated rubric
        for (const q of (effectiveLens.decisionQuestions || []).slice(0, 10)) {
          const key = sanitizeDecisionKey(q.key, Object.keys(decisionsQuestions).length);
          if (q.type === 'noul') {
            decisionsQuestions[key] = {
              type: 'noul',
              instructions: q.instructions,
              criteria: {
                true_description: q.trueDescription,
                false_description: q.falseDescription,
              },
            };
            decisionMeta[key] = { label: q.label, clauseRef: q.clauseRef, type: 'noul' };
          } else if (q.type === 'choice') {
            decisionsQuestions[key] = {
              type: 'choice',
              instructions: q.instructions,
              criteria: q.criteria,
            };
            decisionMeta[key] = { label: q.label, type: 'choice' };
          } else if (q.type === 'score') {
            decisionsQuestions[key] = {
              type: 'score',
              instructions: q.instructions,
              criteria: q.criteria,
            };
            decisionMeta[key] = {
              label: q.label,
              type: 'score',
              maxScore: Array.isArray(q.criteria) ? q.criteria.length - 1 : 4,
            };
          }
        }
      }

      // Only append custom tender/Vault clauses when the scene matches the original lens
      // (prevents road/tender Vault clauses from leaking into an auto-switched indoor fire safety photo)
      if (contextMatched && enabledCustomClauses.length > 0) {
        const remainingSlots = Math.max(0, 12 - Object.keys(decisionsQuestions).length);
        enabledCustomClauses.slice(0, remainingSlots).forEach((clause: any, idx: number) => {
          const key = sanitizeDecisionKey(`clause_${clause.id || idx}`, idx);
          decisionsQuestions[key] = {
            type: 'noul',
            instructions: `[${clause.clauseRef}] ${clause.question}`,
            criteria: {
              true_description: clause.trueDescription || 'Visible breach of this clause.',
              false_description: clause.falseDescription || 'Visible compliance with this clause.',
            },
          };
          decisionMeta[key] = {
            label: clause.title,
            clauseRef: clause.clauseRef,
            type: 'noul',
          };
        });
      }

      const decisionBlocks = buildMultimodalBlocks({
        media,
        referenceMedia: effectiveLens.supportsBeforeAfter ? referenceMedia : undefined,
        document,
        vaultDocuments: autoSwitched ? [] : vaultDocuments,
        contextText: [
          `Field Inspection Evidence for: ${effectiveLens.title}`,
          detectedSceneType ? `Detected Scene Context: ${detectedSceneType}` : '',
          `Applicable Framework: ${effectiveLens.legalFramework}`,
          safeLocation ? `Location: ${safeLocation}` : '',
          safeNotes ? `Reporter Notes: ${safeNotes}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      let decisions: any[] = [];
      let decisionsError: string | undefined;

      try {
        const decisionResp = await decisionsAi.decisions.create({
          model: DECISIONS_MODEL,
          input: decisionBlocks,
          questions: decisionsQuestions,
        });

        if (!decisionResp?.answers) {
          decisionsError =
            'Decisions API returned no calibrated answers (input may have been filtered by safety policy).';
        } else {
          for (const [key, meta] of Object.entries(decisionMeta)) {
            const ans = (decisionResp.answers as Record<string, any>)[key];
            if (!ans) continue;
            if (ans.type === 'noul') {
              decisions.push({
                key,
                label: meta.label,
                clauseRef: meta.clauseRef,
                type: 'noul',
                noul: ans.noul,
                confidence: ans.confidence,
              });
            } else if (ans.type === 'choice') {
              decisions.push({
                key,
                label: meta.label,
                type: 'choice',
                choice: ans.choice,
                probabilities: ans.probabilities,
                confidence: ans.confidence,
              });
            } else if (ans.type === 'score') {
              decisions.push({
                key,
                label: meta.label,
                type: 'score',
                score: ans.score,
                maxScore: meta.maxScore,
                legend: ans.legend,
                probabilities: ans.probabilities,
                confidence: ans.confidence,
              });
            }
          }
        }
      } catch (decErr: any) {
        console.error('[Backend] Decisions API error:', decErr);
        decisionsError =
          decErr?.message || 'Calibrated Decisions API check unavailable for this request.';
      }

      // Omit internal dynamicDecisionQuestions array from spatial payload sent to browser
      if (spatial && typeof spatial === 'object' && 'dynamicDecisionQuestions' in spatial) {
        delete spatial.dynamicDecisionQuestions;
      }

      return res.json({
        spatial,
        decisions,
        decisionsError,
        appliedLensId: effectiveLens.id,
        appliedLensTitle: effectiveLens.title,
        appliedLegalFramework: effectiveLens.legalFramework,
        autoSwitched,
        detectedSceneType,
        analyzedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[Backend] /api/inspect error:', error);
      return res.status(500).json({ error: error?.message || 'Field inspection analysis failed.' });
    }
  });

  // 3. Newsroom Follow-Up Q&A grounded on the current inspection, Vault & evidence
  app.post('/api/ask-evidence', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
      }

      const {
        question,
        lensTitle,
        legalFramework,
        spatialSummary,
        media,
        document,
        vaultDocuments = [],
      } = req.body || {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Enter a follow-up question.' });
      }
      if (question.length > 1500) {
        return res.status(400).json({ error: 'Follow-up question is too long (max 1500 characters).' });
      }
      if (media?.base64 && (!isAllowedMediaMime(media.mimeType, media.kind) || typeof media.base64 !== 'string' || media.base64.length > MAX_BASE64_MEDIA_CHARS)) {
        return res.status(400).json({ error: 'Invalid or oversized media attachment.' });
      }

      const ai = createInteractionsClient(apiKey);
      const blocks = buildMultimodalBlocks({
        media,
        document,
        vaultDocuments,
        contextText: [
          `Active Investigative Mode: ${lensTitle} (${legalFramework})`,
          spatialSummary ? `Prior Inspection Findings:\n${JSON.stringify(spatialSummary).slice(0, 8000)}` : '',
          `\nJournalist's Follow-Up Question:\n${question.trim()}`,
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const { interaction } = await createInteractionWithFallback(ai, {
        input: blocks,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'You are a sharp investigative newsroom editor & legal-beat researcher. Give direct, evidence-grounded answers in crisp plain English (max 220 words unless asked for a formal draft). Never invent facts not visible in the evidence or attached documents.',
        store: false,
      });

      return res.json({
        answer: interaction.output_text?.trim() || 'No response returned.',
      });
    } catch (error: any) {
      console.error('[Backend] /api/ask-evidence error:', error);
      return res.status(500).json({ error: error?.message || 'Failed to answer follow-up query.' });
    }
  });

  // 4. Fact-Check Desk: Google Fact Check Tools Claim Search API + Live Google Search Grounding
  app.post('/api/fact-check', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      const query = clampString(req.body?.query, 500);
      if (!query) {
        return res.status(400).json({ error: 'Enter a claim, viral quote, or official statement to verify.' });
      }
      const rawLang = clampString(req.body?.languageCode, 10);
      const languageCode = /^[a-z]{2}(-[A-Z]{2})?$/.test(rawLang) ? rawLang : 'en';
      const explorerUrl = `https://toolbox.google.com/factcheck/explorer/search/${encodeURIComponent(query)};hl=${encodeURIComponent(languageCode.slice(0, 2))}`;

      const factCheckApiKey = process.env.GOOGLE_FACT_CHECK_API_KEY || apiKey;
      let claimReviews: Array<{
        text: string;
        claimant?: string;
        claimDate?: string;
        publisher: string;
        rating: string;
        title?: string;
        url?: string;
        reviewDate?: string;
      }> = [];
      let claimSearchSource: 'google_fact_check_api' | 'unavailable' = 'unavailable';
      let claimSearchNotice: string | undefined;

      // 4A. Query official Google Fact Check Tools Claim Search API if key is available
      if (factCheckApiKey) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 7000);
          const url = new URL('https://factchecktools.googleapis.com/v1alpha1/claims:search');
          url.searchParams.set('query', query);
          url.searchParams.set('pageSize', '8');
          if (languageCode) url.searchParams.set('languageCode', languageCode);
          url.searchParams.set('key', factCheckApiKey);

          const fcResp = await fetch(url.toString(), { signal: controller.signal });
          clearTimeout(timer);

          if (fcResp.ok) {
            const fcData: any = await fcResp.json();
            claimSearchSource = 'google_fact_check_api';
            if (Array.isArray(fcData?.claims)) {
              for (const claim of fcData.claims.slice(0, 8)) {
                const reviews = Array.isArray(claim?.claimReview) ? claim.claimReview : [];
                for (const r of reviews.slice(0, 2)) {
                  const safeUrl = typeof r?.url === 'string' && /^https?:\/\//i.test(r.url) ? r.url : undefined;
                  claimReviews.push({
                    text: String(claim?.text || query),
                    claimant: claim?.claimant ? String(claim.claimant) : undefined,
                    claimDate: claim?.claimDate ? String(claim.claimDate) : undefined,
                    publisher: String(r?.publisher?.name || r?.publisher?.site || 'Verified Fact-Checker'),
                    rating: String(r?.textualRating || 'Reviewed'),
                    title: r?.title ? String(r.title) : undefined,
                    url: safeUrl,
                    reviewDate: r?.reviewDate ? String(r.reviewDate) : undefined,
                  });
                }
              }
            }
          } else {
            claimSearchNotice =
              'Google Fact Check Tools API is not enabled on the current API key project; showing live Google Search fact-check grounding and direct Explorer link instead.';
          }
        } catch {
          claimSearchNotice =
            'Google Fact Check Tools API did not respond in time; showing live Google Search fact-check grounding instead.';
        }
      }

      // 4B. Live Google Search Grounding across Indian & global fact-checkers + official records
      let groundedSummary = '';
      let groundingMode: 'live_google_search' | 'verification_guide_only' = 'live_google_search';
      let groundingNotice: string | undefined;
      const groundedSources: Array<{ title: string; url: string }> = [];

      const quickDeskLinks = [
        {
          title: 'Google Fact Check Explorer (Global + Indian ClaimReview)',
          url: explorerUrl,
        },
        {
          title: 'Search Alt News for this claim',
          url: `https://www.google.com/search?q=${encodeURIComponent(`site:altnews.in ${query}`)}`,
        },
        {
          title: 'Search BOOM Live for this claim',
          url: `https://www.google.com/search?q=${encodeURIComponent(`site:boomlive.in ${query}`)}`,
        },
        {
          title: 'Search PIB Fact Check & Govt Releases',
          url: `https://www.google.com/search?q=${encodeURIComponent(`site:pib.gov.in ${query}`)}`,
        },
        {
          title: 'Search PTI Fact Check & Factly',
          url: `https://www.google.com/search?q=${encodeURIComponent(`(site:ptinews.com/fact-detail OR site:factly.in) ${query}`)}`,
        },
      ];

      if (apiKey) {
        const ai = createInteractionsClient(apiKey);
        try {
          const interaction = await Promise.race([
            ai.interactions.create({
              model: PRIMARY_INTERACTIONS_MODEL,
              input: `Fact-check this claim for an Indian investigative journalist: "${query}"\n\nSearch reputable Indian and international fact-checkers (Alt News, Boom Live, Factly, PTI Fact Check, Vishvas News, PIB Fact Check, Reuters, AFP) and official government notifications/records. Provide:\n1. Current Verification Status (Verified / Misleading / False / Unverified)\n2. Concise 3–4 sentence evidence-backed explanation citing exact dates, agencies, or official numbers.\n3. Two quick primary-source corroboration steps the reporter should perform before publishing.`,
              tools: [{ type: 'google_search' }],
              generation_config: { thinking_level: 'low' },
              system_instruction:
                'You are a strict newsroom fact-checking editor. Rely strictly on live search results. Never fabricate ratings, URLs, or quotes. If no authoritative debunk or official confirmation exists, state "Unverified — Primary Corroboration Required".',
              store: false,
            } as any),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('429 Search grounding timed out / rate-limited')), 10000)
            ),
          ]);

          groundedSummary = (interaction.output_text || '').trim();

          const seenUrls = new Set<string>();
          for (const step of (interaction as any).steps || []) {
            if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
              for (const item of step.result) {
                const u = item?.url || item?.uri;
                if (typeof u === 'string' && /^https?:\/\//i.test(u) && !seenUrls.has(u)) {
                  seenUrls.add(u);
                  groundedSources.push({
                    title: String(item?.title || u).slice(0, 140),
                    url: u,
                  });
                }
              }
            }
          }
        } catch (groundErr: any) {
          console.warn('[Backend] /api/fact-check search grounding error:', groundErr?.message);
          groundingMode = 'verification_guide_only';
          const isQuota =
            groundErr?.status === 429 || /429|quota|rate-limit/i.test(String(groundErr?.message || ''));
          groundingNotice = isQuota
            ? 'Live Google Search Grounding quota is currently exhausted on this API key. Showing a structured primary-source verification checklist and direct fact-checker search links below (do not publish without clicking a primary source).'
            : 'Live Google Search Grounding was temporarily unavailable. Showing a primary-source verification checklist and direct fact-checker search links below.';

          // Generate a fast, honest verification checklist (never fabricates a True/False verdict)
          try {
            const { interaction: guideResp } = await createInteractionWithFallback(ai, {
              input: `Claim to verify: "${query}"\n\nLive web search is unavailable right now. Do NOT guess whether this claim is true or false. Instead, give an Indian investigative journalist a crisp 4-point primary-source verification plan: (1) Which exact Indian ministry, regulator, Gazette, or official database would confirm/refute this claim, (2) What specific circular/notification number or date to check, (3) Red-flag phrasing or common misinformation angle in this claim, and (4) Two exact questions to put to the official spokesperson.`,
              generation_config: { thinking_level: 'low' },
              system_instruction:
                'You are an investigative newsroom verification editor. Because live web search is unavailable, explicitly state "Verification Status: Unverified (Manual Primary-Source Check Required)" and never invent dates, links, or debunk outcomes.',
              store: false,
            });
            groundedSummary = (guideResp.output_text || '').trim();
          } catch {
            groundedSummary =
              'Verification Status: Unverified — use the direct Google Fact Check Explorer, Alt News, BOOM Live, and PIB Fact Check links below to verify primary records before publishing.';
          }
        }
      }

      return res.json({
        query,
        explorerUrl,
        claimSearchSource,
        claimSearchNotice,
        claimReviews,
        groundingMode,
        groundingNotice,
        groundedSummary,
        groundedSources: groundedSources.slice(0, 8),
        quickDeskLinks,
        checkedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[Backend] /api/fact-check error:', error);
      return res.status(500).json({ error: error?.message || 'Fact-check query failed.' });
    }
  });

  // 5. Field Audio & Press-Briefing Transcriber (Hindi / English / Regional via gemini-3.5-transcribe)
  app.post('/api/transcribe-audio', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
      }

      const { audio, languageHint, contextNotes } = req.body || {};
      const safeMime = normalizeAllowedAudioMime(audio?.mimeType);
      if (!audio?.base64 || typeof audio.base64 !== 'string' || !safeMime) {
        return res.status(400).json({
          error: 'Upload or record a supported audio clip (MP3, WAV, M4A, WebM, OGG, AAC, or FLAC).',
        });
      }
      if (audio.base64.length > MAX_BASE64_AUDIO_CHARS) {
        return res.status(413).json({
          error: 'Audio clip exceeds the 16 MB limit. Please upload a shorter segment.',
        });
      }

      const safeLangHint = clampString(languageHint, 80);
      const safeContext = clampString(contextNotes, 600);

      // Dedicated v1beta audio client for gemini-3.5-transcribe
      const audioAi = createAudioClient(apiKey);
      const transcribeResp = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audio.base64,
            mime_type: safeMime,
          },
          {
            type: 'text',
            text: `Transcribe this field audio accurately verbatim with speaker labels (Speaker 1, Speaker 2, etc.) whenever speakers change.${
              safeLangHint ? ` Language hint: ${safeLangHint}.` : ' Auto-detect English, Hindi, Hinglish, or Indian regional languages.'
            }${safeContext ? ` Context: ${safeContext}` : ''}`,
          },
        ],
        store: false,
      } as any);

      const transcript = (transcribeResp.output_text || '').trim();
      if (!transcript) {
        return res.status(422).json({
          error: 'No intelligible speech was detected in the audio recording.',
        });
      }

      // Structured editorial extraction (English translation + verifiable claims + follow-ups)
      const ai = createInteractionsClient(apiKey);
      const { interaction: analysisInteraction } = await createInteractionWithFallback(ai, {
        input: `Field Transcript:\n${transcript.slice(0, 35000)}${safeContext ? `\n\nReporter Context: ${safeContext}` : ''}`,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'You are an investigative newsroom desk editor. Analyze the verbatim interview/briefing transcript. If it contains Hindi or Indian regional speech, provide a clean English translation. Extract exact verifiable claims (dates, budget figures, agency names, promises, denials) and pointed follow-up questions.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedLanguages: { type: 'string' },
              englishTranslation: {
                type: 'string',
                description: 'Full accurate English translation if non-English/Hinglish, or concise cleaned English summary if already English.',
              },
              verifiableClaims: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    speaker: { type: 'string' },
                    claim: { type: 'string' },
                    verificationAngle: { type: 'string' },
                  },
                  required: ['speaker', 'claim', 'verificationAngle'],
                },
              },
              followUpQuestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['detectedLanguages', 'englishTranslation', 'verifiableClaims', 'followUpQuestions'],
          },
        },
        store: false,
      });

      const parsed = safeParseJson(analysisInteraction.output_text || '{}');

      return res.json({
        transcript,
        detectedLanguages: String(parsed.detectedLanguages || safeLangHint || 'Auto-detected'),
        englishTranslation: String(parsed.englishTranslation || ''),
        verifiableClaims: Array.isArray(parsed.verifiableClaims) ? parsed.verifiableClaims.slice(0, 10) : [],
        followUpQuestions: Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions.slice(0, 5) : [],
        transcribedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[Backend] /api/transcribe-audio error:', error);
      return res.status(500).json({ error: error?.message || 'Audio transcription failed.' });
    }
  });

  // 6. BOQ & Tender Rate Anomaly Auditor (Excel / CSV / PDF extracted BOQ tables)
  app.post('/api/audit-boq', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
      }

      const boqText = clampString(req.body?.boqText, 55_000);
      if (!boqText || boqText.length < 25) {
        return res.status(400).json({
          error: 'Upload an Excel (.xlsx), CSV, Word, or PDF BOQ/tender file or paste BOQ line items to audit.',
        });
      }

      const fileName = clampString(req.body?.fileName, 160) || 'Uploaded BOQ';
      const projectType = clampString(req.body?.projectType, 120) || 'Public Works / Municipal Tender';
      const stateOrCity = clampString(req.body?.stateOrCity, 120);

      const ai = createInteractionsClient(apiKey);
      const { interaction } = await createInteractionWithFallback(ai, {
        input: `Audit this Indian public-works Bill of Quantities (BOQ) / Tender Schedule.\nFile: ${fileName}\nProject Type: ${projectType}${stateOrCity ? `\nState/City: ${stateOrCity}` : ''}\n\nBOQ / Tender Data:\n${boqText}`,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'You are a forensic public-procurement auditor specializing in Indian CPWD DSR, MoRTH, CVC procurement guidelines, and GFR 2017. Inspect the BOQ strictly for: (1) inflated or outlier unit rates vs typical Indian PWD/CPWD DSR ranges, (2) split-tender or duplicated line items designed to bypass approval thresholds, (3) arithmetic mismatches (qty × rate ≠ amount), (4) vague lump-sum items lacking measurable specs, and (5) missing quality testing / Defect Liability Period / retention clauses. Never invent line items that do not appear in the provided BOQ.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallRisk: {
                type: 'string',
                enum: ['high_risk', 'moderate_risk', 'needs_verification', 'routine'],
              },
              summary: { type: 'string' },
              anomalies: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    itemRef: { type: 'string' },
                    itemDescription: { type: 'string' },
                    category: {
                      type: 'string',
                      enum: [
                        'rate_outlier',
                        'split_tender_duplicate',
                        'arithmetic_mismatch',
                        'missing_clause',
                        'vague_specification',
                      ],
                    },
                    severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                    quotedValue: { type: 'string' },
                    benchmarkReference: { type: 'string' },
                    explanation: { type: 'string' },
                    rtiQuestion: { type: 'string' },
                  },
                  required: [
                    'itemRef',
                    'itemDescription',
                    'category',
                    'severity',
                    'quotedValue',
                    'benchmarkReference',
                    'explanation',
                    'rtiQuestion',
                  ],
                },
              },
              missingStandardSafeguards: {
                type: 'array',
                items: { type: 'string' },
              },
              auditQuestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['overallRisk', 'summary', 'anomalies', 'missingStandardSafeguards', 'auditQuestions'],
          },
        },
        store: false,
      });

      const parsed = safeParseJson(interaction.output_text || '{}');
      return res.json({
        ...parsed,
        fileName,
        auditedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[Backend] /api/audit-boq error:', error);
      return res.status(500).json({ error: error?.message || 'BOQ anomaly audit failed.' });
    }
  });

  // 7. Bilingual Gazette & Vernacular OCR Translator (Hindi / Regional PDFs & Scans -> English Vault Entry)
  app.post('/api/translate-gazette', async (req, res): Promise<any> => {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
      }

      const { document, sourceLanguage } = req.body || {};
      const pastedText = clampString(document?.pastedText, 45_000);
      const hasBinary = typeof document?.base64 === 'string' && document.base64.length > 0;

      if (!pastedText && !hasBinary) {
        return res.status(400).json({
          error: 'Upload a scanned Gazette PDF/photo or paste regional-language notification text.',
        });
      }

      const blocks: any[] = [
        {
          type: 'text',
          text: `OCR and translate this Indian official Gazette, government circular, municipal order, or statutory notification into crisp legal-journalism English.${
            sourceLanguage ? ` Expected source language: ${clampString(sourceLanguage, 60)}.` : ' Auto-detect Hindi, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, Malayalam, Punjabi, or Urdu.'
          } Preserve exact section numbers, notification/G.O. numbers, dates, monetary penalties, and keep key vernacular legal terms in parentheses where helpful.`,
        },
      ];

      if (pastedText) {
        blocks.push({ type: 'text', text: `\nExtracted Source Text:\n${pastedText}` });
      } else if (hasBinary) {
        const mime = clampString(document.mimeType, 80).toLowerCase();
        if (mime === 'application/pdf') {
          if (document.base64.length > 24_000_000) {
            return res.status(413).json({
              error: 'Scanned PDF exceeds 18 MB. Upload key pages or a compressed scan.',
            });
          }
          blocks.push({ type: 'document', data: document.base64, mime_type: 'application/pdf' });
        } else if (ALLOWED_IMAGE_MIMES.has(mime)) {
          if (document.base64.length > MAX_BASE64_MEDIA_CHARS) {
            return res.status(413).json({ error: 'Uploaded scan image exceeds size limit.' });
          }
          blocks.push({ type: 'image', data: document.base64, mime_type: mime });
        } else {
          return res.status(400).json({
            error: 'Unsupported binary format. Upload a PDF, JPEG, PNG, or WebP scan, or paste text.',
          });
        }
      }

      const ai = createInteractionsClient(apiKey);
      const { interaction } = await createInteractionWithFallback(ai, {
        input: blocks,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'You are a legal translator for Indian investigative journalism. Produce faithful, clause-by-clause English translations of official Indian vernacular circulars without omitting section numbers, penalties, or exemptions.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedLanguage: { type: 'string' },
              documentTitle: { type: 'string' },
              issuingAuthority: { type: 'string' },
              gazetteOrCircularRef: { type: 'string' },
              effectiveDate: { type: 'string' },
              suggestedVaultCategory: {
                type: 'string',
                enum: [
                  'Central / State Act',
                  'Govt Notification / Circular',
                  'Municipal Bylaw',
                  'Civic Tender Template',
                ],
              },
              keyEnforceableClauses: {
                type: 'array',
                items: { type: 'string' },
              },
              englishTranslation: { type: 'string' },
            },
            required: [
              'detectedLanguage',
              'documentTitle',
              'issuingAuthority',
              'gazetteOrCircularRef',
              'effectiveDate',
              'suggestedVaultCategory',
              'keyEnforceableClauses',
              'englishTranslation',
            ],
          },
        },
        store: false,
      });

      const parsed = safeParseJson(interaction.output_text || '{}');
      return res.json({
        ...parsed,
        translatedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[Backend] /api/translate-gazette error:', error);
      return res.status(500).json({ error: error?.message || 'Gazette OCR translation failed.' });
    }
  });

  // Ensure unmatched /api/* routes always return JSON instead of SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Ensure Express middleware errors (e.g., 413 Payload Too Large or bad JSON) return JSON
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction): any => {
    if (req.path.startsWith('/api')) {
      const status = err?.status || err?.statusCode || 500;
      const message =
        status === 413
          ? 'Attached media or unindexed PDF payload exceeded the upload size limit. Open Acts Vault and click "Index All Unindexed PDFs", or attach a smaller photo/clip.'
          : err?.message || 'Unexpected server error.';
      console.error('[Backend] API middleware error:', status, message);
      return res.status(status).json({ error: message });
    }
    return next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(['/server.cjs', '/server.cjs.map'], (_req: any, res: any) => res.status(404).end());
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Backend] TOI ROVING I Inspector running on http://localhost:${PORT}`);
  });
}

startServer();
