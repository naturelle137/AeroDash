@flight-prep @step-answers @advanced-open
Feature: Each step ends with the answer its inputs change
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @e2e @REQ-UI-088
  Scenario Outline: Changing baggage and trip time updates the answer next to the input
    When the raw POH workflow viewport is <width> by <height>
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot plans a duration fuel plan of 60 minutes trip and 45 minutes reserve at 18 kg/h
    And the pilot notes the step answers
    And the pilot changes the baggage load to "20"
    Then the "load" answer equals the Summary block
    And the "load" answer changed and shares the screen with the "Baggage" input
    And the step answers evidence is captured as "load-<width>" for "load"
    When the pilot changes the trip duration to 90 minutes
    Then the "fuel" answer equals the Summary block
    And the "fuel" answer changed and shares the screen with the "Planned flight duration (min)" input
    And the step answers evidence is captured as "fuel-<width>" for "fuel"

    Examples:
      | width | height |
      | 1440  | 900    |
      | 390   | 844    |

  @e2e @REQ-UI-088
  Scenario Outline: Takeoff and landing ends with its runway pairs
    Given the raw POH workflow viewport is <width> by <height>
    When the pilot has saved the runway "TEST" "09" with source "Synthetic source"
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    Then the "runway" answer equals the Summary block
    And the step answers evidence is captured as "runway-<width>" for "runway"

    Examples:
      | width | height |
      | 1440  | 900    |
      | 390   | 844    |
