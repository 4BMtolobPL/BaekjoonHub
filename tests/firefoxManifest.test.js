'use strict';

// Firefox manifest 변환 (tools/firefox.js). Firefox 는 서비스 워커 백그라운드를 지원하지 않고 확장 id 를 gecko.id 로 고정한다.
// 팝업이 사이트 권한을 다시 요청할 수 있게 content script 를 싣는 사이트도 host_permissions 에 넣는다.
// 그 세 가지 말고는 Chrome manifest 와 같아야 한다: 같은 dist/ 번들을 같은 사이트에 싣는다.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { toFirefoxManifest, GECKO_ID, MIN_FIREFOX } = require('../tools/firefox.js');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8'));

test('백그라운드는 같은 번들을 이벤트 페이지로 싣고, service_worker 키는 없다', () => {
  const firefox = toFirefoxManifest(manifest);
  assert.deepEqual(firefox.background, { scripts: [manifest.background.service_worker] });
});

test('gecko id 와 최소 버전을 넣는다', () => {
  assert.deepEqual(toFirefoxManifest(manifest).browser_specific_settings, { gecko: { id: GECKO_ID, strict_min_version: MIN_FIREFOX } });
});

test('host_permissions 는 Chrome 의 것을 앞에 두고 content script 를 싣는 사이트를 중복 없이 더한다', () => {
  const { host_permissions: origins } = toFirefoxManifest(manifest);
  assert.deepEqual(origins.slice(0, manifest.host_permissions.length), manifest.host_permissions);
  for (const entry of manifest.content_scripts) for (const match of entry.matches) assert.ok(origins.includes(match), match);
  assert.equal(new Set(origins).size, origins.length);
});

test('백그라운드·gecko 설정·host_permissions 말고는 Chrome manifest 와 같고, 원본은 바꾸지 않는다', () => {
  const before = structuredClone(manifest);
  const { background, browser_specific_settings: settings, host_permissions: origins, ...rest } = toFirefoxManifest(manifest);
  const { background: chromeBackground, host_permissions: chromeOrigins, ...chromeRest } = manifest;
  assert.deepEqual(rest, chromeRest);
  assert.deepEqual(manifest, before);
});
