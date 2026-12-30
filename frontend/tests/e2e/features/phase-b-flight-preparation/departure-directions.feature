@flight-prep @decision-view @advanced-open
Feature: A takeoff pair for each runway direction of the departure
  Synthetic data verifies software wiring only, not operational performance.

  Background:
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves departure "TEST" runway "09" with TORA "150" m, runway "18" without a slope and runway "27" with TORA "2000" m
    And the pilot enters departure wind from "270" degrees true at "10" kt
    And the pilot selects manual configuration "s9"

  @e2e @REQ-UI-099 @REQ-PF-111
  Scenario Outline: Another direction is one line, opens to its rows and is planned with one tap
    When the pilot views Flight Preparation <width> pixels wide
    Then the planned takeoff runway is "TEST 27"
    And the takeoff direction "09" is closed and reads "exceeds by"
    And the takeoff direction "18" is closed and reads "missing: runway slope"
    And the decision view fits the viewport
    And the departure directions are captured as "departure-en-<width>"
    When the pilot opens the takeoff direction "09"
    Then the takeoff direction "09" answers "TORA 150 m" with "TW 10 kt"
    And the departure directions are captured as "departure-open-<width>"
    When the pilot plans with takeoff direction "09"
    Then the planned takeoff runway is "TEST 09"
    And the takeoff direction "27" is closed and reads "TORA 2,000 m"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-099
  Scenario: Typed entries stay with the planned direction and end with it
    When the pilot enters takeoff headwind "0" kt and slope "0" %
    Then the other takeoff directions are marked as calculated without typed entries
    And the takeoff direction "09" is closed and reads "exceeds by"
    When the pilot plans with takeoff direction "09"
    Then the takeoff headwind and slope entries are empty

  @e2e @REQ-UI-099
  Scenario Outline: The other directions are answered in German
    When the pilot views Flight Preparation <width> pixels wide
    And the pilot switches the language to "Deutsch"
    Then the takeoff direction "09" is closed and reads "überschritten"
    And the decision view shows "Mit dieser Piste planen"
    And the decision view fits the viewport
    And the departure directions are captured as "departure-de-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-081
  Scenario Outline: A planned departure without a slope asks for the slope, not for the wind it has
    When the pilot views Flight Preparation <width> pixels wide
    And the pilot opens the takeoff direction "18"
    And the pilot plans with takeoff direction "18"
    Then the planned takeoff runway is "TEST 18"
    And the takeoff pairs of the planned runway read "missing: takeoff runway slope"
    And the departure directions are captured as "slope-missing-<width>"
    When the pilot follows the missing takeoff roll
    Then the slope of runway "18" is ready to be entered

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-081
  Scenario Outline: Each slope link opens the slope of its own runway while another one is being edited
    Given the pilot enters destination "EDXB" runway "05" without a slope
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    When the pilot views Flight Preparation <width> pixels wide
    And the pilot opens the takeoff direction "18"
    And the pilot plans with takeoff direction "18"
    And the pilot follows the missing landing roll
    Then the slope of runway "05" is ready to be entered
    When the pilot follows the missing landing roll
    Then the slope of runway "05" is ready to be entered
    When the pilot follows the missing takeoff roll
    Then the slope of runway "18" is ready to be entered
    When the pilot follows the missing landing roll
    Then the slope of runway "05" is ready to be entered
    When the pilot types slope "1" without its direction
    And the pilot follows the missing takeoff roll
    Then the runway form refuses to leave the typed runway "05"
    And the refusal is captured as "slope-refused-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @REQ-UI-081
  Scenario: A departure slope entered after visiting the destination link is stored on the departure runway
    Given the pilot enters destination "EDXB" runway "05" without a slope
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    When the pilot opens the takeoff direction "18"
    And the pilot plans with takeoff direction "18"
    And the pilot follows the missing landing roll
    And the pilot follows the missing takeoff roll
    And the pilot enters slope "1" uphill for the runway in the form
    Then the takeoff pairs of the planned runway are calculated
    And the landing pairs read "missing: landing runway slope"
