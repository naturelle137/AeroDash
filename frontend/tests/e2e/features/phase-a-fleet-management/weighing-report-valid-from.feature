@phase-A @weighing-report-valid-from
Feature: A weighing report is not used before its valid-from date

  @e2e
  Scenario Outline: The editor marks a weighing report that is not yet valid
    Given a "future weighing report" verification profile at viewport <width> by <height>
    When the pilot opens the aircraft editor
    Then the editor marks the future weighing report as not yet valid

    Examples:
      | width | height |
      | 1440  | 900    |
      | 390   | 844    |

  @e2e
  Scenario Outline: Mass and balance is blocked while every weighing report is in the future
    Given a "only future weighing report" verification profile at viewport <width> by <height>
    Then mass and balance is blocked naming the first valid-from date

    Examples:
      | width | height |
      | 1440  | 900    |
      | 390   | 844    |
