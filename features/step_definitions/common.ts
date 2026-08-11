import { Given, When, Then } from '@cucumber/cucumber';

// Aspirational agent-level steps for features/01–06 (@wip).
// Wired later; phrases match the final binding + allowlist design.

// ── Background / Setup ──────────────────────────────────────────────

Given(/^perimeter "([^"]*)" grants tools \[([^\]]*)\]$/, function (_name: string, _tools: string) {
  return 'pending';
});

Given('perimeter {string} reads {string} and writes {string}', function (_name: string, _read: string, _write: string) {
  return 'pending';
});

Given('perimeter {string} reads {string}', function (_name: string, _read: string) {
  return 'pending';
});

Given('perimeter {string} writes {string}', function (_name: string, _write: string) {
  return 'pending';
});

Given(/^a perimeter "([^"]*)" with read \[([^\]]*)\] and write \[([^\]]*)\]$/, function (_name: string, _read: string, _write: string) {
  return 'pending';
});

Given('agent {word} is connected to perimeter {string} on branch {string}', function (_agent: string, _perimeter: string, _branch: string) {
  return 'pending';
});

// ── Actions ─────────────────────────────────────────────────────────

When(/^agent ([A-Z]) calls tools\/list$/, function (_agent: string) {
  return 'pending';
});

When('agent {word} calls tool {string}', function (_agent: string, _tool: string) {
  return 'pending';
});

When('agent {word} reads {string}', function (_agent: string, _path: string) {
  return 'pending';
});

When('agent {word} reads {string} requesting ref {string}', function (_agent: string, _path: string, _ref: string) {
  return 'pending';
});

When('agent {word} writes to {string}', function (_agent: string, _path: string) {
  return 'pending';
});

When(/^agent ([A-Z]) pushes files \[([^\]]*)\]$/, function (_agent: string, _files: string) {
  return 'pending';
});

When('agent {word} lists commits', function (_agent: string) {
  return 'pending';
});

When('agent {word} inspects commit {string}', function (_agent: string, _commit: string) {
  return 'pending';
});

When('agent {word} reads {string} at the same time', function (_agent: string, _path: string) {
  return 'pending';
});

When('an orchestrator connects to perimeter {string} on branch {string}', function (_perimeter: string, _branch: string) {
  return 'pending';
});

// ── Assertions ──────────────────────────────────────────────────────

Then(/^agent ([A-Z]) sees exactly \[([^\]]*)\]$/, function (_agent: string, _tools: string) {
  return 'pending';
});

Then('agent {word} does not see {string}', function (_agent: string, _tool: string) {
  return 'pending';
});

Then('the error says {string}', function (_msg: string) {
  return 'pending';
});

Then('the error does not say {string}', function (_msg: string) {
  return 'pending';
});

Then('the content of {string} is returned', function (_path: string) {
  return 'pending';
});

Then('the content contains {string}', function (_snippet: string) {
  return 'pending';
});

Then('the content does not contain {string}', function (_snippet: string) {
  return 'pending';
});

Then('the result is not found', function () {
  return 'pending';
});

Then('the upstream GitHub was not called', function () {
  return 'pending';
});

Then('the write is rejected with an explicit error', function () {
  return 'pending';
});

Then('the write succeeds', function () {
  return 'pending';
});

Then('the upstream GitHub received the write on branch {string}', function (_branch: string) {
  return 'pending';
});

Then('the push is rejected with an explicit error', function () {
  return 'pending';
});

Then('commit {string} is not in the list', function (_commit: string) {
  return 'pending';
});

Then('commit {string} is in the list', function (_commit: string) {
  return 'pending';
});

Then('the file {string} is listed', function (_file: string) {
  return 'pending';
});

Then('the file {string} is not listed', function (_file: string) {
  return 'pending';
});

Then('the result includes {string} equal to {int}', function (_key: string, _val: number) {
  return 'pending';
});

Then('no omitted path name is present in the result', function () {
  return 'pending';
});

Then('the total count reflects only the visible commits', function () {
  return 'pending';
});

Then('both connections are active simultaneously', function () {
  return 'pending';
});

Then('agent {word} receives the content of {string}', function (_agent: string, _path: string) {
  return 'pending';
});

Then('agent {word} cannot see {string}', function (_agent: string, _path: string) {
  return 'pending';
});

Then('the connection is rejected as not found', function () {
  return 'pending';
});
