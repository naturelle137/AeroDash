@flight-prep @return-flight
Feature: Plan the return flight in one step
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-ERTN" with a payload station and a tank in litres
    And the pilot selects the imported aircraft "D-ERTN" in Flight Prep

  @e2e
  Scenario Outline: A completed outbound flight becomes the return flight
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot completes an outbound flight from "TEST" "27" to "DEST" "05" with alternate "ALTN" "09"
    And the pilot adds "3" kg extra fuel
    And the pilot plans the return flight
    Then the flight runs from "DEST" to "TEST" with alternate "ALTN"
    And the load is kept and the tank holds the estimated "62.2" litres
    And the fuel on board equals the arrival estimate "41.9 kg" marked as estimated
    And the departure conditions are those of the outbound destination, entered for "2026-12-24 09:30"
    And the return flight evidence is captured as "return-planned-<width>"
    When the pilot enters the return destination conditions
    Then the fuel answer reads "41.9 kg ESTIMATED" with no further typing
    And the fuel answer counts "trip 20.0 kg + alternate 5.0 kg + reserve 10.0 kg + extra 3.0 kg = 38.0 kg"
    And the return flight evidence is captured as "return-answered-<width>"
    When the pilot reloads the page
    Then the load is kept and the tank holds the estimated "62.2" litres
    And no further return flight is offered
    And the departure still says its conditions were entered for "2026-12-24 09:30"
    When the pilot opens the outbound flight
    Then the flight runs from "TEST" to "DEST" with alternate "ALTN"
    And the tank holds "90" litres without an estimate mark
    When the pilot reloads the page
    And the pilot asks to plan the return flight again
    Then the pilot is asked before the stored preparation "DEST 05 → TEST 27" is replaced
    When the pilot keeps the stored preparation
    And the pilot opens the return flight
    Then the load is kept and the tank holds the estimated "62.2" litres

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario: The pilot confirms or changes the estimated fuel
    When the pilot completes an outbound flight from "TEST" "27" to "DEST" "05" with alternate "ALTN" "09"
    And the pilot plans the return flight
    And the pilot confirms the estimated fuel load
    Then the tank holds "62.2" litres without an estimate mark
    When the pilot sets the tank to "100" litres
    Then the fuel answer reads "69.1 kg" with no estimate mark
