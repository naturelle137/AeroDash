@advanced-open
Feature: Complete a textbook flight preparation within all limits
  As a pilot
  I want to prepare a flight without limit violations or inconsistencies
  So that I can depart with confidence

  Background:
    Given the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation

  @e2e @flight-prep @happy-path @module-mb
  Scenario: UJ-B-005 Pilot completes a clean flight preparation
    When the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    Then the aircraft masses are within limits
    And the center of gravity remains within the envelope during the flight
    And the only warning is the unverified draft-profile notice

  @e2e @flight-prep @briefing-pack
  Scenario Outline: UJ-B-005 The briefing pack states unverified data once and carries the disclaimers
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot opens the briefing pack
    Then the briefing pack carries no per-value unverified tags
    And the briefing pack states "Calculation based on unverified external data. Pilot in Command assumes full responsibility."
    And the briefing pack states "NO CERTIFIED AVIATION DEVICE"
    When the pilot requests printing of the briefing pack
    Then printing is blocked pending acknowledgment of unverified data
    When the pilot reviews the unverified data
    Then the review lists each unverified value with its unit and source
    And printing is blocked pending acknowledgment of unverified data
    And the briefing pack evidence is captured as "<width>"
    When the pilot acknowledges the unverified data
    Then the briefing pack is sent to print with the unverified-data line on page one

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @briefing-pack
  Scenario Outline: A student prepares an unapproved handover copy
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot opens the briefing pack
    And the pilot prepares an unapproved handover copy
    Then the briefing pack states "Student handover copy — UNAPPROVED"
    And the briefing pack states "Instructor review and authenticated counter-signature are not recorded by AeroDash."
    And the briefing pack states "Handover note (self-declared, unverified): Check fuel reserve"
    And the briefing pack evidence is captured as "handover-<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @briefing-pack @manual-runway
  Scenario Outline: Marking all as verified verifies the saved runway only and invalidates the preview
    When the viewport for occupancy is <width> pixels wide
    And the pilot has saved the runway "TEST" "09" with source "Synthetic source"
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot opens the briefing pack
    And the pilot requests printing of the briefing pack
    And the pilot reviews the unverified data
    Then the review lists the saved runway as unverified
    And the briefing pack evidence is captured as "mark-all-<width>"
    When the pilot marks all as verified
    Then the briefing pack preview is invalidated without acknowledgment
    When the pilot opens the briefing pack again
    Then the saved runway is printed as verified and the aircraft profile stays unverified

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @handover
  Scenario Outline: Saving unverified preparation data requires acknowledgment
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And the pilot requests to save a handover file
    Then saving is blocked pending acknowledgment of unverified data
    When the pilot acknowledges the unverified data before saving
    Then the saving warning is dismissed

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @handover
  Scenario Outline: A handover file is received as an unreviewed, editable preparation
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And the pilot saves a handover file
    And the pilot changes the baggage load to "0"
    And the pilot opens the saved handover file
    Then the handover is marked unreviewed and not approved
    And the baggage load is "10"
    And the handover evidence is captured as "<width>"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @briefing-pack
  Scenario Outline: The briefing pack downloads as a PDF with the same safety content
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-EBPN"
    And loads two passengers and light baggage
    And adds sufficient fuel for the trip
    And the pilot opens the briefing pack
    And the pilot requests the PDF download of the briefing pack
    Then the PDF download is blocked pending acknowledgment of unverified data
    And the briefing pack evidence is captured as "pdf-<width>"
    When the pilot acknowledges the unverified data for the PDF download
    Then the downloaded PDF does not state "[UNVERIFIED]"
    And the downloaded PDF states "Calculation based on unverified external data. Pilot in Command assumes full responsibility."
    And the downloaded PDF states "NO CERTIFIED AVIATION DEVICE"

    Examples:
      | width |
      | 1440  |
      | 390   |

  @e2e @flight-prep @optional-occupancy
  Scenario Outline: Solo loading retains required crew checks
    When the viewport for occupancy is <width> pixels wide
    And the pilot selects aircraft "D-ECSM"
    And occupant presets exclude baggage and update the front mass
    And the combined front station states that its mass is the total of all occupants
    And the pilot loads the solo configuration
    Then only the draft notice remains for solo loading
    When the pilot empties the required front aggregate
    Then the empty required aggregate warns without naming the optional rear seats
    When the pilot restores solo mass and clears the optional rear input
    Then a missing optional input blocks calculation until explicit zero

    Examples:
      | width |
      | 1280  |
      | 390   |
