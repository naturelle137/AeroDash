@flightprep @advanced-open
Feature: One aerodrome with both runway directions
  Synthetic runway values, never airport data. Shared values are entered once; the opposite
  direction asks only for its own declared distances and slope direction.

  Scenario Outline: Add the opposite direction and use both after a reload
    Given the pilot works on a <width> pixel wide screen in Flight Preparation
    And the pilot has saved runway "07" of aerodrome "TEST" with bearing "70", slope "1" "up" and elevation "500"
    When the pilot adds the opposite direction
    Then the shared values are filled in for runway "25" with bearing "250"
    And the declared distances and the slope direction are still empty
    And the aerodrome evidence is captured as "opposite-entry-<width>"
    When the pilot saves the opposite direction with TORA "850", LDA "750" and slope "down"
    And the pilot reloads the app
    Then both runway directions of "TEST" can be selected for the departure
    And the departure on runway "25" shows elevation "500 ft", TORA "850 m" and LDA "750 m"
    And the aerodrome evidence is captured as "aerodrome-two-directions-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: Refuse an opposite direction for another aerodrome
    Given the pilot works on a <width> pixel wide screen in Flight Preparation
    And the pilot has saved runway "07" of aerodrome "TEST" with bearing "70", slope "1" "up" and elevation "500"
    When the pilot adds the opposite direction
    And the pilot tries to save it for aerodrome "TESU" with TORA "850", LDA "750" and slope "down"
    Then the save is refused because the aerodrome differs
    And the aerodrome evidence is captured as "opposite-refused-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |
