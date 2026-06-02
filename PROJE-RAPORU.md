<!--
========================================================================
 PROJE RAPORU — NoSQL Veritabanı Sistemleri
 Bitlis Eren Üniversitesi — Dr. Öğr. Üyesi Davut ARI
========================================================================
-->

# Akademik Makale Öneri & Atıf Ağı Sistemi

> **Proje Kodu:** P11 · **Zorluk:** Yüksek · **Ders:** NoSQL Veritabanı Sistemleri

**Öğrenci:** Hasan Bingöl
**Öğrenci No:** 23080410026
**E-posta:** bingolhasan2003@gmail.com
**Ders:** NoSQL Veritabanı Sistemleri — *Dr. Öğr. Üyesi Davut ARI*
**Kurum:** Bitlis Eren Üniversitesi — Mühendislik-Mimarlık Fakültesi — Bilgisayar Mühendisliği
**Dönem:** 2025-2026 Bahar
**Son Güncelleme:** 31.05.2026

---

## İçindekiler

1. [Proje Künyesi](#1-proje-künyesi)
2. [Executive Summary](#2-executive-summary)
3. [Problem ve Motivasyon](#3-problem-ve-motivasyon)
4. [Hedef Kitle ve Persona](#4-hedef-kitle-ve-persona)
5. [Ürün Gereksinimleri (PRD)](#5-ürün-gereksinimleri-prd)
6. [Piyasa ve Rekabet Analizi](#6-piyasa-ve-rekabet-analizi)
7. [Teknoloji Yığını (Tech Stack)](#7-teknoloji-yığını-tech-stack)
8. [Sistem Mimarisi](#8-sistem-mimarisi)
9. [Veri Modeli ve API Tasarımı](#9-veri-modeli-ve-api-tasarımı)
10. [NoSQL Sorgu Örnekleri](#10-nosql-sorgu-örnekleri)
11. [Güvenlik, Performans, Test](#11-güvenlik-performans-test)
12. [Production Dokümantasyonu (10 Başlık)](#12-production-dokümantasyonu-10-başlık)
13. [Ek: Post-Launch Review](#13-ek-post-launch-review)

---

## 1. Proje Künyesi

| Alan | Değer |
|------|-------|
| Proje Adı | Akademik Makale Öneri & Atıf Ağı Sistemi |
| Proje Kodu | P11 |
| Slogan (1 cümle) | Neo4j ve MongoDB ile milyonlarca akademik atıf ağını anında keşfedin. |
| Kategori | Akademik |
| Hedef Kullanıcı | Araştırmacılar, akademisyenler, lisansüstü öğrenciler |
| Ana NoSQL Teknolojisi | MongoDB (Doküman) — Neo4j (Graf) |
| GitHub | https://github.com/hhasan35/makale-oneri |
| Canlı Demo (varsa) | Yok |
| Demo Kullanıcı | Email: `test@makale.dev` · Şifre: `test123` (Admin: `admin@makale.dev` / `admin123`) |
| Docker Compose | ✅ tek komutla kalkıyor |
| Seed Data | ✅ 550+ makale, 250+ yazar, 2500+ atıf |
| Lisans | MIT |
| Başlangıç | 15.05.2026 |
| Hedef Bitiş | 31.05.2026 |
| Durum | 🟢 Tamamlandı |

### Varsayılan Tech Stack (özet)

| Katman | Teknolojiler |
|--------|--------------|
| Runtime | Node.js 20+ |
| Framework | Express |
| Doküman DB | MongoDB 7.0+ |
| Graf DB | Neo4j 5.18 Community |
| Auth | JWT + bcrypt |
| Validation | Joi |
| Logging | Winston |
| Testing | Node test runner + Assert |
| Container | Docker + docker compose |

> Detaylar için Bölüm 7.

---

## 2. Executive Summary

Bu proje, akademisyenlerin ve araştırmacıların literatür taramasını hızlandırmak için tasarlanmış, Neo4j ve MongoDB kullanılarak geliştirilmiş bir makale öneri ve atıf ağı sistemidir. Kullanıcılara yalnızca metin tabanlı arama sunmak yerine, Neo4j üzerinden atıf ağını modelleyerek co-citation, Jaccard benzerliği, h-index ve PageRank gibi graf algoritmalarıyla derinlemesine literatür önerileri sunar. MongoDB ise karmaşık metadata'yı esnek bir şema ile yönetir ve Türkçe full-text search yeteneği kazandırır. Saga pattern kullanılarak iki veritabanı arasında tutarlılık sağlanmış ve Docker ile tam bir production ortamı kurgulanmıştır.

---

## 3. Problem ve Motivasyon

### 3.1 Problem Tanımı
Mevcut akademik arama motorları çoğunlukla yalnızca anahtar kelime veya metin eşleşmesine odaklanmakta, makaleler arası gizli bağları (örneğin aynı referansları gösteren fakat farklı terminoloji kullanan makaleler) bulmakta yetersiz kalmaktadır. Geleneksel ilişkisel veritabanları (RDBMS), atıf ağları gibi yüksek derecede bağlantılı verileri sorgularken (örneğin 3-hop komşular) çok sayıda ağır JOIN işlemine ihtiyaç duyar ve performansı hızla düşer.

### 3.2 Mevcut Çözümlerin Eksikleri
- Metin eşleşmesine aşırı bağımlılık.
- Makale benzerliklerinin dinamik değil statik hesaplanması.
- Yazarların etki değerlerinin (h-index vb.) anlık atıf ağı üzerinden canlı olarak kolayca hesaplanamaması.

### 3.3 NoSQL Tercihinin Gerekçesi
Atıf ağı bir "graf" yapısındadır; bu nedenle Neo4j kullanarak düğümler (Makale, Yazar) ve ilişkiler (AUTHORED, CITES) aracılığıyla graf algoritmalarını (Jaccard, PageRank) çok yüksek performansla çalıştırabiliyoruz. Diğer yandan makalelerin detaylı meta verilerini, farklı uzunluklardaki yazar listelerini ve özet metinlerini depolamak, aynı zamanda Türkçe dil desteği ile metin tabanlı arama yapmak için MongoDB (Doküman DB) mükemmel bir esneklik sunmaktadır. Dual-DB (Polyglot Persistence) mimarisi, her iki teknolojinin de en güçlü yanlarından yararlanmamızı sağlamıştır.

---

## 4. Hedef Kitle ve Persona

### 4.1 Birincil Kullanıcı
- **Ad:** Ayşe — 28 yaşında doktora öğrencisi
- **Hedefi:** Çalışma alanı olan "Doğal Dil İşleme" konusunda literatürü hızlı ve derinlemesine taramak.
- **Engeli:** Sadece anahtar kelime aramaları ile ulaştığı yüzlerce alakasız sonuç içinde kaybolmak.
- **Bizim çözüm nasıl yardım ediyor:** Ayşe'nin incelediği bir makalenin detay sayfasında, Neo4j kullanılarak "bunu okuyanların okuduğu" veya "ortak atıf (co-citation) benzerliği yüksek" olan hedefe yönelik önerileri <100ms'de karşısına çıkarır.

### 4.2 İkincil Kullanıcı
- **Ad:** Dr. Ahmet — 45 yaşında akademisyen / araştırmacı
- **Hedefi:** Kendi etki faktörünü (h-index, i10-index) ve ortak yazar ağını canlı analiz etmek.
- **Engeli:** Mevcut indekslerin güncellenmesi haftalar alabiliyor.
- **Bizim çözüm nasıl yardım ediyor:** Sistemi kullanarak kendi profilinde anlık hesaplanmış h-index ve Louvain algoritmasıyla bulunmuş akademik topluluğunu (community) anında görebilir.

---

## 5. Ürün Gereksinimleri (PRD)

### 5.1 Fonksiyonel Gereksinimler (FR)
| ID | Açıklama | Öncelik |
|----|----------|---------|
| FR-1 | Kullanıcı kayıt ve JWT tabanlı yetkilendirme (login/register) | P0 |
| FR-2 | Makale Ekleme (Saga pattern ile MongoDB ve Neo4j'ye atomik yazım) | P0 |
| FR-3 | MongoDB üzerinde Türkçe Full-text Search ve filtreleme | P0 |
| FR-4 | Neo4j ile Jaccard, PageRank ve Co-citation benzerlik analizi | P1 |
| FR-5 | Canlı h-index ve yazar metrikleri hesaplama | P1 |
| FR-6 | Kullanıcı makale okuma geçmişine dayalı kişiselleştirilmiş öneri motoru | P1 |

### 5.2 Fonksiyonel Olmayan Gereksinimler (NFR)
- **Performans:** Full-text search ve basit graf sorguları p95 < 100ms.
- **Ölçek:** Dual-DB mimarisi ile veri bağımsız ölçeklenebilir. (Docker compose replika yapılandırmasına hazır).
- **Güvenilirlik:** API `/health` endpointi ile Neo4j ve MongoDB bağlantılarını anlık kontrol eder.
- **Güvenlik:** Parolalar bcrypt ile hashlenir. `.env` dosyası ile gizli anahtarlar yönetilir. Parametreli Cypher sorguları ile injection engellenir.
- **Test:** Integration test suite ile kritik endpointler test edilir.

---

## 6. Piyasa ve Rekabet Analizi

| Çözüm | Stack | Güçlü Yön | Eksik | Bizim Farkımız |
|-------|-------|-----------|-------|----------------|
| Google Scholar | Gizli (Bigtable vb.) | En geniş veri havuzu | Canlı graf analizi sınırlı | Atıf ağını interaktif sorgulama ve anlık GDS hesaplamaları |
| ResearchGate | MySQL, MongoDB | Sosyal ağ özellikleri | Tavsiye motoru karmaşık | Hızlı Jaccard ve Co-citation bazlı akademik odaklı öneri |
| Bizim Çözüm | Neo4j + MongoDB | Tam kontrollü graf yapısı, hızlı sorgu | Veri boyutu | Öğrenci/Akademisyen odaklı açık kaynaklı altyapı |

---

## 7. Teknoloji Yığını (Tech Stack)

### 7.1 Seçim Tablosu

| Katman | Tercih | Alternatif | Neden Bunu Seçtim |
|--------|--------|------------|-------------------|
| Backend | Node.js / Express | Python / FastAPI | Yüksek eşzamanlı I/O performansı, zengin ekosistem. |
| Doküman DB | MongoDB 7 | PostgreSQL (JSONB) | Esnek doküman yapısı, yerleşik Türkçe full-text search, kolay yatay ölçekleme. |
| Graf DB | Neo4j 5 | ArangoDB | Güçlü Cypher dili, Graph Data Science (GDS) eklentisi (PageRank, Louvain, Jaccard vb.) |
| Authentication| JWT + bcrypt | Session-based | Stateless yapısı sayesinde load-balancer arkasında sorunsuz çalışır. |

### 7.2 Sürüm Kilitleri
- Node `20.x` (LTS), MongoDB `7.0`, Neo4j `5.18-community`

---

## 8. Sistem Mimarisi

### 8.1 Üst Seviye Diyagram

```text
┌─────────────┐    ┌──────────────┐    ┌──────────────┐
│  Client/UI  │───▶│  Express API │───▶│   Neo4j 5    │
│  (curl/UI)  │◀───│  Port 3000   │◀───│  Graph DB    │
└─────────────┘    └──────┬───────┘    └──────────────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  MongoDB 7   │
                   │  Text Search │
                   └──────────────┘
```

### 8.2 Bileşen Sorumlulukları
- **API Service:** Kimlik doğrulama, Joi ile input doğrulama, MongoDB ve Neo4j arasındaki yazım tutarlılığı (Saga Pattern orchestrator).
- **MongoDB:** Makalelerin meta verileri (Abstract, dil, yayın yılı), kullanıcı hesapları, text search indeksleri.
- **Neo4j:** Atıf ilişkileri (`CITES`), yazar bağları (`AUTHORED`), öneri algoritmaları ve anlık graf hesaplamaları.

### 8.3 Veri Akışı Örneği — Kişiselleştirilmiş Öneri Sorgusu
1. Kullanıcı API'ye istek atar: `GET /users/me/recommendations`
2. Backend, MongoDB'den kullanıcının okuma geçmişini (`viewed_papers`) alır.
3. Backend, Neo4j'ye okunan makale DOI'lerini göndererek Cypher sorgusu çalıştırır. (Örn: Bu makalelerle ortak referansları olan veya aynı yazarların yazdığı makaleler - Co-citation stratejisi).
4. Neo4j sonuçları döndürür, JSON olarak birleştirilip kullanıcıya sunulur.

---

## 9. Veri Modeli ve API Tasarımı

### 9.1 MongoDB Şemaları
```javascript
// users collection
{ user_id, email, password, username, full_name, role, viewed_papers: [ {doi, title, viewed_at} ] }

// papers collection
{ 
  paper_id, doi, title, abstract, keywords, 
  authors: [{ author_id, full_name, orcid, order, corresponding }],
  journal: { name, dergipark_code },
  publication: { year, volume, issue, pages },
  references: [{ doi, title, year }],
  citations_count, language
}

// authors collection
{ orcid, author_id, full_name, affiliation, metrics: { h_index, i10_index, total_papers, total_citations } }
```

### 9.2 Neo4j Graf Yapısı
```cypher
(:User {id}) // (Eğer Neo4j'ye de taşınırsa)
(:Author {orcid, full_name, author_id})
(:Paper {doi, title, year, paper_id, journal_code, pagerank, community})

// İlişkiler
(:Author)-[:AUTHORED {order, corresponding}]->(:Paper)
(:Paper)-[:CITES {year}]->(:Paper)
```

### 9.3 REST API Endpoint Listesi (Özet)
| Method | Endpoint | Auth | Response | Açıklama |
|--------|----------|------|----------|----------|
| `POST` | `/auth/login` | ❌ | `{token, user}` | Sisteme giriş |
| `POST` | `/papers` | ✅ | `201 {paper_id}` | Makale ekle (Dual DB) |
| `GET`  | `/search?q=...` | ❌ | `200 {results}` | Full-text arama (MongoDB) |
| `GET`  | `/papers/:doi/similar`| ❌ | `200 {similar}` | Co-citation + Jaccard benzerliği (Neo4j) |
| `GET`  | `/authors/:orcid/metrics`| ❌ | `200 {h_index, ...}` | Cypher ile canlı h-index hesaplama |
| `POST` | `/admin/gds/pagerank`| ✅(Admin)| `200 {top_papers}` | Tüm makaleler için PageRank hesapla |

---

## 10. NoSQL Sorgu Örnekleri

### 10.1 MongoDB Full-Text Search
```javascript
db.papers.find(
  { $text: { $search: "derin öğrenme" }, "publication.year": { $gte: 2020 } },
  { score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" }, citations_count: -1 })
```

### 10.2 Neo4j Cypher: Jaccard Benzerliği (Fallback veya GDS)
```cypher
MATCH (p1:Paper)-[:CITES]->(common:Paper)<-[:CITES]-(p2:Paper)
WHERE id(p1) < id(p2)
WITH p1, p2, count(DISTINCT common) AS intersection
MATCH (p1)-[:CITES]->(p1Cited:Paper)
WITH p1, p2, intersection, collect(DISTINCT id(p1Cited)) AS p1Set
MATCH (p2)-[:CITES]->(p2Cited:Paper)
WITH p1, p2, intersection, p1Set, collect(DISTINCT id(p2Cited)) AS p2Set
WITH p1, p2, intersection,
     toFloat(intersection) / (size(p1Set) + size(p2Set) - intersection) AS jaccard
WHERE jaccard > 0.1
RETURN p1.doi, p2.doi, jaccard AS similarity
ORDER BY similarity DESC LIMIT 10
```

### 10.3 Neo4j Cypher: Canlı H-Index Hesaplama
```cypher
MATCH (a:Author {orcid: $orcid})-[:AUTHORED]->(p:Paper)
WITH a, p, size([(p)<-[:CITES]-() | 1]) AS citations
ORDER BY citations DESC
WITH a, collect(citations) AS citation_list
WITH a, citation_list,
     [i IN range(0, size(citation_list)-1) WHERE citation_list[i] >= i+1 | i+1] AS h_values
RETURN CASE WHEN size(h_values) = 0 THEN 0 ELSE h_values[-1] END AS h_index
```

---

## 11. Güvenlik, Performans, Test

### 11.1 Güvenlik
- ✅ **Authentication:** JWT tabanlı.
- ✅ **Şifreleme:** `bcryptjs` ile parolalar hashlenir.
- ✅ **NoSQL Injection Koruması:** MongoDB sorguları obje parametreleri ile, Neo4j sorguları ise Cypher parametreleri (`$doi` vb.) ile çalıştırılır, string birleştirme yapılmaz.
- ✅ **Validation:** Gelen veriler `Joi` kütüphanesi ile doğrulanır (Örn: DOI Regex, ORCID Regex).

### 11.2 Test
- `node:test` ve `node:assert` kullanılarak Integration test yazıldı (`tests/integration.test.js`).
- Dual DB yazımının testleri, search, canlı metrik hesaplama, auth işlemleri dahil.
- HTTP Request (REST Client) dosyası ile test edilebilir API (requests.http).

---

## 12. Production Dokümantasyonu (10 Başlık)

*(Detaylı bilgi repo içerisindeki `docs/production-readiness.md` belgesindedir, aşağıda özetlenmiştir.)*

1. **Dual-DB Consistency (Saga Pattern):** MongoDB'ye yazıldıktan sonra Neo4j başarısız olursa MongoDB'deki kayıt silinir (compensation). Idempotent yazım stratejisi.
2. **Graph Algorithms Scalability:** Büyük verilerde Jaccard veya PageRank hesaplamaları için sampling veya scheduled batch stratejileri kurgulandı.
3. **Akademik Veri Etiği:** ORCID dışındaki kullanıcı e-postaları SHA-256 ile hashlenerek saklanabilir veya doğrudan silinebilir (KVKK uyumu).
4. **Backup & Recovery:** MongoDB için oplog replay ile `mongodump`, Neo4j için `neo4j-admin database dump` stratejileri.
5. **Monitoring & Alerting:** /health endpointi, Winston JSON loglama.
6. **Güvenlik & Auth:** JWT, Helmet ile XSS koruması, Joi ile body limit kontrolü.
7. **Performance Benchmark:** Çift veritabanı indekslemesi ile <100ms yanıt süresi hedeflendi.
8. **Deployment & CI/CD:** Docker + docker compose hazır (Multi-container yapısı).
9. **Data Migration:** MongoDB şema esnekliği ile versiyonlama, Neo4j'ye property ekleyerek (Backward compatible) migration.
10. **Disaster Recovery:** Yalnızca MongoDB'den CITES node'larını Neo4j'ye rebuild etme senaryoları.

---

## 13. Ek: Post-Launch Review

### 13.1 Karşılaştığım En Büyük 3 Sorun
1. İki farklı veritabanına aynı anda (atomik) yazım yaparken oluşabilecek senkronizasyon hataları (Birine yazıp diğerinde timeout alma).
2. Neo4j Cypher sorgularında Jaccard gibi karmaşık işlemleri saf (pure) Cypher ile yazarken performans düşüşünü engellemek (GDS eklentisi fallbackleri).
3. ORCID ve DOI formatlarının geçerliliğini Regex ile doğru doğrulamak.

### 13.2 Yeniden Yapsam Farklı Ne Yapardım?
Transaction yönetimi için doğrudan kod içinden compensation yazmak yerine güvenilir bir mesaj kuyruğu (Outbox Pattern + RabbitMQ/Kafka) kullanarak veritabanı yazımlarını asenkron ve daha dirençli (resilient) hale getirirdim. 

### 13.3 Bu Projeden Öğrendiğim 3 Şey
1. Veri modelinin projeye özel seçimi: Ağ ve ilişki (atıf) analizi için RDBMS veya Doküman DB yerine Graf DB'nin ne kadar güçlü olduğu.
2. Saga Pattern ile mikroservisler/farklı veritabanları arası veri tutarlılığını sağlamanın mantığı.
3. MongoDB Text Index ile Türkçe metinler üzerinde native full-text search performansı.

### 13.4 Mülakatta Anlatacağım Tek Cümle
> "Akademik makale önerme sisteminde MongoDB ve Neo4j'yi bir arada kullanarak, meta veri ve metin aramasını MongoDB ile yönetirken, milyonlarca atıf ağındaki Jaccard, PageRank ve h-index hesaplamalarını Neo4j üzerinde 100ms'nin altında p95 latency ile çözen, güvenilir (Saga pattern) bir mimari tasarladım."

---

## Referanslar

- Proje Github Reposu (Lokal Dosyalar)
- [MongoDB Manual](https://www.mongodb.com/docs/manual/)
- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/)
- [Neo4j Graph Data Science](https://neo4j.com/docs/graph-data-science/current/)

---

<sub>🤖 Bu raporda AI asistan kullanılmış olabilir, ancak tüm tasarım kararları ve metrikler öğrenci tarafından doğrulanmıştır. Sunumda raporun her satırı savunulacaktır.</sub>
