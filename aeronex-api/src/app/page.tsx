export default function Page() {
  return (
    <main style={{ fontFamily: "system-ui", padding: 24, lineHeight: 1.6 }}>
      <h1>AeroNex API</h1>
      <p>Shared backend for the AeroNex ecosystem (InfraOS · Broker Terminal · Client Terminal).</p>
      <p>See <code>/api/health</code> · <code>/api/me</code> · <code>/api/tenants</code> · <code>/api/trades</code> · …</p>
      <p>Authentication: <code>POST /api/auth/callback/credentials</code></p>
    </main>
  );
}
