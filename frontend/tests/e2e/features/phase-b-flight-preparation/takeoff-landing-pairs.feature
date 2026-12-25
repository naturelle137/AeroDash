@flight-prep @takeoff-landing
Feature: Takeoff and landing shows the runway pairs and keeps the derivation in the briefing
  Synthetic data verifies software wiring only, not operational performance.

  @e2e
  Scenario Outline: A cross-country flight shows the runway pairs of the Summary in a short step
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "TEST" "27" with true bearing "270", TORA "2000" m, LDA "1500" m and elevation "300" ft
    And the pilot saves runway "DEST" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "200" ft
    And the pilot selects the saved runway "DEST" "27" as destination
    And the pilot enters destination weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    Then Takeoff and landing fits "<screen>" px and at most 150 words
    And Takeoff and landing shows the same runway pairs as the Summary
    And Takeoff and landing shows no derivation
    And Takeoff and landing evidence is captured as "pairs-<width>"
    When the pilot opens the briefing pack
    Then the briefing pack states "Density altitude"
    When the pilot returns from the briefing pack to preparation
    And the pilot switches the language to "Deutsch"
    Then Takeoff and landing evidence is captured as "pairs-de-<width>"

    Examples:
      | width | height | screen |
      | 1440  | 1000   | 1000   |
      | 390   | 844    | 1200   |

  @e2e
  Scenario Outline: A planned alternate adds its landing pair to the step
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "300" ft
    And the pilot saves runway "TEST" "27" with true bearing "270", TORA "2000" m, LDA "1500" m and elevation "300" ft
    And the pilot saves runway "DEST" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "200" ft
    And the pilot selects the saved runway "DEST" "27" as destination
    And the pilot enters destination weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot selects the saved runway "ALTN" "27" as alternate
    And the pilot enters alternate weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and 30 minutes to the alternate
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    And the pilot states the departure wind as true
    Then the wind override stays closed in Takeoff and landing
    Then Takeoff and landing fits "<screen>" px and at most 150 words
    And Takeoff and landing shows the same runway pairs as the Summary
    And Takeoff and landing shows no derivation
    And Takeoff and landing evidence is captured as "pairs-alternate-<width>"

    Examples:
      | width | height | screen |
      | 1440  | 1000   | 1000   |
      | 390   | 844    | 1200   |

  @e2e
  Scenario Outline: Stored runway obstacles leave the overrides closed
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "300" ft
    And the pilot saves runway "TEST" "27" with true bearing "270", TORA "2000" m, LDA "1500" m and elevation "300" ft
    And the pilot declares two obstacles with the runway
    And the pilot saves runway "DEST" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "200" ft
    And the pilot selects the saved runway "DEST" "27" as destination
    And the pilot enters destination weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot selects the saved runway "ALTN" "27" as alternate
    And the pilot enters alternate weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and 30 minutes to the alternate
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    And the pilot states the departure wind as true
    And the pilot reloads Flight Prep
    Then the overrides stay closed in Takeoff and landing
    Then Takeoff and landing fits "<screen>" px and at most 150 words
    And Takeoff and landing shows the same runway pairs as the Summary
    And Takeoff and landing evidence is captured as "pairs-obstacles-<width>"

    Examples:
      | width | height | screen |
      | 1440  | 1000   | 1000   |
      | 390   | 844    | 1200   |

  @e2e
  Scenario Outline: Obstacle height estimates keep the step short
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile "D-EBPN" with a synthetic climb table
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "300" ft
    And the pilot saves runway "TEST" "27" with true bearing "270", TORA "2000" m, LDA "1500" m and elevation "300" ft
    And the pilot declares two obstacles with the runway
    And the pilot saves runway "DEST" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "200" ft
    And the pilot selects the saved runway "DEST" "27" as destination
    And the pilot enters destination weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot selects the saved runway "ALTN" "27" as alternate
    And the pilot enters alternate weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and 30 minutes to the alternate
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    And the pilot states the departure wind as true
    And the pilot reloads Flight Prep
    Then the overrides stay closed in Takeoff and landing
    Then Takeoff and landing fits "<screen>" px and at most 150 words
    And Takeoff and landing shows the same runway pairs as the Summary
    And Takeoff and landing evidence is captured as "pairs-estimates-<width>"
    When the pilot switches the language to "Deutsch"
    Then Takeoff and landing fits "<screen>" px and at most 150 words
    And Takeoff and landing evidence is captured as "pairs-estimates-de-<width>"

    Examples:
      | width | height | screen |
      | 1440  | 1000   | 1000   |
      | 390   | 844    | 1200   |
