// Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { classify } = require('../classify');

test('AI referrers count as AI Search', () => {
  assert.equal(classify({ referrer: 'https://www.perplexity.ai/search?q=agencies' }).channel, 'AI Search');
  assert.equal(classify({ referrer: 'https://chatgpt.com/' }).channel, 'AI Search');
  // gemini.google.com must be AI, not Google search
  assert.equal(classify({ referrer: 'https://gemini.google.com/app' }).channel, 'AI Search');
});

test('ChatGPT utm tag counts as AI Search', () => {
  assert.deepEqual(classify({ utm_source: 'chatgpt.com' }), { channel: 'AI Search', source: 'chatgpt.com' });
});

test('UTM tags win over the referrer', () => {
  const r = classify({ referrer: 'https://www.google.com/', utm_source: 'linkedin', utm_medium: 'social' });
  assert.equal(r.channel, 'Social');
});

test('paid vs organic Google', () => {
  assert.equal(classify({ utm_source: 'google', utm_medium: 'cpc' }).channel, 'Paid Search');
  assert.equal(classify({ referrer: 'https://www.google.ca/' }).channel, 'Organic Search');
});

test('PR medium counts as PR / Earned', () => {
  assert.equal(classify({ utm_source: 'campaign_ai_power_10', utm_medium: 'pr' }).channel, 'PR / Earned');
});

test('no data, or our own site, is Direct', () => {
  assert.equal(classify({}).channel, 'Direct');
  assert.equal(classify({ referrer: 'https://ursaindex.kingursa.com/report' }).channel, 'Direct');
});

test('lookalike domains are not matched by accident', () => {
  // "netflix.com" contains "x.com" as text but is not X/Twitter
  assert.equal(classify({ referrer: 'https://www.netflix.com/' }).channel, 'Referral');
});
