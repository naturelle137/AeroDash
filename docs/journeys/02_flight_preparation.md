# User Journeys - Phase B: Flight Preparation

Focus: Standard operational workflows for Mass & Balance and Hybrid Performance.

---

## <a name="UJ-B-001"></a>UJ-B-001: M&B with CG Migration (The "Burn-Out" Check)

A pilot loads rear passengers, aft baggage and fuel in a synthetic aircraft. The
system reports a critical CG migration limit violation. After the pilot moves
baggage forward, the calculated flight CG remains within the envelope and no
critical notification remains.

Evidence: `burnout-check.feature`, UJ-B-001 (Chromium).

## <a name="UJ-B-002"></a>UJ-B-002: Performance Corrections and Safety Margin

A pilot enters runway and atmospheric conditions for a synthetic aircraft. For
wet grass, the system discloses an unapplied correction until the pilot confirms
that the grass is damp; it then identifies the applicable estimate. Separately,
a low takeoff safety factor is disclosed in the briefing and requires explicit
confirmation before printing. These synthetic values test software behavior,
not aircraft performance or POH validation.

Evidence: `corrected-distances.feature`, UJ-B-002 (Chromium).

## <a name="UJ-B-003"></a>UJ-B-003: The "Overweight" Discovery

A pilot loads a synthetic aircraft with four adults and baggage. An MTOM
violation is reported for the heavy load. With reduced baggage, total mass is
within MTOM but the separate MZFM violation remains visible. The pilot must
check both limits against the aircraft's documentation.

Evidence: `overweight-discovery.feature`, UJ-B-003 (Chromium).

## <a name="UJ-B-004"></a>UJ-B-004: The "Burn-Down Polygon" (Multi-Tank CG Migration)

A pilot loads a synthetic two-tank aircraft. The chart labels the burn sequences
and shades their burn-down region; the region itself does not decide limits. A
critical notification reveals a migration violation for the alternative burn
sequence. Moving the passenger forward and reducing aft baggage brings the
calculated flight CG within the envelope and clears critical notifications.

A Class Rating Instructor can use the sequences to teach CG migration; the
journey does not assume in-app instructor annotations.

Evidence: `burn-sequence-polygon.feature`, UJ-B-004 (Chromium).

## <a name="UJ-B-005"></a>UJ-B-005: Flight Preparation and Briefing

A pilot selects a synthetic aircraft, loads passengers, baggage and fuel, and
checks mass and CG. The test aircraft remains a draft, so its unverified warning
persists. The briefing identifies unverified data and displays the safety
disclaimers. Printing requires the pilot to review and acknowledge unverified
data. This test does not establish operational aircraft performance.

A student preparing a supervised solo navigation can use a club-verified
trainer profile, treated as read-only, and check each applicable limit against
the official aircraft documentation before instructor review. In-app read-only
access and instructor counter-sign are outside this journey. Optional empty
passenger stations can be entered as zero; the required crew aggregate and
invalid or blank entries still need attention.

Evidence: `happy-path.feature`, UJ-B-005 (Chromium).

### UJ-STRESS-002: Change during briefing

A pilot changes a preparation input while the Briefing Pack is open. The previous snapshot is withdrawn before print or PDF, and reopening shows the current result. Evidence: `stress-invalidation.feature`, UJ-STRESS-002 (Chromium).

### UJ-STRESS-003: Reload during preparation

A pilot reloads immediately after saving a runway, editing its designator without saving and changing mass and temperature. The saved runway returns, the unsaved runway edit does not, the autosaved mass and temperature return with their latest values, and Performance is recomputed from them rather than from superseded entries. Evidence: `stress-invalidation.feature`, UJ-STRESS-003 (Chromium). Synthetic data verifies software wiring only.

### UJ-STRESS-004: Heavy load with aft balance

A pilot loads heavy rear passengers, aft baggage and a full fuel load on a synthetic aircraft. The critical "CG Migration Limit Exceeded" notification appears before departure. Evidence: `stress-journeys.feature`, UJ-STRESS-004 (Chromium, 390 and 1440 px). Synthetic data verifies software wiring only.
