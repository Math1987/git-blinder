@core
Feature: Commit and PR history filtering
  Commits and PRs are filtered per perimeter. Purely out-of-scope commits
  are absent. Mixed commits show only in-scope files plus an opaque
  omitted marker — never the names of omitted paths.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**"
    And branch "mixed-work" has commits [C-pure-out, C-mixed]

  @wip
  Scenario: Purely out-of-scope commit is absent
    Given agent A is connected to perimeter "infra"
    When agent A lists commits on branch "mixed-work"
    Then commit "C-pure-out" is not in the list

  @wip
  Scenario: Mixed commit shows only in-scope files
    Given agent A is connected to perimeter "infra"
    When agent A inspects commit "C-mixed"
    Then the file "infra/aws/a.tf" is listed
    And the file "README.md" is not listed

  @wip
  Scenario: Mixed commit carries an opaque omitted marker
    Given agent A is connected to perimeter "infra"
    When agent A inspects commit "C-mixed"
    Then the result includes "omitted_count" equal to 1
    And no omitted path name is present in the result

  @wip
  Scenario: Counters are recalculated on the visible subset
    Given agent A is connected to perimeter "infra"
    When agent A lists commits on branch "mixed-work"
    Then the total count reflects only the visible commits
