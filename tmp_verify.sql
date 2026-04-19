SELECT 'Incident' as tbl, count(*) FROM "Incident"
UNION ALL SELECT 'AuditEntry', count(*) FROM "AuditEntry"
UNION ALL SELECT 'SupportTicket', count(*) FROM "SupportTicket"
UNION ALL SELECT 'SecurityEvent', count(*) FROM "SecurityEvent"
UNION ALL SELECT 'Trade', count(*) FROM "Trade"
UNION ALL SELECT 'SymbolMaster', count(*) FROM "SymbolMaster";