@flight-prep @more-tools
Feature: Flight Prep asks only for what feeds the three answers
  Trainer and rarely used tools sit in one closed More tools area.
  Synthetic data verifies software wiring only, not operational performance.

  @e2e @REQ-UI-086
  Scenario Outline: The main flow shows no moved tool while More tools is closed
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot opens the Manual runway form
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    Then no moved tool is visible while More tools is closed
    And the visible main-flow inputs are counted for "<width>"
    And the More tools evidence is captured as "closed-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-UI-086
  Scenario Outline: Every moved tool is available from More tools
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot opens More tools
    Then every moved tool is offered in More tools
    And the More tools evidence is captured as "open-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
