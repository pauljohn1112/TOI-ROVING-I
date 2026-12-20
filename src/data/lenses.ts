import { LensDefinition, LensId } from '../types/investigation';

export const LENSES: LensDefinition[] = [
  {
    id: 'tender-audit',
    number: '01',
    shortTitle: 'Tender Auditor',
    title: 'Public Works & Tender Loophole Auditor',
    beat: 'Civic & Governance',
    summary:
      'Match live road, drain, footpath, or public-works photos against municipal tender PDFs, BOQs, and IRC standards to expose workmanship gaps.',
    legalFramework: 'IRC:SP:84, MoRTH Road Specifications, Municipal Tender & BOQ Terms',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Paste tender clauses, BOQ specs (e.g., 40mm bituminous concrete, thermoplastic lane markings, covered RCC stormwater drain, kerb alignment) or upload a PDF...',
    spatialInstructions:
      'Locate every visible civil workmanship defect, missing road furniture, uneven bitumen patching, crumbling edge/shoulder, exposed or clogged stormwater drain, loose aggregate, or missing lane/zebra markings. Return tight 2D bounding boxes [ymin, xmin, ymax, xmax] scaled 0-1000 and cite matching IRC/MoRTH or uploaded tender clauses.',
    cautionNotice:
      'Visual field audits highlight observable surface non-compliance; verify bitumen core thickness and payment milestones via formal RTI or engineering test.',
    defaultChecklistHints: [
      'Bitumen surface uniformity, cracks, potholes & edge crumbling',
      'Thermoplastic lane markings, cat-eyes & kerb painting',
      'Stormwater drain cover slabs & unobstructed runoff channel',
      'Debris clearance & safe pedestrian shoulder restoration',
    ],
    decisionQuestions: [
      {
        key: 'surface_defects',
        label: 'Surface & Resurfacing Loophole',
        type: 'noul',
        clauseRef: 'MoRTH Cl. 509 / IRC',
        instructions:
          'Does the visual evidence show substandard road resurfacing, uneven bitumen patchwork, raveling, potholes, or crumbling edges that breach standard road repair norms or the attached tender?',
        trueDescription: 'Visible uneven patchwork, loose gravel, depressions, cracks, or crumbling shoulders.',
        falseDescription: 'Smooth, uniform, well-compacted road surface meeting repair norms.',
      },
      {
        key: 'markings_furniture',
        label: 'Missing Lane Markings or Signage',
        type: 'noul',
        clauseRef: 'IRC:35 Road Markings',
        instructions:
          'Are required road markings (edge lines, center lines, zebra crossings) or kerb safety finishes visibly missing, faded, or painted over improperly?',
        trueDescription: 'Lane markings or kerb demarcations are absent, broken, or clearly unexecuted.',
        falseDescription: 'Crisp, intact road markings and kerb finishes are visibly present.',
      },
      {
        key: 'drainage_hazard',
        label: 'Drainage & Footpath Non-Compliance',
        type: 'noul',
        clauseRef: 'IRC:SP:50 Urban Drainage',
        instructions:
          'Is there an uncovered, broken, rubble-choked stormwater drain or unsafe footpath edge visible along the repaired stretch?',
        trueDescription: 'Open/broken drain, clogged gutter with rubble, or damaged pedestrian edge.',
        falseDescription: 'Covered, clean drainage and intact footpath edge.',
      },
      {
        key: 'primary_loophole_type',
        label: 'Primary Discrepancy Category',
        type: 'choice',
        instructions:
          'Classify the single most severe tender or workmanship discrepancy visible in this civic works inspection.',
        criteria: {
          substandard_resurfacing: 'Poor bitumen compaction, thin patchy overlay, or cracking.',
          drainage_or_shoulder_failure: 'Uncovered/blocked drains, broken kerbs, or collapsed shoulders.',
          missing_safety_markings: 'Unpainted lanes, missing reflectors, signage, or tactile paving.',
          debris_or_incomplete_handover: 'Construction rubble left behind or incomplete site restoration.',
          largely_compliant: 'No clear workmanship loophole visible.',
        },
      },
      {
        key: 'audit_severity',
        label: 'Workmanship Breach Severity',
        type: 'score',
        instructions:
          'Rate the overall severity of civic tender non-compliance and public safety risk shown.',
        criteria: [
          'Compliant: work appears well finished with no visible lapses.',
          'Minor finish lapse: cosmetic irregularity or faded marking.',
          'Moderate discrepancy: clear workmanship shortcut needing contractor rectification.',
          'Major breach: widespread substandard execution or safety hazard warranting payment hold.',
          'Critical failure: severe structural/drainage danger posing immediate risk to commuters.',
        ],
      },
    ],
  },
  {
    id: 'lip-gesture',
    number: '02',
    shortTitle: 'Lip & Gesture',
    title: 'Silent Speech, Lip & Gesture Lead Decoder',
    beat: 'Law & Field Intelligence',
    summary:
      'Analyze muted clips or close-up frames from noisy rallies, briefings, or corridors to infer candidate lip-reading phrases, sign language, and hand gestures with confidence tags.',
    legalFramework: 'Journalistic Verification Standards (Lead-Only Corroboration Protocol)',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional context: topic of briefing, speaker role, expected names/terms, or language spoken (e.g., Hindi/English)...',
    spatialInstructions:
      'Detect faces/mouth regions and active hands/gestures using bounding boxes [ymin, xmin, ymax, xmax] scaled 0-1000. Populate lipGestureCandidates with plausible spoken phrase candidates (for video) or sign/gesture interpretations, clearly stating visual articulatory basis and strict uncertainty cautions.',
    cautionNotice:
      'Editorial guardrail: Visual lip-reading and gesture inference carry substantial ambiguity. Treat outputs strictly as unverified investigative leads requiring audio or on-record confirmation before publication.',
    defaultChecklistHints: [
      'Visible mouth articulation & phoneme visibility (clear unobstructed profile)',
      'Hand gestures, pointing targets, or sign-language handshapes',
      'Interpersonal cues (whispering, shielding mouth, passing notes)',
      'Lighting, frame sharpness & suitability for reliable visual inference',
    ],
    decisionQuestions: [
      {
        key: 'mouth_visibility',
        label: 'Clear Facial & Lip Visibility',
        type: 'noul',
        instructions:
          'Are the subject’s lips and lower face sufficiently unobstructed, well-lit, and in focus to attempt visual speech cues?',
        trueDescription: 'Mouth region is clearly visible, front/three-quarter angle, adequately resolved.',
        falseDescription: 'Face is obscured, too distant, blurry, side-profile only, or absent.',
      },
      {
        key: 'intentional_gesture',
        label: 'Distinct Hand Gesture or Sign',
        type: 'noul',
        instructions:
          'Does the subject perform a deliberate communicative hand gesture, directional point, or sign-language handshape?',
        trueDescription: 'Clear intentional hand gesture, emblem, or sign movement.',
        falseDescription: 'Neutral posture or no distinct communicative hand gesture.',
      },
      {
        key: 'communication_mode',
        label: 'Dominant Non-Audio Signal',
        type: 'choice',
        instructions: 'Identify the primary visual communication signal present in the capture.',
        criteria: {
          active_speech_lips: 'Subject appears to be speaking with visible mouth movement.',
          sign_or_emblem_gesture: 'Structured sign language or unmistakable hand signal.',
          covert_or_guarded_cue: 'Whispering, shielding mouth, or subtle side-glance exchange.',
          emphatic_public_gesture: 'Open podium/rally hand gesture accompanying address.',
          insufficient_signal: 'No clear communicative visual cue discernible.',
        },
      },
      {
        key: 'lead_reliability',
        label: 'Visual Interpretability Rubric',
        type: 'score',
        instructions:
          'Rate how visually reliable this clip or frame is as a journalistic lead (higher means clearer articulation/gesture, never absolute proof).',
        criteria: [
          'Unusable: subject obscured or too low resolution.',
          'Weak cue: ambiguous posture/mouth frame; high guesswork.',
          'Moderate cue: clear gesture or partial articulation needing strong corroboration.',
          'Clear visual cue: distinct hand signal or sharp continuous lip/sign sequence.',
        ],
      },
    ],
  },
  {
    id: 'crowd-counter',
    number: '03',
    shortTitle: 'Crowd Counter',
    title: 'Rally, Crowd & Deployment Spatial Counter',
    beat: 'Law & Field Intelligence',
    summary:
      'Spatial point-counting and density verification for political rallies, protests, queues, relief camps, and demolition drives to fact-check official attendance and fleet claims.',
    legalFramework: 'Jacobs Crowd Density Method & Open-Source Spatial Fact-Checking',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional official claim to verify (e.g., "Organisers claimed 25,000 attendees and 40 buses" or police deployment statement)...',
    spatialInstructions:
      'Place spatial count_point markers (point: [y, x] scaled 0-1000) on visible individuals or distinct vehicles/barricades/earthmovers, and add bounding boxes around dense crowd zones, empty pockets, stages, or bus/police clusters. Populate countSummary with visible count, category breakdown, and estimation method.',
    cautionNotice:
      'Single-frame counts reflect visible persons/units inside the camera frustum; combine multiple angles and ground area measurements for full-venue crowd totals.',
    defaultChecklistHints: [
      'Direct visible headcount vs. dense cluster pockets',
      'Empty gaps, unused seating blocks, or camera-angle framing effects',
      'Transport fleet tally (buses, SUVs, earthmovers, police vans)',
      'Cross-check against organizer or administration press claim',
    ],
    decisionQuestions: [
      {
        key: 'empty_pockets',
        label: 'Significant Empty Zones / Sparse Gaps',
        type: 'noul',
        instructions:
          'Are there large empty gaps, vacant chairs, or unpopulated ground areas visible within the gathering frame?',
        trueDescription: 'Notable empty spaces, unoccupied seats, or thin crowd dispersion.',
        falseDescription: 'Frame is densely packed across the gathering space.',
      },
      {
        key: 'organized_logistics',
        label: 'Organized Fleet / Uniformed Deployment',
        type: 'noul',
        instructions:
          'Are coordinated vehicles (chartered buses, police vans, barricades, bulldozers) or uniformed groups visibly deployed in the scene?',
        trueDescription: 'Multiple coordinated vehicles, barricades, or uniformed personnel visible.',
        falseDescription: 'No coordinated fleet or formal deployment visible.',
      },
      {
        key: 'crowd_density_tier',
        label: 'Observed Crowd Density Class',
        type: 'choice',
        instructions: 'Classify the visual crowd density in the main gathering zone.',
        criteria: {
          sparse_under_1_sqm: 'Loose gathering with ample walking room between individuals.',
          moderate_1_to_2_sqm: 'Steady gathering with visible shoulder gaps.',
          dense_2_to_4_sqm: 'Packed crowd standing close together.',
          crush_density_over_4_sqm: 'Tightly compressed crowd with minimal movement space.',
          minimal_or_no_crowd: 'Fewer than a dozen people or non-crowd scene.',
        },
      },
      {
        key: 'claim_discrepancy_risk',
        label: 'Potential Overstatement / Staging Risk',
        type: 'score',
        instructions:
          'Based on framing, empty margins, and any stated claim in context, rate the likelihood of attendance or deployment exaggeration.',
        criteria: [
          'Low risk: visual density aligns well with scene scale.',
          'Mild ambiguity: partial view; wider aerial shot needed.',
          'Noticeable gap: visible sparse pockets undercut high-turnout framing.',
          'High discrepancy: visual evidence strongly contradicts inflated turnout/deployment claims.',
        ],
      },
    ],
  },
  {
    id: 'env-safety',
    number: '04',
    shortTitle: 'Env & Site Safety',
    title: 'Construction Safety & Environmental Violation Scanner',
    beat: 'Civic & Governance',
    summary:
      'Audit construction sites, drains, wetlands, and landfills against CPCB/NGT dust norms, BOCW worker safety rules, and municipal debris regulations.',
    legalFramework: 'CPCB C&D Waste Rules 2016, NGT Air Quality Norms, BOCW Safety Rules',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste municipal pollution-control order, GRAP stage restrictions, or environmental clearance conditions...',
    spatialInstructions:
      'Box every environmental or occupational safety lapse [ymin, xmin, ymax, xmax] (0-1000): missing green dust-containment netting on scaffolding, uncovered sand/cement/rubble heaps, debris encroaching on footpaths or stormwater drains, workers at height without helmets/harnesses, open burning, or felled tree stumps.',
    cautionNotice:
      'Document site address, municipal ward, and GRAP/pollution-board stage active on the date of inspection before filing complaints.',
    defaultChecklistHints: [
      'Green dust-containment nets & perimeter tin barricading (CPCB)',
      'Covered construction material & zero rubble spill on footpaths/drains',
      'Worker PPE: hard hats, safety harnesses & edge railings at height',
      'Wetland/drain encroachment, smoke plumes, or unauthorized tree felling',
    ],
    decisionQuestions: [
      {
        key: 'missing_dust_net',
        label: 'Missing Dust Containment Netting',
        type: 'noul',
        clauseRef: 'CPCB C&D Rules / GRAP',
        instructions:
          'Does an active building construction or scaffolding structure lack mandatory green dust-containment nets or perimeter screening?',
        trueDescription: 'Open scaffolding or active construction facade with no dust netting.',
        falseDescription: 'Proper dust-containment netting is installed or not a construction facade.',
      },
      {
        key: 'uncovered_rubble_drain',
        label: 'Uncovered Debris / Drain Obstruction',
        type: 'noul',
        clauseRef: 'C&D Waste Rules 2016',
        instructions:
          'Are uncovered piles of sand, cement, or construction rubble spilling onto a public road, footpath, or near a stormwater drain/waterbody?',
        trueDescription: 'Loose uncovered sand/rubble on public right-of-way or near drain.',
        falseDescription: 'Materials are covered, contained within site, or absent.',
      },
      {
        key: 'worker_ppe_breach',
        label: 'Workers at Height Without PPE',
        type: 'noul',
        clauseRef: 'BOCW Safety Rules',
        instructions:
          'Are construction workers visibly working on scaffolding, slabs, or hazardous zones without safety helmets or fall-arrest harnesses?',
        trueDescription: 'Workers visibly lack hard hats, harnesses, or fall protection.',
        falseDescription: 'Workers wear proper PPE or no exposed workers visible.',
      },
      {
        key: 'env_severity',
        label: 'Environmental & Occupational Risk Score',
        type: 'score',
        instructions:
          'Rate the combined public health, environmental pollution, and worker safety severity shown.',
        criteria: [
          'Compliant: site shows proper containment and worker safety.',
          'Minor housekeeping lapse: small localized dust or clutter.',
          'Clear regulatory violation: missing dust nets or uncovered material on street.',
          'Severe multi-norm breach: uncontained debris plus unprotected workers at height.',
          'Immediate life/environmental hazard: acute fall danger, drain blockage, or toxic dumping.',
        ],
      },
    ],
  },
  {
    id: 'election-mcc',
    number: '05',
    shortTitle: 'Election & Ads',
    title: 'Election Code & Illegal Hoarding Inspector',
    beat: 'Civic & Governance',
    summary:
      'Inspect political hoardings, banners, convoys, and polling-zone surroundings against ECI Model Code of Conduct, RPA Sec 127A, and municipal outdoor ad bylaws.',
    legalFramework: 'ECI Model Code of Conduct, Representation of the People Act Sec 127A, Municipal Defacement Acts',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste municipal outdoor advertising policy limits, ward hoarding cap, or ECI polling-day circular...',
    spatialInstructions:
      'Detect and box all political hoardings, banners, posters on public utility poles/walls, unsafe rusty billboard frames, sightline/footpath obstructions, misuse of government/police emblems on promotional displays, and missing printer/publisher imprint lines (Sec 127A RPA).',
    cautionNotice:
      'Verify municipal license QR codes and whether the Model Code of Conduct is formally in force in the constituency at capture time.',
    defaultChecklistHints: [
      'Mandatory printer/publisher name & print-run imprint (RPA Sec 127A)',
      'Public property defacement (banners on electric poles, flyovers, govt walls)',
      'Structural hazard (oversized or rusted hoarding frames over footpaths)',
      'Misuse of state/police emblems or official machinery alongside campaign ads',
    ],
    decisionQuestions: [
      {
        key: 'public_property_defacement',
        label: 'Defacement of Public Utility / Footpath',
        type: 'noul',
        clauseRef: 'Prevention of Defacement Act',
        instructions:
          'Are posters, banners, or hoardings tied to public electric poles, streetlamps, traffic structures, or encroaching over a public footpath?',
        trueDescription: 'Banners/posters mounted on public poles, lamps, or obstructing pedestrian paths.',
        falseDescription: 'Signage is confined to authorized private/designated display structures.',
      },
      {
        key: 'structural_hoarding_hazard',
        label: 'Structurally Unsafe or Oversized Frame',
        type: 'noul',
        clauseRef: 'Municipal Outdoor Ad Policy',
        instructions:
          'Does any hoarding appear precariously mounted on rusted scaffolding, overcrowded frames, or dangerously overhanging traffic/pedestrians?',
        trueDescription: 'Rusted, unstable, torn, or overcrowded overhead hoarding frame.',
        falseDescription: 'Structurally sound, properly engineered signage or none present.',
      },
      {
        key: 'missing_imprint_or_emblem_issue',
        label: 'MCC / Imprint / Emblem Irregularity',
        type: 'noul',
        clauseRef: 'RPA Sec 127A / ECI MCC',
        instructions:
          'Does political campaign material appear to lack visible printer/publisher disclosures or sit mixed with official government/police signage in a misleading way?',
        trueDescription: 'Political display lacks visible imprint compliance or mixes with civic/police displays.',
        falseDescription: 'No political campaign display irregularity observed.',
      },
      {
        key: 'ad_mcc_severity',
        label: 'Civic Ad & MCC Violation Severity',
        type: 'score',
        instructions: 'Rate the severity of outdoor advertising, public safety, or election-code violations visible.',
        criteria: [
          'Compliant: orderly, licensed-looking signage with clear paths.',
          'Clutter nuisance: minor unauthorized stickers or faded flyers.',
          'Clear bylaw breach: pole banners or unpermitted footpath-obstructing displays.',
          'Major violation: oversized hazardous hoarding cluster or clear MCC/defacement breach.',
          'Immediate public danger: precarious overhead structure risking collapse on commuters.',
        ],
      },
    ],
  },
  {
    id: 'public-services',
    number: '06',
    shortTitle: 'Public Services',
    title: 'Public Services Spot-Checker (PDS, Meals, Clinics)',
    beat: 'Civic & Governance',
    summary:
      'Spot-check Fair Price (ration) shops, mid-day meal kitchens, Anganwadis, and government clinics against entitlement circulars, display mandates, and hygiene norms.',
    legalFramework: 'NFSA 2013 PDS Control Order, PM POSHAN Guidelines, IPHS Clinic Standards',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste state PDS stock-board circular, PM POSHAN menu/hygiene norms, or PHC equipment checklist...',
    spatialInstructions:
      'Box visible compliance or lapse items: mandatory stock/rate/helpline display boards, grain/food storage conditions (floor stacking, pests, torn sacks), kitchen hygiene, expired or unlabeled supplies, missing beds/medical equipment, or locked/unmanned counters.',
    cautionNotice:
      'Respect patient and minor privacy; blur faces of hospital patients or schoolchildren before publishing field photographs.',
    defaultChecklistHints: [
      'Mandatory bilingual stock, entitlement & grievance helpline display board',
      'Food/grain storage off the floor, dry conditions & expiry visibility',
      'Kitchen/ward sanitation, clean water & waste disposal',
      'Functional equipment, seating, ventilation & signage',
    ],
    decisionQuestions: [
      {
        key: 'missing_disclosure_board',
        label: 'Missing / Unreadable Entitlement Board',
        type: 'noul',
        clauseRef: 'NFSA / Scheme Transparency',
        instructions:
          'In this public service facility, is a clear, up-to-date mandatory public display board (stock, prices, menu, or duty roster) visibly missing or obscured?',
        trueDescription: 'No legible updated entitlement/stock/duty board is visible where expected.',
        falseDescription: 'A legible, updated public information board is clearly displayed.',
      },
      {
        key: 'hygiene_storage_lapse',
        label: 'Hygiene, Storage or Sanitation Lapse',
        type: 'noul',
        clauseRef: 'FSSAI / PM POSHAN / IPHS',
        instructions:
          'Are there visible sanitation, food-storage, contamination, clutter, or structural maintenance lapses affecting citizens?',
        trueDescription: 'Unhygienic surfaces, damp/floor-stacked sacks, open waste, or peeling/dirty ward.',
        falseDescription: 'Clean, organized, and hygienic public facility conditions.',
      },
      {
        key: 'facility_type',
        label: 'Detected Public Service Setting',
        type: 'choice',
        instructions: 'Identify the type of public service facility captured.',
        criteria: {
          pds_ration_shop: 'Fair Price Shop / grain distribution counter.',
          midday_meal_kitchen: 'School meal kitchen, dining area, or Anganwadi.',
          public_clinic_ward: 'Government hospital, PHC, or clinic.',
          civic_office_counter: 'Municipal, tehsil, or citizen service office.',
          other_public_space: 'Other public infrastructure or non-facility scene.',
        },
      },
      {
        key: 'service_gap_severity',
        label: 'Public Service Deficit Severity',
        type: 'score',
        instructions: 'Rate the severity of service-delivery or hygiene gaps visible in this inspection.',
        criteria: [
          'Satisfactory: clean facility with visible public disclosures.',
          'Minor maintenance gap: minor wear without service disruption.',
          'Moderate lapse: missing display compliance or notable hygiene deficit.',
          'Severe deficit: unsanitary food/health conditions or broken basic infrastructure.',
          'Critical failure: acute health hazard or complete service breakdown.',
        ],
      },
    ],
  },
  {
    id: 'before-after',
    number: '07',
    shortTitle: 'Before vs After',
    title: 'Before-vs-After Claim & Completion Verifier',
    beat: 'Law & Field Intelligence',
    summary:
      'Compare an official "work completed" press photo or archival shot against your live field capture to reveal missing deliverables, patchwork, or recycled publicity photos.',
    legalFramework: 'Visual Forensic Diffing & Public Expenditure Verification',
    primaryMediaTypes: 'image',
    supportsDocument: true,
    supportsBeforeAfter: true,
    documentPlaceholder:
      'Optional: describe the official claim, completion date, sanctioned budget, or billed work items...',
    spatialInstructions:
      'Compare Image 1 (Current Live Field Capture) against Image 2 (Reference / Claimed Completion Photo if provided). Box every changed, unchanged, missing, or suspiciously inconsistent region on the current field image [ymin, xmin, ymax, xmax] (0-1000). Populate beforeAfterDiffs detailing what was claimed/earlier vs. what is observed now.',
    cautionNotice:
      'Match camera vantage points as closely as possible and note time-of-day lighting or seasonal foliage changes when comparing two dates.',
    defaultChecklistHints: [
      'Permanent landmarks alignment (same street/building or different site?)',
      'Billed infrastructure actually constructed vs. cosmetic repainting',
      'Signs of premature deterioration soon after claimed completion',
      'Recycled or stock-like official completion photo anomalies',
    ],
    decisionQuestions: [
      {
        key: 'same_location_match',
        label: 'Consistent Physical Location Landmarks',
        type: 'noul',
        instructions:
          'When comparing both images (or inspecting against the stated claim), do permanent background landmarks clearly match the same physical site?',
        trueDescription: 'Buildings, poles, road geometry, and landmarks match the same location.',
        falseDescription: 'Landmarks conflict, appear to be a different site, or no second photo provided.',
      },
      {
        key: 'substantive_work_missing',
        label: 'Claimed Work Missing or Superficial',
        type: 'noul',
        instructions:
          'Does the current field evidence show that claimed repairs/construction are missing, merely superficial patchwork, or already failing?',
        trueDescription: 'Claimed deliverables are unbuilt, incomplete, patchy, or visibly degraded.',
        falseDescription: 'Substantive, durable improvement matching the claim is clearly visible.',
      },
      {
        key: 'verification_outcome',
        label: 'Completion Verification Class',
        type: 'choice',
        instructions: 'Classify the comparison outcome between the official claim/reference and field reality.',
        criteria: {
          verified_completed: 'Claimed work visibly matches on-ground reality.',
          partial_or_cosmetic: 'Only superficial patchwork or partial execution visible.',
          unexecuted_or_deteriorated: 'Claimed work absent or already severely broken.',
          location_or_photo_mismatch: 'Reference and live images appear to be different sites/angles.',
          single_image_audit: 'Only one image supplied; evaluated solely on current field state.',
        },
      },
      {
        key: 'discrepancy_severity',
        label: 'Claim-vs-Reality Discrepancy Score',
        type: 'score',
        instructions: 'Rate the gap between claimed completion and actual observed ground status.',
        criteria: [
          'Verified: ground state fully supports completion claim.',
          'Minor variance: small unfinished detail.',
          'Partial delivery: clear shortfall against billed scope.',
          'Major discrepancy: work largely absent or failing rapidly.',
          'Red-flag mismatch: strong evidence of false completion or mismatched site photo.',
        ],
      },
    ],
  },
  {
    id: 'traffic-violations',
    number: '08',
    shortTitle: 'Traffic Violations',
    title: 'Traffic Violations Inspector (MV Act)',
    beat: 'Transport & Public Safety',
    summary:
      'Detect urban traffic offences under the Motor Vehicles Act (1988 / Amendment 2019): helmetless riding, triple riding, zebra-crossing encroachment, wrong-side driving, and plate tampering.',
    legalFramework: 'Motor Vehicles Act 1988 & Amendment Act 2019 (Sec 128, 129, 177, 184, 194B/C/D)',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste local traffic police notification, no-entry hours, or junction enforcement circular...',
    spatialInstructions:
      'Detect and box every visible traffic violation [ymin, xmin, ymax, xmax] scaled 0-1000: two-wheeler riders or pillions without helmets (Sec 129 / 194D), triple riding (Sec 128 / 194C), vehicles stopped across zebra crossings or stop lines (Sec 177 / 184), wrong-side riding, footpath riding, handheld phone use, missing/tampered HSRP plates, or illegal parking.',
    cautionNotice:
      'Always corroborate moving violations (like signal jumping or wrong-side flow) with directional signage or short video clips; mask personal registration plates if required by editorial policy.',
    defaultChecklistHints: [
      'Two-wheeler rider & pillion helmet compliance (MV Act Sec 129 / 194D)',
      'Triple riding on two-wheelers (MV Act Sec 128 / 194C)',
      'Zebra crossing / stop-line encroachment & pedestrian right-of-way',
      'Wrong-side movement, footpath riding, or defective/tampered number plates',
    ],
    decisionQuestions: [
      {
        key: 'helmet_violation',
        label: 'Helmetless Two-Wheeler Riding',
        type: 'noul',
        clauseRef: 'MV Act Sec 129 / 194D',
        instructions:
          'Are any motorcycle or scooter riders or pillion passengers visibly riding in traffic without wearing protective headgear (helmets)?',
        trueDescription: 'One or more riders/pillions on active two-wheelers without helmets.',
        falseDescription: 'All visible two-wheeler occupants wear helmets or no two-wheelers present.',
      },
      {
        key: 'zebra_lane_encroachment',
        label: 'Zebra Crossing / Stop-Line Encroachment',
        type: 'noul',
        clauseRef: 'MV Act Sec 177 / 184',
        instructions:
          'Are vehicles visibly stopped on top of a pedestrian zebra crossing, blocking a footpath, or disregarding lane/stop-line discipline?',
        trueDescription: 'Vehicles parked/stopped over zebra stripes, footpaths, or erratic lane breach.',
        falseDescription: 'Vehicles respect stop lines, crosswalks, and lanes.',
      },
      {
        key: 'triple_or_dangerous_riding',
        label: 'Triple Riding / Wrong-Side / Unsafe Driving',
        type: 'noul',
        clauseRef: 'MV Act Sec 128 / 184',
        instructions:
          'Does the scene show triple riding on a two-wheeler, wrong-side driving, phone use while driving, or visibly hazardous maneuvering?',
        trueDescription: 'Clear triple riding, wrong-side traffic, or dangerous driving behavior.',
        falseDescription: 'None of these specific dangerous riding behaviours are visible.',
      },
      {
        key: 'dominant_traffic_offence',
        label: 'Primary Traffic Violation Category',
        type: 'choice',
        instructions: 'Identify the most prominent traffic rule violation visible in this frame.',
        criteria: {
          no_helmet_riding: 'Rider or pillion without helmet (Sec 129).',
          zebra_or_signal_breach: 'Stop-line, zebra crossing, or footpath encroachment.',
          triple_or_wrong_side: 'Triple riding, wrong-side, or reckless maneuvering.',
          plate_or_parking_offence: 'Tampered/missing plate, tinted glass, or illegal parking.',
          no_clear_violation: 'Traffic appears largely compliant.',
        },
      },
      {
        key: 'traffic_risk_score',
        label: 'Road-User Danger Severity',
        type: 'score',
        instructions: 'Rate the immediate accident and pedestrian danger posed by the visible traffic violations.',
        criteria: [
          'Compliant: orderly traffic with protective gear.',
          'Low risk: minor stationary or line-touch infringement.',
          'Moderate risk: helmetless riding or crosswalk blocking.',
          'High risk: multiple concurrent offences in dense traffic or pedestrian conflict.',
          'Critical danger: reckless/wrong-side conflict posing imminent crash risk.',
        ],
      },
    ],
  },
  {
    id: 'road-transport',
    number: '09',
    shortTitle: 'Road Transport',
    title: 'Road Transport & Commercial Vehicle Violations',
    beat: 'Transport & Public Safety',
    summary:
      'Audit commercial tempos, trucks, autos, and buses under MV Act & Central Motor Vehicles Rules (CMVR): overloading, protruding cargo, passengers in goods bays, and missing safety markings.',
    legalFramework: 'Central Motor Vehicles Rules (CMVR) 1989 & MV Act Sec 66, 113, 192A, 194',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste state RTO commercial permit norms, hazardous-goods rules, or highway axle-load circular...',
    spatialInstructions:
      'Detect and box all commercial transport and fleet offences [ymin, xmin, ymax, xmax] (0-1000): dangerously protruding steel rods/pipes/timber beyond vehicle body (CMVR Rule 93 / MV Act Sec 194), visible gross overloading or unsecured tarpaulin/ropes, passengers riding in goods carriage beds or rooftops, missing retro-reflective tape/rear underrun bars, missing commercial yellow plate or permit markings, or unsafe hazmat tankers.',
    cautionNotice:
      'Exact gross vehicle weight (GVW) overloading requires weighbridge confirmation; visual inspection documents protruding loads, unsecured cargo, and structural CMVR lapses.',
    defaultChecklistHints: [
      'Protruding rods, pipes, or oversized cargo beyond body dimensions (CMVR Rule 93)',
      'Unsecured loads, sagging suspension, or gross visual overloading (MV Act Sec 194)',
      'Passengers transported illegally inside goods-carrier cargo bays or roofs',
      'Commercial yellow HSRP plate, retro-reflective tape, underrun bar & permit markings',
    ],
    decisionQuestions: [
      {
        key: 'protruding_overloaded_cargo',
        label: 'Protruding or Overloaded Commercial Cargo',
        type: 'noul',
        clauseRef: 'CMVR Rule 93 / MV Act Sec 194',
        instructions:
          'Does any commercial vehicle (truck, tempo, loader, auto) carry visibly overloaded cargo, unsecured materials, or rods/pipes/goods protruding dangerously beyond the vehicle body?',
        trueDescription: 'Cargo visibly extends beyond body limits, is stacked unsafely, or loosely tied.',
        falseDescription: 'Cargo is securely contained within standard body limits or no goods vehicle shown.',
      },
      {
        key: 'passengers_in_goods_vehicle',
        label: 'Passengers in Goods Carrier / Rooftop',
        type: 'noul',
        clauseRef: 'MV Act Sec 66 / 192A',
        instructions:
          'Are people visibly riding inside the open cargo bed of a goods carrier, hanging off the rear, or sitting on a vehicle roof?',
        trueDescription: 'Humans visibly carried in a goods compartment, footboard, or roof.',
        falseDescription: 'No unauthorized passengers on cargo beds or roofs.',
      },
      {
        key: 'cmvr_safety_equipment_lapse',
        label: 'Missing CMVR Commercial Safety Gear',
        type: 'noul',
        clauseRef: 'CMVR Rules 104 / 124',
        instructions:
          'Does a commercial vehicle visibly lack mandatory safety compliance such as warning red flags on overhangs, retro-reflective tape, intact body/mirrors, or proper commercial plate display?',
        trueDescription: 'Visible absence of overhang red warning flag, reflective strips, or intact safety fittings.',
        falseDescription: 'Commercial safety fittings appear intact or not applicable.',
      },
      {
        key: 'transport_breach_severity',
        label: 'Commercial Transport Hazard Severity',
        type: 'score',
        instructions:
          'Rate the road-safety severity of the commercial transport or RTO regulation violations shown.',
        criteria: [
          'Compliant: commercial fleet appears properly loaded and fitted.',
          'Minor administrative lapse: faded lettering or minor trim issue.',
          'Clear CMVR violation: unsecured load or missing mandatory reflective/warning markers.',
          'High hazard: protruding metal/cargo or overloaded carrier in mixed city traffic.',
          'Lethal danger: sharp protruding rods/beams at head height or humans in overloaded goods bay.',
        ],
      },
    ],
  },
  {
    id: 'school-safety',
    number: '10',
    shortTitle: 'School & Bus Safety',
    title: 'School Safety & School Bus Violations',
    beat: 'Transport & Public Safety',
    summary:
      'Audit school buses, vans, and school gates against Supreme Court School Bus Guidelines, CBSE/NCPCR School Safety Manuals, and state transport norms.',
    legalFramework: 'Supreme Court School Bus Guidelines, CBSE Safety Circulars, NCPCR Safety Manual, MV Act',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste state education department school transport policy or district road-safety checklist...',
    spatialInstructions:
      'Detect and box all child-safety and school-transport lapses [ymin, xmin, ymax, xmax] (0-1000): missing/faded "SCHOOL BUS" or "ON SCHOOL DUTY" signage, damaged bus bodywork, missing horizontal window safety grills, overcrowded doorways/open doors while boarding, students boarding amid live traffic without a traffic warden or attendant, unauthorized school vans/autos overcrowded with children, or unsafe school-gate infrastructure (broken gates, exposed wires, missing zebra crossing/school-zone sign).',
    cautionNotice:
      'Child protection policy: Never publish identifiable faces of minor schoolchildren without parental/guardian consent—blur children’s faces before publication.',
    defaultChecklistHints: [
      'Mandatory golden-yellow paint, "SCHOOL BUS / ON SCHOOL DUTY" & helpline display',
      'Horizontal window safety grills, reliable door locks & roadworthy bodywork',
      'Safe boarding/alighting zone with attendant/warden & zero overcrowding on steps',
      'School gate traffic calming (zebra crossing, rumble strips, clear drop-off zone)',
    ],
    decisionQuestions: [
      {
        key: 'bus_marking_body_lapse',
        label: 'Missing Mandatory Signage or Damaged Bus Body',
        type: 'noul',
        clauseRef: 'SC School Bus Guidelines #1-3',
        instructions:
          'Does the school bus/van lack clear "SCHOOL BUS" / "ON SCHOOL DUTY" markings, school contact details, or show visibly rusted/damaged bodywork or poor maintenance?',
        trueDescription: 'Missing mandatory markings/helpline or visibly damaged/unmaintained bus body.',
        falseDescription: 'Clean yellow bus with crisp mandatory school signage and intact body.',
      },
      {
        key: 'door_window_overcrowding',
        label: 'Doorway Overcrowding or Missing Window Grills',
        type: 'noul',
        clauseRef: 'SC School Bus Guidelines #4-6',
        instructions:
          'Are students visibly crowding an open doorway/steps, leaning out, or are horizontal window safety bars missing/broken on any passenger window?',
        trueDescription: 'Children packed on open steps/doorway or missing/broken horizontal window bars.',
        falseDescription: 'Proper horizontal window grills intact and orderly supervised boarding.',
      },
      {
        key: 'unsafe_school_zone_boarding',
        label: 'Unsafe Roadside Drop-Off / Missing Warden',
        type: 'noul',
        clauseRef: 'NCPCR / CBSE School Zone Safety',
        instructions:
          'Are children boarding or walking right next to active mixed traffic without a visible attendant, traffic warden, or demarcated safe pedestrian zone?',
        trueDescription: 'Students exposed to passing vehicles with no visible traffic warden or safe bay.',
        falseDescription: 'Protected drop-off zone with active adult supervision and traffic control.',
      },
      {
        key: 'child_safety_severity',
        label: 'Child Safety & Transport Risk Score',
        type: 'score',
        instructions: 'Rate the severity of child-safety and school-transport violations visible.',
        criteria: [
          'Safe & compliant: proper bus markings, grills, and supervised drop-off.',
          'Minor compliance gap: faded lettering or minor exterior wear.',
          'Moderate lapse: missing mandatory signage or disorganized curb parking.',
          'High child-safety risk: damaged bus, missing grills, or students exposed to moving traffic.',
          'Critical danger: severe overcrowding, open-door transit risk, or immediate traffic hazard to children.',
        ],
      },
    ],
  },
  {
    id: 'bns-violations',
    number: '11',
    shortTitle: 'BNS 2023 Screen',
    title: 'Bharatiya Nyaya Sanhita (BNS 2023) Civic Violation Screener',
    beat: 'Law & Field Intelligence',
    summary:
      'Screen field evidence for visible indicators of public-safety, nuisance, negligence, obstruction, and property-damage offences under India’s Bharatiya Nyaya Sanhita (BNS, 2023).',
    legalFramework: 'Bharatiya Nyaya Sanhita (BNS), 2023 — Chapter XV (Public Safety/Nuisance) & Chapter XVII (Mischief)',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: paste FIR context, police advisory, municipal notice, or specific BNS 2023 sections being investigated...',
    spatialInstructions:
      'Identify visible conditions that may correspond to public-safety, negligence, obstruction, or mischief indicators under the Bharatiya Nyaya Sanhita (BNS, 2023). Box each visible indicator [ymin, xmin, ymax, xmax] (0-1000) and map it accurately to the relevant BNS 2023 section (e.g., Sec 270 Public Nuisance, Sec 279/280 Fouling Water/Atmosphere, Sec 281 Rash Driving on Public Way, Sec 285 Danger/Obstruction in Public Way, Sec 289/290 Negligent Conduct with Machinery or Building Repair/Demolition, Sec 324/326 Mischief to Public Property/Roads). Frame all findings strictly as preliminary journalistic screening, never a judicial determination.',
    cautionNotice:
      'Legal screening disclaimer: Visual indicators are for preliminary journalistic research and legal desk review only—they do not constitute legal advice or proof of criminal intent (mens rea) under BNS 2023.',
    defaultChecklistHints: [
      'BNS Sec 285: Danger or obstruction in a public way or line of navigation',
      'BNS Sec 281: Rash or negligent driving/riding on a public way endangering life',
      'BNS Sec 290: Negligent conduct in pulling down, repairing, or constructing buildings',
      'BNS Sec 270 / 279 / 280 / 324: Public nuisance, fouling water/air, or mischief to public works',
    ],
    decisionQuestions: [
      {
        key: 'bns_285_obstruction',
        label: 'BNS Sec 285 — Danger/Obstruction in Public Way',
        type: 'noul',
        clauseRef: 'BNS 2023 Sec 285',
        instructions:
          'Does the scene depict debris, unguarded excavations, open drains, vehicles, or structures causing danger or obstruction to a public road or pedestrian pathway (BNS Sec 285 indicator)?',
        trueDescription: 'Visible hazardous obstruction or unguarded danger in a public right-of-way.',
        falseDescription: 'Public pathway is clear and free from hazardous obstruction.',
      },
      {
        key: 'bns_281_rash_driving',
        label: 'BNS Sec 281 — Rash / Endangering Road Conduct',
        type: 'noul',
        clauseRef: 'BNS 2023 Sec 281',
        instructions:
          'Does the visual evidence show dangerously loaded vehicles, wrong-side movement, or reckless road conduct likely to endanger human life (BNS Sec 281 indicator)?',
        trueDescription: 'Clear endangering vehicular conduct or hazardous load threatening road users.',
        falseDescription: 'No rash or life-endangering vehicular conduct visible.',
      },
      {
        key: 'bns_290_building_negligence',
        label: 'BNS Sec 290 — Negligent Building/Repair Conduct',
        type: 'noul',
        clauseRef: 'BNS 2023 Sec 290',
        instructions:
          'Is there evidence of building construction, demolition, repair, or overhead structures lacking necessary safeguards against falling objects or collapse onto passersby (BNS Sec 290 indicator)?',
        trueDescription: 'Unprotected construction/repair/overhead structure risking injury to people below.',
        falseDescription: 'No negligent building construction, repair, or overhead collapse hazard visible.',
      },
      {
        key: 'bns_270_280_nuisance',
        label: 'BNS Sec 270 / 279 / 280 — Public Nuisance or Fouling',
        type: 'noul',
        clauseRef: 'BNS 2023 Sec 270/279/280',
        instructions:
          'Does the scene indicate actionable public nuisance, noxious atmosphere/dust pollution, or fouling of public water/drainage channels (BNS Sec 270/279/280 indicators)?',
        trueDescription: 'Visible severe public nuisance, noxious dust/smoke, or fouled public water/drain.',
        falseDescription: 'No clear public nuisance or environmental fouling indicator.',
      },
      {
        key: 'primary_bns_section',
        label: 'Most Pertinent BNS 2023 Chapter/Section',
        type: 'choice',
        instructions:
          'Select the single most relevant BNS 2023 public-safety or mischief screening category suggested by the visible evidence.',
        criteria: {
          sec_285_public_way_danger: 'BNS Sec 285: Danger or obstruction in public way.',
          sec_281_rash_driving: 'BNS Sec 281: Rash or negligent driving endangering life.',
          sec_290_building_negligence: 'BNS Sec 290: Negligence in building construction/repair.',
          sec_270_280_public_nuisance: 'BNS Sec 270/279/280: Public nuisance or fouling water/air.',
          sec_324_326_public_mischief: 'BNS Sec 324/326: Mischief damaging public road/property.',
          no_clear_bns_indicator: 'No clear visual BNS public-safety indicator observed.',
        },
      },
      {
        key: 'bns_escalation_score',
        label: 'Public-Safety Legal Escalation Rubric',
        type: 'score',
        instructions:
          'Rate the journalistic urgency for legal-desk verification and official civic/police comment.',
        criteria: [
          'None: routine civic scene without apparent BNS indicators.',
          'Low: minor civic lapse better suited to municipal notice.',
          'Moderate: clear public nuisance or obstruction meriting official query.',
          'High: strong visual indicators of endangering negligence under Chapter XV BNS.',
          'Critical: imminent danger to human life warranting immediate authority alert & legal review.',
        ],
      },
    ],
  },
  {
    id: 'fire-safety',
    number: '12',
    shortTitle: 'Fire & Building Safety',
    title: 'Fire & Building Safety Auditor',
    beat: 'Transport & Public Safety',
    summary:
      'Audit offices, malls, hospitals, schools, coaching centres, basements, and apartments for NBC 2016 Part 4 & IS 2190 fire-safety lapses—floor-placed or obstructed extinguishers, blocked exits, exposed wiring, and missing signage.',
    legalFramework:
      'National Building Code (NBC 2016 Part 4 — Fire & Life Safety), IS 2190 (Portable Fire Extinguishers), State Fire Services Act, Municipal Building Bylaws',
    primaryMediaTypes: 'image_or_video',
    supportsDocument: true,
    supportsBeforeAfter: false,
    documentPlaceholder:
      'Optional: attach Fire Safety NOC, municipal inspection report, or State Fire Services audit notice...',
    spatialInstructions:
      'Inspect indoor or outdoor commercial, institutional, residential, or public buildings for fire and life-safety compliance under National Building Code (NBC 2016 Part 4) and IS 2190. Return tight bounding boxes for every observable safety lapse or compliance marker: (1) portable fire extinguishers sitting directly on the floor instead of wall-mounted brackets (~1.0–1.5m height) or obstructed by furniture, missing inspection tags/pins, corroded cylinders, or empty wall mount signs; (2) locked, narrowed, cluttered, or obstructed fire exits, escape staircases, corridors, or emergency doors; (3) absent or non-illuminated photoluminescent EXIT signage, disabled sprinklers/smoke detectors, or inaccessible hose-reel cabinets; (4) overloaded electrical sockets, hanging/exposed wiring near combustible materials, or unsafe gas cylinders/storage in corridors or basements. Cite NBC 2016 Part 4, IS 2190, IS 15683, or State Fire Services rules accurately.',
    cautionNotice:
      'Visual inspections document visible mounting, access, signage, and housekeeping gaps. Confirm Fire NOC validity, cylinder hydrostatic pressure/refill dates, and internal alarm functionality via inspection tag close-ups or RTI with the local Fire Department.',
    defaultChecklistHints: [
      'IS 2190 wall-mounting height, unobstructed access & clear signage for fire extinguishers',
      'NBC 2016 Part 4 unobstructed escape corridors, unlocked fire doors & staircase clearance',
      'Visible sprinklers, smoke detectors, hose-reel cabinets & emergency exit lighting',
      'Exposed electrical panels, tangled wiring near combustibles & unsafe corridor storage',
    ],
    decisionQuestions: [
      {
        key: 'extinguisher_mounting_access_breach',
        label: 'Fire Extinguisher Mounting, Access or Signage Breach',
        type: 'noul',
        clauseRef: 'IS 2190 / NBC 2016 Pt 4',
        instructions:
          'Does the scene show a portable fire extinguisher improperly placed on the floor, unmounted below its wall sign, blocked/obstructed, visibly corroded/damaged, or missing from a designated wall station?',
        trueDescription:
          'Fire extinguisher resting on the floor, detached from wall bracket, blocked by clutter, visibly damaged, or missing beneath a fire extinguisher sign.',
        falseDescription:
          'Visible fire extinguishers are properly wall-mounted, unobstructed, and aligned with clear signage (or no extinguisher lapse is visible).',
      },
      {
        key: 'exit_staircase_obstruction',
        label: 'Blocked Fire Exit, Corridor or Escape Route',
        type: 'noul',
        clauseRef: 'NBC 2016 Part 4 Cl. 4.4',
        instructions:
          'Is an emergency exit door, staircase landing, refuge area, or evacuation corridor visibly locked, chained, narrowed, or obstructed with furniture, cartons, or storage?',
        trueDescription:
          'Clear obstruction, clutter, padlocked/chained door, or blocked escape corridor impeding emergency egress.',
        falseDescription:
          'Visible corridors, exits, and doorways appear unobstructed and navigable.',
      },
      {
        key: 'electrical_or_ignition_hazard',
        label: 'Electrical, Panel or Combustible Ignition Hazard',
        type: 'noul',
        clauseRef: 'NBC 2016 Pt 4 / CEA Safety Regs',
        instructions:
          'Are there visible electrical fire hazards such as exposed live wiring, overloaded multi-plug boards, uncovered distribution panels, or combustible materials stacked directly against electrical outlets/panels?',
        trueDescription:
          'Exposed/hanging wiring, overloaded sockets, open electrical panel, or flammable material piled against power points.',
        falseDescription:
          'No obvious electrical fire hazard or unsafe combustible storage visible.',
      },
      {
        key: 'primary_fire_safety_lapse',
        label: 'Primary Fire & Life-Safety Lapse',
        type: 'choice',
        instructions:
          'Classify the single most critical fire or building-safety issue visibly documented in the frame.',
        criteria: {
          improper_extinguisher_installation:
            'Fire extinguisher on floor, unmounted, obstructed, or missing from wall mount (IS 2190).',
          blocked_fire_exit_or_corridor:
            'Emergency exit, staircase, or corridor obstructed or locked (NBC 2016 Part 4).',
          electrical_fire_hazard:
            'Exposed wiring, overloaded sockets, or combustibles near electrical equipment.',
          missing_or_disabled_fire_hardware:
            'Missing/damaged hose reel, sprinkler, smoke detector, or emergency exit signage.',
          no_major_fire_lapse_visible:
            'No major fire or life-safety violation clearly visible in frame.',
        },
      },
      {
        key: 'fire_safety_severity',
        label: 'Fire & Life-Safety Risk Severity Rubric',
        type: 'score',
        instructions:
          'Rate the overall fire and life-safety risk severity for occupants based on visible evidence.',
        criteria: [
          'Compliant: fire-fighting equipment, exits, and wiring appear properly maintained.',
          'Minor Lapse: low-level housekeeping or signage issue needing prompt correction.',
          'Moderate Non-Compliance: improper extinguisher mounting (e.g., floor-placed) or minor corridor clutter violating IS 2190 / NBC norms.',
          'High Hazard: blocked exit access, missing critical fire equipment, or serious electrical risk in an occupied building.',
          'Critical Life-Safety Danger: chained/blocked escape route, severe ignition hazard, or systemic fire-code breakdown threatening occupant evacuation.',
        ],
      },
    ],
  },
];

export const LENS_MAP: Record<LensId, LensDefinition> = Object.fromEntries(
  LENSES.map((lens) => [lens.id, lens])
) as Record<LensId, LensDefinition>;

export const BEAT_GROUPS = [
  'Civic & Governance',
  'Transport & Public Safety',
  'Law & Field Intelligence',
] as const;
