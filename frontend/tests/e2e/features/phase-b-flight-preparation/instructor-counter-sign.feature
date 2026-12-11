@advanced-open
Feature: Instructor counter-sign of a student's flight preparation

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @e2e @flight-prep @training @UJ-H-001
  Scenario Outline: UJ-H-001 A counter-signature holds only for the plan the instructor reviewed
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the student "Sam Student" submits the preparation for review
    Then the preparation is shown as not approved because "SUBMITTED by Sam Student"
    When the instructor "Ida Instructor" reviews the submission and counter-signs it
    And the student opens the instructor's decision
    Then the preparation is shown as not approved because "signed with a key this device does not trust"
    When the student confirms the instructor's key
    Then the preparation is shown as counter-signed by "Ida Instructor"
    And the briefing pack records the counter-signature
    When the pilot changes the baggage load to "20"
    Then the preparation is shown as not approved because "differs from the one submitted"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @training @UJ-H-001
  Scenario Outline: UJ-H-001 A plan returned for changes is never shown as approved
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And the student "Sam Student" submits the preparation for review
    And the instructor "Ida Instructor" returns the submission with "Add the trip fuel"
    And the student opens the instructor's decision
    Then the preparation is shown as not approved because "RETURNED FOR CHANGES by Ida Instructor"
    And the student sees the instructor comment "Add the trip fuel"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @training @UJ-H-001
  Scenario: UJ-H-001 Runway, weather and performance entries reach the instructor unchanged
    Given the pilot has saved the runway "TEST" "09" with source "Synthetic source"
    When the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the student enters weather, wind, obstacle and trip entries
    And the student "Sam Student" submits the preparation for review
    And the instructor "Ida Instructor" reviews the submission and counter-signs it
    And the student returns to the preparation later
    And the student opens the instructor's decision
    And the student confirms the instructor's key
    Then the preparation is shown as counter-signed by "Ida Instructor"
    When the student changes the obstacle height
    Then the preparation is shown as not approved because "differs from the one submitted"

  @e2e @flight-prep @training @UJ-H-001
  Scenario Outline: UJ-H-001 Nobody counter-signs their own submission by changing role
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And the student "Sam Student" submits the preparation for review
    And the student switches this device to the instructor "Ida Instructor"
    Then the preparation is shown as not approved because "SUBMITTED by Sam Student"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @training @UJ-H-001
  Scenario: UJ-H-001 A pilot-entered correction factor is part of the counter-signed plan
    Given the pilot has saved the runway "TEST" "09" with source "Synthetic source"
    When the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the student enters a takeoff surface multiplier "1.3"
    And the student "Sam Student" submits the preparation for review
    And the instructor "Ida Instructor" reviews the submission and counter-signs it
    And the student opens the instructor's decision
    And the student confirms the instructor's key
    Then the preparation is shown as counter-signed by "Ida Instructor"
    When the student enters a takeoff surface multiplier "1.1"
    Then the preparation is shown as not approved because "differs from the one submitted"
