@core
Feature: Filtered commit history for agents
  On a bound branch, list_commits uses a GitHub path prefix derived from
  the perimeter read globs. get_commit filters that one commit's files.
  Purely out-of-scope commits are absent / not found. Mixed commits show
  only in-scope files plus an opaque omitted_count.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**"
    And branch "mixed-work" is allowed on perimeter "infra"

  @wip
  Scenario: Purely out-of-scope commit is absent from the list
    Given agent A is connected to perimeter "infra" on branch "mixed-work"
    When agent A lists commits
    Then commit "c-pure-out" is not in the list
    And commit "c-mixed" is in the list
    And commit "c-infra" is in the list

  @wip
  Scenario: Mixed commit shows only in-scope files
    Given agent A is connected to perimeter "infra" on branch "mixed-work"
    When agent A inspects commit "c-mixed"
    Then the file "infra/aws/a.tf" is listed
    And the file "README.md" is not listed

  @wip
  Scenario: Mixed commit carries an opaque omitted marker
    Given agent A is connected to perimeter "infra" on branch "mixed-work"
    When agent A inspects commit "c-mixed"
    Then the result includes "omitted_count" equal to 1
    And no omitted path name is present in the result

  @wip
  Scenario: Purely out-of-scope commit inspect is not found
    Given agent A is connected to perimeter "infra" on branch "mixed-work"
    When agent A inspects commit "c-pure-out"
    Then the result is not found

  @wip
  Scenario: Counters reflect only the visible commits
    Given agent A is connected to perimeter "infra" on branch "mixed-work"
    When agent A lists commits
    Then the total count reflects only the visible commits
