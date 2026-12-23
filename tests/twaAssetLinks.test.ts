import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';
import zlib from 'node:zlib';
import {
  extractApkSigningInfo,
  normalizeSha256Fingerprint,
  parseCustomAssetLinksJson,
  parsePackageNameList,
  parseSha256FingerprintList,
  resolveDigitalAssetLinksPayload,
} from '../server/store/apkDistribution.ts';

function derLen(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let v = len;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function buildMinimalSelfSignedX509Der(): { der: Buffer; sha256: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
  const spki = publicKey.export({ format: 'der', type: 'spki' });

  // AlgorithmIdentifier: sha256WithRSAEncryption (1.2.840.113549.1.1.11) + NULL
  const algId = derTag(
    0x30,
    Buffer.concat([
      Buffer.from('06092a864886f70d01010b', 'hex'),
      Buffer.from('0500', 'hex'),
    ]),
  );
  const serial = derTag(0x02, Buffer.from([0x01]));
  // Name: SEQUENCE { SET { SEQUENCE { OID 2.5.4.3 (CN), UTF8String "Clavion" } } }
  const cnAttr = derTag(
    0x30,
    Buffer.concat([
      Buffer.from('0603550403', 'hex'),
      derTag(0x0c, Buffer.from('Clavion', 'utf8')),
    ]),
  );
  const name = derTag(0x30, derTag(0x31, cnAttr));
  const validity = derTag(
    0x30,
    Buffer.concat([
      derTag(0x17, Buffer.from('250101000000Z', 'ascii')),
      derTag(0x17, Buffer.from('450101000000Z', 'ascii')),
    ]),
  );
  const tbs = derTag(0x30, Buffer.concat([serial, algId, name, validity, name, spki]));
  const sigBytes = crypto.sign('sha256', tbs, privateKey);
  const sigBitString = derTag(0x03, Buffer.concat([Buffer.from([0x00]), sigBytes]));
  const certDer = derTag(0x30, Buffer.concat([tbs, algId, sigBitString]));
  const parsed = new crypto.X509Certificate(certDer);
  return {
    der: certDer,
    sha256: parsed.fingerprint256.toUpperCase(),
  };
}

function buildMinimalAxmlManifest(packageName: string): Buffer {
  const strings = ['manifest', 'package', packageName];
  const encodedStrings: Buffer[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  for (const s of strings) {
    offsets.push(cursor);
    const utf8 = Buffer.from(s, 'utf8');
    const entry = Buffer.concat([
      Buffer.from([s.length, utf8.length]),
      utf8,
      Buffer.from([0x00]),
    ]);
    encodedStrings.push(entry);
    cursor += entry.length;
  }

  const rawStringData = Buffer.concat(encodedStrings);
  const padLen = (4 - (rawStringData.length % 4)) % 4;
  const paddedStringData = Buffer.concat([rawStringData, Buffer.alloc(padLen)]);

  const poolHeaderSize = 28;
  const offsetsBuf = Buffer.alloc(strings.length * 4);
  offsets.forEach((off, idx) => offsetsBuf.writeUInt32LE(off, idx * 4));
  const stringsStart = poolHeaderSize + offsetsBuf.length;
  const poolChunkSize = stringsStart + paddedStringData.length;

  const poolHeader = Buffer.alloc(poolHeaderSize);
  poolHeader.writeUInt16LE(0x0001, 0); // RES_STRING_POOL_TYPE
  poolHeader.writeUInt16LE(poolHeaderSize, 2);
  poolHeader.writeUInt32LE(poolChunkSize, 4);
  poolHeader.writeUInt32LE(strings.length, 8);
  poolHeader.writeUInt32LE(0, 12); // styleCount
  poolHeader.writeUInt32LE(1 << 8, 16); // UTF-8 flag
  poolHeader.writeUInt32LE(stringsStart, 20);
  poolHeader.writeUInt32LE(0, 24);

  const stringPoolChunk = Buffer.concat([poolHeader, offsetsBuf, paddedStringData]);

  // XML START_ELEMENT (0x0102): 36-byte header + 1 attribute (20 bytes)
  const attrSize = 20;
  const startElem = Buffer.alloc(36 + attrSize);
  startElem.writeUInt16LE(0x0102, 0);
  startElem.writeUInt16LE(16, 2);
  startElem.writeUInt32LE(startElem.length, 4);
  startElem.writeInt32LE(-1, 16); // namespace ns
  startElem.writeInt32LE(0, 20); // name = strings[0] ('manifest')
  startElem.writeUInt16LE(20, 24); // attributeStart
  startElem.writeUInt16LE(attrSize, 26); // attributeSize
  startElem.writeUInt16LE(1, 28); // attributeCount
  // Attribute 0: package = strings[2]
  startElem.writeInt32LE(-1, 36); // attr ns
  startElem.writeInt32LE(1, 40); // attr name = strings[1] ('package')
  startElem.writeInt32LE(2, 44); // rawValue = strings[2]
  startElem.writeInt32LE(2, 52); // data = strings[2]

  const fileSize = 8 + stringPoolChunk.length + startElem.length;
  const fileHeader = Buffer.alloc(8);
  fileHeader.writeUInt16LE(0x0003, 0); // RES_XML_TYPE
  fileHeader.writeUInt16LE(8, 2);
  fileHeader.writeUInt32LE(fileSize, 4);

  return Buffer.concat([fileHeader, stringPoolChunk, startElem]);
}

function buildSyntheticZip(entries: Array<{ name: string; data: Buffer; deflate?: boolean }>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const method = entry.deflate ? 8 : 0;
    const payload = entry.deflate ? zlib.deflateRawSync(entry.data) : entry.data;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(payload.length, 20);
    cd.writeUInt32LE(entry.data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localParts.push(local, payload);
    cdParts.push(cd);
    offset += local.length + payload.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

test('normalizes and validates SHA-256 certificate fingerprints while rejecting placeholders', () => {
  const sample = 'ab:cd:ef:01:23:45:67:89:ab:cd:ef:01:23:45:67:89:ab:cd:ef:01:23:45:67:89:ab:cd:ef:01:23:45:67:89';
  const expected = sample.toUpperCase();

  assert.equal(normalizeSha256Fingerprint(sample), expected);
  assert.equal(normalizeSha256Fingerprint(sample.replace(/:/g, '')), expected);
  assert.equal(normalizeSha256Fingerprint(sample.replace(/:/g, ' ')), expected);
  assert.equal(
    normalizeSha256Fingerprint('REPLACE_WITH_YOUR_PLAY_OR_KEYSTORE_SHA256_FINGERPRINT'),
    null,
  );
  assert.equal(normalizeSha256Fingerprint('ABCD1234'), null);

  const list = parseSha256FingerprintList(`${sample}, ${sample.replace(/:/g, '')}`);
  assert.deepEqual(list, [expected]);

  assert.deepEqual(parsePackageNameList('ai.clavion.twa, bad, com.clavion.app'), [
    'ai.clavion.twa',
    'com.clavion.app',
  ]);
});

test('parseCustomAssetLinksJson accepts real PWABuilder statements and rejects placeholders', () => {
  const sample = '11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF';
  const placeholderJson = JSON.stringify([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'ai.clavion.twa',
        sha256_cert_fingerprints: ['REPLACE_WITH_YOUR_PLAY_OR_KEYSTORE_SHA256_FINGERPRINT'],
      },
    },
  ]);
  assert.equal(parseCustomAssetLinksJson(placeholderJson), null);

  const validJson = JSON.stringify([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.clavion.app',
        sha256_cert_fingerprints: [sample.toLowerCase().replace(/:/g, '')],
      },
    },
  ]);
  const parsed = parseCustomAssetLinksJson(validJson);
  assert.ok(parsed);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].target.package_name, 'com.clavion.app');
  assert.deepEqual(parsed[0].target.sha256_cert_fingerprints, [sample]);
});

test('resolveDigitalAssetLinksPayload honors ANDROID_TWA_* env vars when configured', () => {
  const prevPkg = process.env.ANDROID_TWA_PACKAGE_NAME;
  const prevSha = process.env.ANDROID_TWA_SHA256;
  const fp = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';

  try {
    process.env.ANDROID_TWA_PACKAGE_NAME = 'com.clavion.live';
    process.env.ANDROID_TWA_SHA256 = fp;

    const resolved = resolveDigitalAssetLinksPayload();
    assert.equal(resolved.verified, true);
    assert.equal(resolved.source, 'config_or_env');
    assert.ok(resolved.packageNames.includes('com.clavion.live'));
    assert.ok(resolved.fingerprints.includes(fp));
    assert.equal(resolved.statements[0].target.package_name, 'com.clavion.live');
    assert.deepEqual(resolved.statements[0].target.sha256_cert_fingerprints, [fp]);
  } finally {
    if (prevPkg === undefined) delete process.env.ANDROID_TWA_PACKAGE_NAME;
    else process.env.ANDROID_TWA_PACKAGE_NAME = prevPkg;
    if (prevSha === undefined) delete process.env.ANDROID_TWA_SHA256;
    else process.env.ANDROID_TWA_SHA256 = prevSha;
  }
});

test('extractApkSigningInfo extracts real package_name and X.509 SHA-256 from APK ZIP', () => {
  const { der, sha256 } = buildMinimalSelfSignedX509Der();
  const axml = buildMinimalAxmlManifest('ai.clavion.mobile');
  const apkZip = buildSyntheticZip([
    { name: 'AndroidManifest.xml', data: axml, deflate: true },
    { name: 'META-INF/CERT.RSA', data: der, deflate: false },
  ]);

  const info = extractApkSigningInfo(apkZip);
  assert.equal(info.packageName, 'ai.clavion.mobile');
  assert.deepEqual(info.sha256Fingerprints, [sha256]);
});
