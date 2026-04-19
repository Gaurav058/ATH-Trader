$base = "http://localhost:4103"

function Test-Write($name, $uri, $method, $body, $realm) {
    $headers = @{ "X-Demo-Realm" = $realm; "Content-Type" = "application/json" }
    try {
        $r = Invoke-WebRequest -Uri "$base$uri" -Method $method -Body $body -UseBasicParsing -TimeoutSec 10 -Headers $headers
        Write-Host "$name : $($r.StatusCode) OK"
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        Write-Host "$name : $code FAIL"
    }
}

Write-Host "=== WRITE OPERATION TESTS ==="

Test-Write "POST /api/trades" "/api/trades" "POST" '{"accountId":"","symbol":"EURUSD","side":"BUY","volume":0.1,"openPrice":1.0850}' "BROKER"

Test-Write "POST /api/tickets" "/api/tickets" "POST" '{"subject":"Test ticket","body":"test body","category":"general","priority":"MEDIUM"}' "BROKER"

Test-Write "POST /api/money/deposits" "/api/money/deposits" "POST" '{"accountId":"any","amount":100,"method":"WIRE"}' "BROKER"

Test-Write "POST /api/notices" "/api/notices" "POST" '{"type":"INFO","title":"Test","body":"Test notice"}' "INFRAOS"

Test-Write "POST /api/symbols" "/api/symbols" "POST" '{"code":"TESTPAIR","name":"Test Pair","category":"FOREX","digits":5,"contractSize":100000}' "INFRAOS"

Test-Write "POST /api/actions" "/api/actions" "POST" '{"action":"recompute_risk","target":"BRK-1001"}' "INFRAOS"

Test-Write "POST /api/me/change-password" "/api/me/change-password" "POST" '{"currentPassword":"aeronex123","newPassword":"aeronex123"}' "BROKER"

Test-Write "PATCH /api/accounts/ACC-1001" "/api/accounts/ACC-1001" "PATCH" '{"leverage":200}' "BROKER"

Test-Write "POST /api/tenants" "/api/tenants" "POST" '{"name":"TestBroker","code":"TESTBRK","primaryDomain":"test.example.com","plan":"STARTER"}' "INFRAOS"

Test-Write "DELETE /api/sessions/test" "/api/sessions/test" "DELETE" '{}' "INFRAOS"

Write-Host "=== DONE ==="
