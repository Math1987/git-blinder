@concurrency
Feature: Concurrent agents on the same process
  Multiple agents connected to different perimeter URLs work in parallel
  through the same git-blinder-mcp process without any cross-leak.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**" and writes "infra/aws/**"
    And perimeter "landing" reads "apps/landing/**" and writes "apps/landing/**"

  @wip
  Scenario: Both agents connected at the same time
    Given agent A is connected to perimeter "infra" on branch "main"
    And agent B is connected to perimeter "landing" on branch "main"
    Then both connections are active simultaneously

  @wip
  Scenario: Parallel reads return each agent's own content
    Given agent A is connected to perimeter "infra" on branch "main"
    And agent B is connected to perimeter "landing" on branch "main"
    When agent A reads "infra/aws/a.tf"
    And agent B reads "apps/landing/page.tsx" at the same time
    Then agent A receives the content of "infra/aws/a.tf"
    And agent B receives the content of "apps/landing/page.tsx"

  @wip
  Scenario: No cross-leak between perimeters
    Given agent A is connected to perimeter "infra" on branch "main"
    And agent B is connected to perimeter "landing" on branch "main"
    When agent A writes to "infra/aws/a.tf"
    Then agent B cannot see "infra/aws/a.tf"
    And agent A cannot see "apps/landing/page.tsx"
