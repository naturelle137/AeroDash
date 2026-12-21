@performance
Feature: Enter POH performance tables in the aircraft editor
  Synthetic values (marked as such) prove browser wiring only; they are not POH data.

  Scenario Outline: The pilot enters, reviews, verifies and uses performance tables without JSON
    Given the raw POH workflow viewport is <width> by <height>
    When I import a synthetic Test aircraft without performance tables
    And the pilot opens the Performance Tables of "D-TEST" in the aircraft editor
    And the pilot enters the four synthetic tables by pasting spreadsheet grids
    Then every entered table is rendered back for review and the layout fits the screen
    When the pilot saves the aircraft editor
    And I explicitly verify the Test POH profile in Fleet
    Then Flight Prep computes the four synthetic raw distances from the entered tables
    And the entered table evidence is captured

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  Scenario: Incomplete grids are named and block saving; a rising-distance check only warns
    Given the raw POH workflow viewport is 390 by 844
    When I import a synthetic Test aircraft without performance tables
    And the pilot opens the Performance Tables of "D-TEST" in the aircraft editor
    And the pilot pastes a synthetic grid with a missing cell into the takeoff roll table
    Then the missing cell is named and saving is blocked
    When the pilot completes the missing cell with a falling distance
    Then a monotonicity warning is shown and saving is allowed

  Scenario: Editing the tables of a verified aircraft returns it to Draft
    Given the raw POH workflow viewport is 1440 by 1000
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot opens the Performance Tables of "D-TEST" in the aircraft editor
    And the pilot changes one synthetic takeoff roll distance
    And the pilot saves the aircraft editor
    Then the aircraft "D-TEST" is a Draft again
