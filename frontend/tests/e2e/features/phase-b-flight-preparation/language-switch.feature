@language @narrow-layout
Feature: Language switch in the app shell
  Synthetic aircraft entries test wiring only.

  Scenario Outline: The pilot reads Flight Prep in German without clipped text
    Given the Flight Prep language viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot switches the language to "Deutsch"
    Then the Flight Prep is shown in German
    And no Flight Prep text is clipped

    Examples:
      | width | height |
      | 1440  | 900    |
      | 390   | 844    |

  Scenario: The chosen language is kept after reloading
    Given the Flight Prep language viewport is 1440 by 900
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot switches the language to "Deutsch"
    And the pilot reloads the page
    Then the Flight Prep is shown in German
    When the pilot switches the language to "English"
    Then the Flight Prep is shown in English
