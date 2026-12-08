@contribute @regression
Feature: Contribute hands the report to GitHub
  Reports are never kept in the app once GitHub has them.

  Scenario Outline: UJ-D-003 Channel help opens without choosing the channel at <width> px
    Given the pilot opens Contribute at <width> px
    When the pilot opens the help for the defect channel
    Then the defect channel explanation is shown
    And the category screen is still shown

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario Outline: UJ-D-003 The report is discarded after the GitHub tab opens at <width> px
    Given the pilot opens Contribute at <width> px
    When the pilot submits a defect report and the GitHub tab opens
    Then the category screen shows that the report was handed to GitHub

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario: UJ-D-003 A blocked popup keeps the report until the fallback link is used
    Given the pilot opens Contribute at 390 px
    When the pilot submits a defect report and the popup is blocked
    Then the report and the fallback link are still shown
    When the pilot activates the fallback link
    Then the category screen shows that the report was handed to GitHub

  Scenario Outline: UJ-D-003 Defect, feature and security reports take their own route at <width> px
    Given the pilot reaches Contribute from the app at <width> px
    Then three report channels and the other ways to help are offered
    When the pilot hands off a defect report
    Then GitHub opens the prefilled "bug_report.yml" template
    When the pilot hands off a feature request
    Then GitHub opens the prefilled "feature_request.yml" template
    When the pilot chooses to report a security vulnerability
    Then only the private security form is offered, without input fields
    And the contribution evidence is captured

    Examples:
      | width |
      | 1440  |
      | 390   |
