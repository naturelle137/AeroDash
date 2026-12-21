@phase-A @fleet
Feature: Declared POH mass and arm units
  As a pilot
  I want to declare the units my POH uses for masses and arms
  So that my entered figures are never read in another unit

  @phase-A @e2e
  Scenario Outline: Declare pounds and inches in the wizard and confirm any later change
    Given the pilot navigates to the Fleet page
    And the pilot uses a screen <width> pixels wide
    When the pilot clicks "Add New Aircraft"
    And the pilot fills in the Identity step with registration "D-EBPN", manufacturer "Tecnam", model "P2008 JC", ICAO "P208"
    And the pilot declares the POH units "lb" and "in"
    And the pilot clicks "Continue"
    And the pilot sets MTOM to "2000"
    And the pilot enters the four envelope points
    And the pilot clicks "Continue"
    And the pilot sets BEM to "1200" and Empty CG to "38"
    And the pilot clicks "Continue"
    And the pilot adds a seat station named "Seats" with arm "44"
    Then the station arm is labelled in "in"
    When the pilot clicks "Continue"
    And the pilot clicks "Continue"
    And the pilot clicks "Continue"
    Then the review states the POH units "lb" and "in"
    When the pilot clicks "Save as Draft"
    And the pilot chooses "Back to Fleet" in the saved-draft chooser
    And the pilot reopens the aircraft "D-EBPN" after a reload
    Then the editor shows the POH units "lb" and "in"
    When the pilot picks the arm unit "ft"
    Then the pilot is asked to confirm that entered numbers are not converted
    When the pilot keeps the current unit
    Then the editor shows the POH units "lb" and "in"
    And "D-EBPN" is stored with source unit "lb-in", empty CG 38 and station arm 44

    Examples:
      | width |
      | 390   |
      | 1440  |
