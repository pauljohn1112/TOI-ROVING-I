export type LensId =
  | 'tender-audit'
  | 'lip-gesture'
  | 'crowd-counter'
  | 'env-safety'
  | 'election-mcc'
  | 'public-services'
  | 'before-after'
  | 'traffic-violations'
  | 'road-transport'
  | 'school-safety'
  | 'bns-violations'
  | 'fire-safety';

export type BeatGroup =
  | 'Civic & Governance'
  | 'Transport & Public Safety'
  | 'Law & Field Intelligence';

export type DecisionQuestionSpec =
  | {
      key: string;
      label: string;
      type: 'noul';
      instructions: string;
      trueDescription: string;
      falseDescription: string;
      clauseRef?: string;
    }
  | {
      key: string;
      label: string;
      type: 'choice';
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      key: string;
      label: string;
      type: 'score';
      instructions: string;
      criteria: string[];
    };

export interface CustomClause {
  id: string;
  clauseRef: string;
  title: string;
  question: string;
  trueDescription: string;
  falseDescription: string;
  enabled: boolean;
}

export interface LensDefinition {
  id: LensId;
  number: string;
  shortTitle: string;
  title: string;
  beat: BeatGroup;
  summary: string;
  legalFramework: string;
  primaryMediaTypes: 'image' | 'image_or_video';
  supportsDocument: boolean;
  supportsBeforeAfter: boolean;
  documentPlaceholder: string;
  spatialInstructions: string;
  cautionNotice: string;
  defaultChecklistHints: string[];
  decisionQuestions: DecisionQuestionSpec[];
}

export interface SpatialDetection {
  id: string;
  label: string;
  category:
    | 'violation'
    | 'hazard'
    | 'count_point'
    | 'compliance'
    | 'gesture_cue'
    | 'change_diff';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  box_2d?: [number, number, number, number];
  point?: [number, number];
  legalReference: string;
  explanation: string;
  evidenceNote: string;
}

export interface LipGestureCandidate {
  phraseOrGesture: string;
  cueType: 'lip_movement' | 'hand_gesture' | 'sign_language' | 'posture_cue';
  likelihoodLabel: string;
  visualBasis: string;
  cautionNote: string;
}

export interface BeforeAfterDiff {
  area: string;
  claimedOrBefore: string;
  observedNow: string;
  status:
    | 'verified_done'
    | 'partial_or_substandard'
    | 'missing_or_unchanged'
    | 'suspected_recycled';
}

export interface CountSummary {
  totalCount: number;
  breakdown: Array<{ label: string; count: number }>;
  estimationMethod: string;
}

export interface SpatialAnalysisResult {
  headline: string;
  executiveSummary: string;
  overallVerdict:
    | 'critical_breach'
    | 'probable_violation'
    | 'needs_corroboration'
    | 'largely_compliant';
  legalDisclaimer: string;
  detectedSceneType?: string;
  recommendedLensId?: LensId;
  contextMatchedOriginalLens?: boolean;
  detections: SpatialDetection[];
  countSummary?: CountSummary;
  lipGestureCandidates?: LipGestureCandidate[];
  beforeAfterDiffs?: BeforeAfterDiff[];
  followUpQuestions: string[];
  rtiDraft: string;
}

export interface DecisionAnswerItem {
  key: string;
  label: string;
  clauseRef?: string;
  type: 'noul' | 'choice' | 'score';
  noul?: number;
  choice?: string;
  score?: number;
  maxScore?: number;
  legend?: Record<string, string>;
  probabilities?: Record<string, number>;
  confidence: number;
}

export interface InspectionResponse {
  spatial: SpatialAnalysisResult;
  decisions: DecisionAnswerItem[];
  decisionsError?: string;
  appliedLensId?: LensId;
  appliedLensTitle?: string;
  appliedLegalFramework?: string;
  autoSwitched?: boolean;
  detectedSceneType?: string;
  analyzedAt: string;
}

export type ReplyTrackingStatus =
  | 'draft'
  | 'sent'
  | 'response_received'
  | 'overdue_no_reply';

export interface RtiFollowUpRecord {
  rtiFiledDate?: string; // YYYY-MM-DD (30-day PIO statutory deadline calculated automatically)
  rtiRegistrationNo?: string;
  pioAuthority?: string;
  firstAppealDate?: string;
  rightOfReplyContact?: string;
  rightOfReplySentAt?: string; // YYYY-MM-DD
  rightOfReplyDeadline?: string; // YYYY-MM-DD
  rightOfReplyStatus?: ReplyTrackingStatus;
  officialResponseSummary?: string;
}

export interface FieldCaseRecord {
  id: string;
  lensId: LensId;
  lensTitle: string;
  createdAt: string;
  locationLabel?: string;
  coords?: { lat: number; lng: number };
  thumbnailDataUrl?: string;
  mediaType: 'image' | 'video';
  documentName?: string;
  reporterNotes?: string;
  result: InspectionResponse;
  rtiFollowUp?: RtiFollowUpRecord;
}

export interface EvidenceMedia {
  dataUrl: string;
  base64: string;
  mimeType: string;
  kind: 'image' | 'video';
  fileName: string;
}

export interface DocumentAttachment {
  fileName: string;
  mimeType?: string;
  base64?: string;
  pastedText?: string;
}

export type VaultCategory =
  | 'Civic Tender Template'
  | 'Central / State Act'
  | 'Govt Notification / Circular'
  | 'Municipal Bylaw';

export interface VaultDocument {
  id: string;
  title: string;
  category: VaultCategory;
  authority: string;
  source: 'github-repo' | 'user-uploaded';
  fileName: string;
  mimeType: string;
  contentText?: string;
  pdfBase64?: string;
  fileSizeBytes?: number;
  fileUrl?: string;
  assignedLenses: LensId[];
  autoApply: boolean;
  extractedClauses: CustomClause[];
  addedAt: string;
}

