/* =============================================================================
   pratinjau.js — membuka aplikasi dengan data contoh, tanpa spreadsheet dan kredensial.

     npm run pratinjau   →  http://127.0.0.1:4127/lihat/nynda   (atau alya, andika, uma, …)

   Semua data ada di memori (tiruan Google Sheets dari test/bantu) dan hilang saat dimatikan.
   Berkas .env tidak dibaca, dan server hanya menerima sambungan dari komputer ini.
   ========================================================================== */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const AKAR = path.join(__dirname, '..');
const PORT = Number(process.argv[2]) || 4127;
const acak = () => String(crypto.randomInt(100000, 1000000));
const PIN = acak();
for (const k of Object.keys(process.env)) if (/^(GOOGLE|MYSQL|DB_|SPREADSHEET|DATA_BACKEND|SUMBER|AGEN)/i.test(k)) delete process.env[k];
Object.assign(process.env, { ACCESS_PIN: PIN, DEV_PIN: acak() + '9', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), SPREADSHEET_ID: '1pratinjau_data_contoh_di_memori_saja_000000' });

const Inti = require('../public/inti');
const sheet = require('../api/_sheets');
const { urai } = require('../api/_skema');
const rpc = require('../api/rpc');
const { sheetPalsu } = require('../test/bantu/sheet-palsu');
const { dataDemo } = require('../test/bantu/data-demo');
const { tambahDemo } = require('./_demo');

const JAM = 3600e3, HARI = 24 * JAM;

/* Tiga alur lengkap: riset → mapping → produksi soal → QC (orang lain) → input → tayang, ditambah
   task di luar urutan di alur Verbal. */
function alurContoh(data, kini) {
  const p = Inti.proyekBaru(data, { name: 'Latsol CPNS 2027', platform: 'Cerebrum', goal: 'Latihan soal Verbal, Numerik, dan Figural untuk CPNS 2027.' }, Inti.MANAGER, kini - 30 * HARI);
  const LANGKAH = [['A2', 'andika', 'uma'], ['A4', 'andika', 'tri'], ['DV1', 'andika', null], ['E1', 'andika', null], ['DV8', 'alya', 'kiki'], ['I4', 'alya', 'kiki']];
  const buat = (judul, pembuat, pengecek, selesai, mulaiHari) => {
    const isi = [];
    LANGKAH.forEach(([sub, lead, staf], i) => {
      const buka = kini + (mulaiHari + i * 4) * HARI;
      const t = Inti.taskBaru(data, { title: `${sub} · ${judul}`, project: p.id, sub, pic: lead, start: Inti.isoHari(buka), due: Inti.hariKerjaBerikut(Inti.isoHari(buka + 3 * HARI)), tunggu: [] }, Inti.MANAGER, kini - 29 * HARI, Inti.isoHari(kini - 29 * HARI));
      t.alur = { id: isi.length ? isi[0].alur.id : `A-${t.id}`, nama: judul, urut: i + 1 };
      isi.push(t);
      const siapa = sub === 'DV1' ? pembuat : sub === 'E1' ? [pengecek] : [staf];
      if (i > selesai) return;
      const anak = siapa.map((s, k) => Inti.taskAnak(data, t, { title: `${Inti.subTahap(sub).nama} · ${judul}${siapa.length > 1 ? ` (bagian ${k + 1})` : ''}`, pic: s, start: t.start, due: t.due }, lead, buka + k * 60e3, Inti.isoHari(buka)));
      if (i === selesai) { Inti.terapkanAksi(data, anak[0], 'mulai', anak[0].pic, Math.min(buka + JAM, kini - JAM)); return; }
      const kerjakan = (x, w) => {
        if (x.status === 'Antre') Inti.terapkanAksi(data, x, 'mulai', x.pic, w - 6 * JAM);
        Inti.isiOutput(data, x, `${Inti.subTahap(sub).nama}: ${judul}`, x.pic, w - 5 * JAM);
        Inti.tambahBukti(data, x, { label: 'Hasil kerja', url: `https://contoh.id/${x.id.toLowerCase()}` }, x.pic, w - 4 * JAM);
        Inti.terapkanAksi(data, x, 'ajukan', x.pic, w - 3 * JAM);
        Inti.terapkanAksi(data, x, 'setujui', Inti.peninjau(x), w);
      };
      anak.forEach(x => kerjakan(x, buka + 2 * HARI));
      kerjakan(t, buka + 2.5 * HARI);
    });
    return isi[0].alur;
  };
  const verbal = buat('Latsol Verbal, 10 paket', ['uma', 'wildan'], 'tri', 3, -14);
  for (const [title, sub, pic, jalan] of [['Desain cover paket Verbal', 'DV5', 'dhea', false], ['Rapikan bank soal lama', 'DV1', 'andika', true]]) {
    const t = Inti.taskBaru(data, { title, project: p.id, sub, pic, due: Inti.hariKerjaBerikut(Inti.isoHari(kini + 9 * HARI)) }, Inti.MANAGER, kini - 6 * HARI, Inti.isoHari(kini - 6 * HARI));
    t.alur = { ...verbal, urut: 0 };
    if (jalan) Inti.terapkanAksi(data, t, 'mulai', pic, kini - 2 * HARI);
  }
  buat('Latsol Numerik, 10 paket', ['tri'], 'uma', 4, -18);
  buat('Latsol Figural, 5 paket', ['wildan'], 'tri', 6, -28);
  return p;
}

function dataPratinjau() {
  const kini = Date.now();
  const data = dataDemo();
  data.log = [];
  const demo = tambahDemo(data, kini);
  alurContoh(data, kini);
  Inti.segarkanTahap(data);
  data.log.sort((a, b) => b.at - a.at);
  return { data, acara: demo.acara || [] };
}

const palsu = sheetPalsu([{ title: '_meta', sheetId: 1, values: [['app', 'producttrack-v2']] }], { email: 'contoh@contoh.iam.gserviceaccount.com' });
sheet.klien = async () => palsu.k;

const panggil = (cookie, action, ...args) => new Promise((ok, gagal) => {
  const kepala = {};
  const res = { statusCode: 200, setHeader(k, v) { kepala[k.toLowerCase()] = v; }, end(t) { ok({ status: res.statusCode, kepala, teks: t }); } };
  Promise.resolve(rpc({ method: 'POST', headers: cookie ? { cookie } : {}, body: { action, args } }, res)).catch(gagal);
});
const kue = r => { if (r.status !== 200) throw new Error(r.teks); return [].concat(r.kepala['set-cookie'])[0].split(';')[0]; };
const masuk = async orang => kue(await panggil(kue(await panggil(null, 'masuk', PIN)), 'masukProfil', orang, ''));

const JENIS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const PUBLIK = path.join(AKAR, 'public');
const ALUR = new Map();

async function layani(req, res) {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname.startsWith('/lihat/')) {
    const orang = u.pathname.slice(7);
    if (!Inti.ORANG.some(o => o.id === orang)) { res.statusCode = 404; return res.end('Profil tidak ada: ' + Inti.ORANG.map(o => o.id).join(', ')); }
    // Profil yang dipilih juga dicatat di browser, supaya halaman langsung terbuka sebagai orang itu.
    res.writeHead(200, { 'Set-Cookie': `${await masuk(orang)}; Path=/; HttpOnly; SameSite=Strict`, 'Content-Type': JENIS.html });
    return res.end(`<script>localStorage.setItem('pt2_me', JSON.stringify(${JSON.stringify(orang)})); location.replace('/' + location.hash)</script>`);
  }
  if (u.pathname === '/api/rpc') {
    const potong = [];
    for await (const c of req) potong.push(c);
    req.body = potong.length ? JSON.parse(Buffer.concat(potong).toString('utf8')) : undefined;
    // Tab contoh tak punya kolom alur (data real menyimpannya di jurnal), jadi dipasang lagi di sini.
    if (req.body && req.body.action === 'muatContoh') {
      const kirim = res.end.bind(res);
      res.end = t => {
        try {
          const j = JSON.parse(t), isi = (j.data && j.data.tasks) || (j.result && j.result.data && j.result.data.tasks) || [];
          for (const x of isi) if (ALUR.has(x.id)) x.alur = ALUR.get(x.id);
          return kirim(JSON.stringify(j));
        } catch { return kirim(t); }
      };
    }
    return rpc(req, res);
  }
  let f = path.join(PUBLIK, path.normalize(decodeURIComponent(u.pathname)));
  if (!f.startsWith(PUBLIK) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUBLIK, 'index.html');
  res.setHeader('Content-Type', JENIS[f.split('.').pop()] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  return fs.createReadStream(f).pipe(res);
}

async function mulai() {
  const { data, acara } = dataPratinjau();
  for (const t of data.tasks) if (t.alur) ALUR.set(t.id, t.alur);
  const k = await sheet.klien();
  const id = process.env.SPREADSHEET_ID;
  await sheet.tulisContoh(k, id, urai(data), { sumber: 'Pratinjau (data contoh)' });
  for (const a of acara) await sheet.tulisAgenda(k, id, a, true);
  http.createServer((req, res) => layani(req, res).catch(e => { res.statusCode = 500; res.end(String(e && e.message)); }))
    .listen(PORT, '127.0.0.1', () => console.log(`Pratinjau data contoh: http://127.0.0.1:${PORT}/lihat/nynda`));
}

if (require.main === module) mulai().catch(e => { console.error(e); process.exit(1); });
module.exports = { dataPratinjau };
