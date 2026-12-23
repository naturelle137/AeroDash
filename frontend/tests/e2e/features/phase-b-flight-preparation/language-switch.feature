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
      | 1440  | 900    | Deutsch |
      | 1440  | 900    | English |
      | 390   | 844    | Deutsch |
      | 390   | 844    | English |

  Scenario: The chosen language is kept after reloading
    Given the Flight Prep language viewport is 1440 by 900
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot switches the language to "Deutsch"
    And the pilot reloads the page
    Then the Flight Prep is shown in Deutsch
    When the pilot switches the language to "English"
    Then the Flight Prep is shown in English

  Scenario Outline: The pilot reads Fleet and the aircraft wizard in the chosen language without clipped text
    Given the Flight Prep language viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot chooses the language "<language>"
    And the pilot opens the screen "<screen>"
    Then the screen heading is "<heading>"
    And no Flight Prep text is clipped

    Examples:
      | width | height | language | screen    | heading |
      | 1440  | 900    | Deutsch  | /fleet    | Flottenverwaltung |
      | 1440  | 900    | English  | /fleet    | Aircraft Fleet Management |
      | 390   | 844    | Deutsch  | /fleet    | Flottenverwaltung |
      | 390   | 844    | English  | /fleet    | Aircraft Fleet Management |
      | 1440  | 900    | Deutsch  | /fleet/new | Neues Flugzeug hinzufügen |
      | 1440  | 900    | English  | /fleet/new | Add New Aircraft |
      | 390   | 844    | Deutsch  | /fleet/new | Neues Flugzeug hinzufügen |
      | 390   | 844    | English  | /fleet/new | Add New Aircraft |

  @briefing-pack
  Scenario Outline: The Briefing Pack and its CG chart are in the chosen language
    Given the Flight Prep language viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot chooses the language "<language>"
    And the pilot opens the Briefing Pack
    Then the Briefing Pack is shown in <language>
    And the Briefing Pack chart is labelled in <language>
    And the Briefing Pack evidence is captured for page one and the appendix

    Examples:
      | width | height | language |
      | 1440  | 900    | Deutsch  |
      | 1440  | 900    | English  |
      | 390   | 844    | Deutsch  |
      | 390   | 844    | English  |
