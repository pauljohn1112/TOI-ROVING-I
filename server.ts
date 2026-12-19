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

const PRIMARY_INTERACTIONS_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_INTERACTIONS_MODEL = 'gemini-4-hydrogen';
const DECISIONS_MODEL = 'gemini-decision-2';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const MAX_BASE64_MEDIA_CHARS = 35_000_000;
const MAX_BASE64_PDF_CHARS = 28_000_000;

function isAllowedMediaMime(mime: unknown, kind: unknown): boolean {
  if (typeof mime !== 'string') return false;
  const normalized = mime.split(';')[0].trim().toLowerCase();
  if (kind === 'video' || normalized.startsWith('video/')) {
    return ALLOWED_VIDEO_MIMES.has(normalized);
  }
  return ALLOWED_IMAGE_MIMES.has(normalized);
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

function createDecisionsClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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
    const textVaultParts: string[] = [];
    for (const vdoc of payload.vaultDocuments.slice(0, 6)) {
      if (vdoc.contentText?.trim()) {
        textVaultParts.push(
          `[PERMANENT VAULT REFERENCE — ${vdoc.category || 'Rulebook'}: ${vdoc.title}${vdoc.authority ? ` (${vdoc.authority})` : ''}]\n${vdoc.contentText.trim().slice(0, 8000)}`
        );
      }
      if (vdoc.pdfBase64 && vdoc.mimeType === 'application/pdf') {
        blocks.push({
          type: 'text',
          text: `\nPermanent Vault PDF Attached: ${vdoc.title} (${vdoc.authority || vdoc.category || 'Official Reference'}):\n`,
        });
        blocks.push({
          type: 'document',
          data: vdoc.pdfBase64,
          mime_type: 'application/pdf',
        });
      }
    }
    if (textVaultParts.length > 0) {
      blocks.push({
        type: 'text',
        text: `\n=== PERMANENT VAULT LAWS, NOTIFICATIONS & UNIVERSAL TENDER BASELINES ===\nApply all universal clauses below alongside any site-specific tender uploaded for this inspection:\n\n${textVaultParts.join('\n\n')}\n`,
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
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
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
        blocks.push({ type: 'text', text: document.pastedText.trim().slice(0, 30000) });
      }
      if (document.base64 && document.mimeType === 'application/pdf') {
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

      const safeLocation = clampString(locationLabel, 240);
      const safeNotes = clampString(reporterNotes, 2000);
      const safeLensTitle = clampString(lens.title, 160) || 'Field Inspection';
      const safeLensBeat = clampString(lens.beat, 120);
      const safeLegalFramework = clampString(lens.legalFramework, 300);
      const safeSpatialInstructions = clampString(lens.spatialInstructions, 2500);

      const enabledCustomClauses = Array.isArray(customClauses)
        ? customClauses.filter((c: any) => c && c.enabled && typeof c.question === 'string' && c.question.trim()).slice(0, 8)
        : [];

      const clauseContext = enabledCustomClauses.length
        ? `\nSpecific Tender / Vault Clauses to audit:\n${enabledCustomClauses
            .map((c: any) => `- [${clampString(c.clauseRef, 40)}] ${clampString(c.title, 120)}: ${clampString(c.question, 300)}`)
            .join('\n')}`
        : '';

      const spatialContextText = [
        `Investigative Mode: ${safeLensTitle}${safeLensBeat ? ` (${safeLensBeat})` : ''}`,
        safeLegalFramework ? `Applicable Legal / Regulatory Framework: ${safeLegalFramework}` : '',
        safeLocation ? `Field Location: ${safeLocation}` : '',
        safeNotes ? `Reporter Field Notes: ${safeNotes}` : '',
        clauseContext,
        safeSpatialInstructions ? `\nTask Instructions: ${safeSpatialInstructions}` : '',
        `\nIMPORTANT: Apply ALL attached Permanent Vault universal baselines (such as universal road resurfacing, water supply, or community hall tender conditions and Indian Acts) alongside any site-specific uploaded tender. Return accurate 2D bounding boxes [ymin, xmin, ymax, xmax] normalized 0-1000 on the primary field image (and [y, x] points when counting people/vehicles). Never fabricate objects that are not visibly present.`,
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

      const decisionBlocks = buildMultimodalBlocks({
        media,
        referenceMedia,
        document,
        vaultDocuments,
        contextText: [
          `Field Inspection Evidence for: ${lens.title}`,
          `Framework: ${lens.legalFramework}`,
          locationLabel ? `Location: ${locationLabel}` : '',
          reporterNotes ? `Reporter Notes: ${reporterNotes}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      // Assemble batched Decisions API questions (default lens rubric + active Vault/tender clauses)
      const decisionsQuestions: Record<string, any> = {};
      const decisionMeta: Record<string, { label: string; clauseRef?: string; type: 'noul' | 'choice' | 'score'; maxScore?: number }> = {};

      for (const q of (Array.isArray(lens.decisionQuestions) ? lens.decisionQuestions : []).slice(0, 10)) {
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

      enabledCustomClauses.slice(0, 8).forEach((clause: any, idx: number) => {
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

      const ai = createInteractionsClient(apiKey);
      const decisionsAi = createDecisionsClient(apiKey);

      const [spatialSettled, decisionsSettled] = await Promise.allSettled([
        createInteractionWithFallback(ai, {
          input: spatialBlocks,
          generation_config: { thinking_level: 'low' },
          system_instruction:
            'You are a veteran Indian investigative journalism visual forensics assistant. Be rigorous, factual, non-sensational, and precise with spatial coordinates [ymin, xmin, ymax, xmax] (0-1000). Always distinguish visually observed facts from legal determinations.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SPATIAL_RESPONSE_SCHEMA,
          },
          store: false,
        }),
        decisionsAi.decisions.create({
          model: DECISIONS_MODEL,
          input: decisionBlocks,
          questions: decisionsQuestions,
        }),
      ]);

      if (spatialSettled.status === 'rejected') {
        throw spatialSettled.reason;
      }

      const spatialRaw = spatialSettled.value.interaction.output_text || '';
      const spatial = safeParseJson(spatialRaw);

      let decisions: any[] = [];
      let decisionsError: string | undefined;

      if (decisionsSettled.status === 'fulfilled') {
        const decisionResp = decisionsSettled.value;
        if (!decisionResp?.answers) {
          decisionsError = 'Decisions API returned no calibrated answers (input may have been filtered by safety policy).';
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
      } else {
        console.error('[Backend] Decisions API error:', decisionsSettled.reason);
        decisionsError =
          decisionsSettled.reason?.message || 'Calibrated Decisions API check unavailable for this request.';
      }

      return res.json({
        spatial,
        decisions,
        decisionsError,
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
          ? 'Attached media or PDF payload is too large. Please use a smaller file or shorter clip.'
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
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Backend] TOI Field Inspector running on http://localhost:${PORT}`);
  });
}

startServer();
