@core
Feature: List repository branches from the CLI
  The operator inspects branches through the global CLI against a running
  server. Branch selection for agents comes later; this command only
  surfaces what exists on GitHub.

  Background:
    Given the server is running
    And the repository "acme/platform" with the standard fixture

  Scenario: List branches of a known repository
    When the operator lists branches for repo "acme/platform"
    Then the branch list contains "main"
    And the branch list contains "infra-only"
    And the branch list contains "landing-only"
    And the branch list contains "mixed-work"
    And the default branch is "main"

  Scenario: List branches of an unknown repository fails
    When the operator lists branches for repo "acme/missing"
    Then the command fails
    And the error message says the repository was not found
