@flight-prep @decision-view @advanced-open
Feature: Taxi fuel counts in the fuel need and lowers the takeoff mass
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-ETXI" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-ETXI" in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot loads "80" kg payload and "60" kg fuel

  @e2e
  Scenario Outline: One entry raises the fuel need and lowers takeoff and landing mass
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot enters a direct trip fuel of "29" kg
    And the pilot enters a reserve of "6" kg
    And the pilot notes the takeoff and landing mass
    And the pilot enters "3" kg of taxi fuel
    Then the decision view reads the fuel as "taxi 3.0 kg + trip 29.0 kg + reserve 6.0 kg = 38.0 kg"
    And takeoff and landing mass are each "3" kg lower
    And the load answer compares the mass before taxi with MTOM
    And the decision view fits the viewport
    When the pilot reloads the page
    Then the decision view reads the fuel as "taxi 3.0 kg + trip 29.0 kg + reserve 6.0 kg = 38.0 kg"
    And takeoff and landing mass are each "3" kg lower
    And the briefing pack reads the fuel as "taxi 3.0 kg + trip 29.0 kg + reserve 6.0 kg = 38.0 kg"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario: A handover file carries the taxi fuel
    When the pilot enters a direct trip fuel of "29" kg
    And the pilot enters a reserve of "6" kg
    And the pilot enters "3" kg of taxi fuel
    And More tools is open
    And the pilot saves a handover file
    And the pilot enters "9" kg of taxi fuel
    Then the decision view reads the fuel as "taxi 9.0 kg"
    When the pilot opens the saved handover file
    Then the decision view reads the fuel as "taxi 3.0 kg + trip 29.0 kg + reserve 6.0 kg = 38.0 kg"

  @e2e
  Scenario Outline: An unusable taxi entry never hides an overloaded aircraft
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot loads "420" kg payload and "60" kg fuel
    And the pilot enters a direct trip fuel of "29" kg
    And the pilot enters "<entry>" kg of taxi fuel
    Then the load answer fails the mass before taxi against MTOM by "30" kg
    And the decision view fits the viewport

    Examples:
      | entry | width | height |
      | 8 l   | 1440  | 1000   |
      | 900   | 390   | 844    |
