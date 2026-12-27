@flight-prep @advanced-open
Feature: The aircraft's usual fuel figures start every preparation
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EUSU" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EUSU" in Flight Prep

  @e2e
  Scenario Outline: Figures saved once return in a new preparation and follow the profile
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot plans fuel by duration with consumption "30" kg, duration "60", reserve "45" and taxi "4" kg
    Then the usual fuel figures are captured as "save-<width>"
    When the pilot saves them as the usual values of the verified aircraft
    And the pilot starts a new preparation
    Then the fuel step holds consumption "30", reserve "45" and taxi "4" from the aircraft
    And the usual fuel figures are captured as "fuel-step-<width>"
    When the pilot loads "80" kg payload and "60" kg fuel
    And the pilot changes the usual consumption to "32" in the aircraft profile
    Then the fuel step holds consumption "30", reserve "45" and taxi "4"
    And the usual fuel profile section is captured as "profile-<width>"
    When the pilot starts a new preparation
    Then the fuel step holds consumption "32", reserve "45" and taxi "4" from the aircraft

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
