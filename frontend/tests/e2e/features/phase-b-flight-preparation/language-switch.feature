@language @narrow-layout
Feature: Language switch in the app shell
  Synthetic aircraft entries test wiring only.

  Scenario Outline: The pilot reads Flight Prep in the chosen language without clipped text
    Given the Flight Prep language viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot chooses the language "<language>"
    Then the Flight Prep is shown in <language>
    And no Flight Prep text is clipped

    Examples:
      | width | height | language |
      | 1440  | 900    | Deutsch  |
      | 1440  | 900    | English  |
      | 390   | 844    | Deutsch  |
      | 390   | 844    | English  |

  Scenario: The chosen language is kept after reloading
    Given the Flight Prep language viewport is 1440 by 900
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot switches the language to "Deutsch"
    And the pilot reloads the page
    Then the Flight Prep is shown in Deutsch
    When the pilot switches the language to "English"
    Then the Flight Prep is shown in English
