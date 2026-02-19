let gold = 1000;
let monsterHP = 100;
let monsterLevel = 1;

const DEFAULT_WEBHOOK_URL = 'https://2a243f84a9acbf.lhr.life';
const WEBHOOK_STORAGE_KEY = 'te_demo_webhook_url';

let currentConfig = {
  difficulty: 'normal',
  event: 'none',
  promo_discount_rate: 50,
  promo_trigger_level: 7
};
let activePromoDiscountRate = 50;
let bridgeLastTs = 0;
let bridgeSeenPushId = '';
let bridgeArmedAt = 0;

function extractClientParams(payload) {
  if (!payload || typeof payload !== 'object') {
    return {};
  }

  // Common payload shapes from channel messages.
  if (payload.params && typeof payload.params === 'object') {
    return payload.params;
  }
  if (payload.properties && typeof payload.properties === 'object') {
    return payload.properties;
  }
  if (payload.content && typeof payload.content === 'object') {
    return payload.content;
  }
  return payload;
}

function applyClientChannelMessage(payload) {
  const params = extractClientParams(payload);
  const title = params.title || params.msg_title || '지금 결제하면 즉시 강화';
  const body = params.body || params.msg_body || '전설 패키지 50% 할인, 지금 구매 시 즉시 적용';
  const cta = params.cta || params.button_text || '지금 결제하기';
  const rate = Number(params.discount_rate);
  if (Number.isFinite(rate)) {
    activePromoDiscountRate = rate;
  }

  const popup = document.getElementById('promo-popup');
  const copy = document.getElementById('promo-copy');
  const ctaButton = popup ? popup.querySelector('.push-cta') : null;
  const heading = popup ? popup.querySelector('h2') : null;

  if (heading) {
    heading.innerText = title;
  }
  if (copy) {
    if (Number.isFinite(rate)) {
      copy.innerHTML = `${body}<br>할인율: <strong>${rate}%</strong>`;
    } else {
      copy.innerText = body;
    }
  }
  if (ctaButton) {
    ctaButton.innerText = cta;
  }
  if (popup) {
    popup.style.display = 'flex';
  }

  logSystem(
    `📩 <strong>Client Channel Received:</strong> title=${title}, cta=${cta}`,
    '#4ade80'
  );
}

function handleStrategyTriggerMessage(result) {
  if (!result || typeof result !== 'object') {
    return;
  }

  // TDStrategy payload: { content, userParams, channelMsgType, pushId, ... }
  const content = result.content && typeof result.content === 'object' ? result.content : {};
  const userParams = result.userParams && typeof result.userParams === 'object' ? result.userParams : {};
  const merged = Object.assign({}, content, userParams, {
    push_id: result.pushId,
    channel_msg_type: result.channelMsgType
  });

  applyClientChannelMessage(merged);
  logSystem(
    `🧩 <strong>TriggerListener:</strong> pushId=${result.pushId || 'n/a'}, channelMsgType=${result.channelMsgType || 'n/a'}`,
    '#34d399'
  );
}

function flushPendingTriggerMessages() {
  if (!Array.isArray(window.__pendingTriggerMessages) || window.__pendingTriggerMessages.length === 0) {
    return;
  }
  const list = window.__pendingTriggerMessages.splice(0, window.__pendingTriggerMessages.length);
  list.forEach(handleStrategyTriggerMessage);
}

function getWebhookUrl() {
  return localStorage.getItem(WEBHOOK_STORAGE_KEY) || DEFAULT_WEBHOOK_URL;
}

function getBridgeLatestUrl() {
  try {
    const base = new URL(getWebhookUrl());
    return `${base.origin}/latest`;
  } catch {
    return null;
  }
}

function setWebhookUrl(url) {
  localStorage.setItem(WEBHOOK_STORAGE_KEY, url);
}

function renderWebhookUrl() {
  const input = document.getElementById('input-webhook-url');
  if (input) {
    input.value = getWebhookUrl();
  }
}

async function pollWebhookBridge() {
  const latestUrl = getBridgeLatestUrl();
  if (!latestUrl) {
    return;
  }

  try {
    const res = await fetch(`${latestUrl}?since=${bridgeLastTs}`, {
      method: 'GET',
      cache: 'no-store'
    });
    if (!res.ok) {
      return;
    }

    const data = await res.json();
    if (!data || !data.has_update) {
      return;
    }

    // Ignore historical messages that existed before demo started.
    if (bridgeArmedAt > 0 && Number(data.ts || 0) <= bridgeArmedAt) {
      bridgeLastTs = Number(data.ts || bridgeLastTs);
      return;
    }

    bridgeLastTs = Number(data.ts || Date.now());
    if (data.push_id && data.push_id === bridgeSeenPushId) {
      return;
    }
    bridgeSeenPushId = data.push_id || bridgeSeenPushId;

    applyClientChannelMessage({
      title: data.title,
      body: data.body,
      cta: data.cta,
      discount_rate: data.discount_rate
    });
  } catch (err) {
    void err;
  }
}

function startWebhookBridgePolling() {
  setInterval(pollWebhookBridge, 2000);
}

async function checkBridgeNow() {
  const latestUrl = getBridgeLatestUrl();
  if (!latestUrl) {
    alert('브릿지 URL이 올바르지 않습니다.');
    return;
  }
  try {
    const res = await fetch(`${latestUrl}?since=0`, { cache: 'no-store' });
    const data = await res.json();
    logSystem(`🔎 <strong>Bridge Check:</strong> push_id=${data.push_id || 'none'}, ts=${data.ts || 'n/a'}`, '#60a5fa');
    if (data && data.has_update) {
      applyClientChannelMessage({
        title: data.title,
        body: data.body,
        cta: data.cta,
        discount_rate: data.discount_rate
      });
    } else {
      alert('브릿지에 아직 수신된 메시지가 없습니다.');
    }
  } catch (e) {
    alert('브릿지 확인 실패: URL/네트워크를 확인해주세요.');
    void e;
  }
}

function logSystem(message, color) {
  const logContainer = document.getElementById('event-logs');
  const logItem = document.createElement('div');
  logItem.className = 'log-item system';
  if (color) {
    logItem.style.color = color;
  }
  logItem.innerHTML = message;
  logContainer.prepend(logItem);
}

function logEvent(name, props) {
  if (window.ta) {
    window.ta.track(name, props);
  }

  const logContainer = document.getElementById('event-logs');
  const time = new Date().toLocaleTimeString();
  const logItem = document.createElement('div');
  logItem.className = 'log-item track';
  logItem.innerHTML = `[${time}] 🚀 <strong>ta.track</strong>('${name}', ${JSON.stringify(props)})`;
  logContainer.prepend(logItem);
}

window.onSDKLoad = function () {
  logSystem('✅ <strong>SDK Success:</strong> ThinkingData Web SDK가 정상 로드되었습니다.', '#22c55e');
  logSystem('🟢 <strong>TriggerListener Ready:</strong> TDApp triggerListener 연결 완료');
  if (window.ta && typeof window.ta.getDistinctId === 'function') {
    logSystem(`🆔 <strong>Device Distinct ID:</strong> ${window.ta.getDistinctId()}`, '#a5b4fc');
  }
  if (getWebhookUrl() !== DEFAULT_WEBHOOK_URL) {
    setWebhookUrl(DEFAULT_WEBHOOK_URL);
    logSystem(`🧭 <strong>Webhook URL Auto-Fix:</strong> ${DEFAULT_WEBHOOK_URL}`, '#38bdf8');
  }
  renderWebhookUrl();
  updateUI();
  flushPendingTriggerMessages();
  bridgeArmedAt = Date.now();
  void pollWebhookBridge();
  startWebhookBridgePolling();
};

// Called from TDApp.init triggerListener in index.html.
window.onTriggerMessage = handleStrategyTriggerMessage;

function updateUI() {
  document.getElementById('gold-amount').innerText = gold.toLocaleString();
  document.getElementById('monster-hp').style.width = monsterHP + '%';
  document.getElementById('monster-level').innerText = monsterLevel;
}

function onClickAttack() {
  try {
    if (window.ta) {
      window.ta.track('attack_monster', {
        power: 20,
        monster_id: `dragon_lvl_${monsterLevel}`
      });
    }
  } catch (err) {
    console.error('Tracking failed:', err);
  }

  monsterHP -= 20;

  if (monsterHP <= 0) {
    monsterHP = 100;
    monsterLevel += 1;
    gold += 500;

    logEvent('monster_kill', {
      level: monsterLevel - 1,
      reward: 500,
      current_level: monsterLevel
    });

    if (monsterLevel === currentConfig.promo_trigger_level) {
      logSystem(
        `🎯 <strong>Trigger Condition Met:</strong> Bosslevel ${monsterLevel} 도달. TE 콘솔 발송 대기 상태`,
        '#c4b5fd'
      );
      onClickStore();
    }
  }

  updateUI();
}

function onClickStore() {
  document.getElementById('store-modal').style.display = 'flex';
  logEvent('open_store', { current_gold: gold, level: monsterLevel });
}

function closeStore() {
  document.getElementById('store-modal').style.display = 'none';
}

function onBuyProduct(productId, price) {
  if (gold >= price) {
    gold -= price;
    updateUI();
    logEvent('item_purchase', { product_id: productId, price, status: 'success' });
    alert('구매 성공!');
    closeStore();
    return;
  }

  logEvent('item_purchase', {
    product_id: productId,
    price,
    status: 'failed',
    reason: 'insufficient_gold'
  });
  alert('골드가 부족합니다!');
  showEngagePopup('charge_offer', '골드가 부족하신가요?', '지금 충전하면 2배 보너스!');
}

function showEngagePopup(type, title, body) {
  const overlay = document.getElementById('engage-overlay');
  document.getElementById('engage-title').innerText = title;
  document.getElementById('engage-body').innerText = body;
  overlay.style.display = 'flex';

  logSystem(
    `🔔 <strong>Engage Triggered:</strong> ${type} 조건으로 인앱 메시지 노출 (ta.onAppMessage 시나리오)`,
    '#93c5fd'
  );
}

function closeEngage() {
  document.getElementById('engage-overlay').style.display = 'none';
}

function syncServerConfig() {
  const rateInput = Number(document.getElementById('input-rate').value);
  const levelInput = Number(document.getElementById('input-level').value);

  if (Number.isNaN(rateInput) || Number.isNaN(levelInput)) {
    alert('할인율/레벨 값을 숫자로 입력해주세요.');
    return;
  }

  currentConfig.promo_discount_rate = rateInput;
  currentConfig.promo_trigger_level = levelInput;

  alert(
    `✅ 서버 설정 동기화 완료!\n- 할인율: ${currentConfig.promo_discount_rate}%\n- 노출 레벨: Lv. ${currentConfig.promo_trigger_level}`
  );

  logSystem(
    `📡 <strong>Config Synced:</strong> discount_rate=${currentConfig.promo_discount_rate}, trigger_level=${currentConfig.promo_trigger_level}`,
    '#fbbf24'
  );
}

function saveWebhookConfig() {
  const input = document.getElementById('input-webhook-url');
  const url = (input.value || '').trim();

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    alert('Webhook URL은 http:// 또는 https:// 로 시작해야 합니다.');
    return;
  }

  setWebhookUrl(url);
  logSystem(`🌐 <strong>Webhook URL Updated:</strong> ${url}`);
  logSystem(`🛰️ <strong>Bridge Polling URL:</strong> ${getBridgeLatestUrl() || 'invalid'}`);
  alert('Webhook URL 저장 완료');
}

function resetWebhookConfig() {
  setWebhookUrl(DEFAULT_WEBHOOK_URL);
  renderWebhookUrl();
  logSystem(`♻️ <strong>Webhook URL Reset:</strong> ${DEFAULT_WEBHOOK_URL}`);
}

function startSalesDemoMode() {
  setWebhookUrl(DEFAULT_WEBHOOK_URL);
  renderWebhookUrl();
  bridgeLastTs = 0;
  bridgeSeenPushId = '';
  bridgeArmedAt = Date.now();

  logSystem('🚀 <strong>Sales Demo Mode:</strong> TE 콘솔 Webhook 데모 준비 완료', '#22c55e');
  logSystem(`🌐 <strong>Webhook Channel URL:</strong> ${DEFAULT_WEBHOOK_URL}`, '#93c5fd');
  logSystem(`🛰️ <strong>Bridge Polling URL:</strong> ${getBridgeLatestUrl()}`, '#93c5fd');
  void pollWebhookBridge();
  onClickStore();
}

function simulateClientTrigger() {
  handleStrategyTriggerMessage({
    channelMsgType: 'client_test',
    pushId: 'manual-test-push',
    taskId: 'manual-task',
    content: {
      title: '지금 결제하면 즉시 강화',
      body: '전설 패키지 50% 할인, 지금 구매 시 즉시 적용',
      cta: '지금 결제하기',
      discount_rate: 50
    },
    userParams: {}
  });
}

function sendMonsterKillTwice() {
  const payloadA = { level: 98, reward: 500, current_level: 99 };
  const payloadB = { level: 99, reward: 500, current_level: 100 };
  logEvent('monster_kill', payloadA);
  logEvent('monster_kill', payloadB);
  logSystem('⚡ <strong>Trigger Helper:</strong> monster_kill 이벤트 2회 즉시 전송', '#f59e0b');
}

function showPromoPopup(discountRate) {
  const popup = document.getElementById('promo-popup');
  const copy = document.getElementById('promo-copy');
  activePromoDiscountRate = Number.isFinite(Number(discountRate))
    ? Number(discountRate)
    : activePromoDiscountRate;
  copy.innerHTML = `전설 패키지 <strong>${discountRate}% 할인</strong>이 도착했습니다.<br>지금 결제하면 즉시 보상을 받을 수 있습니다.`;
  popup.style.display = 'flex';
}

function closePromo() {
  document.getElementById('promo-popup').style.display = 'none';
  onClickStore();
}

function applyPromo() {
  document.getElementById('promo-popup').style.display = 'none';
  const priceText = document.querySelector('.product-info p');
  const discountRate = activePromoDiscountRate;
  const discountedPrice = 5000 * (1 - discountRate / 100);

  if (priceText) {
    priceText.innerHTML = `<span style="text-decoration: line-through; color: #999;">5,000 Gold</span> <span style="color: #ef4444; font-weight: bold;">${discountedPrice.toLocaleString()} Gold (${discountRate}%)</span>`;
  }

  logEvent('payment_push_click', {
    promo_id: 'special_discount',
    discount_rate: discountRate,
    level: monsterLevel
  });

  logEvent('promo_applied', {
    promo_id: 'special_discount',
    discount_rate: discountRate,
    type: 'payment_push'
  });

  alert('결제 유도 푸쉬 클릭 완료: 할인 가격이 적용되었습니다.');
  onClickStore();
}

renderWebhookUrl();
updateUI();

// Manual helper for quick verification from browser console.
window.__teDemoReceiveInApp = applyClientChannelMessage;
window.__teTriggerAttack = function () {
  if (!window.ta || typeof window.ta.track !== 'function') {
    return;
  }
  window.ta.track('attack_monster', { power: 20, monster_id: `dragon_lvl_${monsterLevel}` });
  logSystem('🧪 <strong>Manual Trigger Sent:</strong> attack_monster');
};
