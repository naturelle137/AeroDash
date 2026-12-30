@flight-prep @decision-view
Feature: The Fuel step shows the most fuel the load allows next to the fuel needed
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EFUL" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EFUL" in Flight Prep
    And the pilot loads "400" kg payload and "30" kg fuel
    And the pilot enters a direct trip fuel of "29" kg
    And the pilot enters a reserve of "6" kg

  @e2e
  Scenario Outline: The shown maximum is within every limit and one step more is not
    Given the raw POH workflow viewport is <width> by <height>
    Then the fuel for this load is needed "35" kg and possible up to "50" kg limited by "MTOM"
    When the pilot loads "400" kg payload and "50" kg fuel
    Then the load answer is within every limit
    When the pilot loads "400" kg payload and "51" kg fuel
    Then the load answer exceeds MTOM by "1" kg

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario: A load that leaves no room for fuel names the limit
    When the pilot loads "460" kg payload and "30" kg fuel
    Then the fuel for this load is needed "35" kg and fits no amount because of "MTOM"

  @e2e
  Scenario: A runway that is too short is named as outside the maximum
    Given the pilot saves runway "TEST" "27" with true bearing "270", TORA "2000" m, LDA "1500" m and elevation "300" ft
    And the pilot saves runway "DEST" "27" with true bearing "270", TORA "1500" m, LDA "1500" m and elevation "200" ft
    And the pilot selects the saved runway "DEST" "27" as destination
    And the pilot enters destination weather: temperature "10", wind from "270" at "5" kt and QNH "1013"
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    And the pilot states the departure wind as true
    And the fuel for this load does not mention runways
    When the pilot saves runway "TEST" "27" with true bearing "270", TORA "100" m, LDA "100" m and elevation "300" ft
    Then the fuel for this load says that runway length is not part of the maximum
