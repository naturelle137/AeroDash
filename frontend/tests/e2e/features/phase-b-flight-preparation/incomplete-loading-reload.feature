@flight-prep @decision-view @advanced-open @local-flight
Feature: An incomplete or overfilled loading survives a reload
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 390 by 844
    And I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "80" kg payload and "40" kg fuel and plans "55" kg trip fuel

  @e2e @REQ-MB-038
  Scenario: A tank above its limit is named with its quantity and limit after a reload
    When the pilot fills the tank with "500" kg
    And the pilot reloads Flight Prep
    Then the decision view pairs the tank quantity "500.0 kg" with its limit
    And the payload station still holds "80"

  @e2e @REQ-SYS-070
  Scenario: A half-typed tank quantity is named as the missing input after a reload
    When the pilot fills the tank with "12." kg
    And the pilot reloads Flight Prep
    Then the decision view names the tank load as missing
    And the payload station still holds "80"
