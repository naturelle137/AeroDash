Feature: Disclaimer in German
  As a German-speaking pilot
  I want to read and accept the disclaimer in German
  So that I know what I am accepting

  @phase-sys @e2e
  Scenario: A German-speaking pilot accepts the German disclaimer
    Given a pilot whose browser language is German opens AeroDash for the first time
    Then the disclaimer is shown in German
    And the disclaimer fits narrow and wide screens without horizontal scrolling
    When the pilot accepts the German disclaimer
    Then AeroDash is usable
    And the About page shows the disclaimer in German

  @phase-sys @e2e
  Scenario: The pilot switches the disclaimer to English and keeps the choice
    Given a pilot whose browser language is German opens AeroDash for the first time
    When the pilot switches the disclaimer to English
    And reloads AeroDash
    Then the disclaimer is shown in English
