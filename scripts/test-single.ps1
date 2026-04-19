$base = "http://localhost:4103"
$headers = @{ "X-Demo-Realm" = "BROKER"; "Content-Type" = "application/json" }
$body = '{"accountId":"","symbol":"EURUSD","side":"BUY","volume":0.1,"openPrice":1.0850}'

try {
    $r = Invoke-WebRequest -Uri "$base/api/trades" -Method POST -Body $body -UseBasicParsing -TimeoutSec 10 -Headers $headers
    Write-Host "Status: $($r.StatusCode)"
    Write-Host "Body: $($r.Content)"
} catch {
    $resp = $_.Exception.Response
    $code = $resp.StatusCode.value__
    $stream = $resp.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($stream)
    $errorBody = $reader.ReadToEnd()
    Write-Host "Status: $code"
    Write-Host "Error: $errorBody"
}
