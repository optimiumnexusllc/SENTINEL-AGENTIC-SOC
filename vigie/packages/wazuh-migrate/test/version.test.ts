import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOlder, parseVersion } from '../src/version.ts';

const MAJOR = 4;
const MINOR_REC = 14;
const MINOR_OLD = 9;
const MAJOR_OLD = 3;

test('parseVersion extrait major.minor de formats variés', () => {
  assert.deepEqual(parseVersion('4.14.0'), { major: MAJOR, minor: MINOR_REC });
  assert.deepEqual(parseVersion('Wazuh v4.9.1'), { major: MAJOR, minor: MINOR_OLD });
  assert.equal(parseVersion('inconnu'), null);
  assert.equal(parseVersion(undefined), null);
});

test('isOlder compare major puis minor', () => {
  assert.equal(isOlder({ major: MAJOR, minor: MINOR_OLD }, { major: MAJOR, minor: MINOR_REC }), true);
  assert.equal(isOlder({ major: MAJOR, minor: MINOR_REC }, { major: MAJOR, minor: MINOR_REC }), false);
  assert.equal(isOlder({ major: MAJOR_OLD, minor: MINOR_REC }, { major: MAJOR, minor: 0 }), true);
});
