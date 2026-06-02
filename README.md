# Akademik Makale Öneri & Atıf Ağı Sistemi

> **Öğrenci:** [İsim Soyisim] — [Öğrenci No]  
> **Ders:** NoSQL Veritabanı Sistemleri — Bahar 2025-2026  
> **Proje:** P11 — Akademik Makale Öneri & Atıf Ağı  
> **Teknolojiler:** Neo4j + MongoDB + Node.js/Express  

---

## 📌 Proje Özeti

Akademisyen ve lisansüstü öğrencilere **atıf grafiği üzerinden makale önerisi** sunan platform. Neo4j ile atıf ağı (citation graph), Jaccard benzerliği, co-authorship, h-index hesabı; MongoDB ile makale metadata ve Türkçe full-text search.

## 🚀 Hızlı Başlangıç

### Gereksinimler
- Docker & Docker Compose
- Node.js 20+ (geliştirme için)

### Kurulum

```bash
# 1. Repo'yu klonla
git clone <repo-url>
cd makale-oneri

# 2. Docker ile başlat (Neo4j + MongoDB + Backend)
docker compose up -d

# 3. Hazır olmasını bekle (~60 saniye)
# Health check:
curl http://localhost:3000/health

# 4. Seed data yükle (550 makale, 250 yazar, 2500+ atıf)
cd backend
npm install
npm run seed

# 5. Test et
curl http://localhost:3000/search?q=derin+öğrenme
```

### Ortam Değişkenleri

`.env.example` dosyasını `.env` olarak kopyalayın:
```bash
cp .env.example .env
```

## 🏗️ Mimari

```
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

## 📡 API Endpoints

| Metod | Endpoint | Açıklama |
|-------|----------|----------|
| GET | `/health` | Dual DB sağlık kontrolü |
| POST | `/auth/register` | Kullanıcı kaydı |
| POST | `/auth/login` | JWT token al |
| POST | `/papers` | Makale ekle (dual DB) |
| GET | `/papers/:doi` | Makale detay |
| POST | `/papers/bulk-import` | Toplu import |
| GET | `/papers/:doi/similar` | Benzer makaleler (co-citation + Jaccard) |
| GET | `/papers/:doi/references` | Referans ağacı |
| GET | `/papers/:doi/cited-by` | Atıf verenler |
| GET | `/search` | Türkçe full-text arama |
| GET | `/authors/:orcid` | Yazar profili |
| GET | `/authors/:orcid/metrics` | h-index, i10-index |
| GET | `/authors/:orcid/coauthors` | Ortak yazar ağı |
| GET | `/authors/:orcid/papers` | Yazar makaleleri |
| POST | `/admin/gds/project` | Graph projection |
| POST | `/admin/gds/jaccard` | Jaccard similarity batch |
| POST | `/admin/gds/pagerank` | PageRank hesabı |
| POST | `/admin/gds/louvain` | Louvain community detection |
| POST | `/admin/metrics/batch` | h-index batch hesaplama |
| POST | `/users/me/viewed/:doi` | Okuma kaydı |
| GET | `/users/me/recommendations` | Kişisel öneriler |

## 🔑 Varsayılan Kullanıcılar

| Rol | Email | Şifre |
|-----|-------|-------|
| Admin | admin@makale.dev | admin123 |
| User | test@makale.dev | test123 |

## 🧪 Test

```bash
# Integration tests
cd backend && npm test

# Veya requests.http ile (VS Code REST Client)
```

## 📁 Proje Yapısı

```
makale-oneri/
├── docker-compose.yml
├── init-neo.cypher          # Neo4j constraints
├── init-mongo.js            # MongoDB indexes
├── .env.example
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── index.js         # Express app
│       ├── config/          # Environment config
│       ├── db/
│       │   ├── neo.js       # Neo4j driver
│       │   └── mongo.js     # MongoDB client
│       ├── middleware/
│       │   ├── auth.js      # JWT middleware
│       │   └── validate.js  # Joi validation
│       ├── routes/
│       │   ├── health.js
│       │   ├── auth.js
│       │   ├── papers.js
│       │   ├── authors.js
│       │   ├── search.js
│       │   ├── admin.js
│       │   └── users.js
│       ├── utils/
│       │   ├── logger.js    # Winston logger
│       │   └── validators.js # DOI/ORCID validation
│       └── seed.js          # Seed data generator
├── sample-data/
│   └── dergipark-sample.json
├── tests/
│   └── integration.test.js
├── docs/
│   └── production-readiness.md
└── requests.http
```

## 📊 Seed Data

- **550+** makale (Türkçe & İngilizce)
- **250+** yazar (gerçekçi Türk isimleri ve üniversiteler)
- **2500+** atıf ilişkisi
- **15** Türk akademik dergi

## 📚 Kullanılan Teknolojiler

- **Neo4j 5 Community** — Atıf grafiği, Jaccard, PageRank, Louvain
- **MongoDB 7** — Metadata, Türkçe text index, aggregation
- **Node.js + Express** — REST API
- **JWT** — Authentication
- **Joi** — Input validation
- **Winston** — Structured logging
- **Docker Compose** — Container orchestration
