const http = require('http');
const { URL } = require('url');

const port = process.env.PORT || 8788;
let latestMessage = null;

function safeJsonParse(str) {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

function makeAck(payload) {
  const arr = Array.isArray(payload) ? payload : [payload].filter(Boolean);
  const results = arr.map((item) => {
    const pushId = item && item.push_id ? item.push_id : 'unknown';
    return {
      push_id: pushId,
      code: 200,
      msg: 'success',
      message: 'success',
      success: true,
      status: 'SUCCESS'
    };
  });

  // TE Webhook standard response:
  // return_code: 0 means success (or partial success), 1 means failure.
  // data.fail_list: [] means all success.
  return {
    return_code: 0,
    return_message: 'success',
    data: {
      fail_list: []
    },

    // Compatibility fields for easier debugging/inspection.
    code: 200,
    msg: 'success',
    message: 'success',
    success: true,
    result: results,
    results
  };
}

const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  if (req.method === 'GET' && parsed.pathname === '/latest') {
    const since = Number(parsed.searchParams.get('since') || 0);
    const payload = latestMessage && latestMessage.ts > since ? latestMessage : { ts: Date.now(), has_update: false };
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(payload));
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify({ code: 0, message: 'ok', note: 'POST expected' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });

  req.on('end', () => {
    const payload = safeJsonParse(body);
    const ack = makeAck(payload);
    const first = Array.isArray(payload) ? payload[0] : payload;
    const params = (first && first.params) || {};
    latestMessage = {
      ts: Date.now(),
      has_update: true,
      push_id: first && first.push_id ? first.push_id : null,
      title: params.title || '지금 결제하면 즉시 강화',
      body: params.body || `전설 패키지 ${params.discount_rate || 50}% 할인, 지금 구매 시 즉시 적용`,
      cta: params.cta || '지금 결제하기',
      discount_rate: params.discount_rate || 50,
      raw: payload
    };

    console.log(`[${new Date().toISOString()}] POST ${req.url}`);
    console.log(body);
    console.log(JSON.stringify(ack));

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify(ack));
  });
});

server.listen(port, () => {
  console.log(`ACK server listening on http://127.0.0.1:${port}`);
});
