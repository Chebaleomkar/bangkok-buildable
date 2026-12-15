// Rule table mirroring RULES.md (v1, 14 Dec 2026). Data only: every regulation number the engine
// uses is a `params` value here, with the status label and source RULES.md gives it.
// Replace with research/rules.json when that file exists.
import type { BuildingType, RuleId, RuleRecord, Zone, ZoneId } from './types';

const BYLAW = 'Bangkok bylaw on building control B.E. 2544';
const BYLAW_URL = 'https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf';
const MR55 = 'Ministerial Regulation No. 55 (B.E. 2543), as amended to No. 68';
const MR55_URL = 'https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf';
const MR33 = 'Ministerial Regulation 33 (B.E. 2535)';
const MR33_URL = 'https://www.bsa.or.th/%E0%B8%81%E0%B8%8E%E0%B8%AB%E0%B8%A1%E0%B8%B2%E0%B8%A2/%E0%B8%81%E0%B8%8E%E0%B8%81%E0%B8%A3%E0%B8%B0%E0%B8%97%E0%B8%A3%E0%B8%A7%E0%B8%87-%E0%B8%89%E0%B8%9A%E0%B8%B1%E0%B8%9A%E0%B8%97%E0%B8%B5%E0%B9%88-33-%E0%B8%9E%E0%B8%A8-2535.html';
const PLAN_URL = 'https://www.ratchakitcha.soc.go.th/DATA/PDF/2556/A/041/1.PDF';
const PLAN_GAZETTE = 'Bangkok Comprehensive Plan B.E. 2556 (2013), gazette text';
const PARKING_URL = 'https://webportal.bangkok.go.th/public/user_files_editor/75/basic_info/Laws/03_Yota/Legis_Building_2544.pdf';

export const RULES = {
  P1: {
    id: 'P1',
    label: 'Floor area limit of the zone (total floor area divided by plot area)',
    kind: 'area-budget',
    params: {},
    appliesTo: 'Whole plot; the ratio comes from the zone table',
    status: 'CONFIRMED',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๗ ย่อหน้าสอง; ข้อ ๑๒–๒๒ ย่อหน้าสุดท้ายของแต่ละประเภทที่ดิน ย.๕–ย.๑๐ และ พ.๓–พ.๕ (พ.๕ คือ ข้อ ๒๒ หน้า ๕๐ ของราชกิจจานุเบกษา)', url: PLAN_URL, thai: 'อัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดิน' },
  },
  P2: {
    id: 'P2',
    label: 'Open space as a share of total floor area, by zone',
    kind: 'area-budget',
    params: {},
    appliesTo: 'Whole plot; the ratio comes from the zone table',
    status: 'CONFIRMED',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๑๒–๒๒ ย่อหน้าสุดท้าย (๒) ของแต่ละโซน (พ.๕ คือ ข้อ ๒๒)', url: PLAN_URL, thai: 'อัตราส่วนของที่ว่างต่อพื้นที่อาคารรวม' },
  },
  P2b: {
    id: 'P2b',
    label: 'Permeable planted ground, at least half of the open space',
    kind: 'area-budget',
    params: { permeableShare: 0.5 },
    appliesTo: 'Whole plot, every zone',
    status: 'CONFIRMED',
    statusNote: 'This tool takes "open space" to mean the open space the rules require (UNVERIFIED reading). Planting is not modelled, so this is shown as a requirement and never as PASS or FAIL.',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๑๒–๒๒ ย่อหน้าสุดท้าย (๒) ท้ายประโยค (พ.๕ คือ ข้อ ๒๒ หน้า ๕๐ ของราชกิจจานุเบกษา)', url: PLAN_URL, thai: 'และให้มีพื้นที่น้ำซึมผ่านได้เพื่อปลูกต้นไม้ไม่น้อยกว่าร้อยละห้าสิบของพื้นที่ว่าง' },
  },
  P3b: {
    id: 'P3b',
    label: 'What counts as floor area for the floor area ratio (FAR)',
    kind: 'flag',
    params: {},
    appliesTo: 'Whole project',
    status: 'UNVERIFIED',
    statusNote: 'Assumption: every roofed floor counts toward FAR, parking floors included, and no exemption is taken. The plan defines FAR with no exempt floors, and no source was found that exempts parking.',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๔', url: PLAN_URL, thai: 'อัตราส่วนพื้นที่อาคารรวมทุกชั้นของอาคารทุกหลังต่อพื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร' },
  },
  P6: {
    id: 'P6',
    label: 'Bonus floor area for public benefits (not modelled)',
    kind: 'flag',
    params: { maxBonusPercent: 20 },
    appliesTo: 'Whole project',
    status: 'CONFIRMED',
    statusNote: 'Not applied. The floor area limit shown is the base FAR. A bonus of up to +20% is possible with documented measures this tool does not model.',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๕๑–๕๗', url: 'https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf', thai: 'ให้มีอัตราส่วนพื้นที่อาคารรวมต่อพื้นที่ดินรวมกันเพิ่มได้ไม่เกินร้อยละยี่สิบ' },
  },
  P3: {
    id: 'P3',
    label: 'The plan sets no setback or height limit for these zones (2013 plan)',
    kind: 'flag',
    params: {},
    appliesTo: 'Residential zones Y.5 to Y.10 and commercial zones P.3 to P.5 (2013 plan)',
    status: 'CONFIRMED',
    source: { document: PLAN_GAZETTE, clause: 'ไม่มีข้อกำหนดระยะร่นหรือความสูงสูงสุดในข้อของ ย.๕–ย.๑๐ และ พ.๓–พ.๕ (ข้อ ๑๒–๒๒ หน้า ๒๐–๕๐ ของราชกิจจานุเบกษา ไม่มีคำว่า ระยะร่น ความสูงสูงสุด หรือที่ว่างด้านหน้า/ข้าง)', url: PLAN_URL, thai: 'ที่ว่างด้านหน้า/ด้านข้าง/ด้านหลังอาคาร, ความสูงสูงสุด' },
  },
  P4: {
    id: 'P4',
    label: 'Permitted use, with road-width or station condition',
    kind: 'eligibility',
    params: { cond1RowM: 12, cond2RowM: 16, cond3RowM: 30, stationRadiusM: 500 },
    appliesTo: 'By building type and size band',
    status: 'CONFIRMED',
    statusNote: 'The use rows and their size bands are confirmed in the plan text (clauses 15 to 17 and 22). The 500 m is measured from the boundary of the station platform (clause 37, confirmed); which stations count is not defined. For office and commercial the size band is taken on the floor area above ground. The law says operating area, which also counts space used below ground and outdoors, so a project with a large basement could fall in the larger band.',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๑๕–๑๗ (ย.๘–ย.๑๐), ข้อ ๒๒ (๘) (๙) (๑๐) (พ.๕); เงื่อนไข ๑–๓ ตามข้อ ๓๖–๓๗', url: PLAN_URL, thai: '1 = เงื่อนไขตั้งอยู่ริมถนนที่มีเขตทางไม่น้อยกว่า 12 ม./หรืออยู่ในระยะ 500 ม. จากสถานีรถไฟฟ้าขนส่งมวลชน' },
  },
  B49: {
    id: 'B49',
    label: 'Height near the road: at most twice the distance to the far side of the road',
    kind: 'height-plane',
    params: { heightPerDistance: 2 },
    appliesTo: 'Road edges',
    status: 'CONFIRMED',
    statusNote: 'Whether "road width" means right of way or carriageway is UNVERIFIED. This tool uses right of way.',
    source: { document: BYLAW, clause: 'ข้อ ๔๙', url: BYLAW_URL, thai: 'ความสูงของอาคารไม่ว่าจากจุดหนึ่งจุดใด ต้องไม่เกิน ๒ เท่าของระยะราบ วัดจากจุดนั้นไปตั้งฉากกับแนวถนนด้านตรงข้ามของถนนสาธารณะที่อยู่ใกล้อาคารนั้นที่สุด' },
  },
  'M55-44': {
    id: 'M55-44',
    label: 'National rule on height near the road: at most twice the distance to the far side',
    kind: 'flag',
    params: { heightPerDistance: 2 },
    appliesTo: 'Road edges',
    status: 'CONFIRMED',
    sameAs: 'B49',
    source: { document: MR55, clause: 'ข้อ ๔๔', url: MR55_URL, thai: 'ความสูงของอาคารไม่ว่าจากจุดหนึ่งจุดใด ต้องไม่เกินสองเท่าของระยะราบ…' },
  },
  'M55-45/46': {
    id: 'M55-45/46',
    label: 'Two roads: the height limit of every road is applied (stricter than the national rule)',
    kind: 'flag',
    params: {},
    appliesTo: 'Plots with more than one road edge',
    status: 'UNVERIFIED',
    statusNote: 'The national rule (Ministerial Regulation No. 55, clauses 45 and 46) is confirmed: on a plot with two roads it lets part of the building take its height from the wider road. Whether the Bangkok bylaw has an equal clause is UNVERIFIED, so this tool does not use that allowance. It holds every point to twice its distance to the far side of every road, which is stricter than the national rule.',
    source: { document: MR55, clause: 'ข้อ ๔๕, ข้อ ๔๖', url: MR55_URL, thai: 'ข้อ ๔๕, ข้อ ๔๖' },
  },
  B50: {
    id: 'B50',
    label: 'Setback from the road, by road width',
    kind: 'footprint-offset',
    params: {
      narrowRoadBelowM: 10, narrowFromCentreM: 6, midRoadUpToM: 20, midRoadFraction: 0.1, wideFromBoundaryM: 2,
      veryNarrowRoadBelowM: 6, veryNarrowFromCentreM: 3,
      exemptMaxFloors: 3, exemptMaxHeightM: 10, exemptMaxAreaM2: 1000,
    },
    appliesTo: 'Road edges',
    status: 'CONFIRMED',
    statusNote: 'The exemption text is confirmed (Bangkok bylaw, section 50): a small residential building is not held to this setback. This tool reads it strictly, as at most 3 floors and at most 10 m and at most 1,000 m². Ministerial Regulation No. 55 has no such exemption; we apply the stricter where both bind. So a small house is shown as exempt from the bylaw setback and is still held to the same distance by the national rule. Which of the two prevails is not settled. Road width is taken as right of way (UNVERIFIED).',
    source: { document: BYLAW, clause: 'ข้อ ๕๐', url: BYLAW_URL, thai: 'ข้อ ๕๐ … (๑) ถ้าถนนสาธารณะนั้นมีความกว้างน้อยกว่า ๑๐ เมตร ให้ร่นแนวอาคารห่างจากกึ่งกลางถนนสาธารณะอย่างน้อย ๖ เมตร (๒) … ตั้งแต่ ๑๐ เมตรขึ้นไป แต่ไม่เกิน ๒๐ เมตร … ๑ ใน ๑๐ ของความกว้างของถนนสาธารณะ (๓) … เกิน ๒๐ เมตรขึ้นไป … อย่างน้อย ๒ เมตร' },
  },
  'M55-41': {
    id: 'M55-41',
    label: 'National road setback, by road width (no small-house exemption)',
    kind: 'flag',
    params: {},
    appliesTo: 'Road edges',
    status: 'CONFIRMED',
    statusNote: 'Text confirmed (Ministerial Regulation No. 55, clause 41). It has no small-residential exemption, so a small residential building that the bylaw exempts is still held to this distance here. That outcome is UNVERIFIED: the bylaw exemption may override the national rule; not settled.',
    sameAs: 'B50',
    source: { document: MR55, clause: 'ข้อ ๔๑', url: MR55_URL, thai: 'ข้อ ๔๑' },
  },
  B51: {
    id: 'B51',
    label: 'Corner cut-off where two roads 3–8 m wide meet',
    kind: 'footprint-offset',
    params: { minRoadM: 3, maxRoadM: 8, maxCornerAngleDeg: 135, cutLengthM: 4 },
    appliesTo: 'Corners between two road edges',
    status: 'CONFIRMED',
    source: { document: BYLAW, clause: 'ข้อ ๕๑', url: BYLAW_URL, thai: 'ข้อ ๕๑ ที่ดินที่อยู่มุมถนนสาธารณะที่กว้างตั้งแต่ ๓ เมตรขึ้นไปแต่ไม่เกิน ๘ เมตร และมีมุมหักน้อยกว่า ๑๓๕ องศา รั้วหรือกำแพงกั้นเขตต้องปาดมุมมีระยะไม่น้อยกว่า ๔ เมตร' },
  },
  'M55-50': {
    id: 'M55-50',
    label: 'Distance from the plot boundary for walls with openings',
    kind: 'footprint-offset',
    params: { lowMaxHeightM: 9, lowDistanceM: 2, midDistanceM: 3, highRiseFromM: 23 },
    appliesTo: 'Side and rear edges',
    status: 'CONFIRMED',
    statusNote: 'This tool assumes walls with openings. The height band is that of the whole building, so every storey keeps the same distance. From 23 m the 6 m high-rise distance governs; with that rule switched off the 3 m band is kept.',
    source: { document: MR55, clause: 'ข้อ ๕๐', url: MR55_URL, thai: 'ข้อ ๕๐ … (๑) อาคารที่มีความสูงไม่เกิน ๙ เมตร … ไม่น้อยกว่า ๒ เมตร (๒) อาคารที่มีความสูงเกิน ๙ เมตร แต่ไม่ถึง ๒๓ เมตร … ไม่น้อยกว่า ๓ เมตร' },
  },
  'M55-48': {
    id: 'M55-48',
    label: 'Spacing between buildings under 23 m on one plot',
    kind: 'flag',
    params: { lowMaxHeightM: 9, bothMidM: 6, lowFacingMidM: 5, bothLowM: 4 },
    appliesTo: 'Pairs of separate buildings, all under 23 m',
    status: 'CONFIRMED',
    statusNote: 'This tool assumes facing walls with openings (the larger distances).',
    source: { document: MR55, clause: 'ข้อ ๔๘', url: MR55_URL, thai: 'ข้อ ๔๘' },
  },
  'M55-33': {
    id: 'M55-33',
    label: 'Open space as a share of the largest single floor',
    kind: 'area-budget',
    params: { residentialPercent: 30, otherPercent: 10 },
    appliesTo: 'Whole plot',
    status: 'CONFIRMED',
    source: { document: MR55, clause: 'ข้อ ๓๓ (๑)', url: MR55_URL, thai: 'ข้อ ๓๓ (๑) … ไม่น้อยกว่า ๓๐ ใน ๑๐๐ ส่วนของพื้นที่ชั้นใดชั้นหนึ่งที่มากที่สุดของอาคาร' },
  },
  'B52(1)/(2)': {
    id: 'B52(1)/(2)',
    label: 'Open space as a share of the land area',
    kind: 'area-budget',
    params: { residentialPercent: 30, otherPercent: 10 },
    appliesTo: 'Whole plot',
    status: 'CONFIRMED',
    source: { document: BYLAW, clause: 'ข้อ ๕๒ (๑), (๒)', url: BYLAW_URL, thai: 'ข้อ ๕๒ (๑) อาคารอยู่อาศัย ต้องมีที่ว่างไม่น้อยกว่า ๓๐ ใน ๑๐๐ ส่วนของพื้นที่ที่ดิน' },
  },
  'B52(6)+B53': {
    id: 'B52(6)+B53',
    label: 'Front open space and frontage as a share of the building perimeter',
    kind: 'eligibility',
    params: { appliesAboveFloors: 2, appliesAboveHeightM: 8, frontSpaceM: 6, frontSpaceOver3FloorsM: 12, tallAboveFloors: 3, perimeterFractionB52: 1 / 6, internalRoadM: 6, perimeterFractionB53: 1 / 8, maxFrontDistanceB53M: 20 },
    appliesTo: 'Buildings over 2 floors or 8 m',
    status: 'CONFIRMED',
    statusNote: 'Only the arithmetic is tested. The 6 m internal road the bylaw asks for is not modelled.',
    source: { document: BYLAW, clause: 'ข้อ ๕๒ (๖), ข้อ ๕๓', url: BYLAW_URL, thai: 'ข้อ ๕๒ (๖) … ถ้าสูงเกิน ๓ ชั้น ให้มีที่ว่างกว้างไม่น้อยกว่า ๑๒ เมตร … ๑ ใน ๖ ของความยาวเส้นรอบรูปภายนอกอาคาร; ข้อ ๕๓ … ๑ ใน ๘ ส่วน … ไม่เกิน ๒๐ เมตร' },
  },
  B54: {
    id: 'B54',
    label: 'Openings facing a private boundary',
    kind: 'footprint-offset',
    params: { lowMaxFloors: 2, lowMaxHeightM: 9, lowDistanceM: 2, highDistanceM: 3 },
    appliesTo: 'Side and rear edges',
    status: 'CONFIRMED',
    statusNote: 'Same numbers as the national rule on walls with openings, with an extra break at the third floor. The stricter of the two is applied, at the height and floor count of the whole building.',
    source: { document: BYLAW, clause: 'ข้อ 54', url: BYLAW_URL, thai: 'ข้อ 54 … ชั้น 2 ลงมาหรือสูงไม่เกิน 9 เมตร ต้องอยู่ห่างเขตที่ดินไม่น้อยกว่า 2 เมตร และสำหรับชั้น 3 ขึ้นไปหรือสูงเกิน 9 เมตร ต้องห่างไม่น้อยกว่า 3 เมตร' },
  },
  B55: {
    id: 'B55',
    label: 'Clear space round the building',
    kind: 'footprint-offset',
    params: { lowMaxHeightM: 15, lowDistanceM: 1, highDistanceM: 2 },
    appliesTo: 'All edges',
    status: 'CONFIRMED',
    statusNote: 'The height band is that of the whole building, so every storey keeps the same distance.',
    source: { document: BYLAW, clause: 'ข้อ ๕๕', url: BYLAW_URL, thai: 'ข้อ ๕๕' },
  },
  'M33-1': {
    id: 'M33-1',
    label: 'High-rise (23 m or taller) and extra-large (10,000 m² or more in total, or on any one floor) thresholds',
    kind: 'flag',
    params: { highRiseFromM: 23, extraLargeFromM2: 10000 },
    appliesTo: 'Whole project',
    status: 'CONFIRMED',
    source: { document: MR33, clause: 'ข้อ ๑ (กฎกระทรวงฉบับที่ ๓๓ พ.ศ. ๒๕๓๕)', url: MR33_URL, thai: 'ข้อ ๑ "อาคารสูง" หมายความว่า อาคารที่บุคคลอาจเข้าอยู่หรือเข้าใช้สอยได้โดยมีความสูงตั้งแต่ ๒๓.๐๐ เมตรขึ้นไป … "อาคารขนาดใหญ่พิเศษ" … โดยมีพื้นที่รวมกันทุกชั้นหรือชั้นหนึ่งชั้นใดในหลังเดียวกันตั้งแต่ ๑๐,๐๐๐ ตารางเมตรขึ้นไป' },
  },
  'M33-2': {
    id: 'M33-2',
    label: 'Plot access: a 12 m plot side on a road with right of way 10 m (18 m over 30,000 m²)',
    kind: 'eligibility',
    params: { minFrontageM: 12, minRoadM: 10, largeProjectAboveM2: 30000, largeProjectRoadM: 18, vacantStripM: 12 },
    appliesTo: 'High-rise and extra-large buildings',
    status: 'CONFIRMED',
    statusNote: 'This tool checks the right of way and the length of the plot side on that road. Two more parts of the clause are not checked: that the road runs on at that width to another public road of the same width, and that a strip 12 m wide stays vacant from the road to the building.',
    source: { document: MR33, clause: 'ข้อ ๒', url: MR33_URL, thai: 'ที่ดินที่ใช้เป็นที่ตั้งของอาคารสูงหรืออาคารขนาดใหญ่พิเศษที่มีพื้นที่อาคารรวมกันทุกชั้นไม่เกิน ๓๐,๐๐๐ ตารางเมตร ต้องมีด้านหนึ่งด้านใดของที่ดินนั้นยาวไม่น้อยกว่า ๑๒.๐๐ เมตร ติดถนนสาธารณะที่มีเขตทางกว้างไม่น้อยกว่า ๑๐.๐๐ เมตร' },
  },
  'M33-3': {
    id: 'M33-3',
    label: 'Uncovered fire road 6 m wide all round the building',
    kind: 'flag',
    params: { roadWidthM: 6 },
    appliesTo: 'High-rise and extra-large buildings',
    status: 'CONFIRMED',
    statusNote: 'The road itself is not modelled. The 6 m kept from the plot boundary leaves room for it, and this tool measures only the gap between separate buildings.',
    source: { document: MR33, clause: 'ข้อ ๓', url: MR33_URL, thai: 'อาคารสูงหรืออาคารขนาดใหญ่พิเศษต้องจัดให้มีถนนที่มีผิวการจราจรกว้างไม่น้อยกว่า ๖.๐๐ เมตร ที่ปราศจากสิ่งปกคลุมโดยรอบอาคาร เพื่อให้รถดับเพลิงสามารถเข้าออกได้โดยสะดวก' },
  },
  'M33-4': {
    id: 'M33-4',
    label: 'Every part of the building 6 m from other land and from the public road',
    kind: 'footprint-offset',
    params: { distanceM: 6 },
    appliesTo: 'All edges; the whole building, above and below ground, of a high-rise or extra-large project',
    status: 'CONFIRMED',
    source: { document: MR33, clause: 'ข้อ ๔', url: MR33_URL, thai: 'ส่วนที่เป็นขอบเขตนอกสุดของอาคารสูงหรืออาคารขนาดใหญ่พิเศษไม่ว่าจะอยู่ในระดับเหนือพื้นดินหรือต่ำกว่าระดับพื้นดินต้องห่างจากเขตที่ดินของผู้อื่นหรือถนนสาธารณะไม่น้อยกว่า ๖.๐๐ เมตร ทั้งนี้ ไม่รวมถึงส่วนที่เป็นฐานรากของอาคาร' },
  },
  'M33-5': {
    id: 'M33-5',
    label: 'Floor area limit for high-rise and extra-large buildings',
    kind: 'area-budget',
    params: { maxFar: 10 },
    appliesTo: 'High-rise and extra-large buildings',
    status: 'CONFIRMED',
    source: { document: MR33, clause: 'ข้อ ๕', url: MR33_URL, thai: 'ต้องมีค่าสูงสุดของอัตราส่วนพื้นที่อาคารรวมกันทุกชั้นของอาคารทุกหลังต่อพื้นที่ดินที่ใช้เป็นที่ตั้งอาคารไม่เกิน ๑๐ ต่อ ๑' },
  },
  'M33-6': {
    id: 'M33-6',
    label: 'Vacant land as a share of the plot area',
    kind: 'area-budget',
    params: { residentialPercent: 30, otherPercent: 10 },
    appliesTo: 'High-rise and extra-large buildings',
    status: 'CONFIRMED',
    source: { document: MR33, clause: 'ข้อ ๖', url: MR33_URL, thai: 'อาคารที่อยู่อาศัยต้องมีที่ว่างไม่น้อยกว่าร้อยละ ๓๐ ของพื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร … อาคารที่ไม่ได้ใช้เป็นที่อยู่อาศัยต้องมีที่ว่างไม่น้อยกว่าร้อยละ ๑๐ … แต่ถ้าอาคารนั้นใช้เป็นที่อยู่อาศัยรวมอยู่ด้วยต้องมีที่ว่างตาม (๑)' },
  },
  'M33-7': {
    id: 'M33-7',
    label: 'No residential use below ground',
    kind: 'flag',
    params: {},
    appliesTo: 'High-rise and extra-large buildings',
    status: 'CONFIRMED',
    source: { document: MR33, clause: 'ข้อ ๗', url: MR33_URL, thai: 'พื้นของอาคารที่ต่ำกว่าระดับพื้นดินตามวรรคหนึ่ง ห้ามใช้เป็นที่อยู่อาศัย' },
  },
  'M33-8': {
    id: 'M33-8',
    label: 'Fire-engine and ambulance bays, clear area on the roof (not modelled)',
    kind: 'flag',
    params: {},
    appliesTo: 'High-rise and extra-large buildings',
    status: 'CONFIRMED',
    statusNote: 'Not modelled. Shown as a reminder only.',
    source: { document: MR33, clause: 'ข้อ ๒๙/๑, ข้อ ๒๙', url: MR33_URL, thai: 'สำหรับรถดับเพลิงอย่างน้อย ๑ คัน … ความกว้างไม่น้อยกว่า ๓.๐๐ เมตร ความยาวไม่น้อยกว่า ๑๐.๐๐ เมตร' },
  },
  P7: {
    id: 'P7',
    label: 'Road behind use conditions 1 to 3: right of way and plot frontage',
    kind: 'eligibility',
    params: { cond1FrontageM: 12, cond2FrontageM: 16, cond3FrontageM: 30, cond1WithinM: 200, cond2WithinM: 300, cond3WithinM: 500 },
    appliesTo: 'Uses the zone table marks 1, 2 or 3',
    status: 'CONFIRMED',
    statusNote: 'This tool checks the right of way and a plot side of the same length on that road. The roads it must join and the distance of the plot from the road are not checked. Within 500 m of a station none of it applies.',
    source: { document: PLAN_GAZETTE, clause: 'ข้อ ๓๖', url: PLAN_URL, thai: 'ตั้งอยู่บนที่ดินแปลงใดแปลงหนึ่งซึ่งมีด้านใดด้านหนึ่งกว้างไม่น้อยกว่า ๑๒ เมตร ติดถนนสาธารณะซึ่งใช้เป็นทางเข้าออกที่มีขนาดเขตทางไม่น้อยกว่า ๑๒ เมตร ยาวต่อเนื่องกันโดยตลอดจนไปเชื่อมต่อกับถนนสาธารณะอื่น โดยด้านหนึ่งต้องมีขนาดเขตทางไม่น้อยกว่า ๑๒ เมตร และอีกด้านหนึ่งต้องมีขนาดเขตทางไม่น้อยกว่า ๘ เมตร และที่ดินแปลงนั้นตั้งอยู่ในระยะไม่เกิน ๒๐๐ เมตร จากริมเขตทางนั้น' },
  },
  PK1: {
    id: 'PK1',
    label: 'Which buildings must provide car parking',
    kind: 'eligibility',
    params: { condoUnitMinM2: 60, officeMinM2: 300, commercialMinM2: 300, largeBuildingAboveM2: 2000, largeBuildingFromHeightM: 15, largeBuildingTallAboveM2: 1000 },
    appliesTo: 'By use and size',
    status: 'CONFIRMED',
    statusNote: 'For a condo the 60 m² test is made on each unit. This tool has one unit size for the whole building, so that size stands in for every unit.',
    source: { document: BYLAW, clause: 'ข้อ ๘๓; ข้อ ๕ (๑๐๑)', url: PARKING_URL, thai: '(๓) อาคารอยู่อาศัยรวมหรืออาคารชุด ที่มีพื้นที่ห้องชุดแต่ละห้องชุดตั้งแต่ ๖๐ ตารางเมตรขึ้นไป' },
  },
  PK2: {
    id: 'PK2',
    label: 'Number of car spaces by use',
    kind: 'area-budget',
    params: { condoCarsPerUnit: 1, hotelFirstRooms: 30, hotelFirstCars: 10, hotelRoomsPerCar: 5, hotelLargeAboveRooms: 100, hotelLargeRoomsPerCar: 10, officeM2PerCar: 60, commercialM2PerCar: 60, departmentStoreM2PerCar: 20 },
    appliesTo: 'Buildings that must provide parking',
    status: 'CONFIRMED',
    statusNote: 'A fraction of a car counts as one car. Commercial floor area is taken as a commercial building, 1 car per 60 m². A department store needs 1 per 20 m², which this tool does not apply.',
    source: { document: BYLAW, clause: 'ข้อ ๘๔', url: PARKING_URL, thai: '(๓) อาคารอยู่อาศัยรวมหรืออาคารชุด ให้มีที่จอดรถ ๑ คันต่อ ๑ ห้องชุด; (๒) โรงแรมที่มีห้องพักไม่เกิน ๑๐๐ ห้อง ให้มีที่จอดรถไม่น้อยกว่า ๑๐ คัน สำหรับห้องพัก ๓๐ ห้องแรก ส่วนที่เกิน ๓๐ ห้องให้มีที่จอดรถ ๑ คันต่อจำนวนห้องพัก ๕ ห้อง' },
  },
  PK3: {
    id: 'PK3',
    label: 'Large building: 1 car per 120 m², or the sum by use, whichever is greater',
    kind: 'area-budget',
    params: { largeBuildingM2PerCar: 120 },
    appliesTo: 'Large buildings: over 2,000 m², or 15 m or taller and over 1,000 m²',
    status: 'CONFIRMED',
    statusNote: 'Which floors count in the building area is UNVERIFIED. This tool uses the total floor area.',
    source: { document: BYLAW, clause: 'ข้อ ๘๔ (๑๖), ข้อ ๘๕', url: PARKING_URL, thai: '(๑๖) อาคารขนาดใหญ่ ให้มีที่จอดรถ ๑ คันต่อพื้นที่อาคาร ๑๒๐ ตารางเมตร หรือให้มีที่จอดรถตามจำนวนที่กำหนดของแต่ละประเภทของอาคารที่ใช้เป็นที่ประกอบกิจการในอาคารขนาดใหญ่นั้นรวมกัน ทั้งนี้ให้ถือที่จอดรถจำนวนที่มากกว่าเป็นเกณฑ์บังคับ' },
  },
} as const satisfies Record<RuleId, RuleRecord>;

export const RULE_IDS = Object.keys(RULES) as RuleId[];

/** Rules that change the envelope geometry, in table order. */
export const GEOMETRIC_RULE_IDS: readonly RuleId[] = RULE_IDS.filter(
  (id) => RULES[id].kind === 'footprint-offset' || RULES[id].kind === 'height-plane',
);

/** The kind of land each zone letter marks on the 2013 plan, and the letter in English. */
const ZONE_KINDS: Record<string, { kind: string; letter: string }> = {
  ย: { kind: 'Residential zone', letter: 'Y' },
  พ: { kind: 'Commercial zone', letter: 'P' },
  ส: { kind: 'Public and institutional land', letter: 'S' },
};

/** A zone or block code in English letters: "พ.5-3" -> "P.5-3". */
export const romanZone = (code: string) => code.replace(/[ยพส]/g, (c) => ZONE_KINDS[c]!.letter);

/** "Commercial zone P.5 (2013 plan)". Zone codes are only meaningful with the plan year. */
export const zoneName = (code: string) => `${ZONE_KINDS[code.charAt(0)]?.kind ?? 'Zone'} ${romanZone(code)} (2013 plan)`;

const zone = (id: ZoneId, far: number, osrPercent: number): Zone => ({
  id,
  planYear: 2013,
  label: zoneName(id),
  far,
  osrPercent,
});

/** RULES.md P1 / P2 (CONFIRMED). */
export const ZONES: Readonly<Record<ZoneId, Zone>> = {
  'ย.5': zone('ย.5', 4, 7.5),
  'ย.6': zone('ย.6', 4.5, 6.5),
  'ย.7': zone('ย.7', 5, 6),
  'ย.8': zone('ย.8', 6, 5),
  'ย.9': zone('ย.9', 7, 4.5),
  'ย.10': zone('ย.10', 8, 4),
  'พ.3': zone('พ.3', 7, 4.5),
  'พ.4': zone('พ.4', 8, 4),
  'พ.5': zone('พ.5', 10, 3),
};

/** Outcome of a P4 table cell. 1, 2, 3 are the road-or-station conditions of the legend. */
export type P4Cell = 'allowed' | 1 | 2 | 3 | 'not-allowed';
/**
 * One size band of a use: `cell` applies above the previous band's `upTo` and up to and including
 * this one. Sizes are hotel rooms, or floor area in m² for office and commercial. The last band of
 * every use runs to Infinity.
 */
export interface P4SizeBand {
  readonly upTo: number;
  readonly cell: P4Cell;
}
type P4Bands = readonly P4SizeBand[];

const ANY_SIZE = (cell: P4Cell): P4Bands => [{ upTo: Infinity, cell }];

/**
 * RULES.md P4, the zones it lists and nothing else. A zone missing here has no sourced use table,
 * and the engine reports it as not in the rule table instead of guessing.
 */
export const P4_TABLE: Readonly<Partial<Record<ZoneId, Readonly<Record<BuildingType, P4Bands>>>>> = {
  // Gazette ข้อ ๑๗.
  'ย.10': {
    condo: ANY_SIZE('allowed'),
    hotel: [{ upTo: 80, cell: 'allowed' }, { upTo: Infinity, cell: 1 }],
    commercial: [{ upTo: 5000, cell: 'allowed' }, { upTo: 10000, cell: 1 }, { upTo: Infinity, cell: 2 }],
    office: [{ upTo: 10000, cell: 'allowed' }, { upTo: Infinity, cell: 1 }],
  },
  // Gazette ข้อ ๑๖.
  'ย.9': {
    condo: ANY_SIZE('allowed'),
    hotel: [{ upTo: 80, cell: 'allowed' }, { upTo: Infinity, cell: 1 }],
    commercial: [{ upTo: 5000, cell: 'allowed' }, { upTo: 10000, cell: 1 }, { upTo: Infinity, cell: 2 }],
    office: [{ upTo: 10000, cell: 'allowed' }, { upTo: Infinity, cell: 2 }],
  },
  // Gazette ข้อ ๑๕.
  'ย.8': {
    condo: ANY_SIZE('allowed'),
    hotel: [{ upTo: 50, cell: 'allowed' }, { upTo: Infinity, cell: 2 }],
    commercial: [{ upTo: 5000, cell: 'allowed' }, { upTo: 10000, cell: 2 }, { upTo: Infinity, cell: 3 }],
    office: [{ upTo: 1000, cell: 'allowed' }, { upTo: 2000, cell: 1 }, { upTo: 5000, cell: 2 }, { upTo: 10000, cell: 3 }, { upTo: Infinity, cell: 'not-allowed' }],
  },
  // RULES.md P5, gazette ข้อ ๒๒ (๘) (๙) (๑๐).
  'พ.5': {
    condo: ANY_SIZE('allowed'),
    hotel: [{ upTo: 80, cell: 'allowed' }, { upTo: Infinity, cell: 1 }],
    commercial: [{ upTo: 10000, cell: 'allowed' }, { upTo: Infinity, cell: 2 }],
    office: [{ upTo: 10000, cell: 'allowed' }, { upTo: Infinity, cell: 1 }],
  },
};

/** The P4 cell for a use of this size, with the bounds of the band it fell in. Undefined when the zone has no table. */
export function p4Lookup(zone: ZoneId, buildingType: BuildingType, gfaM2: number, hotelRooms: number | undefined): { cell: P4Cell; over: number; upTo: number } | undefined {
  const bands = P4_TABLE[zone]?.[buildingType];
  if (!bands) return undefined;
  // Without a room count the largest band, the strictest, applies.
  const size = buildingType === 'hotel' ? hotelRooms ?? Infinity : gfaM2;
  const i = bands.findIndex((b) => size <= b.upTo);
  return { cell: bands[i]!.cell, over: i === 0 ? 0 : bands[i - 1]!.upTo, upTo: bands[i]!.upTo };
}

/**
 * The law sizes office and commercial by operating area. The engine has the floor area above ground
 * only, so the P4 lines say which band that put the use in. Empty for other uses.
 */
export function p4SizeBasis(buildingType: BuildingType, band: { over: number; upTo: number }): string {
  if (buildingType !== 'office' && buildingType !== 'commercial') return '';
  const m2 = (n: number) => n.toLocaleString('en-US');
  const range = band.over === 0 ? `up to ${m2(band.upTo)} m²` : band.upTo === Infinity ? `over ${m2(band.over)} m²` : `over ${m2(band.over)} and up to ${m2(band.upTo)} m²`;
  return `The size band (${range}) is taken on the floor area above ground. The law says operating area, which also counts space used below ground and outdoors`;
}

/** B52, M33-6 and M55-33 split residential from other uses. Only the condo is residential here. */
export const IS_RESIDENTIAL: Readonly<Record<BuildingType, boolean>> = {
  condo: true,
  hotel: false,
  office: false,
  commercial: false,
};
