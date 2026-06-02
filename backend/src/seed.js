require('dotenv').config();
const neo4j = require('neo4j-driver');
const { MongoClient } = require('mongodb');
const config = require('./config');

// ===== Turkish Academic Seed Data Generator =====
const UNIVERSITIES = [
  'Bitlis Eren Üniversitesi','İstanbul Teknik Üniversitesi','ODTÜ','Boğaziçi Üniversitesi',
  'Hacettepe Üniversitesi','Ankara Üniversitesi','Ege Üniversitesi','Gazi Üniversitesi',
  'Dokuz Eylül Üniversitesi','Yıldız Teknik Üniversitesi','Sabancı Üniversitesi',
  'Koç Üniversitesi','Bilkent Üniversitesi','Fırat Üniversitesi','Erciyes Üniversitesi',
  'Sakarya Üniversitesi','Atatürk Üniversitesi','Karadeniz Teknik Üniversitesi',
  'Çukurova Üniversitesi','Gebze Teknik Üniversitesi'
];

const DEPARTMENTS = [
  'Bilgisayar Mühendisliği','Elektrik-Elektronik Mühendisliği','Yazılım Mühendisliği',
  'Matematik','Fizik','Kimya','Biyoloji','Makine Mühendisliği',
  'Endüstri Mühendisliği','İnşaat Mühendisliği','Tıp Fakültesi','İstatistik'
];

const JOURNALS = [
  {code:'beufbd',name:'Bitlis Eren Üniversitesi Fen Bilimleri Dergisi',q:'Q4'},
  {code:'tubitak-mbd',name:'Turkish Journal of Electrical Engineering',q:'Q3'},
  {code:'trasd',name:'Türkiye Araştırma Dergisi',q:'Q3'},
  {code:'pajes',name:'Pamukkale Journal of Engineering Sciences',q:'Q3'},
  {code:'gujs',name:'Gazi University Journal of Science',q:'Q3'},
  {code:'saucis',name:'SAU Journal of Computer and Information Sciences',q:'Q4'},
  {code:'jfae',name:'Journal of Faculty of Agriculture',q:'Q4'},
  {code:'tbd',name:'Türkiye Bilişim Dergisi',q:'Q4'},
  {code:'duje',name:'Dicle University Journal of Engineering',q:'Q4'},
  {code:'ijisae',name:'Intl Journal of Intelligent Systems and Applications in Eng',q:'Q3'},
  {code:'sdufenbed',name:'Süleyman Demirel Üniversitesi Fen Bilimleri Dergisi',q:'Q4'},
  {code:'bseu',name:'Bilecik Şeyh Edebali Üniversitesi Fen Bilimleri Dergisi',q:'Q4'},
  {code:'cukurova-eng',name:'Çukurova Üniversitesi Mühendislik Dergisi',q:'Q4'},
  {code:'ksu-eng',name:'Kahramanmaraş Sütçü İmam Ünv Müh Bilimleri Dergisi',q:'Q4'},
  {code:'firat-eng',name:'Fırat Üniversitesi Mühendislik Bilimleri Dergisi',q:'Q4'},
];

const RESEARCH_AREAS = [
  ['Yapay Zeka','Derin Öğrenme','Makine Öğrenmesi','Sinir Ağları'],
  ['Doğal Dil İşleme','NLP','Metin Madenciliği','Türkçe İşleme'],
  ['Görüntü İşleme','Bilgisayarla Görü','Nesne Tanıma','CNN'],
  ['Veri Madenciliği','Büyük Veri','Veri Analizi','İstatistik'],
  ['Siber Güvenlik','Kriptografi','Ağ Güvenliği','Blokzincir'],
  ['IoT','Gömülü Sistemler','Sensör Ağları','Akıllı Sistemler'],
  ['Bulut Bilişim','Dağıtık Sistemler','Mikroservisler','DevOps'],
  ['Biyomedikal','Sağlık Bilişimi','Tıbbi Görüntüleme','Gen Analizi'],
  ['Robotik','Otonom Sistemler','Kontrol Sistemleri','Mekatronik'],
  ['Optimizasyon','Metasezgisel','Genetik Algoritma','Sürü Zekası'],
];

const TITLES_TR = [
  'için Derin Öğrenme Tabanlı Bir Yaklaşım','Üzerine Karşılaştırmalı Bir Çalışma',
  'Alanında Makine Öğrenmesi Uygulamaları','için Yeni Bir Hibrit Yöntem',
  'Probleminde Yapay Sinir Ağları ile Çözüm','Tabanlı Akıllı Sistem Tasarımı',
  'ile Performans Analizi','Kullanılarak Otomatik Sınıflandırma',
  'için Transformer Tabanlı Model Geliştirme','Alanında Büyük Veri Analitiği',
  'ile Anomali Tespiti','için Evrimsel Hesaplama Yöntemleri',
  'Tabanlı Tahmin Modeli','Üzerine Deneysel Bir Araştırma',
  'ile Gerçek Zamanlı İzleme Sistemi','Alanında Transfer Öğrenme',
  'için Bulanık Mantık Yaklaşımı','ile Otomatik Özellik Çıkarma',
  'Tabanlı Karar Destek Sistemi','için Çok Katmanlı Güvenlik Modeli',
];

const KEYWORDS_TR = [
  'yapay zeka','derin öğrenme','makine öğrenmesi','sinir ağları','CNN','LSTM','Transformer',
  'NLP','metin madenciliği','duygu analizi','Türkçe','sınıflandırma','kümeleme','tahmin',
  'görüntü işleme','nesne tanıma','segmentasyon','veri madenciliği','büyük veri',
  'siber güvenlik','kriptografi','IoT','bulut bilişim','robotik','optimizasyon',
  'genetik algoritma','bulanık mantık','BERT','GPT','transfer öğrenme','GAN',
  'pekiştirmeli öğrenme','doğal dil işleme','bilgi çıkarma','özetleme',
];

function pick(arr) { return arr[Math.floor(Math.random()*arr.length)]; }
function pickN(arr,n) { const s=[...arr]; const r=[]; for(let i=0;i<Math.min(n,s.length);i++){const j=Math.floor(Math.random()*s.length);r.push(s.splice(j,1)[0]);} return r; }
function orcid(i) { const n=String(i).padStart(4,'0'); return `0000-0001-${n.slice(0,4)}-${String(1000+i).slice(-4)}`; }

async function seed() {
  console.log('🌱 Starting seed process...');

  // Connect to MongoDB
  const mongoClient = new MongoClient(config.mongo.url);
  await mongoClient.connect();
  const db = mongoClient.db(config.mongo.dbName);
  console.log('✅ MongoDB connected');

  // Connect to Neo4j
  const neoDriver = neo4j.driver(config.neo4j.uri, neo4j.auth.basic(config.neo4j.user, config.neo4j.password));
  await neoDriver.verifyConnectivity();
  console.log('✅ Neo4j connected');

  // Clear existing data
  console.log('🧹 Clearing existing data...');
  await db.collection('papers').deleteMany({});
  await db.collection('authors').deleteMany({});
  const clearSession = neoDriver.session({defaultAccessMode:neo4j.session.WRITE});
  await clearSession.run('MATCH (n) DETACH DELETE n');
  await clearSession.close();

  // Create constraints
  const csess = neoDriver.session({defaultAccessMode:neo4j.session.WRITE});
  try {
    await csess.run('CREATE CONSTRAINT paper_doi_unique IF NOT EXISTS FOR (p:Paper) REQUIRE p.doi IS UNIQUE');
    await csess.run('CREATE CONSTRAINT author_orcid_unique IF NOT EXISTS FOR (a:Author) REQUIRE a.orcid IS UNIQUE');
    await csess.run('CREATE INDEX paper_year IF NOT EXISTS FOR (p:Paper) ON (p.year)');
  } catch(e){}
  await csess.close();

  // Generate 250 Authors
  const NUM_AUTHORS = 250;
  const authors = [];
  const firstNames = ['Ayşe','Mehmet','Fatma','Ali','Zeynep','Mustafa','Elif','Ahmet','Hatice','Hasan','Emine','Hüseyin','Merve','İbrahim','Esra','Ömer','Büşra','Murat','Derya','Can','Selin','Emre','Aslı','Oğuz','Gül','Barış','Pınar','Serkan','Yasemin','Tolga','Deniz','Cem','Sibel','Uğur','Berna','Kemal'];
  const lastNames = ['Demir','Yılmaz','Kaya','Çelik','Şahin','Öztürk','Aydın','Arslan','Doğan','Kılıç','Aslan','Çetin','Koç','Kurt','Özdemir','Yıldırım','Polat','Erdoğan','Tekin','Korkmaz','Acar','Bulut','Güneş','Altın','Kaplan','Uçar','Bayram','Karadağ','Güler','Aksoy','Taş','Bozkurt','Karaca','Sönmez','Durmaz','Tunç'];
  const titles = ['Prof. Dr.','Doç. Dr.','Dr. Öğr. Üyesi','Arş. Gör. Dr.','Arş. Gör.'];

  for (let i=0; i<NUM_AUTHORS; i++) {
    const fn = pick(firstNames), ln = pick(lastNames);
    const areas = RESEARCH_AREAS[i % RESEARCH_AREAS.length];
    authors.push({
      author_id: `A-${String(i).padStart(5,'0')}`,
      orcid: orcid(i),
      full_name: `${fn} ${ln}`,
      title: pick(titles),
      affiliation: pick(UNIVERSITIES),
      department: pick(DEPARTMENTS),
      email_hash: `sha256:${Math.random().toString(36).substr(2,40)}`,
      metrics:{h_index:0,i10_index:0,total_papers:0,total_citations:0,last_calculated:null},
      research_areas: pickN(areas,3),
      created_at: new Date(),
    });
  }

  await db.collection('authors').insertMany(authors);
  console.log(`✅ ${NUM_AUTHORS} authors inserted into MongoDB`);

  // Neo4j authors
  let neoSess = neoDriver.session({defaultAccessMode:neo4j.session.WRITE});
  for (let i=0;i<authors.length;i+=50) {
    const batch = authors.slice(i,i+50);
    await neoSess.run(
      `UNWIND $batch AS a
       MERGE (au:Author {orcid: a.orcid})
       ON CREATE SET au.full_name=a.full_name, au.author_id=a.author_id, au.kurum=a.affiliation`,
      {batch: batch.map(a=>({orcid:a.orcid,full_name:a.full_name,author_id:a.author_id,affiliation:a.affiliation}))}
    );
  }
  await neoSess.close();
  console.log(`✅ ${NUM_AUTHORS} authors inserted into Neo4j`);

  // Generate 550 Papers
  const NUM_PAPERS = 550;
  const papers = [];
  for (let i=0; i<NUM_PAPERS; i++) {
    const areaIdx = i % RESEARCH_AREAS.length;
    const area = RESEARCH_AREAS[areaIdx];
    const journal = JOURNALS[i % JOURNALS.length];
    const year = 2018 + Math.floor(Math.random()*7); // 2018-2024
    const numAuthors = 1 + Math.floor(Math.random()*4);
    const startAuthor = Math.floor(Math.random()*(NUM_AUTHORS-numAuthors));
    const paperAuthors = authors.slice(startAuthor,startAuthor+numAuthors);
    const kw = pickN(KEYWORDS_TR, 3+Math.floor(Math.random()*4));
    const titleSuffix = pick(TITLES_TR);
    const titlePrefix = pick(area);

    papers.push({
      paper_id: `P-${String(i).padStart(5,'0')}`,
      doi: `10.${10000+journal.code.length}/${journal.code}.${year}.${String(i).padStart(4,'0')}`,
      title: `${titlePrefix} ${titleSuffix}`,
      abstract: `Bu çalışmada, ${titlePrefix.toLowerCase()} alanında ${titleSuffix.toLowerCase()} konusu ele alınmaktadır. Deneysel sonuçlar, önerilen yöntemin mevcut yöntemlere göre daha iyi performans gösterdiğini ortaya koymaktadır. Çalışma kapsamında ${kw.join(', ')} konuları incelenmiştir.`,
      keywords: kw,
      authors: paperAuthors.map((a,idx)=>({
        author_id:a.author_id, full_name:a.full_name, orcid:a.orcid,
        affiliation:a.affiliation, order:idx+1, corresponding:idx===0,
      })),
      journal:{name:journal.name,dergipark_code:journal.code,issn:`2147-${String(1000+i).slice(-4)}`,q_rank:journal.q},
      publication:{year,volume:year-2017,issue:1+Math.floor(Math.random()*4),pages:`${1+i*10}-${10+i*10}`,published_at:new Date(year,Math.floor(Math.random()*12),1+Math.floor(Math.random()*28))},
      references:[], references_count:0, citations_count:0,
      language: Math.random()>0.3?'tr':'en',
      full_text_url:`https://dergipark.org.tr/${journal.code}/issue/${year}/${i}`,
      pdf_available: Math.random()>0.3,
      created_at: new Date(),
    });
  }

  // Generate 2500+ Citations (references between papers)
  const NUM_CITATIONS = 2500;
  const citationPairs = new Set();
  for (let c=0; c<NUM_CITATIONS; c++) {
    const src = Math.floor(Math.random()*NUM_PAPERS);
    let tgt = Math.floor(Math.random()*NUM_PAPERS);
    if (src===tgt) tgt=(tgt+1)%NUM_PAPERS;
    const key = `${src}-${tgt}`;
    if (citationPairs.has(key)) continue;
    citationPairs.add(key);
    papers[src].references.push({doi:papers[tgt].doi, title:papers[tgt].title, year:papers[tgt].publication.year});
  }
  for (const p of papers) p.references_count = p.references.length;

  // Insert papers to MongoDB in batches
  for (let i=0;i<papers.length;i+=100) {
    await db.collection('papers').insertMany(papers.slice(i,i+100));
  }
  console.log(`✅ ${NUM_PAPERS} papers inserted into MongoDB`);

  // Create text index
  try {
    await db.collection('papers').createIndex(
      {title:'text',abstract:'text',keywords:'text'},
      {default_language:'turkish',weights:{title:3,abstract:1,keywords:2},name:'text_search_turkish'}
    );
  } catch(e){}

  // Insert papers + relationships to Neo4j
  neoSess = neoDriver.session({defaultAccessMode:neo4j.session.WRITE});
  for (let i=0;i<papers.length;i+=50) {
    const batch = papers.slice(i,i+50);
    // Create paper nodes
    await neoSess.run(
      `UNWIND $batch AS p
       MERGE (paper:Paper {doi: p.doi})
       ON CREATE SET paper.title=p.title, paper.year=p.year, paper.paper_id=p.paper_id, paper.journal_code=p.journal_code`,
      {batch:batch.map(p=>({doi:p.doi,title:p.title,year:p.publication.year,paper_id:p.paper_id,journal_code:p.journal.dergipark_code}))}
    );
    // Create AUTHORED relationships
    for (const p of batch) {
      for (const a of p.authors) {
        await neoSess.run(
          `MATCH (au:Author {orcid: $orcid})
           MATCH (pa:Paper {doi: $doi})
           MERGE (au)-[:AUTHORED {order:$order, corresponding:$corresponding}]->(pa)`,
          {orcid:a.orcid,doi:p.doi,order:a.order,corresponding:a.corresponding}
        );
      }
    }
    if (i%100===0) console.log(`  📝 ${i}/${papers.length} papers processed in Neo4j...`);
  }

  // Create CITES relationships
  console.log('🔗 Creating citation relationships in Neo4j...');
  let citCount=0;
  for (const p of papers) {
    for (const ref of p.references) {
      if (ref.doi===p.doi) continue;
      await neoSess.run(
        `MATCH (s:Paper {doi:$sDoi})
         MATCH (t:Paper {doi:$tDoi})
         MERGE (s)-[:CITES {year:$year}]->(t)`,
        {sDoi:p.doi, tDoi:ref.doi, year:p.publication.year}
      );
      citCount++;
      if (citCount%500===0) console.log(`  🔗 ${citCount} citations created...`);
    }
  }
  await neoSess.close();
  console.log(`✅ ${citCount} citations created in Neo4j`);

  // Update citation counts in MongoDB
  console.log('📊 Updating citation counts...');
  for (const p of papers) {
    const citedByCount = papers.filter(other => other.references.some(r=>r.doi===p.doi)).length;
    await db.collection('papers').updateOne({doi:p.doi},{$set:{citations_count:citedByCount}});
  }

  // Create admin user
  const bcrypt = require('bcryptjs');
  try {
    await db.collection('users').insertOne({
      user_id:'admin-001', email:'admin@makale.dev', username:'admin',
      full_name:'System Admin', password:await bcrypt.hash('admin123',10),
      role:'admin', viewed_papers:[], created_at:new Date(),
    });
  } catch(e){}

  // Create test user
  try {
    await db.collection('users').insertOne({
      user_id:'user-001', email:'test@makale.dev', username:'testuser',
      full_name:'Test Kullanıcı', password:await bcrypt.hash('test123',10),
      role:'user', viewed_papers:[], created_at:new Date(),
    });
  } catch(e){}

  console.log('\n✅ SEED COMPLETE!');
  console.log(`   📄 ${NUM_PAPERS} papers`);
  console.log(`   👤 ${NUM_AUTHORS} authors`);
  console.log(`   🔗 ${citCount} citations`);
  console.log(`   🔑 Admin: admin@makale.dev / admin123`);
  console.log(`   🔑 User:  test@makale.dev / test123`);

  await neoDriver.close();
  await mongoClient.close();
  process.exit(0);
}

seed().catch(err=>{console.error('Seed failed:',err);process.exit(1);});
