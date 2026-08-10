@core
Feature: List repositories from the CLI
  The operator inspects repositories available through the GitHub token
  via the global CLI against a running server.

  Background:
    Given the server is running
    And the repository "acme/platform" with the standard fixture

  Scenario: List repositories visible to the token
    When the operator lists repositories
    Then the repository list contains "acme/platform"
    And the repository list contains "acme/docs"
