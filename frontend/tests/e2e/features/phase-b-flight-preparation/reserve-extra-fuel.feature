@flight-prep @decision-view @advanced-open
Feature: The fuel answer counts reserve and extra fuel
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-ERSV" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-ERSV" in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot loads "80" kg payload and "60" kg fuel

  @e2e
  Scenario Outline: A direct plan shows no surplus until the pilot enters a reserve
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot enters a direct trip fuel of "29" kg
    Then the decision view reads the fuel as "missing: reserve"
    And the fuel answer names no surplus
    And the missing reserve links to its input
    When the pilot enters a reserve of "0" kg
    Then the decision view reads the fuel as "31.0 kg spare"
    When the pilot enters a reserve time of "30" minutes
    Then the decision view reads the fuel as "missing: average consumption"
    When the pilot enters a consumption of "12" kg per hour
    Then the decision view reads the fuel as "trip + reserve 35.0 kg"
    And the decision view reads the fuel as "25.0 kg spare"
    When the pilot adds "4" kg extra fuel
    Then the decision view reads the fuel as "trip 29.0 kg + reserve 6.0 kg + extra 4.0 kg = 39.0 kg"
    And the decision view reads the fuel as "21.0 kg spare"
    And the Fuel step answers "trip 29.0 kg + reserve 6.0 kg + extra 4.0 kg = 39.0 kg"
    And the decision view fits the viewport
    When the pilot reloads the page
    Then the decision view reads the fuel as "trip 29.0 kg + reserve 6.0 kg + extra 4.0 kg = 39.0 kg"
    And the briefing pack reads the fuel as "trip 29.0 kg + reserve 6.0 kg + extra 4.0 kg = 39.0 kg"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario: A handover file carries the reserve and the extra fuel
    When the pilot enters a direct trip fuel of "29" kg
    And the pilot enters a reserve of "6" kg
    And the pilot adds "4" kg extra fuel
    And More tools is open
    And the pilot saves a handover file
    And the pilot adds "9" kg extra fuel
    Then the decision view reads the fuel as "extra 9.0 kg"
    When the pilot opens the saved handover file
    Then the decision view reads the fuel as "trip 29.0 kg + reserve 6.0 kg + extra 4.0 kg = 39.0 kg"
