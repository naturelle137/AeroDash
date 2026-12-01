@phase-A @fleet @wizard @decimal
Feature: Decimal input precision in the aircraft wizard
  As a pilot
  I want decimal values I type to be stored exactly as entered
  So that safety-critical Mass & Balance data is not silently truncated

  Background:
    Given the pilot navigates to the Fleet page
    And the pilot clicks "Add New Aircraft"
    And the pilot fills in the Identity step with registration "D-EBPN", manufacturer "Tecnam", model "P2008 JC", ICAO "P208"
    And the pilot clicks "Continue"
    And the pilot sets MTOM to "630"
    And the pilot enters the four envelope points
    And the pilot clicks "Continue"

  @phase-A @e2e
  Scenario: High-precision decimal values survive the wizard and a reload intact
    When the pilot types "433.75" into the BEM field and tabs away
    Then the BEM field retains the value "433.75"

    When the pilot types "1.105" into the Empty CG field and tabs away
    Then the Empty CG field retains the value "1.105"

    When the pilot clicks "Continue"
    And the pilot adds a seat station named "Pilot" with arm "1.877"
    Then the arm field for station "Pilot" retains the value "1.877"

    When the pilot saves the aircraft as a draft and reopens "D-EBPN" after a reload
    Then "D-EBPN" is stored with BEM 433.75, Empty CG 1.105 and arm 1.877 for station "Pilot"

  @phase-A @e2e
  Scenario: European comma decimal separator is stored identically to a period
    When the pilot types "433,75" into the BEM field and tabs away
    Then the BEM field retains the value "433,75"

    When the pilot types "1,105" into the Empty CG field and tabs away
    Then the Empty CG field retains the value "1,105"

    When the pilot clicks "Continue"
    And the pilot adds a seat station named "Pilot" with arm "1,877"
    Then the arm field for station "Pilot" retains the value "1,877"

    When the pilot saves the aircraft as a draft and reopens "D-EBPN" after a reload
    Then "D-EBPN" is stored with BEM 433.75, Empty CG 1.105 and arm 1.877 for station "Pilot"

  @phase-A @e2e
  Scenario: An incomplete number keeps its text, is flagged and blocks the next step
    When the pilot types "12." into the BEM field and tabs away
    Then the BEM field retains the value "12."
    And the BEM field is flagged as invalid
    And the "Continue" button is disabled

    When the pilot types "12,5" into the BEM field and tabs away
    Then the BEM field is not flagged as invalid

  @phase-A @e2e
  Scenario: A thousands comma in a mass is rejected as ambiguous and blocks the next step
    When the pilot types "1,200" into the BEM field and tabs away
    Then the BEM field retains the value "1,200"
    And the BEM field is rejected as ambiguous between "1.200" and "1200"
    And the "Continue" button is disabled

    When the pilot types "1200" into the BEM field and tabs away
    Then the BEM field is not flagged as invalid

  @phase-A @e2e
  Scenario: A new weighing row starts empty and blocks continuing until entered
    Then the Empty CG field is empty and flagged as missing
    And the pilot cannot continue

    When the pilot types "0" into the Empty CG field and tabs away
    Then the Empty CG field retains the value "0"
