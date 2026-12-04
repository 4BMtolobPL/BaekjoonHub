import { I18N } from './scripts/i18n.js';

I18N.init();

const el = (id) => document.getElementById(id);
const toggle = el('onffbox');

const WELCOME_URL = chrome.runtime.getURL('welcome.html');
el('welcome_URL').href = WELCOME_URL;
el('status_action').href = WELCOME_URL;

/* #status_text 와 #status_action 은 인라인 display 로 숨긴다 (이유는 popup.html 의 주석) */
function setStatusVisible(visible) {
  el('status_text').style.display = visible ? '' : 'none';
  el('status_action').style.display = visible ? '' : 'none';
}

function showStatus(textKey, actionKey) {
  el('commit_mode').hidden = true;
  setStatusVisible(true);
  I18N.bind(el('status_text'), textKey, null, 'text');
  I18N.bind(el('status_action'), actionKey, null, 'text');
}

function render(data) {
  const hook = data.BaekjoonHub_hook;
  if (!data.BaekjoonHub_token) {
    showStatus('popup.status.needAuth', 'popup.action.start');
  } else if (data.mode_type !== 'commit' || !hook) {
    showStatus('popup.status.needRepo', 'popup.action.pickRepo');
  } else {
    setStatusVisible(false);
    el('repo_link').href = `https://github.com/${hook}`;
    el('repo_link').textContent = hook;
    el('commit_mode').hidden = false;
  }
}

chrome.storage.local.get(['BaekjoonHub_token', 'mode_type', 'BaekjoonHub_hook'], (data) => {
  render(data);
  const token = data.BaekjoonHub_token;
  if (!token) return;
  // Only a 401 proves the token is bad; offline, rate limits and 5xx keep the rendered state.
  const xhr = new XMLHttpRequest();
  xhr.addEventListener('load', () => {
    if (xhr.status === 401) {
      chrome.storage.local.set({ BaekjoonHub_token: null }, () => {
        render(Object.assign({}, data, { BaekjoonHub_token: null }));
      });
    }
  });
  xhr.open('GET', 'https://api.github.com/user', true);
  xhr.setRequestHeader('Authorization', `token ${token}`);
  xhr.send();
});

/* 확장이 닿는 사이트: GitHub·solved.ac(host_permissions)와 content script 를 싣는 사이트.
   Firefox 는 사용자가 사이트 권한을 끌 수 있고, 꺼진 사이트에서는 content script 와 GitHub 요청이 조용히 멈춘다.
   Chrome 은 설치할 때 모두 허용하므로 사용자가 사이트 접근을 제한하지 않았다면 안내가 보이지 않는다. */
const manifest = chrome.runtime.getManifest();
const SITE_ORIGINS = [...new Set([...manifest.host_permissions, ...manifest.content_scripts.flatMap((entry) => entry.matches)])];

function checkSitePermissions() {
  chrome.permissions.contains({ origins: SITE_ORIGINS }, (granted) => {
    el('perm_row').hidden = granted;
  });
}

/* Firefox 는 권한 요청 창을 띄우면서 팝업을 닫는다. 다시 열면 위의 확인이 다시 돈다. */
el('perm_action').addEventListener('click', () => {
  chrome.permissions.request({ origins: SITE_ORIGINS }, () => checkSitePermissions());
});

checkSitePermissions();

function showToggleState() {
  I18N.bind(el('toggle_state'), toggle.checked ? 'popup.toggle.on' : 'popup.toggle.off', null, 'text');
}

/* 스위치(bjhEnable) 값이 아직 없으면 켠 상태로 저장한다 */
chrome.storage.local.get('bjhEnable', (data) => {
  toggle.checked = data.bjhEnable === undefined ? true : data.bjhEnable;
  chrome.storage.local.set({ bjhEnable: toggle.checked });
  showToggleState();
});

toggle.addEventListener('change', () => {
  chrome.storage.local.set({ bjhEnable: toggle.checked });
  showToggleState();
});
