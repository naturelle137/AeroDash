@cockpit-ux @local-flight
Feature: Clear flight preparation guidance
  Synthetic fixtures establish software behavior only, never operational aircraft validity.

  Scenario Outline: Registration entry uses consistent casing
    Given the cockpit viewport width is <width>
    When the pilot enters a lowercase registration
    Then the registration is uppercase before saving
    Examples:
      | width |
      | 390   |
      | 900   |
      | 1440  |

  Scenario: Incomplete aircraft identity explains blocked progression
    Given the cockpit viewport width is 390
    When the pilot enters a lowercase registration
    Then the wizard explains which identity fields prevent progression

  Scenario Outline: Tablet navigation respects an explicit expansion
    Given the cockpit viewport width is <width>
    When the pilot expands the tablet navigation
    Then navigation destinations are readable
    Examples:
      | width |
      | 768   |
      | 900   |
      | 1023  |
      | 1024  |

  Scenario Outline: Incomplete loading guidance leads to its input
    Given the cockpit viewport width is <width>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    Then the native aircraft picker identifies the chosen draft
    When the pilot clears the required pilot loading
    And the pilot requests the first incomplete loading input
    Then the incomplete loading input receives focus
    Examples:
      | width |
      | 390   |
      | 900   |
      | 1440  |

  Scenario Outline: Within-limit loading avoids a blanket safety claim
    Given the cockpit viewport width is <width>
    When I import the synthetic Test POH exchange file
    And I explicitly verify the Test POH profile in Fleet
    And the pilot opens the synthetic profile in Mass and Balance
    Then the result describes entered limits without claiming flight safety
    Examples:
      | width |
      | 390   |
      | 900   |
      | 1440  |

  Scenario Outline: Flight Prep sections stay within their input and text budget
    Given the cockpit viewport width is <width>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-ECSM"
    Then each Flight Prep section shows at most its budgeted fields and words
    And no help toggle in Flight Prep Fuel, Performance or Weather sits on a row of its own
    And the fuel section with duration planning chosen stays within its budget
    Examples:
      | width |
      | 390   |
      | 1440  |

  Scenario Outline: Flight Prep Performance states the unavailable mass reason once per operation
    Given the cockpit viewport width is <width>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-ECSM"
    And loads four heavy adults and maximum baggage
    Then the Flight Prep Performance section states the Mass & Balance limit violation at most twice
    Examples:
      | width |
      | 390   |
      | 1440  |

  Scenario Outline: One fold holds takeoff and landing corrections and safety factors
    Given the cockpit viewport width is <width>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-ECSM"
    Then Performance shows one collapsed corrections fold summarising takeoff and landing
    When the pilot sets a takeoff safety factor of 1.5 and reloads the page
    And the pilot starts a new flight preparation
    And the pilot selects aircraft "D-ECSM"
    Then the corrections fold is open and its summary shows the takeoff safety factor 1.5
    Examples:
      | width |
      | 390   |
      | 1440  |

  Scenario Outline: Manual wind components show the used wind as text and keep references closed
    Given the cockpit viewport width is <width>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-ECSM"
    Then the manual wind components show no wind and keep their references closed
    When the pilot enters temperature "15", wind from "330" at "20" kt and QNH "1013" in Weather
    Then the manual wind components show the wind as advisory text with references still closed
    When the pilot starts a new flight preparation
    And the pilot selects aircraft "D-ECSM"
    Then the manual wind components show the wind as advisory text with references still closed
    Examples:
      | width |
      | 390   |
      | 1440  |

  Scenario Outline: Load station steppers stay usable on narrow screens
    Given the cockpit viewport width is <width>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-ECSM"
    Then every load station shows its steppers beside a centred mass field
    Examples:
      | width |
      | 320   |
      | 390   |
      | 900   |
      | 1024  |
      | 1100  |
      | 1440  |

  Scenario Outline: An active obstacle entry cannot be hidden
    Given the cockpit viewport width is <width>
    And the pilot opens Performance
    When the pilot expands the obstacle constraint
    And the pilot declares an obstacle height "50" "ft" at distance "600" "m" with the runway
    And the pilot tries to collapse the obstacle constraint
    Then the obstacle constraint stays expanded with its saved obstacle
    When the pilot deletes the runway obstacles
    And the pilot tries to collapse the obstacle constraint
    Then the obstacle constraint is collapsed
    Examples:
      | width |
      | 390   |
      | 1440  |
