const crypto = require('node:crypto');

// SHA-1 is required by Part A, section 5. Randomness comes from randomBytes,
// not from SHA-1 itself. Convert the digest to a six-digit decimal email code.
function generateResetCode() {
  const digest = crypto.createHash('sha1').update(crypto.randomBytes(32)).digest('hex');
  return (BigInt(`0x${digest}`) % 1000000n).toString().padStart(6, '0');
}

function digestToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function matchesToken(token, digest) {
  if (!digest) return false;
  const actual = Buffer.from(digestToken(token), 'hex');
  const expected = Buffer.from(digest, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = { generateResetCode, digestToken, matchesToken };
