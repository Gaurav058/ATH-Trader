import http from 'http';

// Test a POST with full response including headers
const data = JSON.stringify({accountId:"",symbol:"EURUSD",side:"BUY",volume:0.1,openPrice:1.085});
const opts = {
  hostname: 'localhost',
  port: 4103,
  path: '/api/trades',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Demo-Realm': 'BROKER',
    'Content-Length': Buffer.byteLength(data),
  },
};

const req = http.request(opts, (res) => {
  console.log('Status:', res.statusCode);
  console.log('Headers:', JSON.stringify(res.headers, null, 2));
  let body = '';
  res.on('data', (chunk) => body += chunk);
  res.on('end', () => {
    // Try to find error message in HTML
    const match = body.match(/<body[^>]*>([\s\S]*?)<\/body>/);
    if (match) {
      const text = match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      console.log('Body text:', text.substring(0, 500));
    } else {
      console.log('Body:', body.substring(0, 500));
    }
  });
});
req.write(data);
req.end();
