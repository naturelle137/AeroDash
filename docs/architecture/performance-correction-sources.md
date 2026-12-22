# Performance correction source assessment

**Module:** Performance (P1 `core/logic/performance.correction-sources.ts`, P2 `CorrectionSourcePanel`)
**Status:** Partial. Source selection, unsupported reasons, accepted source-specific rule sets (Tecnam P2008 JC basic, S4 and D-EBPN S9) and its corrected distances in the Performance step with wind and slope input; the runway comparison, TODA and the selectable safety factor follow below.

## Purpose

Before any wind, surface or slope correction can enter the
[safety-factor pipeline](performance-safety-factor-pipeline.md), the pilot must see which source
would supply it and why that source applies. The resolver answers that question for the selected
Fleet profile, the saved manual runway and both operations. It never returns a factor or a corrected
distance; raw table inspection stays uncorrected.

## Contract

Input: profile facts (identity, ICAO type designator, highest certificated mass in kg, Verified,
four complete base tables, count of stored legacy surface factors), the saved and unchanged manual
runway (or none), and a register of inspected source candidates.

Output per correction (`wind`, `surface`, `slope`) and operation (`takeoff`, `landing`):

- the requirement the current pipeline imposes: aircraft POH/AFM preferred; one dimensionless
  multiplier; surface and slope act on the ground roll, wind on the whole distance;
- the pilot input AeroDash would still need (wind component, runway slope);
- every relevant candidate with its document identity, revision, section, origin and a list of
  discriminated `UnsupportedReason`s;
- `source-identified` only for a candidate with no reason at all, preferring an aircraft manual.

Rules:

- Missing or invalid base tables block the assessment. No source replaces aircraft distance tables.
- Draft profiles are blocked, as for raw lookup.
- The pilot selects the applicable P208 manual configuration for each profile session; unknown or other configurations have no supported source. Mass and the D-EBPN registration scope for S9 must also match.
- Mass configuration must match the section (for example 630 kg basic versus 650 kg supplement).
- A missing table cell is `condition-not-covered`, never a unit factor. An AeroDash condition that
  maps to several source rows is `condition-mapping-ambiguous`.
- Generic guidance yields to an aircraft manual for the same correction and operation
  (`aircraft-source-precedence`). A generic surface uplift is refused on a manual whose base
  distances are already for grass (`baseline-conflict`), and otherwise needs the unknown POH
  baseline (`baseline-unknown`).
- Sources stating full distance over an obstacle cannot supply ground-roll corrections
  (`target-mismatch`). Additive metres-per-knot and lift-off-speed-relative wind rules cannot be
  expressed as one multiplier shared by roll and distance; they are unsupported contracts.
- Stored `surfaceConditions` factors carry no target, range, baseline or configuration evidence;
  they are reported as ignored.

The register is injectable so resolver behaviour can be tested with synthetic complete entries.

## Accepted source: Tecnam P2008 JC Supplement S9, D-EBPN only

AFM Doc. 2008/100 Ed. 2 Rev. 18 (19 May 2026), S9 pages MT5-7 to MT5-9 (take-off, 650/600/550 kg) and MT5-14
(landing, 650 kg): MTV-34 propeller, Rotax 912 S2, 650 kg. Operator-supplied excerpt; serial number blank;
manufacturer-controlled copy not confirmed. Accepted for registration D-EBPN with a 650 kg profile whose mass
and CG limits match page MT6-9. No other airframe matches (`registration-not-covered`).

Rules live in `core/logic/performance.tecnam-s9-corrections.ts` (values in `TECNAM_S9_RULES`):

- Base distances: grass. Paved dry: -10% ground roll. Other surface conditions are unsupported.
- Wind: additive metres per knot on both distance rows; slope: percent of ground roll per percent.
- Applied conservatively: tailwind, uphill take-off slope and downhill landing slope only. Headwind and favourable
  slope are returned as not credited (the page states no range or order).
- Source in-service factor (take-off 1.10, landing 1.67) multiplies the corrected distances.
- Landing table exists for 650 kg only; lower masses use it unchanged.

The supplied Ed. 2 Rev. 7 basic pages 5-7 to 5-14 and S4 pages 5W-7 to 5W-15 state the same corrections and in-service factors as S9. UK CAA Safety Sense 09 remains unsupported; FSM 3/75 is an estimate only (see below).

## Profile POH corrections

The pilot enters the aircraft manual's own corrections once, in the profile step **POH corrections**, per phase (take-off, landing): headwind and tailwind (percent per n kt), uphill and downhill slope (percent per n percent), and a percent per runway condition. Each rule acts on the ground roll or on the total distance and carries a mandatory page or section reference. Only entered conditions exist; additive metres per knot and other forms are not representable and are rejected by the schema (`performanceCorrections`, `core/adapters/aircraft.schema.ts`). AeroDash supplies no values.

When the profile is Verified with a valid sign-off, `pohProfileCandidates` offers one aircraft-manual candidate per correction and operation that precedes built-in rule sets and generic estimates. A Draft, expired or source-changed profile offers none; editing returns the profile to Draft. `evaluatePohCorrections` (`core/logic/performance.poh-corrections.ts`) applies the rules:

- Rules acting on the same distance combine multiplicatively; the POH order is not modelled and the result says so.
- A ground-roll rule changes the roll and the total by the same amount. An all-distances rule scales the roll and the airborne part alike. A total-distance rule scales the total only and says nothing about the roll: a benefit (factor below 1) leaves the roll uncorrected, is named once as not credited to the roll and never withholds it; a penalty (factor above 1) withholds the roll as "missing: <rule> correction for the ground roll (aircraft profile)", never an uncorrected pair, and with a TODA the TORA check is unavailable. Applying a total-only rule to the roll without the pilot's all-distances choice would be invented data.
- A condition without an entered rule is never "no correction": an absent tailwind, adverse slope or surface rule makes the result incomplete. Headwind, favourable slope (downhill take-off, uphill landing) and dry paved without a rule are uncredited and do not withhold the number.
- Each corrected line cites the rule references. Per-flight pilot multipliers and additive corrections stay as overrides of the same kind.

## Invalidation

The displayed assessment belongs to one profile snapshot, runway draft and saved record, and lookup
input set. Any change, a runway clear, a reload or local-data erasure removes it. Nothing is persisted.

## Corrected distances in the Performance step

`services/corrected-distances.ts` composes the raw POH distance, the saved runway surface, the pilot's headwind
component (kt, negative tailwind) and runway slope (%, positive uphill) per operation, and calls the shared Tecnam rules.
The pilot must enter wind and slope (empty is never zero; |slope| < 100). Available corrections are applied independently; absent corrections are disclosed and make the result partial. When no correction source applies, the selected safety factor still applies to the base distances and the result identifies all missing corrections. Partial results cannot establish runway fit. Without a manual rule set, the take-off surface and slope may fall back to the marked FSM 3/75 estimate below; landing and tailwind remain uncorrected. Results are rounded up to whole metres and appear in the briefing pack. Any input change invalidates them with the raw result.

## Pilot-entered wind multiplier

For each operation the pilot may enter a positive whole-distance multiplier and a manual source and section for the current conditions. It replaces the selected wind correction and multiplies both the ground roll and the total distance after ground-only corrections. This supports only a manual multiplier that is applicable to both distances and compatible with the other corrections; differently ordered rules cannot be entered this way. Alternatively, the pilot may enter a signed additive correction in metres for both distances, applied at the same stage. Only one wind correction may be entered at a time. The source and applicability are unverified, so the result stays partial and cannot establish runway fit. Changes to aircraft, mass, atmosphere, runway, wind, slope or manual configuration clear the entry. Synthetic tests demonstrate wiring, not operational validation.

## Pilot-entered slope correction

A signed additive correction in metres may replace the takeoff or landing slope rule, as an alternative to the existing multiplier. It changes ground roll and total distance by the same amount, after built-in corrections and before pilot-entered wind and safety factors. When both pilot-entered ground corrections are present, the pilot selects surface then slope or slope then surface. A source and section are required; applicability and ordering are unverified. The result remains partial, and changes to conditions clear the entry. Synthetic tests demonstrate wiring only.

## Runway comparison

When a correction source is unavailable, independently identified manual corrections are applied, missing corrections are named, and the result is marked incomplete. The safety factor still applies.

The final distance over 50 ft (corrected distance × the selected safety factor, rounded up) is compared with the
declared TODA when entered, otherwise TORA (take-off), or LDA (landing), all rounded down to 0.1 m. With a TODA
the final ground roll must also fit TORA. Margin is `available - required` in metres and as `100 × margin / required`
(REQ-PF-026). Insufficient length is shown as an alert; sufficient length is a comparison, not an operational approval.
Each omitted correction is classified once (`classifyOmittedCorrection`): `applied` (nothing to correct), `conservative-omission`
(a benefit that can only shorten the distance: headwind, favourable slope, dry paved surface) or `blocking-omission` (tailwind, an
unfavourable slope, or a wet, contaminated or unpaved surface without a source). The comparison is computed unless a blocking omission
exists; it then lists required, declared and difference and names each uncredited benefit, without fit or verdict wording. A blocking
omission withholds a sufficient comparison and names the missing correction and where to enter it; an insufficient comparison remains
critical in every case.

## Safety factor selection

Per operation the pilot selects the factor applied to the corrected distances: the manual's in-service factor
(default, take-off 1.10, landing 1.67), EASA standard, short field or a custom value in 1.00-3.00
(`resolveOsf`). Below the greater of the manual factor and the regulatory baseline (take-off 1.25, landing 1.43)
the result carries an advisory WARN-PF-002 (`osfThreshold`); it never blocks. The manual's own take-off factor
1.10 is therefore below the 1.25 baseline and warns by default.

## FSM 3/75 estimate (REQ-PF-021)

The [LBA text](https://segelfliegenausbildung.de/images/ppts/fsm%203-75%20Startstrecke.pdf) (1 July 1975, 1995 reprint, `111 3-985.1/75`) is a third-party mirror; authenticity is unconfirmed. CEO directive 19 accepts the estimation method defined by REQ-PF-003/004/021, so the estimate is applied with visible `ESTIMATED (FSM 3/75)` marking. The source does **not** validate this use: it states take-off percentages for the whole distance to 15 m, not for the ground roll.

Selected independently for each parameter without an applicable aircraft manual correction (manual first). Implemented in `core/logic/performance.fsm-estimates.ts`; take-off only:

- **Slope:** +10 % of the ground roll per +1 % uphill.
- **Surface:** dry paved adds nothing; dry short grass adds +20 %, chained after slope. The source's dry-paved baseline is not credited, so a POH table already flown on grass is never shortened. The POH surface baseline is unknown and stated in the result.
- **Wind:** not corrected. The source gives no take-off headwind credit and no tailwind value; tailwind remains unapplied and makes the result incomplete.
- Slope and surface act on the ground roll only (REQ-PF-004); the airborne part is unchanged. No 15 m to 50 ft conversion is made.
- Downhill slope and headwind are not credited and make the result partially corrected. The source states no slope range; the input is applied as entered within the generic |slope| < 100 % validation.
- When no manual in-service factor exists, the safety factor defaults to the regulatory baseline (take-off 1.25).

### Combination rule stated by the source

FSM 3/75 states how the surface surcharges combine; it states nothing on wind or a safety factor.

- Section B: "die Zuschläge für die verschiedenen Faktoren stufenweise zu addieren sind" and "Addieren Sie nun die weiteren Zuschläge der Reihe nach bis Summe 9". Table C 5: each percentage is "von Summe n" of the preceding step, so the surcharges **compound multiplicatively** (`(1+p1)(1+p2)…`), never sum as percentages. Worked examples 2 and 4 reproduce this (527 m × 1.20 × 1.10 × 1.30 ≈ 904 m).
- Order: base (C 1) → altitude (C 2) → temperature (C 3) → slope, "von Summe 2" (C 4) → grass C 5 a-e → surface C 6 (a/b/c alternatives, "oder"). Section B: "a) also immer, b) bis e) zutreffendenfalls": 5a always applies on grass; 5b-5e apply only where present, a skipped step passes its sum on unchanged.
- Wind: absent from the table ("den Windeinfluß in unserer Tabelle nicht berücksichtigt"). Safety factor: not stated. Ordering against both stays the AeroDash pipeline; pure multipliers commute, so ordering among them changes no result.

| Row | Source step | Surcharge | Base sum |
| :-- | :---------- | :-------- | :------- |
| Dry short grass (≤3 cm) | C 5a | +20 % | Summe 3 |
| Damp grass ("Feuchter Grasboden") | C 5b | +10 % | Summe 4 |
| Soft ground ("Aufgeweichter Untergrund") | C 5c | +50 % | Summe 5 |
| Damaged turf ("Beschädigte Grasnarbe") | C 5d | +10 % | Summe 6 |
| Long grass ("Hoher Grasbewuchs", max 8 cm) | C 5e | +20 % | Summe 7 |
| Standing water / slush (max 1 cm) | C 6a | +30 % | Summe 8 |
| Normal-moist snow (max 5 cm) / powder snow (max 8 cm) | C 6b / 6c | +50 % / +25 % | Summe 8 |

AeroDash holds one surface condition per runway, so only one row beyond 5a is ever selected; order is then immaterial and slope is applied first, as implemented.

### Row mapping against the runway condition model

| AeroDash condition | Decision | Reason |
| :----------------- | :------- | :----- |
| `long-grass` (grass, unpaved; >3-8 cm) | **Estimable:** 5a then 5e, ×1.20 × 1.20 | Bounds match the source (short ≤3 cm, long max 8 cm); 5a is "immer" on grass |
| `damaged-turf` (grass, unpaved) | **Estimable:** 5a then 5d, ×1.20 × 1.10 | One source row, no precondition |
| `wet-grass` (grass) after explicit pilot confirmation of "damp grass, no standing water" | **Estimable:** 5a then 5b, ×1.20 × 1.10, after slope | Source thumb test: "Bei Daumendruck auf nacktem Boden bleibt ein Feuchtigkeitfilm auf dem Finger zurück." The pilot confirms it; AeroDash never infers it. The confirmation is saved with the runway; any change of condition or surface withdraws it and the result |
| `wet-grass` without the confirmation, `wet-unpaved` | Unsupported | "Wet" spans damp ground (5b) and puddles (6a); the source separates them by a thumb test and a depth. The correction is disclosed as not applied |
| `soft-ground`, `wet-soft-ground` | Unsupported | Source does not say whether 5b is also taken for soft ground ("zutreffendenfalls"); omitting it understates, adding it is an unstated reading |
| paved `standing-water`, `slush` with explicit depth >0 and ≤1 cm | **Estimable:** 6a, ×1.30 on the ground roll, after slope | The pilot enters the depth in cm; it is never inferred. Zero is rejected: no depth is not standing water (choose Wet, which stays unsupported). The depth is saved with the runway and any change withdraws the result |
| paved `standing-water`, `slush` without depth, or deeper than 1 cm | Unsupported | 6a is defined only for max 1 cm; the correction is disclosed as not applied |
| paved `snow` with explicit snow type and depth: normal-moist >0 and ≤5 cm, or powder >0 and ≤8 cm | **Estimable:** 6b ×1.50 / 6c ×1.25 on the ground roll, after slope | The pilot selects the type and enters the depth in cm; neither is inferred. A missing type, zero or deeper depth discloses the correction as not applied. Type and depth are saved with the runway and any change withdraws the result |
| grass `snow-ice` the pilot states as snow, with type and depth: normal-moist >0 and ≤5 cm, or powder >0 and ≤8 cm | **Estimable:** 5a then 6b ×1.20 × 1.50 / 6c ×1.20 × 1.25 on the ground roll, after slope | Choosing a "snow, not ice" type is the statement; type and depth are never inferred, are saved with the runway and any change withdraws the result |
| grass `snow-ice` with ice or no type, or without a depth within the type's limit | Unsupported | The correction (including 5a) is disclosed as not applied |
| unpaved `snow-ice` | Unsupported | The source states 5a for grass only |
| paved `wet`, `ice` | Unsupported | No source row |

Landing and tailwind stay unsupported: the source has no landing table or tailwind value. Each estimable row carries the same caveat as 5a: percentages are for the distance to 15 m, applied here to the ground roll only, so stacked rows (+44 % for long grass, +32 % for damaged turf on the roll) understate the source's own reading. The `ESTIMATED (FSM 3/75)` marking and disclosure remain mandatory. No value outside the table above may be used.

Because the source percentages apply to the whole distance, applying them to the ground roll yields a smaller surcharge than the source text; the estimate is therefore a lower bound of the source's own reading and must not be read as conservative against it.

## Remaining work

Other aircraft manuals and landing corrections remain unsupported. [CAA Safety Sense 12](https://www.caa.co.uk/publication/download/23582) gives landing slope and surface factors for the whole distance, incompatible with REQ-PF-004, and tailwind relative to lift-off speed, which is not modelled. [FAA AC 91-79B](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_91-79B_FAA.pdf), sections 5.2.7 and 5.2.9, describes landing distance rather than ground-roll slope corrections and gives different tailwind corrections for specific aircraft; it does not establish a general aircraft-independent correction. These sources cannot supply the missing corrections under the current contract. The FSM combination rule is established (see [above](#combination-rule-stated-by-the-source)) and the estimable rows in the row-mapping table are implemented in `core/logic/performance.fsm-estimates.ts`. Still unsupported, each for the reason given in the row-mapping table: soft ground and wet-soft ground, wet grass without the pilot's damp-grass confirmation, wet unpaved, grass ice or untyped snow, unpaved snow-ice, paved ice, paved wet, landing and tailwind.

[CAA Safety Sense 09](https://www.caa.co.uk/media/wcebqozv/ssl09-caa-safety-sense-weight-balance-and-performance.pdf), page 13, likewise gives landing-distance slope guidance and tailwind relative to lift-off speed. [FAA AC 91-79A Change 2](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_91-79A_Chg_2.pdf), appendix 1, gives a whole-landing-distance slope example and wind relative to landing speed. Neither supplies a ground-roll-only landing factor or wind calculation using the currently modelled inputs.

Pilot-entered signed surface corrections in metres may replace the surface rule for either operation, after built-in corrections and before pilot-entered wind and safety factors. They affect ground roll and total distance equally, leaving the airborne segment unchanged. The source and section are required, applicability and ordering are unverified, results remain partial, and condition changes clear the entry. Synthetic tests do not validate aircraft data.
