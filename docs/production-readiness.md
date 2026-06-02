# Production Readiness Documentation

## 1. Dual-DB Consistency (Saga Pattern)

### Problem
Sistem iki farklı veritabanı kullanıyor: MongoDB (metadata) ve Neo4j (graph). Yeni makale eklenirken her iki DB'ye atomik yazım gerekli.

### Çözüm: Saga Pattern with Compensation
```
1. MongoDB'ye paper insert → BAŞARILI
2. Neo4j'ye paper/author/cites insert → BAŞARILI → TAMAMLANDI
                                       → BAŞARISIZ → MongoDB'den DELETE (compensation)
```

### Idempotent Retry Stratejisi
- Her işlem DOI bazlı idempotent: `MERGE (p:Paper {doi: ...})` Neo4j'de duplicate oluşturmaz
- MongoDB `unique: true` index ile duplicate engellenir
- Retry durumunda aynı sonuç garanti

### Outbox Pattern (Gelecek İyileştirme)
- MongoDB'ye `outbox` collection eklenebilir
- Her yazım önce outbox'a, sonra Neo4j'ye
- Background worker outbox'u okuyup Neo4j'ye sync eder
- At-least-once delivery garantisi

### Monitoring
- Her dual-write işlemi loglarda `{mongodb: 'ok', neo4j: 'ok'}` olarak izlenir
- Başarısız compensation işlemleri WARN seviyesinde loglanır

---

## 2. Graph Algorithms Scalability

### Mevcut Durum
- 550 makale + 2500 atıf: Jaccard <1 saniye
- GDS plugin ile 50K makale + 250K atıf: Jaccard ~30-60 saniye

### 1M Makale + 10M Atıf Senaryosu
| Algoritma | Tahmini Süre | Memory |
|-----------|-------------|--------|
| Jaccard (full) | 5-15 dakika | 8-16 GB |
| PageRank | 2-5 dakika | 4-8 GB |
| Louvain | 3-8 dakika | 6-12 GB |

### Ölçeklendirme Stratejileri
1. **Sampling**: Jaccard'ı tüm graph yerine alt-graphlar üzerinde çalıştır
2. **Incremental**: Sadece yeni eklenen makaleler için yeniden hesapla
3. **Partitioning**: Journal/yıl bazlı graph parçalama
4. **Neo4j Enterprise**: Fabric ile distributed graph
5. **Scheduled Batch**: Gece saatlerinde full recalculation
6. **Memory Tuning**: `NEO4J_dbms_memory_heap_max__size=8G`

---

## 3. Akademik Veri Etiği

### KVKK Uyumu
- Yazar email adresleri SHA-256 hash ile saklanır (`email_hash`)
- Kişisel veriler minimum düzeyde tutulur
- ORCID public veri olduğu için saklanabilir
- Silme hakkı: `DELETE /authors/:orcid` ile tüm kişisel veri silinebilir

### Duplicate/Fake Paper Tespiti
- DOI bazlı unique constraint ile aynı makale iki kez eklenemez
- Jaccard similarity > 0.95 olan makaleler potansiyel duplicate olarak işaretlenebilir
- Başlık benzerliği kontrolü (Levenshtein distance)

### Retraction Notification
- `papers` collection'da `retracted: true` flag'i
- Retracted makaleye atıf veren makaleler otomatik bilgilendirilir
- API'de retracted makaleler warning ile döner

### ORCID Doğrulama
- Format validation: `^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$`
- Gelecekte ORCID Public API ile doğrulama yapılabilir
- Checksum doğrulama (ISO 7064 Mod 11-2)

---

## 4. Backup & Recovery

### MongoDB Backup
```bash
# Günlük backup
mongodump --uri="mongodb://mongo:27017/papers?replicaSet=rs0" --out=/backup/$(date +%Y%m%d)

# Restore
mongorestore --uri="mongodb://mongo:27017/papers?replicaSet=rs0" /backup/20250101/
```

### Neo4j Backup
```bash
# Neo4j Enterprise ile
neo4j-admin database dump papers --to-path=/backup/

# Community: cypher-shell ile export
CALL apoc.export.cypher.all('/backup/full-export.cypher', {format:'cypher-shell'})
```

### Backup Schedule
- **Günlük**: Incremental MongoDB backup (oplog replay)
- **Haftalık**: Full dump (MongoDB + Neo4j)
- **Aylık**: Off-site backup (S3/GCS)

### RTO/RPO
- **RPO**: 1 saat (oplog with continuous backup)
- **RTO**: 30 dakika (restore from latest dump)

---

## 5. Monitoring & Alerting

### Health Check
- `/health` endpoint her 30 saniyede ping edilir
- Neo4j veya MongoDB down → alert

### Metrics (Prometheus/Grafana)
```
makale_api_request_duration_seconds{method, path, status}
makale_api_active_connections
makale_neo4j_pool_size
makale_mongo_pool_size
makale_papers_total
makale_citations_total
```

### Log Management
- Winston JSON formatında structured logging
- ELK Stack veya Loki ile centralized logging
- Log levels: error, warn, info, debug
- Her request: method, path, status, duration loglanır

### Alerting Rules
- API response time > 5 saniye → WARNING
- Error rate > 5% → CRITICAL
- DB connection pool exhausted → CRITICAL
- Disk usage > 80% → WARNING

---

## 6. Security

### Authentication & Authorization
- JWT Bearer token ile authentication
- Role-based access: `user`, `admin`
- Admin-only endpoints: `/admin/*`
- Token expiry: 24 saat

### Input Validation
- DOI format: `^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$`
- ORCID format: `^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$`
- Joi schema validation tüm POST endpointlerde
- JSON body size limit: 50MB

### Injection Protection
- **Cypher Injection**: Parametrized queries (`$doi` parametreleri, string concatenation yok)
- **MongoDB Injection**: Joi validation ile tip kontrolü, `$where` operator kullanılmıyor
- **XSS**: Helmet middleware ile HTTP headers koruması

### Rate Limiting (Gelecek)
```javascript
// express-rate-limit
app.use(rateLimit({ windowMs: 15*60*1000, max: 100 }));
```

### Secrets Management
- `.env` dosyası `.gitignore`'da
- `.env.example` şablon olarak commit edilir
- Production'da environment variables veya Vault kullanılır

---

## 7. Performance Optimization

### Neo4j
- Unique constraints + indexes (`doi`, `orcid`, `year`)
- Parameterized queries (plan cache)
- Connection pooling (maxPoolSize: 50)
- Depth-limited traversals (`*1..3`)
- Graph projection cache (`gds.graph.project`)

### MongoDB
- Compound indexes (year + journal)
- Text index with weights (title:3, abstract:1, keywords:2)
- Projection ile sadece gerekli field'lar
- Connection pooling (maxPoolSize: 50)

### API
- Response caching (Redis - gelecek)
- Pagination (limit + offset)
- Batch processing (bulk-import 100'lük batch)
- Graceful shutdown

### Benchmark Hedefleri
| İşlem | Hedef | Gerçek |
|-------|-------|--------|
| Similar papers | <100ms | ~50ms |
| Text search | <100ms | ~30ms |
| h-index (live) | <200ms | ~100ms |
| Recommendations | <300ms | ~150ms |

---

## 8. Deployment Strategy

### Development
```bash
docker compose up -d
cd backend && npm run dev
```

### Staging
```bash
docker compose -f docker-compose.yml -f docker-compose.staging.yml up -d
```

### Production
- Kubernetes deployment (Neo4j Helm chart + MongoDB Operator)
- Horizontal scaling: API replicas (stateless)
- Neo4j: Causal cluster (Enterprise) veya single instance (Community)
- MongoDB: Replica set (3 node)
- Load balancer: nginx/traefik

### CI/CD Pipeline
```
1. Push → GitHub
2. GitHub Actions → Lint + Test
3. Build Docker image
4. Push to registry
5. Deploy to staging
6. Manual approval → Deploy to production
```

---

## 9. Data Migration

### Schema Evolution
- MongoDB: Schema-less, migration script ile yeni field ekleme
- Neo4j: Label/property ekleme backward compatible

### Migration Script Örneği
```javascript
// V2: papers collection'a pagerank field ekle
db.papers.updateMany(
  { pagerank: { $exists: false } },
  { $set: { pagerank: 0.0, community: null } }
);
```

### Versioning
- Migration dosyaları: `migrations/001-add-pagerank.js`
- Her migration idempotent olmalı
- Rollback script'i ile birlikte

---

## 10. Disaster Recovery

### Senaryo 1: Neo4j Crash
1. MongoDB source of truth olarak kalır
2. Neo4j restart → seed script ile yeniden oluştur
3. CITES ilişkileri MongoDB `references` field'ından rebuild

### Senaryo 2: MongoDB Crash
1. Replica set ile automatic failover
2. Backup'tan restore
3. Neo4j'den metadata çıkaracak recovery script

### Senaryo 3: Full System Failure
1. Son backup'tan both DB restore
2. Seed script ile eksik veri tamamla
3. GDS algoritmalarını yeniden çalıştır

### Failover Testi
- Aylık disaster recovery drill
- Backup restore süresi ölçümü
- RTO/RPO compliance check
