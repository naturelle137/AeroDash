@flight-prep @decision-view @advanced-open
Feature: Flight Prep opens on the answers once the flight is complete
  Synthetic aircraft verify software wiring only, not operational performance.

  @e2e @local-flight
  Scenario Outline: A complete flight reloads onto the three answers
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "headwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "10" kt and slope "0" %
    And the pilot enters landing headwind "10" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot reloads Flight Prep
    Then the load, fuel and runway answers are in the first viewport
    And the opening view evidence is captured as "complete-<width>"
    When the pilot chooses to edit the flight
    Then the Flight step is in the first viewport

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @local-flight
  Scenario Outline: An incomplete flight reloads onto the Flight step
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "headwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot reloads Flight Prep
    Then the Flight step is in the first viewport
    And the opening view evidence is captured as "incomplete-<width>"

    Examples:
      | width | height |
      | 1440  | 1000   |
      | 390   | 844    |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight with a correction missing from the profile reloads onto its answers
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then the opening view evidence is captured as "cross-country-<code>-<width>"
    And the load and fuel answers and the tightest pair of each leg are in the first viewport
    And every condition note is one line without the pressure altitude derivation

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | English  | en   |
      | 390   | Deutsch  | de   |

  @e2e @REQ-UI-098
  Scenario Outline: A failing alternate pair of a cross-country flight is on the first screen
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot enters alternate "LOWI" with level runways "08" and "26", LDA "200" m each, "5" kg alternate fuel
    And the pilot enters alternate wind from "260" degrees true at "4" kt with QNH "1009" and "12" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And every condition note is one line without the pressure altitude derivation
    And the opening view evidence is captured as "alternate-<code>-<width>"
    When the pilot opens the briefing pack in "<language>"
    Then the briefing appendix states how each pressure altitude was derived in "<language>"

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | English  | en   |
      | 390   | Deutsch  | de   |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight above its maximum takeoff mass reloads onto the failing mass pair
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "400" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot enters alternate "LOWI" with level runways "08" and "26", LDA "600" m each, "5" kg alternate fuel
    And the pilot enters alternate wind from "260" degrees true at "4" kt with QNH "1009" and "12" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the centre of gravity answers are withheld for the mass
    And the opening view evidence is captured as "overweight-<code>-<width>"
    And the runway answers in "<language>" wait for a loading within limits

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | English  | en   |
      | 390   | Deutsch  | de   |
      | 1440  | Deutsch  | de   |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight without alternate above its maximum takeoff mass reloads onto the failing mass pair
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "400" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the centre of gravity answers are withheld for the mass
    And the opening view evidence is captured as "overweight-no-alternate-<code>-<width>"
    And the runway answers in "<language>" wait for a loading within limits

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | English  | en   |
      | 390   | Deutsch  | de   |
      | 1440  | Deutsch  | de   |

  @e2e @REQ-UI-098 @local-flight
  Scenario Outline: A local flight above its maximum takeoff mass reloads onto the failing mass pair
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "400" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters landing headwind "0" kt and slope "0" %
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the centre of gravity answers are withheld for the mass
    And the opening view evidence is captured as "overweight-local-<code>-<width>"
    And the runway answers in "<language>" wait for a loading within limits

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | English  | en   |
      | 390   | Deutsch  | de   |
      | 1440  | Deutsch  | de   |

  @e2e @REQ-UI-098
  Scenario: An overweight flight without trip fuel reloads onto the Flight step
    Given the raw POH workflow viewport is 390 by 844
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "400" kg payload and "40" kg fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters landing headwind "0" kt and slope "0" %
    And the pilot reloads Flight Prep
    Then the Flight step is in the first viewport

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight loaded behind its centre of gravity limit reloads onto the failing pair
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station far aft
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot enters alternate "LOWI" with level runways "08" and "26", LDA "600" m each, "5" kg alternate fuel
    And the pilot enters alternate wind from "260" degrees true at "4" kt with QNH "1009" and "12" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the opening view evidence is captured as "aft-cg-<code>-<width>"
    And the runway answers in "<language>" wait for a loading within limits

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | English  | en   |
      | 390   | Deutsch  | de   |

  @e2e @REQ-UI-098
  Scenario: An overweight cross-country flight with an open weather input reloads onto the Flight step
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "400" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot enters alternate "LOWI" with level runways "08" and "26", LDA "600" m each, "5" kg alternate fuel
    And the pilot views Flight Preparation 390 pixels wide
    And the pilot reloads Flight Prep
    Then the Flight step is in the first viewport

  @e2e @REQ-UI-098
  Scenario: German condition notes of contaminated runways stay on one line
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with the accepted manual excerpt reachable
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level "slush" runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "12.6" kt with QNH "1013" and "-12" °C
    And the pilot enters alternate "LOWI" with level "standing-water" runways "08" and "26", LDA "600" m each, "5" kg alternate fuel
    And the pilot enters alternate wind from "260" degrees true at "12.6" kt with QNH "1009" and "-12" °C
    And the pilot views Flight Preparation 390 pixels wide
    And the pilot uses Flight Prep in "Deutsch"
    And the pilot reloads Flight Prep
    Then every condition note is one line without the pressure altitude derivation
    And the opening view evidence is captured as "contaminated-de-390"

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight with a station loaded beyond its limit reloads onto its answers
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a "station" limit of 54 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "60" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the opening view evidence is captured as "station-<code>-<width>"
    And the load answer names "Synthetic payload" against "max. <max>"
    And the runway answers in "<language>" wait for a loading within limits
    And briefing pack page one in "<language>" repeats that wording

    Examples:
      | width | language | code | max     |
      | 1440  | English  | en   | 54.0 kg |
      | 390   | English  | en   | 54.0 kg |
      | 390   | Deutsch  | de   | 54,0 kg |
      | 1440  | Deutsch  | de   | 54,0 kg |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight with a zero fuel mass above its maximum reloads onto its answers
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a "zero fuel mass" limit of 500 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the opening view evidence is captured as "mzfm-<code>-<width>"
    And the load answer names "<label>" against "MZFM <max>"
    And the runway answers in "<language>" wait for a loading within limits
    And briefing pack page one in "<language>" repeats that wording

    Examples:
      | width | language | code | label                 | max      |
      | 1440  | English  | en   | Zero fuel mass        | 500.0 kg |
      | 390   | Deutsch  | de   | Masse ohne Kraftstoff | 500,0 kg |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight with a landing mass above its maximum reloads onto its answers
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a "landing mass" limit of 500 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the opening view evidence is captured as "mlm-<code>-<width>"

    Examples:
      | width | language | code |
      | 1440  | English  | en   |
      | 390   | Deutsch  | de   |

  @e2e @REQ-UI-098 @local-flight
  Scenario Outline: A takeoff roll withheld for a correction the profile lacks does not keep the flight from its answers
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "uphill slope on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot states a TODA of "2100" m for that runway
    And the pilot enters takeoff headwind "0" kt and slope "1" %
    And the pilot enters landing headwind "0" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then the decision view reads the takeoff roll as "<roll>"
    And the load and fuel answers and the tightest pair of each leg are in the first viewport
    And the opening view evidence is captured as "uphill-roll-<code>-<width>"

    Examples:
      | width | height | language | code | roll                           |
      | 1440  | 1000   | English  | en   | ground roll (aircraft profile) |
      | 390   | 844    | English  | en   | ground roll (aircraft profile) |
      | 1440  | 1000   | Deutsch  | de   | Rollstrecke (Flugzeugprofil)   |
      | 390   | 844    | Deutsch  | de   | Rollstrecke (Flugzeugprofil)   |

  @e2e @REQ-UI-098 @local-flight
  Scenario Outline: A landing roll withheld for a correction the profile lacks does not keep the flight from its answers
    Given the raw POH workflow viewport is <width> by <height>
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station, a fuel tank and a "tailwind on the total distance" correction
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot states a TODA of "2100" m for that runway
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters landing headwind "-3" kt and slope "0" %
    And the pilot loads "80" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then the decision view reads the landing roll as missing "<roll>"
    And the load and fuel answers and the tightest pair of each leg are in the first viewport
    And the opening view evidence is captured as "landing-roll-<code>-<width>"

    Examples:
      | width | height | language | code | roll                           |
      | 1440  | 1000   | English  | en   | ground roll (aircraft profile) |
      | 390   | 844    | Deutsch  | de   | Rollstrecke (Flugzeugprofil)   |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight with an alternate and a landing mass above its maximum reloads onto its answers
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a "landing mass" limit of 500 kg
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot enters alternate "LOWI" with level runways "08" and "26", LDA "600" m each, "5" kg alternate fuel
    And the pilot enters alternate wind from "260" degrees true at "4" kt with QNH "1009" and "12" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the opening view evidence is captured as "mlm-alternate-<code>-<width>"

    Examples:
      | width | language | code |
      | 390   | English  | en   |
      | 1440  | Deutsch  | de   |

  @e2e @REQ-UI-098
  Scenario Outline: A cross-country flight without alternate loaded behind its centre of gravity limit reloads onto the failing pair
    Given the raw POH workflow viewport is 1440 by 1000
    When I import and verify a synthetic POH profile for registration "D-EBPN" with a payload station far aft
    And the pilot selects the imported aircraft "D-EBPN" in Flight Prep
    And the pilot loads "100" kg payload and "40" kg fuel and plans "5" kg trip fuel
    And the pilot enters pressure altitude "1000" ft directly
    And the pilot sets temperature "10" °C in Flight Prep
    And the pilot saves runway "TEST" "27" with TORA "2000" "m", LDA "550" "m", elevation "300" "ft" and surface "Paved" "Dry"
    And the pilot enters takeoff headwind "0" kt and slope "0" %
    And the pilot enters destination "EDXB" with level runways "05" and "23", LDA "600" m each
    And the pilot enters destination wind from "050" degrees true at "7" kt with QNH "1013" and "15" °C
    And the pilot views Flight Preparation <width> pixels wide
    And the pilot uses Flight Prep in "<language>"
    And the pilot reloads Flight Prep
    Then a failing pair is in the first viewport
    And the opening view evidence is captured as "aft-cg-no-alternate-<code>-<width>"
    And the runway answers in "<language>" wait for a loading within limits

    Examples:
      | width | language | code |
      | 390   | English  | en   |
      | 1440  | Deutsch  | de   |
