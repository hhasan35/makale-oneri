// MongoDB Initialization Script
// This runs inside the mongo container on first startup

db = db.getSiblingDB('papers');

// Papers collection indexes
db.papers.createIndex({ doi: 1 }, { unique: true });
db.papers.createIndex({ "authors.orcid": 1 });
db.papers.createIndex({ "publication.year": -1 });
db.papers.createIndex({ "journal.dergipark_code": 1 });
db.papers.createIndex({ paper_id: 1 }, { unique: true });
db.papers.createIndex({ language: 1 });
db.papers.createIndex({ citations_count: -1 });

// Turkish text index for full-text search
db.papers.createIndex(
  { title: "text", abstract: "text", keywords: "text" },
  {
    default_language: "turkish",
    weights: { title: 3, abstract: 1, keywords: 2 },
    name: "text_search_turkish"
  }
);

// Authors collection indexes
db.authors.createIndex({ orcid: 1 }, { unique: true });
db.authors.createIndex({ author_id: 1 }, { unique: true });
db.authors.createIndex({ full_name: 1 });
db.authors.createIndex({ affiliation: 1 });
db.authors.createIndex({ "metrics.h_index": -1 });

// Users collection indexes
db.users.createIndex({ email: 1 }, { unique: true });
db.users.createIndex({ username: 1 }, { unique: true });

print("MongoDB indexes created successfully!");
