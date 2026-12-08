import test from 'node:test';
import assert from 'node:assert/strict';
import { buildXrayQueries, expandXrayTargets, parseXrayUrl } from '../lib/xray-discovery.mjs';

test('buildXrayQueries covers all 5 ATS hosts and both crypto and non-crypto tracks', () => {
  const queries = buildXrayQueries({ locationMode: 'outside-india', track: 'both', keywords: ['Kafka'] });
  assert.equal(queries.length, 10);
  const nonCrypto = queries.filter(q => q.track === 'non-crypto');
  const crypto = queries.filter(q => q.track === 'crypto');
  assert.equal(nonCrypto.length, 5);
  assert.equal(crypto.length, 5);
  for (const host of ['job-boards.greenhouse.io', 'jobs.ashbyhq.com', 'jobs.lever.co', 'myworkdayjobs.com', 'jobs.smartrecruiters.com']) {
    assert.ok(nonCrypto.some(q => q.site === host && q.query.includes(`site:${host}`)));
    assert.ok(crypto.some(q => q.site === host && q.query.includes(`site:${host}`)));
  }
  assert.ok(nonCrypto[0].query.includes('"Kafka"'));
  assert.ok(crypto[0].query.includes('"web3"'));
});

test('buildXrayQueries targets India hubs when locationMode is india', () => {
  const queries = buildXrayQueries({ locationMode: 'india', track: 'non-crypto' });
  assert.equal(queries.length, 5);
  assert.ok(queries.every(q => q.query.includes('"Bengaluru"') && q.query.includes('"India"')));
});

test('parseXrayUrl distinguishes job URLs vs board roots across all 5 ATS domains', () => {
  assert.deepEqual(parseXrayUrl('https://job-boards.greenhouse.io/superapp/jobs/8829724002'), {
    ats: 'Greenhouse',
    isEu: false,
    slug: 'superapp',
    jobId: '8829724002',
    isBoardRoot: false,
    url: 'https://job-boards.greenhouse.io/superapp/jobs/8829724002',
  });
  assert.equal(parseXrayUrl('https://jobs.ashbyhq.com/aiprise')?.isBoardRoot, true);
  assert.equal(parseXrayUrl('https://jobs.lever.co/acme/abc-123')?.jobId, 'abc-123');
  assert.equal(parseXrayUrl('https://jobs.smartrecruiters.com/Experian/744000165175779')?.ats, 'SmartRecruiters');
  assert.equal(parseXrayUrl('https://cisco.wd5.myworkdayjobs.com/Cisco_Careers')?.isBoardRoot, true);
  assert.equal(parseXrayUrl('https://cisco.wd5.myworkdayjobs.com/en-US/Cisco_Careers/job/Bangalore/SWE_R123')?.isBoardRoot, false);
});

test('expandXrayTargets expands board roots, rejects closed URLs, and tags discoveryMethod', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const fakeFetch = async (url) => {
    if (url.includes('boards-api.greenhouse.io/v1/boards/superapp/jobs')) {
      return {
        ok: true,
        async json() {
          return {
            jobs: [
              { id: 101, title: 'Backend Engineer (Go)', location: { name: 'Bengaluru, India' }, first_published: today, absolute_url: 'https://job-boards.greenhouse.io/superapp/jobs/101' },
              { id: 102, title: 'Account Executive', location: { name: 'Bengaluru, India' }, first_published: today, absolute_url: 'https://job-boards.greenhouse.io/superapp/jobs/102' },
              { id: 103, title: 'Old Backend Engineer', location: { name: 'Bengaluru, India' }, first_published: '2025-01-01', absolute_url: 'https://job-boards.greenhouse.io/superapp/jobs/103' },
            ],
          };
        },
      };
    }
    if (url.includes('boards-api.greenhouse.io/v1/boards/gitlab/jobs')) {
      return { ok: true, async json() { return { jobs: [] }; } };
    }
    return { ok: false, status: 404 };
  };

  const result = await expandXrayTargets(
    [
      'https://job-boards.greenhouse.io/superapp',
      'https://job-boards.greenhouse.io/gitlab/jobs/999999999',
    ],
    {
      sinceDays: 14,
      fetchFn: fakeFetch,
      passesTitleFilter: title => /backend|software/i.test(title),
    },
  );

  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].url, 'https://job-boards.greenhouse.io/superapp/jobs/101');
  assert.equal(result.entries[0].discoveryMethod, 'xray');
  assert.equal(result.dropped.length, 1);
  assert.match(result.dropped[0].reason, /closed or missing/i);
});
