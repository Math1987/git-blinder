@core
Feature: Branch binding for agents
  Agents do not discover or select branches. The orchestrator binds an
  allowlisted branch via the MCP URL. Content on that branch is always
  path-filtered. Branch discovery tools are never exposed.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**"
    And branch "mixed-work" is allowed on perimeter "infra"
    And branch "infra-only" is allowed on perimeter "infra"

  @wip
  Scenario: Default connection binds the default branch
    Given agent A is connected to perimeter "infra" on branch "main"
    When agent A calls tools/list
    Then agent A does not see "list_branches"
    And agent A does not see "compare"

  @wip
  Scenario: Content on a bound mixed branch is still path-filtered
    Given agent A is connected to perimeter "infra" on branch "mixed-work"
    When agent A reads "infra/aws/a.tf"
    Then the content of "infra/aws/a.tf" is returned
    When agent A reads "README.md"
    Then the result is not found

  @wip
  Scenario: Bound branch content differs from the default branch
    Given agent A is connected to perimeter "infra" on branch "infra-only"
    When agent A reads "infra/aws/a.tf"
    Then the content contains "infra_only"

  @wip
  Scenario: Agent cannot override the bound branch through tool arguments
    Given agent A is connected to perimeter "infra" on branch "infra-only"
    When agent A reads "infra/aws/a.tf" requesting ref "main"
    Then the content contains "infra_only"
    And the content does not contain "resource \"aws_vpc\" \"main\""

  @wip
  Scenario: Connection to a non-allowlisted branch is rejected
    Given perimeter "landing" reads "apps/landing/**"
    When an orchestrator connects to perimeter "landing" on branch "infra-only"
    Then the connection is rejected as not found
