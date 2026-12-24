const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Core = require('../js/core.js');

test('sha1 matches node:crypto around the block boundaries', () => {
  for (const length of [0, 1, 55, 56, 63, 64, 65, 200]) {
    const bytes = Array.from({ length }, (_, i) => (i * 37) % 256);
    assert.equal(Buffer.from(Core.sha1(bytes)).toString('hex'),
      crypto.createHash('sha1').update(Buffer.from(bytes)).digest('hex'), `length ${length}`);
  }
});

test('hotp reproduces the RFC 6238 SHA-1 test vectors', () => {
  const vectors = [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'],
    [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']];
  for (const [seconds, expected] of vectors) {
    assert.equal(Core.hotp('12345678901234567890', Core.tokenStep(seconds * 1000), 8), expected);
  }
});

test('station tokens roll every 30 seconds and expire one step later', () => {
  const start = 1800000000000; // on a 30-second boundary
  const token = Core.stationToken(start);
  assert.match(token, /^CKT-\d{4}-VLG$/);
  assert.equal(Core.stationToken(start + 29999), token);
  assert.notEqual(Core.stationToken(start + 30000), token);
  assert.equal(Core.tokenSecondsLeft(start), 30);
  assert.equal(Core.tokenSecondsLeft(start + 29999), 1);

  assert.ok(Core.isTokenValid(token, start));
  assert.ok(Core.isTokenValid(token, start + 59999));
  assert.ok(!Core.isTokenValid(token, start + 60000));
  assert.ok(!Core.isTokenValid(token, start, 'another key'));
  assert.ok(!Core.isTokenValid('ANYTHING', start));
});

test('distanceMeters is the great-circle distance', () => {
  const site = { lat: 12.9249, lng: 77.6749 };
  assert.equal(Core.distanceMeters(site, site), 0);
  // One degree of latitude is R * pi / 180
  assert.ok(Math.abs(Core.distanceMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) - 111194.93) < 0.1);
  // Longitude shrinks with cos(latitude)
  assert.ok(Math.abs(Core.distanceMeters({ lat: 60, lng: 0 }, { lat: 60, lng: 1 }) - 55595) < 10);
});

test('sessionHours rounds to 0.1 h and stays between 0 and 10', () => {
  const hour = 3600000;
  assert.equal(Core.sessionHours(0, 3.75 * hour), 3.8);
  assert.equal(Core.sessionHours(0, 60000), 0);
  assert.equal(Core.sessionHours(hour, 0), 0);
  assert.equal(Core.sessionHours(0, 48 * hour), 10);
});

test('dates and times are local', () => {
  const early = new Date(2026, 10, 3, 0, 5);
  assert.equal(Core.localDate(early), '2026-11-03');
  assert.equal(Core.clockTime(early), '12:05 AM');
  assert.equal(Core.clockTime(new Date(2026, 10, 3, 14, 30)), '02:30 PM');
});

test('escapeHtml neutralises markup and quotes', () => {
  assert.equal(Core.escapeHtml(`<img src=x onerror="a('b')">&`),
    '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  assert.equal(Core.escapeHtml(null), '');
});

test('toCsv quotes text, keeps numbers and defuses formulas', () => {
  assert.equal(Core.toCsv([['a "b", c', 4.5, 'line 1\nline 2'], ['=HYPERLINK("x")', -2, undefined]]),
    '"a ""b"", c",4.5,"line 1\nline 2"\r\n"\'=HYPERLINK(""x"")",-2,""');
});

// Checked against segno 1.6.6: version 1, level Q, alphanumeric mode, same mask.
const EXPECTED_QR = [
  '111111101001001111111',
  '100000101111001000001',
  '101110101001101011101',
  '101110101011001011101',
  '101110101000101011101',
  '100000100000101000001',
  '111111101010101111111',
  '000000001001100000000',
  '011010110010101011111',
  '011000001000011011110',
  '010111101111101110001',
  '111000011010010101101',
  '111001100111100110101',
  '000000001111110000011',
  '111111101011101110101',
  '100000100011010010011',
  '101110101100101100011',
  '101110100100001100010',
  '101110101100100111101',
  '100000101110001010111',
  '111111100110101000101'
];

test('qrMatrix encodes a station token', () => {
  assert.deepEqual(Core.qrMatrix('CKT-9281-VLG').map(row => row.join('')), EXPECTED_QR);
  assert.notDeepEqual(Core.qrMatrix('CKT-9282-VLG'), Core.qrMatrix('CKT-9281-VLG'));
});

test('qrMatrix rejects text that does not fit', () => {
  for (const text of ['', 'lowercase', 'A'.repeat(17)]) assert.throws(() => Core.qrMatrix(text), RangeError);
});
