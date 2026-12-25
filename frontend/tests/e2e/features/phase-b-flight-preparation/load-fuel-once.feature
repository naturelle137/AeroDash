@flight-prep @decision-view
Feature: Load and Fuel show each number once
  Synthetic data verifies software wiring only, not operational performance.

  @e2e @REQ-UI-088
  Scenario Outline: One surplus and short steps with and without a planned alternate
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the raw POH workflow viewport is <width> by <height>
    And the pilot selects aircraft "D-EBPN"
    And the pilot saves runway "ALTN" "09" with TORA "1500" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 18 kg/h
    Then the Fuel step shows one surplus
    And the Load step states each mass once
    And the Fuel step is at most 1150 pixels tall on a phone
    And the Load step is at most 1500 pixels tall on a phone
    And the step evidence is captured as "without-alternate-<width>"
    When the pilot selects the saved runway "ALTN" "09" as alternate
    And the pilot enters 30 minutes to the alternate
    Then the Fuel step shows one surplus
    And the Fuel step is at most 1150 pixels tall on a phone
    And the step evidence is captured as "with-alternate-<width>"
    When the pilot chooses the language "Deutsch"
    Then the Fuel step is at most 1150 pixels tall on a phone
    And the Load step is at most 1500 pixels tall on a phone
    And the step evidence is captured as "de-<width>"

    Examples:
      | width | height |
      | 1440  | 900    |
      | 390   | 844    |
