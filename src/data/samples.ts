import roadSample from '../assets/images/sample_road_tender_1797519936834.jpg';
import trafficSample from '../assets/images/sample_traffic_violation_1797519937271.jpg';
import schoolBusSample from '../assets/images/sample_school_bus_1797519937274.jpg';
import constructionSample from '../assets/images/sample_construction_env_1797519934092.jpg';
import hoardingSample from '../assets/images/sample_election_hoarding_1797519938558.jpg';
import { LensId } from '../types/investigation';

export interface FieldSamplePreset {
  id: string;
  title: string;
  subtitle: string;
  lensId: LensId;
  imageUrl: string;
  locationLabel: string;
  sampleDocumentTitle?: string;
  sampleDocumentText?: string;
  reporterNote: string;
}

export const FIELD_SAMPLES: FieldSamplePreset[] = [
  {
    id: 'road-tender-case',
    title: 'Ward 14 Resurfacing & Open Drain',
    subtitle: 'Road repair tender audit vs. freshly patched urban stretch',
    lensId: 'tender-audit',
    imageUrl: roadSample,
    locationLabel: 'MG Market Connector, Ward 14',
    sampleDocumentTitle: 'Municipal Road Resurfacing Tender #MC-2026-418',
    sampleDocumentText: `TENDER WORK ORDER #MC-2026-418 (Rs 1.84 Crore)
Clause 4.1: Full-width 40mm Bituminous Concrete (BC) resurfacing compacted uniformly with zero loose aggregate or surface undulations.
Clause 5.2: Thermoplastic white edge lines (150mm) and center lane markings conforming to IRC:35 must be laid within 48 hours of compaction.
Clause 6.4: Roadside RCC stormwater drain must be desilted and fully covered with heavy-duty precast RCC slabs flush with road shoulder.
Clause 7.1: Contractor shall clear all excavated rubble, broken kerb stones, and loose bitumen prior to completion billing.`,
    reporterNote: 'Contractor submitted final completion bill last Friday; residents report crumbling edges and open drain.',
  },
  {
    id: 'traffic-transport-case',
    title: 'Junction Helmet, Crosswalk & Protruding Steel Load',
    subtitle: 'Combined MV Act traffic & commercial CMVR overloading scene',
    lensId: 'traffic-violations',
    imageUrl: trafficSample,
    locationLabel: 'Station Road Signal Crossing',
    sampleDocumentTitle: 'City Traffic Enforcement Advisory #TP-2026-19',
    sampleDocumentText: `JOINT TRAFFIC & RTO ENFORCEMENT DRIVE:
1. Strict enforcement of MV Act Sec 129 (helmet mandatory for rider and pillion).
2. Zero tolerance for stop-line and zebra-crossing encroachment during red phase (Sec 177/184).
3. Commercial light goods vehicles carrying iron rods/pipes protruding beyond body length without red warning flags violate CMVR Rule 93 & MV Act Sec 194.`,
    reporterNote: 'Captured during evening rush hour; commercial tempo carrying long steel pipes into pedestrian crossing.',
  },
  {
    id: 'school-bus-case',
    title: 'Morning Drop-Off School Bus Audit',
    subtitle: 'Supreme Court school bus norms & roadside boarding hazards',
    lensId: 'school-safety',
    imageUrl: schoolBusSample,
    locationLabel: 'St. Joseph Gate Approach Road',
    sampleDocumentTitle: 'Supreme Court & State School Bus Safety Checklist',
    sampleDocumentText: `MANDATORY SCHOOL TRANSPORT GUIDELINES:
1. Golden-yellow body with prominent "SCHOOL BUS" / "ON SCHOOL DUTY" text and school phone number on front & rear.
2. Intact horizontal safety grills across all passenger windows and roadworthy body panels.
3. Students must not stand on steps or board/alight amid live traffic without an attendant and designated safety warden.`,
    reporterNote: 'Observed at 7:45 AM morning drop-off; bus body visibly damaged and students crowding open doorway near passing bikes.',
  },
  {
    id: 'construction-env-case',
    title: 'Unnetted High-Rise Scaffolding & Footpath Rubble',
    subtitle: 'CPCB dust norms, BOCW worker safety & BNS Sec 285/290 overlap',
    lensId: 'env-safety',
    imageUrl: constructionSample,
    locationLabel: 'Sector 9 Commercial Extension',
    sampleDocumentTitle: 'CPCB C&D Dust Control & GRAP Stage-II Order',
    sampleDocumentText: `POLLUTION CONTROL & SITE SAFETY MANDATE:
1. All under-construction facades must install continuous green dust-containment netting from ground to top floor.
2. Sand, aggregate, and C&D debris must be covered and kept strictly off public footpaths and stormwater drains.
3. Workers operating above 2 metres require ISI hard hats, safety harnesses, and guardrails (BOCW Safety Rules).`,
    reporterNote: 'Multi-storey commercial site next to busy cycle/auto road; sand and rubble spilling into road drain grate.',
  },
  {
    id: 'hoarding-mcc-case',
    title: 'Precarious Junction Hoardings & Election Banners',
    subtitle: 'Outdoor ad safety, public pole defacement & MCC compliance',
    lensId: 'election-mcc',
    imageUrl: hoardingSample,
    locationLabel: 'Old Bus Stand Junction',
    sampleDocumentTitle: 'Municipal Outdoor Advertising & ECI MCC Directive',
    sampleDocumentText: `OUTDOOR AD & MODEL CODE DIRECTIVE:
1. No political banners or commercial boards may be tied to municipal electric poles, streetlights, or traffic signage.
2. Every election hoarding/poster must clearly carry the printer and publisher name and address (RPA Sec 127A).
3. Structurally rusted, oversized, or footpath-obstructing metal hoarding frames must be removed immediately.`,
    reporterNote: 'Oversized election and commercial hoardings stacked on rusty metal scaffold right above crowded junction.',
  },
];

export function getRecommendedSampleForLens(lensId: LensId): FieldSamplePreset {
  if (lensId === 'road-transport') return FIELD_SAMPLES[1];
  if (lensId === 'bns-violations') return FIELD_SAMPLES[3];
  const exact = FIELD_SAMPLES.find((s) => s.lensId === lensId);
  return exact || FIELD_SAMPLES[0];
}
