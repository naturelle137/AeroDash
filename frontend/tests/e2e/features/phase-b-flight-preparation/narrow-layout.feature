@performance @offline @narrow-layout @advanced-open @local-flight
Feature: Flight preparation fits a narrow viewport
  Synthetic aircraft and obstacle entries test layout only.

  Scenario Outline: Flight preparation and briefing remain reachable offline
    Given the raw POH workflow viewport is <width> by <height>
    And the production app is cached for offline performance
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the browser goes offline for forecast planning
    And the pilot declares an obstacle height "50" "ft" at distance "600" "m" with the runway
    Then the saved obstacle is listed with the runway
    And the narrow preparation layout is reachable
    And the envelope chart and results are fully visible without horizontal scrolling
    And visible text is not clipped
    When the pilot opens the briefing pack
    Then the briefing pack states "50 ft above aerodrome elevation, 600 m beyond the end of TORA"
    And the narrow briefing layout is reachable
    And visible text is not clipped

    Examples:
      | width | height |
      | 320   | 640    |
      | 390   | 844    |
      | 375 | 812  |
      | 768 | 1024 |
      | 1024 | 768  |
      | 1440  | 1000   |

  Scenario Outline: Corrected performance remains visible
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s9"
    And the pilot enters takeoff headwind "-2" kt and slope "1" %
    Then the corrected takeoff distances are "final 267 m for the ground roll"
    And the "performance" layout is fully visible
    And visible text is not clipped

    Examples:
      | width | height |
      | 320 | 640 |
      | 390 | 844 |
      | 375 | 812 |
      | 768 | 1024 |
      | 1024 | 768 |
      | 1440 | 1000 |

  Scenario Outline: Fuel planning remains visible
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot reopens Flight Prep offline
    And the pilot prepares mass, fuel and manual runway performance offline
    Then the "fuel" layout is fully visible
    And visible text is not clipped

    Examples:
      | width | height |
      | 320 | 640 |
      | 390 | 844 |
      | 375 | 812 |
      | 768 | 1024 |
      | 1024 | 768 |
      | 1440 | 1000 |

  Scenario Outline: Weather observations and forecast remain visible
    Given the manual runway viewport is <width> by <height>
    And the fleet holds the synthetic Mass & Balance test aircraft
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-EBPN"
    And a synthetic TAF and METAR are retrieved
    Then the "weather" layout is fully visible
    And visible text is not clipped

    Examples:
      | width | height |
      | 320 | 640 |
      | 390 | 844 |
      | 375 | 812 |
      | 768 | 1024 |
      | 1024 | 768 |
      | 1440 | 1000 |

  Scenario Outline: Manual runway entry remains visible
    Given the manual runway viewport is <width> by <height>
    And the pilot opens Airport
    When the pilot saves runway "TEST" "09" with TORA "2000" "ft", LDA "550" "m", elevation "-12" "ft" and surface "Paved" "Wet"
    Then the "runway" layout is fully visible
    And visible text is not clipped

    Examples:
      | width | height |
      | 320 | 640 |
      | 390 | 844 |
      | 375 | 812 |
      | 768 | 1024 |
      | 1024 | 768 |
      | 1440 | 1000 |

  Scenario Outline: Briefing preview remains visible
    Given the Flight Prep viewport is <width> by <height> and a synthetic aircraft is cached
    When the pilot reopens Flight Prep offline
    And the pilot prepares mass, fuel and manual runway performance offline
    Then the briefing preview contains the offline preparation
    And the "briefing" layout is fully visible
    And visible text is not clipped

    Examples:
      | width | height |
      | 320 | 640 |
      | 390 | 844 |
      | 375 | 812 |
      | 768 | 1024 |
      | 1024 | 768 |
      | 1440 | 1000 |

  Scenario Outline: Electric energy planning remains visible
    Given the fleet holds a synthetic electric and a synthetic combustion test aircraft
    And the pilot uses a screen <width> pixels wide
    And the pilot starts a new flight preparation
    When the pilot selects aircraft "D-TELE"
    Then energy planning is offered without fuel controls
    When the pilot enters a synthetic energy budget
    Then the "energy" layout is fully visible
    And visible text is not clipped

    Examples:
      | width |
      | 320 |
      | 375 |
      | 768 |
      | 1024 |

  Scenario Outline: Correction sources and wind results remain visible
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" declaring type "P208" and maximum mass 650 kg
    And the pilot opens Performance
    And the pilot saves runway "TEST" "27" with TORA "600" "m", LDA "550" "m", elevation "300" "ft" and surface "Grass" "Dry (short grass ≤3 cm)"
    And the pilot sets mass "900" kg and temperature "10" °C for the Test profile
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot selects manual configuration "s4"
    And the pilot saves zero magnetic variation for the runway
    And the pilot assesses correction sources
    Then the "assessment" layout is fully visible
    When the pilot enters runway heading "270", wind from "330" and speed "20" "kt"
    Then the wind components show "Headwind" "10.0 kt" and crosswind "17.4 kt from the right"
    And the "wind" layout is fully visible
    And visible text is not clipped

    Examples:
      | width | height |
      | 320 | 640 |
      | 375 | 812 |
      | 768 | 1024 |
      | 1024 | 768 |
