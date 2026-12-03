// classify.js
// Turns raw tracking data (referrer + UTM tags) into one clean "channel".
//
// Why: raw data is messy. "https://www.linkedin.com/feed", "lnkd.in" and
// utm_source=LinkedIn all mean the same thing. Reports need one label.

// Names we look for inside a hostname or a utm_source value.
const AI_NAMES = ['chatgpt', 'openai', 'perplexity', 'gemini', 'claude', 'copilot'];
const SOCIAL_NAMES = ['linkedin', 'lnkd', 'instagram', 'facebook', 'fb', 'twitter', 'x', 't', 'tiktok', 'threads', 'reddit', 'youtube'];
const SEARCH_NAMES = ['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia'];

// utm_medium values that tell us the type of traffic directly.
const PAID_MEDIUMS = ['cpc', 'ppc', 'paid', 'paid_search', 'paidsearch', 'sem'];
const SOCIAL_MEDIUMS = ['social', 'organic_social', 'paid_social'];
const PR_MEDIUMS = ['pr', 'earned', 'press', 'podcast'];
const EMAIL_MEDIUMS = ['email', 'newsletter'];

// Our own sites. A referrer from here means "moved between our pages",
// not a new source.
const OWN_DOMAIN = 'kingursa.com';

// Split "https://www.perplexity.ai/search" or "chatgpt.com" into name parts:
// ["perplexity", "ai"], ["chatgpt", "com"].
function nameParts(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('.')
    .filter((p) => p && p !== 'www');
}

function hasAny(parts, names) {
  return parts.some((p) => names.includes(p));
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isOwnSite(host) {
  return host === OWN_DOMAIN || host.endsWith('.' + OWN_DOMAIN) || host === 'localhost' || host === '127.0.0.1';
}

function result(channel, source) {
  return { channel, source };
}

/**
 * @param {object} t  { referrer, utm_source, utm_medium }
 * @returns {{channel: string, source: string}}
 */
function classify(t = {}) {
  const utmSource = String(t.utm_source || '').trim().toLowerCase();
  const utmMedium = String(t.utm_medium || '').trim().toLowerCase();

  // 1) UTM tags win: someone tagged the link on purpose, so trust it.
  if (utmSource) {
    const parts = nameParts(utmSource);
    // Checked first: ChatGPT adds utm_source=chatgpt.com to links it shows.
    if (hasAny(parts, AI_NAMES)) return result('AI Search', utmSource);
    if (PAID_MEDIUMS.includes(utmMedium)) return result('Paid Search', utmSource);
    if (EMAIL_MEDIUMS.includes(utmMedium)) return result('Email', utmSource);
    if (PR_MEDIUMS.includes(utmMedium)) return result('PR / Earned', utmSource);
    if (SOCIAL_MEDIUMS.includes(utmMedium) || hasAny(parts, SOCIAL_NAMES)) return result('Social', utmSource);
    if (hasAny(parts, SEARCH_NAMES)) return result('Organic Search', utmSource);
    return result('Referral', utmSource);
  }

  // 2) No tags: fall back to the referrer the browser gave us.
  const host = hostOf(t.referrer);
  if (!host || isOwnSite(host)) return result('Direct', '(none)');

  const parts = nameParts(host);
  // AI before search, so gemini.google.com counts as AI, not Google.
  if (hasAny(parts, AI_NAMES)) return result('AI Search', host);
  if (hasAny(parts, SOCIAL_NAMES)) return result('Social', host);
  if (hasAny(parts, SEARCH_NAMES)) return result('Organic Search', host);
  return result('Referral', host);
}

const CHANNELS = ['AI Search', 'Organic Search', 'Paid Search', 'Social', 'PR / Earned', 'Email', 'Referral', 'Direct'];

module.exports = { classify, CHANNELS };
