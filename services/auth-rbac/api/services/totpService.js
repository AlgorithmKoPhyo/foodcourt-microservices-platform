const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buffer) => {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
};

const base32Decode = (encoded) => {
  const cleaned = String(encoded || '')
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/[^A-Z2-7]/g, '');

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;

    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
};

const generateTotpSecret = () => {
  const rawSecret = crypto.randomBytes(20);
  const base32Secret = base32Encode(rawSecret);
  return { rawSecret, base32Secret };
};

const generateTotpAtCounter = (secretBuffer, counter) => {
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);

  const hmac = crypto.createHmac('sha1', secretBuffer).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;

  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 1000000;
  return String(otp).padStart(6, '0');
};

// window = 1 allows +-30s clock skew
const verifyTotpCode = (base32Secret, token, window = 1) => {
  if (!base32Secret || !token || !/^\d{6}$/.test(String(token).trim())) {
    return false;
  }

  const secretBuffer = base32Decode(base32Secret);
  if (!secretBuffer.length) return false;

  const currentCounter = Math.floor(Date.now() / 1000 / 30);
  const targetToken = String(token).trim();

  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = generateTotpAtCounter(secretBuffer, currentCounter + offset);
    const a = Buffer.from(candidate);
    const b = Buffer.from(targetToken);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }

  return false;
};

const buildOtpAuthUri = (email, base32Secret, issuer = 'FoodCourtMS') => {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret: base32Secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
};

module.exports = {
  generateTotpSecret,
  verifyTotpCode,
  buildOtpAuthUri,
};
