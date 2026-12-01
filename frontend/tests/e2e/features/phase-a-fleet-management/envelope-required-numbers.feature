@phase-A @fleet @wizard
Feature: Envelope numbers in the aircraft wizard are never defaulted
  As a pilot
  I want a cleared envelope value to be flagged instead of saved as zero
  So that no envelope point or limit is stored without having been entered

  Background:
    Given the pilot navigates to the Fleet page
    And the pilot clicks "Add New Aircraft"
    And the pilot fills in the Identity step with registration "D-EBPN", manufacturer "Tecnam", model "P2008 JC", ICAO "P208"
    And the pilot clicks "Continue"

  @phase-A @e2e
  Scenario: A cleared MTOM is flagged and blocks continuing until entered
    When the pilot sets MTOM to "630"
    And the pilot sets MTOM to ""
    Then the MTOM field is empty and flagged as missing
    And the pilot cannot continue

    When the pilot sets MTOM to "630"
    Then the MTOM field is not flagged as invalid

  @phase-A @e2e
  Scenario: A new envelope point starts empty and blocks continuing until entered
    When the pilot sets MTOM to "630"
    And the pilot adds an envelope point
    Then the new envelope point is empty and the pilot cannot continue
