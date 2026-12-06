@version-gate @regression
Feature: Outdated builds are blocked
  A build below the minimum safe version must not offer calculations.

  Scenario Outline: A raised minimum safe version blocks the app at <width> px
    Given the minimum safe version is raised above the running build
    When the pilot opens AeroDash at <width> px
    Then the update-required screen blocks the app
    And the update-required screen names the running and the required version

    Examples:
      | width |
      | 1440  |
      | 390   |

  Scenario: A pending update cannot be dismissed
    Given the pilot has opened AeroDash
    When a new version is waiting
    Then the update prompt offers only a reload
