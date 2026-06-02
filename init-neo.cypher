// Neo4j Initialization Script
// Constraints
CREATE CONSTRAINT paper_doi_unique IF NOT EXISTS FOR (p:Paper) REQUIRE p.doi IS UNIQUE;
CREATE CONSTRAINT author_orcid_unique IF NOT EXISTS FOR (a:Author) REQUIRE a.orcid IS UNIQUE;
CREATE CONSTRAINT journal_code_unique IF NOT EXISTS FOR (j:Journal) REQUIRE j.dergipark_code IS UNIQUE;

// Indexes
CREATE INDEX paper_year IF NOT EXISTS FOR (p:Paper) ON (p.year);
CREATE INDEX paper_journal IF NOT EXISTS FOR (p:Paper) ON (p.journal_code);
CREATE INDEX paper_id_idx IF NOT EXISTS FOR (p:Paper) ON (p.paper_id);
CREATE INDEX author_id_idx IF NOT EXISTS FOR (a:Author) ON (a.author_id);
CREATE INDEX author_name_idx IF NOT EXISTS FOR (a:Author) ON (a.full_name);
