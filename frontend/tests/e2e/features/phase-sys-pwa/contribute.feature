@contribute @regression
Feature: Contribute hands the report to GitHub
  Reports are never kept in the app once GitHub has them.

  Scenario Outline: Channel help opens without choosing the channel at <width> px
    Given the pilot opens Contribute at <width> px
    When the pilot opens the help for the defect channel
    Then the defect channel explanation is shown
    And the category screen is still shown

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: The report is discarded after the GitHub tab opens at <width> px
    Given the pilot opens Contribute at <width> px
    When the pilot submits a defect report and the GitHub tab opens
    Then the category screen shows that the report was handed to GitHub

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario: A blocked popup keeps the report until the fallback link is used
    Given the pilot opens Contribute at 390 px
    When the pilot submits a defect report and the popup is blocked
    Then the report and the fallback link are still shown
    When the pilot activates the fallback link
    Then the category screen shows that the report was handed to GitHub
