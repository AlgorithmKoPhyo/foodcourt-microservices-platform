const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { URL } = require('url');

let S3Client = null;
let PutObjectCommand = null;
let HeadBucketCommand = null;

try {
  // eslint-disable-next-line global-require
  const s3Sdk = require('@aws-sdk/client-s3');
  S3Client = s3Sdk.S3Client;
  PutObjectCommand = s3Sdk.PutObjectCommand;
  HeadBucketCommand = s3Sdk.HeadBucketCommand;
} catch (_) {
  S3Client = null;
}

const endpoint = process.env.S3_ENDPOINT || process.env.SEAWEEDFS_S3_ENDPOINT || 'http://seaweedfs:8333';
const region = process.env.S3_REGION || 'us-east-1';
const accessKeyId = process.env.S3_ACCESS_KEY || process.env.SEAWEEDFS_ACCESS_KEY || 'anykey';
const secretAccessKey = process.env.S3_SECRET_KEY || process.env.SEAWEEDFS_SECRET_KEY || 'anysecret';

const s3Client = S3Client
  ? new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    })
  : null;

const rawHttpUpload = (bucket, key, bodyBuffer, contentType = 'application/octet-stream') => {
  return new Promise((resolve, reject) => {
    const baseUrl = endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint;
    const targetUrl = new URL(`${baseUrl}/${encodeURIComponent(bucket)}/${encodeURIComponent(key).replace(/%2F/g, '/')}`);
    const transport = targetUrl.protocol === 'https:' ? https : http;

    const req = transport.request(
      targetUrl,
      {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
          'Content-Length': Buffer.byteLength(bodyBuffer),
        },
        timeout: 5000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({
              bucket,
              key,
              url: `${baseUrl}/${bucket}/${key}`,
              etag: res.headers.etag || null,
            });
          } else {
            reject(new Error(`S3 PUT failed with status ${res.statusCode}: ${Buffer.concat(chunks).toString('utf8')}`));
          }
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('S3 upload timeout'));
    });
    req.write(bodyBuffer);
    req.end();
  });
};

const uploadBufferToBucket = async ({ bucket, key, buffer, contentType = 'application/octet-stream' }) => {
  const payload = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  if (s3Client && PutObjectCommand) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: payload,
        ContentType: contentType,
      })
    );
    const baseUrl = endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint;
    return {
      bucket,
      key,
      url: `${baseUrl}/${bucket}/${key}`,
    };
  }

  return rawHttpUpload(bucket, key, payload, contentType);
};

const checkS3Health = async (bucket = process.env.S3_MENU_BUCKET || 'fc-menus') => {
  if (s3Client && HeadBucketCommand) {
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: bucket }));
      return 'connected';
    } catch (_) {
      return 'unreachable';
    }
  }

  return new Promise((resolve) => {
    const baseUrl = endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint;
    const targetUrl = new URL(`${baseUrl}/${bucket}`);
    const transport = targetUrl.protocol === 'https:' ? https : http;

    const req = transport.request(targetUrl, { method: 'HEAD', timeout: 2500 }, (res) => {
      resolve(res.statusCode < 500 ? 'reachable' : 'unreachable');
    });
    req.on('error', () => resolve('unreachable'));
    req.on('timeout', () => {
      req.destroy();
      resolve('unreachable');
    });
    req.end();
  });
};

const signQrToken = (payloadObj, secret = process.env.QR_SIGNING_SECRET || process.env.JWT_ACCESS_SECRET || 'fc-qr-secret') => {
  const encodedPayload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${signature}`;
};

const verifyQrToken = (token, secret = process.env.QR_SIGNING_SECRET || process.env.JWT_ACCESS_SECRET || 'fc-qr-secret') => {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'Malformed QR token' };
  }

  const [encodedPayload, signature] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Invalid QR signature' };
  }

  try {
    const data = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > Number(data.exp)) {
      return { valid: false, reason: 'QR token expired' };
    }
    return { valid: true, data };
  } catch (_) {
    return { valid: false, reason: 'Invalid QR payload' };
  }
};

module.exports = {
  s3Client,
  uploadBufferToBucket,
  checkS3Health,
  signQrToken,
  verifyQrToken,
};
