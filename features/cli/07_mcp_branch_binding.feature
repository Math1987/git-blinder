@core
Feature: MCP branch binding
  The orchestrator picks an allowed branch by connecting to
  /mcp/<id> (default) or /mcp/<id>/<branch>. The agent never
  sees branch discovery tools and cannot override the bound ref.

  Background:
    Given the server is running
    And the repository "acme/platform" with the standard fixture

  Scenario: /mcp/<id> binds to the perimeter default branch
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**"
    And the operator requests GET /mcp/infra
    Then the response contains status "running"
    And the response bound branch is "main"

  Scenario: Allowed branch URL binds that branch
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    And branch "infra-only" is allowed on perimeter "infra"
    When the operator requests GET /mcp/infra/infra-only
    Then the response contains status "running"
    And the response bound branch is "infra-only"
    And the response perimeter id is "infra"

  Scenario: Disallowed branch URL is rejected
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    When the operator requests GET /mcp/infra/infra-only
    Then the response status is 404
    And the error message says the branch is not allowed on the perimeter

  Scenario: Perimeter tools/list hides branch discovery tools
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    When an MCP client calls tools/list on /mcp/infra
    Then the tool list does not contain "list_branches"
    And the tool list does not contain "compare"
    And the tool list contains "get_file"
    And the tool list contains "get_tree"

  Scenario: Bound branch selects file content
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    And branch "infra-only" is allowed on perimeter "infra"
    When an MCP client calls get_file on /mcp/infra with path "infra/aws/a.tf"
    Then the file content contains "aws_vpc"
    And the file content does not contain "infra_only"
    When an MCP client calls get_file on /mcp/infra/infra-only with path "infra/aws/a.tf"
    Then the file content contains "infra_only"
