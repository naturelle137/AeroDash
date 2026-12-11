@privacy @regression
Feature: Optional data processing stays off until the pilot opts in

  Scenario Outline: Nothing is opted in and a stored consent can be withdrawn
    Given the pilot opens Privacy at <width> by <height>
    Then cloud sync and usage analytics are off
    Given a cloud sync consent is stored on the device
    When the pilot withdraws the cloud sync consent
    And the pilot reloads AeroDash
    Then cloud sync and usage analytics are off

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |
