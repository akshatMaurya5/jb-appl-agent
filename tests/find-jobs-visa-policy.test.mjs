import test from 'node:test';
import assert from 'node:assert/strict';
import { excludedByProfileTitle, jdVerdict } from '../find-jobs.mjs';

const sponsoredCandidate = {
  sponsorshipRequired: true,
  raw: { job_search: { require_sponsorship_or_worldwide_remote: true } },
};

test('external roles without sponsorship evidence are rejected, even in preferred hubs', () => {
  const result = jdVerdict({ title: 'Backend Engineer', location: 'Berlin, Germany' }, 'Build APIs with Go.', sponsoredCandidate);
  assert.equal(result.ok, false);
  assert.match(result.reason, /no explicit sponsorship/);
});

test('explicit visa sponsorship satisfies the international location policy', () => {
  const result = jdVerdict({ title: 'Backend Engineer', location: 'Berlin, Germany' }, 'We offer visa sponsorship for this role. Build APIs with Go.', sponsoredCandidate);
  assert.equal(result.ok, true);
  assert.equal(result.sponsorshipVerified, true);
});

test('truly worldwide remote roles remain eligible without sponsorship wording', () => {
  const result = jdVerdict({ title: 'Backend Engineer', location: 'Remote — Worldwide' }, 'Work remotely with our team. Build APIs with Go.', sponsoredCandidate);
  assert.equal(result.ok, true);
  assert.equal(result.sponsorshipVerified, true);
});

test('region-restricted remote roles do not count as worldwide remote', () => {
  const result = jdVerdict({ title: 'Backend Engineer', location: 'Remote — EMEA' }, 'Remote across EMEA only.', sponsoredCandidate);
  assert.equal(result.ok, false);
});

test('profile title exclusions reject working-student roles without matching internal roles', () => {
  const profile = { raw: { job_search: { exclude_title_terms: ['Working Student', 'Intern'] } } };
  assert.equal(excludedByProfileTitle({ title: 'Working Student Software Engineer' }, profile), true);
  assert.equal(excludedByProfileTitle({ title: 'Internal Tools Engineer' }, profile), false);
});
