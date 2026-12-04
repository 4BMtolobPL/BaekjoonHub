'use strict';

// Firefox 용 확장 폴더(build/firefox/)를 만든다. npm run build:firefox 가 npm run build 뒤에 부른다.
// 소스와 dist/ 번들은 Chrome 과 같고, 다른 것은 manifest 뿐이다.
// - Firefox 는 서비스 워커 백그라운드(background.service_worker)를 지원하지 않아 이벤트 페이지(background.scripts)로 싣는다.
// - Firefox 는 확장 id 를 browser_specific_settings.gecko.id 로 고정한다 (없으면 임시 로드마다 id 가 바뀐다).
// - content script 를 싣는 사이트도 host_permissions 에 넣는다 (팝업이 꺼진 사이트 권한을 다시 요청한다).
// 담는 파일은 릴리스 zip 과 같다: .github/workflows/release.yml 의 zip 줄을 읽는다 (tests/bundleGuards.test.js 도 같은 줄을 읽는다).

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'build', 'firefox');
const GECKO_ID = 'baekjoonhub@baekjoonhub.github.io';
const MIN_FIREFOX = '128.0'; // ESR 128: MV3, declarativeNetRequest, 설치할 때 호스트 권한 허용

/** release.yml 의 zip 줄에서 포함 경로와 -x 제외 패턴을 읽는다 */
function releaseZipList() {
  const line = fs.readFileSync(path.join(ROOT, '.github/workflows/release.yml'), 'utf8').split(/\r?\n/).find((text) => /^\s*zip -r /.test(text));
  if (!line) throw new Error('release.yml 에 "zip -r" 줄이 없다');
  const unquote = (text) => text.replace(/^["']|["']$/g, '');
  const args = line.replace(/\$\{\{[^}]*\}\}/g, '').trim().split(/\s+/).slice(3).map(unquote); // zip -r <zip 이름> 뒤
  const at = args.indexOf('-x');
  return { include: at < 0 ? args : args.slice(0, at), exclude: at < 0 ? [] : args.slice(at + 1) };
}

/** 저장소 기준 경로(/ 구분)가 릴리스 zip 에 들어가는지 판정하는 함수 */
function releaseZipFilter({ include, exclude }) {
  const excluded = exclude.map((pattern) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`));
  return (file) => include.some((item) => file === item || file.startsWith(`${item}/`)) && !excluded.some((pattern) => pattern.test(file));
}

/** Chrome manifest 를 Firefox manifest 로 바꾼다. 원본은 바꾸지 않는다 */
function toFirefoxManifest(manifest) {
  const firefox = structuredClone(manifest);
  firefox.background = { scripts: [manifest.background.service_worker] };
  // Firefox 는 permissions.request 로 host_permissions 에 있는 출처만 다시 요청할 수 있다. 사용자가 끈 사이트를
  // 팝업에서 다시 허용받을 수 있게 content script 를 싣는 사이트도 넣는다 (Chrome 은 그 사이트를 설치할 때 이미 허용한다).
  firefox.host_permissions = [...new Set([...manifest.host_permissions, ...manifest.content_scripts.flatMap((entry) => entry.matches)])];
  firefox.browser_specific_settings = { gecko: { id: GECKO_ID, strict_min_version: MIN_FIREFOX } };
  return firefox;
}

/** build/firefox/ 를 새로 만든다 */
function buildFirefox() {
  const list = releaseZipList();
  const zipped = releaseZipFilter(list);
  // 폴더 자체는 두고 안만 비운다. 폴더를 지우면 web-ext run 이 지켜보던 폴더를 잃어 다시 빌드해도 확장을 새로 싣지 않는다.
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const entry of fs.readdirSync(OUT_DIR)) fs.rmSync(path.join(OUT_DIR, entry), { recursive: true, force: true });
  for (const item of list.include) {
    const from = path.join(ROOT, item);
    if (!fs.existsSync(from)) throw new Error(`${item} 이 없다 (dist/ 는 npm run build 가 만든다)`);
    if (item === 'manifest.json') continue;
    fs.cpSync(from, path.join(OUT_DIR, item), {
      recursive: true,
      filter: (src) => {
        const file = path.relative(ROOT, src).split(path.sep).join('/');
        return fs.statSync(src).isDirectory() || zipped(file);
      },
    });
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(toFirefoxManifest(manifest), null, 2)}\n`);
}

if (require.main === module) buildFirefox();

module.exports = { releaseZipList, releaseZipFilter, toFirefoxManifest, GECKO_ID, MIN_FIREFOX };
