import http from 'http';

function testEndpoint(method, path, body, realm) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const opts = {
      hostname: 'localhost',
      port: 4103,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Demo-Realm': realm,
        'Content-Length': Buffer.byteLength(data),
      },
    };
    const req = http.request(opts, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        const ok = res.statusCode >= 200 && res.statusCode < 300;
        const flag = ok ? 'PASS' : (res.statusCode === 400 ? 'VALID_REJECT' : 'FAIL');
        console.log(`${flag} ${method} ${path}: ${res.statusCode} => ${body.substring(0, 200)}`);
        resolve();
      });
    });
    req.on('error', (e) => {
      console.log(`ERROR ${method} ${path}: ${e.message}`);
      resolve();
    });
    req.write(data);
    req.end();
  });
}

(async () => {
  console.log('=== WRITE OPERATION TESTS (post em-dash fix) ===');

  // 1. Trade with real account ID
  await testEndpoint('POST', '/api/trades', {accountId:"ACC-100045",symbol:"EURUSD",side:"BUY",volume:0.01,openPrice:1.085}, 'BROKER');

  // 2. Trade with bad account ID (should 400)
  await testEndpoint('POST', '/api/trades', {accountId:"NONEXIST",symbol:"EURUSD",side:"BUY",volume:0.01,openPrice:1.085}, 'BROKER');

  // 3. Ticket
  await testEndpoint('POST', '/api/tickets', {subject:"Test ticket","body":"Test body","category":"general","priority":"MEDIUM"}, 'BROKER');

  // 4. Deposit request
  await testEndpoint('POST', '/api/money/deposits', {accountId:"ACC-100045",amount:100,method:"WIRE",currency:"USD"}, 'BROKER');

  // 5. Notice (InfraOS)
  await testEndpoint('POST', '/api/notices', {type:"INFO",title:"Test Notice",body:"Test notice body"}, 'INFRAOS');

  // 6. Symbol (InfraOS)
  await testEndpoint('POST', '/api/symbols', {code:"TESTXYZ",description:"Test Symbol",group:"FOREX",pipSize:0.0001,contractSize:100000,digits:5}, 'INFRAOS');

  // 7. Change password
  await testEndpoint('POST', '/api/me/change-password', {currentPassword:"aeronex123",newPassword:"NewPass123!"}, 'BROKER');

  // 8. Tenant creation (InfraOS)
  await testEndpoint('POST', '/api/tenants', {name:"TestBroker",code:"TESTBRK2",primaryDomain:"test2.example.com",plan:"STARTER"}, 'INFRAOS');

  // 9. Account update
  await testEndpoint('PATCH', '/api/accounts/ACC-100045', {leverage:200}, 'BROKER');

  // 10. Actions
  await testEndpoint('POST', '/api/actions', {action:"recompute_risk",target:"BRK-1001"}, 'INFRAOS');

  console.log('=== DONE ===');
})();
