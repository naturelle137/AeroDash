@sync-off
Feature: Account-free default build
  Scenario: The default build shows no sign-in
    Given the pilot opens AeroDash for the sync-off check
    Then no Settings or sign-in entry exists and the settings address returns home
