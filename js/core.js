/**
 * CivicTrack - Verification Core
 * Pure functions with no DOM access: rolling tokens, geofence distance, QR
 * matrix, service-hour arithmetic, escaping and CSV. Loaded as a plain script
 * in the browser (window.CivicTrackCore) and with require() in the tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CivicTrackCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // -----------------------------------------------------------
  // Rolling station token (RFC 6238 time steps, HMAC-SHA-1)
  // -----------------------------------------------------------

  const TOKEN_STEP_SECONDS = 30;

  // Demo key. It ships to every browser, so it proves nothing about who made
  // a token. A real deployment has to keep one key per site on a server and
  // verify tokens there.
  const DEMO_STATION_KEY = 'civictrack-demo-station-key';

  const utf8 = (text) => Array.from(new TextEncoder().encode(text));

  // SHA-1 is written out because crypto.subtle is async and is missing on
  // plain-http LAN addresses.
  function sha1(bytes) {
    const rotl = (x, n) => (x << n) | (x >>> (32 - n));
    const msg = [...bytes, 0x80];
    while (msg.length % 64 !== 56) msg.push(0);
    const bitLength = bytes.length * 8;
    msg.push(0, 0, 0, Math.floor(bitLength / 2 ** 32),
      (bitLength >>> 24) & 255, (bitLength >>> 16) & 255, (bitLength >>> 8) & 255, bitLength & 255);

    const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    for (let offset = 0; offset < msg.length; offset += 64) {
      const w = [];
      for (let i = 0; i < 16; i++) {
        const j = offset + i * 4;
        w[i] = (msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3];
      }
      for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);

      let [a, b, c, d, e] = h;
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const next = (rotl(a, 5) + f + e + k + w[i]) | 0;
        e = d; d = c; c = rotl(b, 30); b = a; a = next;
      }
      [a, b, c, d, e].forEach((value, i) => { h[i] = (h[i] + value) | 0; });
    }
    return h.flatMap(word => [(word >>> 24) & 255, (word >>> 16) & 255, (word >>> 8) & 255, word & 255]);
  }

  function hmacSha1(keyBytes, messageBytes) {
    const key = keyBytes.length > 64 ? sha1(keyBytes) : [...keyBytes];
    while (key.length < 64) key.push(0);
    const inner = sha1([...key.map(b => b ^ 0x36), ...messageBytes]);
    return sha1([...key.map(b => b ^ 0x5c), ...inner]);
  }

  function hotp(key, counter, digits) {
    const message = [];
    for (let i = 7, rest = counter; i >= 0; i--, rest = Math.floor(rest / 256)) message[i] = rest % 256;
    const mac = hmacSha1(utf8(key), message);
    const at = mac[19] & 0x0f;
    const binary = ((mac[at] & 0x7f) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3];
    return String(binary % 10 ** digits).padStart(digits, '0');
  }

  const tokenStep = (nowMs) => Math.floor(nowMs / 1000 / TOKEN_STEP_SECONDS);

  const tokenForStep = (step, key) => `CKT-${hotp(key, step, 4)}-VLG`;

  function stationToken(nowMs, key = DEMO_STATION_KEY) {
    return tokenForStep(tokenStep(nowMs), key);
  }

  function tokenSecondsLeft(nowMs) {
    return TOKEN_STEP_SECONDS - (Math.floor(nowMs / 1000) % TOKEN_STEP_SECONDS);
  }

  // The previous step is still accepted (RFC 6238, section 5.2), so a code
  // scanned just before it rolls over does not fail.
  function isTokenValid(token, nowMs, key = DEMO_STATION_KEY) {
    const step = tokenStep(nowMs);
    return token === tokenForStep(step, key) || token === tokenForStep(step - 1, key);
  }

  // -----------------------------------------------------------
  // Geofence
  // -----------------------------------------------------------

  const EARTH_RADIUS_METERS = 6371000;

  /** Haversine distance in metres between two { lat, lng } points. */
  function distanceMeters(a, b) {
    const rad = (deg) => (deg * Math.PI) / 180;
    const h = Math.sin(rad(a.lat - b.lat) / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(a.lng - b.lng) / 2) ** 2;
    return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // -----------------------------------------------------------
  // Service hours, dates and times
  // -----------------------------------------------------------

  const MAX_SESSION_HOURS = 10;

  const roundHours = (hours) => Math.round(hours * 10) / 10;

  /** Hours between two timestamps, to 0.1 h, limited to one 10-hour field day. */
  function sessionHours(startMs, endMs) {
    const hours = (endMs - startMs) / 3600000;
    return roundHours(Math.min(MAX_SESSION_HOURS, Math.max(0, hours)));
  }

  const pad = (n) => String(n).padStart(2, '0');

  /** YYYY-MM-DD in local time. toISOString() would give the UTC day. */
  function localDate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /** "09:05 AM" in local time. */
  function clockTime(date) {
    const hours = date.getHours();
    return `${pad(hours % 12 || 12)}:${pad(date.getMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
  }

  // -----------------------------------------------------------
  // Output escaping
  // -----------------------------------------------------------

  const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => HTML_ENTITIES[c]);
  }

  /**
   * RFC 4180 CSV. Text starting with = + - @ gets a leading apostrophe so that
   * spreadsheet programs do not run it as a formula.
   */
  function toCsv(rows) {
    const cell = (value) => {
      if (typeof value === 'number') return String(value);
      const text = String(value ?? '');
      return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
    };
    return rows.map(row => row.map(cell).join(',')).join('\r\n');
  }

  // -----------------------------------------------------------
  // QR code: version 1 (21x21), level Q, alphanumeric mode.
  // Holds up to 16 characters, which covers "CKT-1234-VLG".
  // -----------------------------------------------------------

  const QR_SIZE = 21;
  const QR_ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const QR_DATA_BYTES = 13;
  const QR_EC_BYTES = 13;

  function qrDataBytes(text) {
    let bits = '0010' + text.length.toString(2).padStart(9, '0');
    for (let i = 0; i < text.length; i += 2) {
      const first = QR_ALPHANUMERIC.indexOf(text[i]);
      if (i + 1 < text.length) {
        const pair = first * 45 + QR_ALPHANUMERIC.indexOf(text[i + 1]);
        bits += pair.toString(2).padStart(11, '0');
      } else {
        bits += first.toString(2).padStart(6, '0');
      }
    }
    bits = bits.padEnd(Math.min(bits.length + 4, QR_DATA_BYTES * 8), '0');
    bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
    const bytes = bits.match(/.{8}/g).map(b => parseInt(b, 2));
    for (let i = 0; bytes.length < QR_DATA_BYTES; i++) bytes.push(i % 2 ? 0x11 : 0xec);
    return bytes;
  }

  function gfMultiply(a, b) {
    let product = 0;
    for (; b; b >>= 1) {
      if (b & 1) product ^= a;
      a = (a << 1) ^ (a & 0x80 ? 0x11d : 0);
    }
    return product;
  }

  function reedSolomon(data, count) {
    let generator = [1];
    for (let i = 0, power = 1; i < count; i++, power = gfMultiply(power, 2)) {
      const next = [...generator, 0];
      generator.forEach((coefficient, j) => { next[j + 1] ^= gfMultiply(coefficient, power); });
      generator = next;
    }
    const remainder = [...data, ...new Array(count).fill(0)];
    for (let i = 0; i < data.length; i++) {
      const factor = remainder[i];
      generator.forEach((coefficient, j) => { remainder[i + j] ^= gfMultiply(coefficient, factor); });
    }
    return remainder.slice(data.length);
  }

  const QR_MASKS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
    (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0,
    (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0
  ];

  function drawFormatBits(grid, mask) {
    const data = (0b11 << 3) | mask; // 0b11 = error correction level Q
    let remainder = data;
    for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
    const bits = ((data << 10) | remainder) ^ 0x5412;
    const bit = (i) => (bits >>> i) & 1;
    const last = QR_SIZE - 1;

    for (let i = 0; i <= 5; i++) grid[i][8] = bit(i);
    grid[7][8] = bit(6);
    grid[8][8] = bit(7);
    grid[8][7] = bit(8);
    for (let i = 9; i < 15; i++) grid[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) grid[8][last - i] = bit(i);
    for (let i = 8; i < 15; i++) grid[QR_SIZE - 15 + i][8] = bit(i);
    grid[QR_SIZE - 8][8] = 1; // always dark
  }

  function qrPenalty(grid) {
    let penalty = 0;
    const lines = [];
    for (let i = 0; i < QR_SIZE; i++) {
      lines.push(grid[i].join(''), grid.map(row => row[i]).join(''));
    }
    for (const line of lines) {
      for (const run of line.match(/0{5,}|1{5,}/g) || []) penalty += run.length - 2;
      for (let i = 0; i + 11 <= line.length; i++) {
        const part = line.slice(i, i + 11);
        if (part === '10111010000' || part === '00001011101') penalty += 40;
      }
    }
    for (let r = 0; r < QR_SIZE - 1; r++) {
      for (let c = 0; c < QR_SIZE - 1; c++) {
        const sum = grid[r][c] + grid[r][c + 1] + grid[r + 1][c] + grid[r + 1][c + 1];
        if (sum === 0 || sum === 4) penalty += 3;
      }
    }
    const dark = grid.flat().reduce((a, b) => a + b, 0);
    return penalty + Math.floor(Math.abs(dark * 20 - QR_SIZE * QR_SIZE * 10) / (QR_SIZE * QR_SIZE)) * 10;
  }

  /** Returns a 21x21 array of 0/1 modules (1 = dark). */
  function qrMatrix(text) {
    if (!text || text.length > 16 || [...text].some(c => !QR_ALPHANUMERIC.includes(c))) {
      throw new RangeError('QR text must be 1-16 characters from the QR alphanumeric set');
    }
    const grid = Array.from({ length: QR_SIZE }, () => new Array(QR_SIZE).fill(null));

    // Timing patterns, then finder patterns with their separators
    for (let i = 0; i < QR_SIZE; i++) grid[6][i] = grid[i][6] = (i + 1) % 2;
    for (const [centerRow, centerCol] of [[3, 3], [3, QR_SIZE - 4], [QR_SIZE - 4, 3]]) {
      for (let dr = -4; dr <= 4; dr++) {
        for (let dc = -4; dc <= 4; dc++) {
          const row = grid[centerRow + dr];
          if (!row || row[centerCol + dc] === undefined) continue;
          const ring = Math.max(Math.abs(dr), Math.abs(dc));
          row[centerCol + dc] = ring === 2 || ring === 4 ? 0 : 1;
        }
      }
    }
    drawFormatBits(grid, 0); // reserve the format area; redrawn for every mask

    const data = qrDataBytes(text);
    const bits = [...data, ...reedSolomon(data, QR_EC_BYTES)]
      .flatMap(byte => [7, 6, 5, 4, 3, 2, 1, 0].map(i => (byte >>> i) & 1));

    // Zigzag placement: column pairs from the right, skipping the timing column
    const cells = [];
    let upward = true;
    for (let right = QR_SIZE - 1; right > 0; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < QR_SIZE; i++) {
        const r = upward ? QR_SIZE - 1 - i : i;
        for (const c of [right, right - 1]) if (grid[r][c] === null) cells.push([r, c]);
      }
      upward = !upward;
    }

    let best = null;
    QR_MASKS.forEach((mask, index) => {
      const candidate = grid.map(row => [...row]);
      cells.forEach(([r, c], i) => { candidate[r][c] = bits[i] ^ (mask(r, c) ? 1 : 0); });
      drawFormatBits(candidate, index);
      const penalty = qrPenalty(candidate);
      if (!best || penalty < best.penalty) best = { penalty, grid: candidate };
    });
    return best.grid;
  }

  /** SVG path for the dark modules, offset by the 4-module quiet zone. */
  function qrSvgPath(text) {
    return qrMatrix(text)
      .flatMap((row, r) => row.map((dark, c) => (dark ? `M${c + 4} ${r + 4}h1v1h-1z` : '')))
      .join('');
  }

  return {
    TOKEN_STEP_SECONDS,
    MAX_SESSION_HOURS,
    sha1,
    hotp,
    stationToken,
    tokenStep,
    tokenSecondsLeft,
    isTokenValid,
    distanceMeters,
    roundHours,
    sessionHours,
    localDate,
    clockTime,
    escapeHtml,
    toCsv,
    qrMatrix,
    qrSvgPath
  };
});
