@flight-prep @input-budget
Feature: The main flow stays within its input budget
  Synthetic data verifies software wiring only, not operational performance.

  @e2e
  Scenario Outline: A cross-country flight shows at most 25 inputs after a reload
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot opens the Manual runway form
    And the pilot enters runway "TEST" "27" with TORA "2000" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot declares airport name "Testfield", ASDA "1900" "m" and slope "1.5" "Down"
    And the pilot saves the runway inputs
    And the pilot saves runway "DEST" "05" with TORA "1500" "m", LDA "1500" "m", elevation "200" "ft" and surface "Paved" "Dry"
    And the pilot selects the saved runway "DEST" "05" as destination
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    And the pilot reloads the page
    Then Takeoff and landing flags nothing as active
    And Takeoff and landing states the declared slope as text
    And the main flow shows at most 25 inputs for "<width>"
    And the input budget evidence is captured as "cross-country-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e
  Scenario Outline: A planned alternate adds at most six inputs
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" with a payload station and a fuel tank
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot saves runway "ALTN" "09" with TORA "1500" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "1500" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot saves runway "DEST" "05" with TORA "1500" "m", LDA "1500" "m", elevation "200" "ft" and surface "Paved" "Dry"
    And the pilot selects the saved runway "DEST" "05" as destination
    And the pilot selects the saved runway "ALTN" "09" as alternate
    And the pilot loads "80" kg payload and "60" kg fuel
    And the pilot plans a duration fuel plan of 60 minutes trip and 30 minutes reserve at 20 kg/h and 30 minutes to the alternate
    And the pilot enters temperature "10", wind from "270" at "5" kt and QNH "1013" in Weather
    And the pilot reloads the page
    Then Takeoff and landing flags nothing as active
    And the main flow shows at most 31 inputs for "<width>"
    And the input budget evidence is captured as "alternate-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
