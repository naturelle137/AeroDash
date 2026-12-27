@flight-prep @decision-view @advanced-open
Feature: A planned alternate counts in the fuel answer
  Synthetic data verifies software wiring only, not operational performance.

  @e2e
  Scenario Outline: An alternate with enough fuel reads usable against trip, alternate and reserve
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "09" with TORA "1500" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot selects the saved runway "ALTN" "09" as alternate
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and 30 minutes to the alternate
    Then the decision view reads the fuel as "trip 20.0 kg + alternate 10.0 kg + reserve 10.0 kg = 40.0 kg"
    And the decision view reads the fuel as "20.0 kg spare"
    And the fuel row is "ok"
    And the decision view fits the viewport
    And the decision view evidence is captured as "alternate-ok-<width>"
    And the briefing pack shows the same alternate fuel answer

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: An alternate that makes the fuel short stands out
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "09" with TORA "1500" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot selects the saved runway "ALTN" "09" as alternate
    And the pilot loads "80" kg payload and "40" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and 60 minutes to the alternate
    Then the decision view reads the fuel as "trip 20.0 kg + alternate 20.0 kg + reserve 10.0 kg = 50.0 kg"
    And the decision view marks the fuel as "short by 10.0 kg"
    And the decision view fits the viewport
    And the decision view evidence is captured as "alternate-short-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A missing time to alternate is named at its input
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "09" with TORA "1500" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot selects the saved runway "ALTN" "09" as alternate
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and no time to the alternate
    Then the decision view reads the fuel as "missing: time to alternate"
    And the missing time to alternate links to its input
    And the decision view evidence is captured as "alternate-missing-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: Without an alternate nothing changes and no alternate input appears
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h
    Then the decision view reads the fuel as "trip + reserve 30.0 kg"
    And the fuel plan has no alternate input
    And the decision view evidence is captured as "alternate-none-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario: Direct fuel entry includes alternate fuel and never reinterprets it on a unit change
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "09" with TORA "1500" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot selects the saved runway "ALTN" "09" as alternate
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot enters direct trip fuel "20" and alternate fuel "10"
    And the pilot enters a reserve of "5" kg
    Then the decision view reads the fuel as "trip 20.0 kg + alternate 10.0 kg + reserve 5.0 kg = 35.0 kg"
    And changing the direct fuel unit requires the alternate fuel to be entered again
