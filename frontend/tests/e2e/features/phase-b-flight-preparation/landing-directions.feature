@flight-prep @decision-view @advanced-open
Feature: A landing pair for each runway direction of the destination and alternate
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C

  @e2e @REQ-UI-095
  Scenario Outline: Both destination directions are answered with their own wind component
    Given the pilot selects manual configuration "s9"
    When the pilot views Flight Preparation <width> pixels wide
    Then the decision view answers landing on "EDXB 05" with "headwind 7 kt"
    And the decision view answers landing on "EDXB 23" with "tailwind 7 kt"
    And the landing distance on "EDXB 23" is longer than on "EDXB 05"
    And the decision view fits the viewport
    And Takeoff and landing shows the same runway pairs as the Summary
    And each further landing direction in Takeoff and landing names its own safety factor
    And the landing directions are captured as "directions-en-<width>"
    When the pilot opens the briefing pack
    Then the briefing pack answers landing on "EDXB 05" with "headwind 7 kt"
    And the briefing pack answers landing on "EDXB 23" with "tailwind 7 kt"
    And the briefing pack landing directions are captured as "briefing-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-095
  Scenario Outline: A tailwind direction without its correction names it instead of a distance
    When the pilot views Flight Preparation <width> pixels wide
    Then the landing pair on "EDXB 23" reads "missing: tailwind correction" with a link to the aircraft profile
    And the decision view fits the viewport
    And the landing directions are captured as "tailwind-missing-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-095
  Scenario Outline: A named runway in use is the only direction answered
    Given the pilot selects manual configuration "s9"
    When the pilot views Flight Preparation <width> pixels wide
    And the pilot fixes the destination runway in use to "23"
    Then the decision view answers landing on "EDXB 23" with "tailwind 7 kt"
    And the decision view has no landing answer on "EDXB 05"
    When the pilot reloads the app
    Then the destination runway in use is still "23"
    And the landing directions are captured as "fixed-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-095
  Scenario Outline: Both directions are answered in German
    Given the pilot selects manual configuration "s9"
    When the pilot views Flight Preparation <width> pixels wide
    And the pilot switches the language to "Deutsch"
    Then the decision view shows "EDXB 05 · HW 7 kt · 15 °C"
    And the decision view shows "Zielflugplatz: EDXB 23"
    And the decision view shows "TW 7 kt · 15 °C"
    And the decision view fits the viewport
    And the landing directions are captured as "directions-de-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-095
  Scenario Outline: Both alternate directions are answered with their own wind component
    Given the pilot selects manual configuration "s9"
    And the pilot enters alternate "LOWI" with level runways "08" and "26", LDA "900" m each, "5" kg alternate fuel
    And the pilot enters alternate wind from "260" degrees true at "4" kt with QNH "1009" and "12" °C
    When the pilot views Flight Preparation <width> pixels wide
    Then the decision view shows "Alternate: LOWI 08"
    And the decision view shows "Alternate: LOWI 26"
    And the decision view shows "TW 4 kt · 12 °C"
    And the decision view shows "HW 4 kt · 12 °C"
    And the decision view fits the viewport
    And Takeoff and landing shows the same runway pairs as the Summary
    And each further landing direction in Takeoff and landing names its own safety factor
    And the landing directions are captured as "alternate-<width>"
    When the pilot opens the briefing pack
    Then the briefing pack states the appendix for "Alternate: LOWI runway 08"
    And the briefing pack states the appendix for "Alternate: LOWI runway 26"
    And the briefing pack states the appendix for "Destination: EDXB runway 05"
    And the briefing pack states the appendix for "Destination: EDXB runway 23"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-081
  Scenario Outline: A destination without a slope asks for the slope at that runway
    Given the pilot selects manual configuration "s9"
    And the pilot enters destination "LOWS" runway "15" without a slope
    When the pilot views Flight Preparation <width> pixels wide
    Then the landing pairs read "missing: landing runway slope"
    And the landing directions are captured as "slope-missing-<width>"
    When the pilot follows the missing landing roll
    Then the slope of runway "15" is ready to be entered

    Examples:
      | width |
      | 1440  |
      | 390   |
