import { VaultDocument } from '../types/investigation';

export const BUILTIN_VAULT_DOCUMENTS: VaultDocument[] = [
  {
    id: 'gh-road-resurfacing-template',
    title: 'Standard Municipal Road Resurfacing Tender (Universal Baseline)',
    category: 'Civic Tender Template',
    authority: 'MoRTH / IRC:SP:84 / Municipal PWD Standard',
    source: 'github-repo',
    fileName: 'standard-road-resurfacing-tender.md',
    mimeType: 'text/markdown',
    fileUrl: '/vault-docs/standard-road-resurfacing-tender.md',
    assignedLenses: ['tender-audit', 'before-after'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `STANDARD MUNICIPAL ROAD RESURFACING TENDER (UNIVERSAL BASELINE)
Applies to ANY road resurfacing, carpeting, or patchwork tender regardless of ward or road name:
- Clause U-R1 (Surface Uniformity & Compaction): Full-width Bituminous Concrete (BC) / DBM overlay uniformly compacted with zero loose gravel, raveling, depressions, or raw patchwork seams.
- Clause U-R2 (Edge & Shoulder Integrity): Road shoulders and kerbs must be cleanly bounded without crumbling edges or unsealed longitudinal cracks.
- Clause U-R3 (IRC:35 Thermoplastic Markings): Edge lines, center dividers, zebra crossings, and reflective road studs (cat-eyes) must be laid promptly after compaction.
- Clause U-R4 (Stormwater Drain Covers): Roadside RCC drains must be desilted, clear of debris, and covered with heavy-duty precast RCC slabs flush with road grade.
- Clause U-R5 (Site Clearance): All milled asphalt, broken kerb stones, and loose aggregate must be cleared before final bill certification.`,
    extractedClauses: [
      {
        id: 'ur1_compaction',
        clauseRef: 'U-R1',
        title: 'Uniform Bitumen Compaction & Zero Raveling',
        question: 'Does the road show uneven bitumen patchwork, loose gravel/raveling, or depressions violating universal resurfacing compaction norms?',
        trueDescription: 'Patchy uneven asphalt, loose gravel, depressions, or disintegrating edges.',
        falseDescription: 'Smooth, uniform, well-compacted full-width asphalt overlay.',
        enabled: true,
      },
      {
        id: 'ur3_markings',
        clauseRef: 'U-R3 / IRC:35',
        title: 'Thermoplastic Lane & Crosswalk Markings',
        question: 'Are standard thermoplastic road markings (edge lines, lane dividers, or zebra crossings) visibly missing or unpainted on the repaired stretch?',
        trueDescription: 'Lane markings or zebra stripes are missing, unpainted, or broken.',
        falseDescription: 'Crisp road markings are visibly painted on the resurfaced stretch.',
        enabled: true,
      },
      {
        id: 'ur4_drains',
        clauseRef: 'U-R4 / IRC:SP:50',
        title: 'Covered & Desilted Roadside Stormwater Drain',
        question: 'Is the roadside stormwater drain uncovered, broken, or choked with rubble/silt along the repaired road?',
        trueDescription: 'Open drain channel, broken slab, or debris-choked gutter.',
        falseDescription: 'Intact covered drain flush with road shoulder.',
        enabled: true,
      },
    ],
  },
  {
    id: 'gh-water-supply-template',
    title: 'Standard Water Supply & Pipeline Maintenance Tender',
    category: 'Civic Tender Template',
    authority: 'CPHEEO / Municipal Water Works Standard',
    source: 'github-repo',
    fileName: 'standard-water-supply-tender.md',
    mimeType: 'text/markdown',
    fileUrl: '/vault-docs/standard-water-supply-tender.md',
    assignedLenses: ['tender-audit', 'before-after', 'public-services'],
    autoApply: false,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `STANDARD WATER SUPPLY & PIPELINE MAINTENANCE TENDER (UNIVERSAL BASELINE)
Applies to ANY water pipeline repair, valve replacement, sump/tank maintenance, or distribution line work:
- Clause U-W1 (Trench Backfilling & Road Reinstatement): Excavated pipeline trenches must be properly compacted and restored flush with the surrounding road/footpath—no sunken mud trenches or loose rubble.
- Clause U-W2 (Leak-Free Joints): Exposed risers, sluice valves, standposts, and supply joints must have zero visible water leaks, pooling, or makeshift rubber/cloth wrapping.
- Clause U-W3 (Valve Chamber Covers): All underground valve pits and inspection chambers must carry intact flush covers—no open pits endangering pedestrians or vehicles.
- Clause U-W4 (Work-Zone Barricading): Active trench digs must be properly barricaded with warning signage and spoil earth kept clear of drains.
- Clause U-W5 (Hygiene Perimeter): Public standposts and water kiosks must maintain clean concrete drainage aprons free from open sewage or garbage.`,
    extractedClauses: [
      {
        id: 'uw1_trench',
        clauseRef: 'U-W1',
        title: 'Pipeline Trench Reinstatement Flush with Road',
        question: 'Is there an unreinstated, sunken, muddy, or rubble-filled pipeline excavation trench left on the road or footpath?',
        trueDescription: 'Sunken trench, loose mud/stones, or unpatched cut left after pipeline work.',
        falseDescription: 'Road/footpath surface is cleanly reinstated flush after trenching.',
        enabled: true,
      },
      {
        id: 'uw2_leaks',
        clauseRef: 'U-W2',
        title: 'Leak-Free Water Mains & Intact Valve Covers',
        question: 'Are there visible leaking water pipes, pooling water around supply joints, or uncovered underground valve chambers?',
        trueDescription: 'Active pipe leak, stagnant pooled water, makeshift wrap, or open valve pit.',
        falseDescription: 'Dry intact piping and securely covered valve chambers.',
        enabled: true,
      },
    ],
  },
  {
    id: 'gh-community-hall-template',
    title: 'Standard Community Hall & Civic Building Maintenance Tender',
    category: 'Civic Tender Template',
    authority: 'CPWD / Municipal Estates & Buildings Standard',
    source: 'github-repo',
    fileName: 'standard-community-hall-tender.md',
    mimeType: 'text/markdown',
    fileUrl: '/vault-docs/standard-community-hall-tender.md',
    assignedLenses: ['tender-audit', 'before-after', 'public-services'],
    autoApply: false,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `STANDARD COMMUNITY HALL & CIVIC BUILDING MAINTENANCE TENDER (UNIVERSAL BASELINE)
Applies to ANY municipal community hall, ward office, public library, or civic hall repair contract:
- Clause U-B1 (Plaster, Waterproofing & Paint): Walls and ceilings must have zero active damp seepage, peeling plaster, exposed rusted rebar, or patchy unfinished paint.
- Clause U-B2 (Electrical Safety): Wiring and MCB distribution boxes must be enclosed in conduits/covers—zero hanging live wires or uncovered panels.
- Clause U-B3 (Sanitation & Plumbing): Restrooms, sinks, and drinking water stations must have intact fittings, clean drainage, and working doors.
- Clause U-B4 (Fire Safety & Exits): Serviced fire extinguishers and unobstructed emergency exits/stair railings must be visibly maintained.
- Clause U-B5 (Accessibility & Public Board): Entrance ramp with handrail and visible board listing maintenance contractor, defect liability period, and civic helpline.`,
    extractedClauses: [
      {
        id: 'ub1_plaster',
        clauseRef: 'U-B1',
        title: 'Waterproofing, Plaster & Structural Finish',
        question: 'Does the civic building show peeling plaster, roof seepage stains, exposed rebar, or incomplete patchy painting?',
        trueDescription: 'Visible damp stains, spalling plaster, exposed steel, or peeling paint.',
        falseDescription: 'Clean, intact waterproofed walls, ceilings, and uniform paint finish.',
        enabled: true,
      },
      {
        id: 'ub2_electrical',
        clauseRef: 'U-B2',
        title: 'Enclosed Electrical Panels & Safe Wiring',
        question: 'Are there exposed/hanging electrical wires, broken switchboards, or uncovered distribution panels posing shock hazards?',
        trueDescription: 'Loose hanging cables, open electrical box, or damaged switches.',
        falseDescription: 'All electrical conduits and panels appear safely enclosed.',
        enabled: true,
      },
    ],
  },
  {
    id: 'gh-bns-2023-digest',
    title: 'Bharatiya Nyaya Sanhita (BNS), 2023 — Public Safety & Mischief Act Digest',
    category: 'Central / State Act',
    authority: 'Parliament of India — Act No. 45 of 2023',
    source: 'github-repo',
    fileName: 'bns-2023-public-safety-digest.md',
    mimeType: 'text/markdown',
    assignedLenses: ['bns-violations', 'env-safety', 'traffic-violations', 'road-transport'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `BHARATIYA NYAYA SANHITA (BNS), 2023 — KEY FIELD-VERIFIABLE PROVISIONS
- Section 270 (Public Nuisance): Any act or illegal omission causing common injury, danger, or annoyance to the public or people occupying property in the vicinity.
- Section 279 (Fouling Water of Public Spring or Reservoir): Voluntarily corrupting or fouling public water sources/drains rendering them less fit for ordinary use.
- Section 280 (Making Atmosphere Noxious to Health): Voluntarily vitiating the atmosphere so as to make it noxious to the health of persons in the neighborhood or passing along a public way.
- Section 281 (Rash Driving or Riding on a Public Way): Driving or riding so rashly or negligently as to endanger human life or likely to cause hurt/injury.
- Section 285 (Danger or Obstruction in Public Way or Line of Navigation): Causing danger, obstruction, or injury to any person in any public way by any act or by omitting to take order with property in one's possession.
- Section 289 (Negligent Conduct with Respect to Machinery): Failing to take guard against probable danger to human life from machinery.
- Section 290 (Negligent Conduct with Respect to Pulling Down, Repairing or Constructing Buildings): Knowingly or negligently omitting to take guard against probable danger to human life from the fall of a building or part thereof during repair/construction.
- Section 324 & 326 (Mischief & Mischief by Injury to Public Road, Bridge, River or Channel): Causing destruction or diminution of utility of public infrastructure.`,
    extractedClauses: [],
  },
  {
    id: 'gh-mv-act-2019',
    title: 'Motor Vehicles Act (1988 / Amendment 2019) & CMVR Core Rules',
    category: 'Central / State Act',
    authority: 'Ministry of Road Transport & Highways (MoRTH)',
    source: 'github-repo',
    fileName: 'mv-act-2019-cmvr-digest.md',
    mimeType: 'text/markdown',
    assignedLenses: ['traffic-violations', 'road-transport'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `MOTOR VEHICLES ACT 1988 (AS AMENDED 2019) & CENTRAL MOTOR VEHICLES RULES (CMVR) 1989
- Section 128 & 194C: Maximum one pillion on a two-wheeler (triple riding prohibited; penalty Rs 1,000 + license disqualification).
- Section 129 & 194D: Mandatory BIS-marked protective headgear (helmet) for rider and pillion above age 4.
- Section 177 & 184: Disobedience of stop lines, zebra crossings, traffic signs, wrong-side driving, jumping red lights, and handheld mobile phone use while driving.
- Section 66 & 192A: Using a commercial vehicle without valid permit or in violation of permit conditions (e.g., carrying human passengers in open goods carriage beds or rooftops).
- Section 113, 194 & CMVR Rule 93: Prohibition on overloading commercial vehicles or carrying cargo/rods/pipes protruding dangerously beyond vehicle body length/width without warning flags/lights.
- CMVR Rules 50, 104 & 124: Mandatory High Security Registration Plates (HSRP), yellow plates for commercial transport, retro-reflective tape, and rear underrun protection devices.`,
    extractedClauses: [],
  },
  {
    id: 'gh-sc-school-bus-guidelines',
    title: 'Supreme Court School Bus Guidelines & CBSE/NCPCR Safety Manual',
    category: 'Govt Notification / Circular',
    authority: 'Supreme Court of India / CBSE / NCPCR',
    source: 'github-repo',
    fileName: 'sc-school-bus-cbse-safety.md',
    mimeType: 'text/markdown',
    assignedLenses: ['school-safety'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `SUPREME COURT SCHOOL BUS GUIDELINES & CBSE / NCPCR SCHOOL SAFETY NORMS
1. Exterior: Painted golden yellow with prominent "SCHOOL BUS" or "ON SCHOOL DUTY" signage on front & rear plus school name and helpline phone number.
2. Windows & Doors: Horizontal protective grills/bars across every passenger window; reliable door locks; zero students standing on footsteps or open doorways.
3. Safety Gear & Fitness: Valid fitness certificate, speed governor (40 km/h cap), first-aid box, fire extinguisher, and intact roadworthy bodywork.
4. Supervision: Trained driver (minimum 5 years heavy-vehicle experience) plus qualified attendant/warden assisting children during boarding and alighting.
5. School Gate Perimeter: Designated drop-off bay away from fast-moving mixed traffic, speed breakers/rumble strips, zebra crossing, and clear school-zone signage.`,
    extractedClauses: [],
  },
  {
    id: 'gh-cpcb-dust-bocw',
    title: 'CPCB Construction & Demolition (C&D) Dust Rules & BOCW Safety Mandate',
    category: 'Govt Notification / Circular',
    authority: 'Central Pollution Control Board (CPCB) / NGT / BOCW',
    source: 'github-repo',
    fileName: 'cpcb-cd-dust-bocw-rules.md',
    mimeType: 'text/markdown',
    assignedLenses: ['env-safety'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `CPCB C&D WASTE MANAGEMENT RULES 2016, NGT DUST NORMS & BOCW WORKER SAFETY
1. Green Dust Netting & Tin Barricading: Active multi-storey construction sites must install continuous green dust-containment mesh across scaffolding and perimeter wind-breaking sheets.
2. Material & Rubble Containment: Sand, cement, fly-ash, and C&D rubble must be kept covered with tarpaulin inside site bounds—strictly prohibited from spilling onto public footpaths, carriageways, or stormwater drains.
3. Covered Transport: Vehicles hauling debris/sand must be fully covered and wheel-washed.
4. Worker PPE (BOCW Rules): Personnel working above 2 metres require ISI hard hats, safety harnesses anchored to lifelines, toe-boards, and edge guardrails.`,
    extractedClauses: [],
  },
  {
    id: 'gh-eci-mcc-rpa127a',
    title: 'ECI Model Code of Conduct, RPA Sec 127A & Public Defacement Rules',
    category: 'Govt Notification / Circular',
    authority: 'Election Commission of India / Municipal Outdoor Ad Bylaws',
    source: 'github-repo',
    fileName: 'eci-mcc-rpa127a-hoardings.md',
    mimeType: 'text/markdown',
    assignedLenses: ['election-mcc'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `ECI MODEL CODE OF CONDUCT, RPA SEC 127A & MUNICIPAL OUTDOOR ADVERTISING POLICY
1. Section 127A (Representation of the People Act, 1951): Every election pamphlet, poster, or banner must visibly bear on its face the name and address of the printer and publisher.
2. Prevention of Defacement of Public Property: Strict ban on tying banners, posters, or cut-outs to government walls, electric poles, streetlamps, traffic signals, or flyover pillars.
3. Structural Hoarding Safety: Oversized, rusted, or precariously mounted metal frames overhanging footpaths or junctions violate municipal stability bylaws and pose collapse hazards.
4. Official Emblem Separation: Political party advertisements must not use official police, municipal, or state emblems in ways that imply official endorsement.`,
    extractedClauses: [],
  },
  {
    id: 'gh-nfsa-pmposhan-iphs',
    title: 'NFSA 2013 PDS Control Order, PM POSHAN & IPHS Public Clinic Norms',
    category: 'Govt Notification / Circular',
    authority: 'Dept. of Food & Public Distribution / MoE / MoHFW',
    source: 'github-repo',
    fileName: 'nfsa-pds-pmposhan-iphs.md',
    mimeType: 'text/markdown',
    assignedLenses: ['public-services'],
    autoApply: true,
    addedAt: '2026-01-01T00:00:00.000Z',
    contentText: `PUBLIC SERVICES SPOT-CHECK STANDARDS (PDS, MID-DAY MEALS & CLINICS)
1. NFSA 2013 / PDS Fair Price Shops: Mandatory bilingual public notice board displaying opening stock, entitlement per card category, official issue prices, working hours, and vigilance helpline; grain sacks stored off damp floors on pallets.
2. PM POSHAN (Mid-Day Meals): Weekly menu displayed prominently, clean covered cooking & storage areas, safe drinking water, and hygienic serving utensils.
3. IPHS Primary Health Centres / Govt Clinics: Visible doctor duty roster and free essential drug list, hygienic patient wards, proper biomedical waste segregation bins, and functional basic equipment.`,
    extractedClauses: [],
  },
];
