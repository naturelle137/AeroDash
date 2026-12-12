@fleet @narrow-layout
Feature: Fleet screens fit narrow viewports
  Synthetic aircraft entries test layout only.

  Scenario Outline: Fleet list, wizard and editor stay within the viewport
    Given the fleet viewport is <width> by <height>
    And a synthetic aircraft is in the fleet
    Then the Fleet list fits the viewport
    And every wizard step fits the viewport
    And every editor section fits the viewport

    Examples:
      | width | height |
      | 320   | 640    |
      | 375   | 812    |
      | 768   | 1024   |
      | 1024  | 768    |
