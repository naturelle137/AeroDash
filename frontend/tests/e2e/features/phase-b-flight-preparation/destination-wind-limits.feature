@flight-prep @advanced-open
Feature: Aircraft wind limits at the destination and the alternate
  Synthetic data verifies software wiring only, not operational performance.

  @e2e @REQ-WX-009 @REQ-WX-011
  Scenario Outline: Destination and alternate winds above a limit are flagged in the app and the briefing pack
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot imports a synthetic aircraft with wind limits
    And the pilot selects the imported aircraft "D-WIND" in Flight Prep
    And the pilot saves runway "36" with bearing "360"
    And the pilot enters wind from "360" and speed "5" "kt" without a runway heading
    And the pilot enters destination "EDXB" with level runways "09" and "27", LDA "600" m each
    Then the wind limits of the "destination" are reported as not checked
    When the pilot enters destination wind from "315" degrees true at "16" kt with QNH "1013" and "15" °C
    And the pilot enters alternate aerodrome "EDXC" with level runways "18" and "36", LDA "600" m each
    And the pilot enters alternate wind from "090" degrees true at "12" kt with QNH "1013" and "15" °C
    Then the "destination" shows "CRITICAL CRIT-WX-001: Tailwind exceeds Limit 5 kt (manual wind) at destination EDXB 09."
    And the "destination" shows "WARN-WX-001: Crosswind exceeds Demonstrated 10 kt (manual wind) at destination EDXB 09."
    And the "alternate" shows "WARN-WX-001: Crosswind exceeds Demonstrated 10 kt (manual wind) at alternate EDXC 18."
    And the destination and alternate wind limits are captured as "app-<width>"
    When the pilot opens the briefing pack
    Then the briefing pack states "CRITICAL: Tailwind exceeds Limit 5 kt (manual wind) at destination EDXB 09."
    And the briefing pack states "WARNING: Crosswind exceeds Demonstrated 10 kt (manual wind) at alternate EDXC 18."
    And the briefing pack wind limits of the "destination" are captured as "briefing-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-WX-009 @REQ-WX-011
  Scenario: A variable destination METAR wind counts in full against the wind limits
    Given the raw POH workflow viewport is 1440 by 1000
    When the pilot imports a synthetic aircraft with wind limits
    And the pilot selects the imported aircraft "D-WIND" in Flight Prep
    And the pilot saves runway "36" with bearing "360"
    And the pilot enters destination "EDXB" with level runways "09" and "27", LDA "600" m each
    And the pilot takes over a destination METAR with wind "VRB07KT"
    Then the "destination" shows "CRITICAL CRIT-WX-001: Tailwind exceeds Limit 5 kt (manual wind) at destination EDXB 09."
    When the pilot opens the briefing pack
    Then the briefing pack states "CRITICAL: Tailwind exceeds Limit 5 kt (manual wind) at destination EDXB 09."
