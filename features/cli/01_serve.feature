@core
Feature: Serve with a token and list available tools
  The operator starts git-blinder with a GitHub token.
  Without any perimeter configured, /mcp/root exposes all tools
  available from the token. Plain /mcp is health-only (no tools).

  Scenario: Serve without a token fails with a clear message
    When the operator runs "git-blinder serve"
    Then the command fails
    And the error message says a GitHub token is required

  Scenario: Serve with a token starts the server
    When the operator runs "git-blinder serve --token ghp_test123"
    Then the server starts successfully
    And the output shows the server is listening

  Scenario: Health endpoint shows server status
    Given the server is running
    When the operator requests GET /mcp
    Then the response contains status "running"

  Scenario: POST /mcp does not expose tools
    Given the server is running with a valid GitHub token
    When an MCP client calls tools/list on /mcp
    Then the response status is 405

  Scenario: Ops root lists all available tools from the token
    Given the server is running with a valid GitHub token
    When an MCP client calls tools/list on /mcp/root
    Then the tool list contains the tools available through the token
    And no perimeter filtering is applied
