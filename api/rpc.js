/* =============================================================================
   /api/rpc — satu pintu untuk semua aksi v2, pola yang sama dengan v1.

     GET  /api/rpc                                 kesehatan + setelan mana yang sudah ada
                                                   (hanya ya/tidak, tak pernah nilainya)
     POST /api/rpc  { action: 'masuk', args: [pin] } menerbitkan cookie sesi
     POST /api/rpc  { action: 'keluar' }             menghapusnya
     POST /api/rpc  { action: 'status' }             akun, spreadsheet, kepemilikan
     POST /api/rpc  { action: 'siapkan' }            pasang penanda v2 di spreadsheet kosong
     POST /api/rpc  { action: 'muatContoh', args: [{ realSejak, generasi, uji }] }  data sumber aktif (uji: mode uji Dev, 2.25.0)
     POST /api/rpc  { action: 'muatObrolan', args: [sejak] }   pesan Komunikasi sejak waktu itu
     POST /api/rpc  { action: 'kirimObrolan', args: [peristiwa, { uji }] } satu pesan/ubah/hapus/reaksi/beres
     POST /api/rpc  { action: 'muatFoto', args: [sejak] }      foto profil yang berubah sejak waktu itu
     POST /api/rpc  { action: 'simpanFoto', args: [{ orang, gambar }] }  ganti atau hapus (gambar '')
     POST /api/rpc  { action: 'muatTampilan', args: [sejak] }  tampilan & status semua orang (tanpa gambar sampul)
     POST /api/rpc  { action: 'muatSampul', args: [orang] }    gambar sampul satu orang
     POST /api/rpc  { action: 'simpanTampilan', args: [{ orang, setelan, sampul? }] }  sampul '' = hapus
     POST /api/rpc  { action: 'masukDev', args: [pinDev] }     sesi mode Dev (12 jam), tanpa sesi pun boleh
     POST /api/rpc  { action: 'keluarDev' }                    kembali ke sesi biasa
     POST /api/rpc  { action: 'sistem' }                       [Dev] diagnosa server & spreadsheet
     POST /api/rpc  { action: 'simpanOrang', args: [orang] }   [Dev] ubah/tambah orang di tab orang
     kirimObrolan dengan jenis 'moderasi'                      [Dev] sembunyikan pesan siapa pun
     POST /api/rpc  { action: 'masukProfil', args: [orang, pin] }  pilih profil (PIN kalau profil itu ber-PIN)
     POST /api/rpc  { action: 'simpanMaster', args: [jenis, isian] } [Lead/Manager/Dev] daftar pilihan (halaman Master);
                    isian { kunci, dihapus: true } menghapus sub-stage yang belum dipakai (2.24.0)
     POST /api/rpc  { action: 'pindahSub', args: [dari, ke] }  [Lead/Manager/Dev] pindahkan sub-stage ke kode lain (2.25.0)
     POST /api/rpc  { action: 'muatAgenda' | 'simpanAgenda' | 'hapusAgenda' | 'simpanPribadi' }  Kalender Saya profil sesi ini (2.28.0)
     POST /api/rpc  { action: 'muatMilik' | 'simpanMilik' }  Catatan Saya & Link Saya profil sesi ini (2.57.0)
     POST /api/rpc  { action: 'jawabAcara' | 'simpanNotulen' | 'tandaiTindak' | 'sibukAcara' }  acara bersama (2.33.0)
     POST /api/rpc  { action: 'aturPin', args: [orang, pin] }    [Dev] atur atau hapus (pin '') PIN profil
     POST /api/rpc  { action: 'aturSumber', args: ['contoh'|'real'] }  [Dev] sumber data untuk SEMUA pengguna
     POST /api/rpc  { action: 'taskTerhapus', args: ['PRD-…'] }  isi terakhir task data real yang terhapus (2.44.0)
     POST /api/rpc  { action: 'simpanReal', args: [perintah] }  satu perubahan data real (lihat _real.js)
     POST /api/rpc  { action: 'sinkron', args: [{ obrolanSejak, realSejak, generasi, uji }] }
                                                   sumber data aktif + obrolan & perubahan data real terbaru
     POST /api/rpc  { action: 'masukAgen', args: [kunci] }  sesi agen AI (env AGEN_KUNCI), terkunci pada AGEN_PROFIL

   Agen AI (2.17.0): sesi agen hanya boleh membaca (muatContoh, sinkron, muatObrolan, muatFoto),
   menulis pesan atas nama profilnya (Inti.PESAN_AGEN), dan perubahan data real yang ada di
   Inti.AKSI_AGEN (sejak 2.37.0 termasuk taskBaru, untuk mencatat pekerjaan harian dari rekap).
   Pesan, aktivitas, dan tinjauannya ditandai AI oleh server.

   Sejak 2.16.0 aplikasi punya dua sumber data, dipilih mode Dev untuk semua pengguna (tab
   setelan): data CONTOH (tab-tab hasil impor v1, suntingannya hanya di browser) dan data REAL
   (tab data_real, disimpan bersama). muatContoh mengirim yang sedang aktif; obrolan pun
   terpisah per sumber (obrolan / obrolan_real).

   Balasan berbentuk { success, message, ... } seperti v1.

   Ditulis dengan API inti Node (statusCode/setHeader/end), bukan res.status() milik
   Vercel, supaya berkas yang sama jalan di scripts/dev.js — dan nanti di server Node
   biasa kalau v2 pindah dari Vercel.
   ========================================================================== */

const crypto = require('crypto');
const sesi = require('./_sesi');
const sheet = require('./_sheets');
const dataReal = require('./_real');
const diagnostik = require('./_diagnostik');
// Aturan pesan yang sama dengan browser (public/inti.js), supaya isian diperiksa di dua sisi.
const Inti = require('../public/inti.js');

/* Isian dari browser yang tak masuk akal: 400, bukan 409 (yang khusus aturan kepemilikan). */
class GalatIsian extends Error {}
/* Aksi khusus mode Dev dari sesi biasa: 403. */
class GalatIzin extends Error {}
const hanyaDev = konteks => { if (!konteks.dev) throw new GalatIzin('Hanya mode Dev. Masuk lewat tekan-tahan logo ProductTrack, lalu isi PIN Dev.'); };
/* Aksi /api/rpc yang boleh dipakai sesi agen AI. */
const AKSI_SESI_AGEN = new Set(['muatContoh', 'sinkron', 'muatObrolan', 'kirimObrolan', 'simpanReal', 'muatFoto']);

/* Pengirim pesan dan pemilik foto diperiksa dengan organogram terkini (bawaan + tab orang). */
async function terapkanOrang(k) {
  Inti.aturOrang(await sheet.bacaOrang(k, sheet.idSpreadsheet()));
}
/* Profil yang terbukti di sesi ini (lewat PIN-nya, atau tak ber-PIN), atau ''. Sesi agen AI
   terbukti lewat kuncinya, untuk profil agen saja. */
async function meSah(konteks, k) {
  if (konteks.agen) return konteks.agen;
  if (!konteks.meKlaim) return '';
  const pin = await sheet.bacaPin(k, sheet.idSpreadsheet());
  const p = pin.get(konteks.meKlaim);
  return konteks.meSidik === sesi.sidikMe(konteks.meKlaim, p ? p.hash : '') ? konteks.meKlaim : '';
}
/* kode PERLU_PIN: browser meminta PIN profil itu lagi (mis. PIN-nya baru diganti). */
const perluPin = orang => Object.assign(new GalatIzin(`Profil ${Inti.orang(orang).pendek} memakai PIN. Pilih profil itu lagi dan masukkan PIN-nya.`), { kode: 'PERLU_PIN' });
/* Menulis atas nama profil ber-PIN hanya dari sesi yang sudah memasukkan PIN profil itu. */
async function wajibProfil(konteks, k, orang) {
  if (konteks.agen) {
    if (orang === konteks.agen) return;
    throw new GalatIzin(`Agen AI hanya bertindak atas nama ${Inti.orang(konteks.agen).pendek}.`);
  }
  const pin = await sheet.bacaPin(k, sheet.idSpreadsheet());
  if (!pin.has(orang)) return;
  if (await meSah(konteks, k) === orang) return;
  throw perluPin(orang);
}
/* Halaman Master: Dev, Manager, atau Lead (2.21.0, keputusan user: Lead juga menambah, mengubah,
   dan menonaktifkan isian Master), yang terbukti lewat PIN-nya kalau profilnya ber-PIN. Selama
   belum ada Manager yang ber-PIN, siapa pun boleh (seperti data prototipe lainnya). PIN profil
   sendiri hanya diatur mode Dev (0.14.1). */
/* Sumber data sesi ini: data contoh untuk sesi Dev yang memakai mode uji, selain itu sumber
   global. */
async function modeSesi(konteks, k, id, opsi) {
  if (opsi && typeof opsi === 'object' && opsi.uji && konteks.dev) return 'contoh';
  return await sheet.sumberData(k, id);
}
/* Task di sumber data global (yang dipakai semua pengguna), untuk memeriksa kode sub-stage. */
async function taskSumber(k, id) {
  if (await sheet.sumberData(k, id) === 'real') return { label: 'data real', tasks: await dataReal.tasksKini(k, id) };
  const contoh = await sheet.bacaContoh(k, id);
  return { label: 'data contoh', tasks: contoh.data ? contoh.data.tasks : [] };
}
/* Profil pemilik Kalender Saya di sesi ini. */
async function profilAgenda(konteks, k) {
  await terapkanOrang(k);
  const me = await meSah(konteks, k);
  if (!me || !Inti.ORANG.some(o => o.id === me && o.aktif !== false)) throw new GalatIzin('Pilih profil Anda dulu: Kalender Saya hanya untuk profil yang sedang dipakai.');
  return me;
}
/* Catatan Saya & Link Saya (2.57.0): hanya profil yang terbukti di sesi ini, dan hanya miliknya.
   Profil ber-PIN yang belum terbukti diminta PIN-nya lagi (PERLU_PIN). */
async function profilMilik(konteks, k) {
  await terapkanOrang(k);
  const me = await meSah(konteks, k);
  if (me && Inti.ORANG.some(o => o.id === me && o.aktif !== false)) return me;
  if (konteks.meKlaim) await wajibProfil(konteks, k, konteks.meKlaim);
  throw Object.assign(new GalatIzin('Pilih profil Anda dulu: Catatan dan Link Saya hanya untuk profil yang sedang dipakai.'), { kode: 'PROFIL' });
}
/* Semua baris agenda yang terbaca, dengan pembuatnya (pemilik) — 2.33.0. Acara contoh dari
   impor --demo hanya terlihat selama sumber data contoh, supaya tak muncul di kalender orang
   saat tim memakai data real. Yang boleh dilihat siapa disaring pemanggilnya. */
async function semuaAgenda(k, id) {
  const [baris, sumber] = await Promise.all([sheet.bacaSemuaAgenda(k, id), sheet.sumberData(k, id)]);
  const hasil = [];
  for (const b of baris) {
    let a;
    try { a = Inti.periksaAgenda(b); } catch (err) { continue; }   // baris rusak dilewati
    if (a.contoh && sumber !== 'contoh') continue;
    hasil.push({ ...a, pemilik: b.orang, diperbarui: b.diperbarui, dihapus: b.dihapus });
  }
  return hasil;
}
/* Satu ubahan pada acara bersama yang masih ada, oleh pembuat atau pesertanya (terbukaBoleh:
   juga siapa pun untuk acara Terbuka). ubah(a, me, waktu) mengembalikan acara sesudahnya. */
async function ubahAcara(konteks, idAcara, ubah, terbukaBoleh = false) {
  const k = await sheet.klien();
  const id = sheet.idSpreadsheet();
  const me = await profilAgenda(konteks, k);
  const a = (await semuaAgenda(k, id)).find(x => x.id === String(idAcara || '') && !x.dihapus);
  if (!a || !Inti.acaraBersama(a) || !(Inti.ikutAcara(a, me) || (terbukaBoleh && a.terbuka))) {
    throw new GalatIsian('Acara tidak ditemukan. Mungkin sudah dihapus pembuatnya; muat ulang halaman.');
  }
  let hasil;
  try { hasil = ubah(a, me, Date.now()); } catch (err) { throw new GalatIsian(err.message); }
  const { dihapus, diperbarui, ...isi } = hasil;
  if (!(await sheet.tulisAgenda(k, id, { ...isi, orang: a.pemilik }, false))) throw new GalatIsian('Acara tidak ditemukan. Mungkin sudah dihapus pembuatnya; muat ulang halaman.');
  return { agenda: { ...isi, pemilik: a.pemilik } };
}
/* Sejak 2.29.0 siapa yang boleh mengubah Master mengikuti izin master.ubah (Panel Dev → Izin);
   panggil sesudah Inti.aturMaster supaya izin terkini yang berlaku. */
async function bolehMaster(konteks, k) {
  if (konteks.dev) return;
  const me = await meSah(konteks, k);
  if (me && Inti.izin(me, 'master.ubah')) return;
  const pin = await sheet.bacaPin(k, sheet.idSpreadsheet());
  if (!Inti.ORANG.some(o => o.peran === 'manager' && pin.has(o.id))) return;
  // Sesi yang mengaku Lead/Manager tapi PIN-nya belum (atau tak lagi) cocok: minta PIN-nya lagi.
  if (konteks.meKlaim && pin.has(konteks.meKlaim) && Inti.izin(konteks.meKlaim, 'master.ubah')) throw perluPin(konteks.meKlaim);
  throw new GalatIzin(pesanTolakMaster());
}
/* "Hanya Lead, Manager, atau mode Dev yang bisa mengubah Master." — peran mengikuti izin master.ubah. */
function pesanTolakMaster() {
  const nama = ['staff', 'lead', 'manager'].filter(p => Inti.izinPeran('master.ubah').includes(p)).map(p => Inti.PERAN[p]).concat('mode Dev');
  return `Hanya ${nama.length > 2 ? `${nama.slice(0, -1).join(', ')}, atau ${nama[nama.length - 1]}` : nama.join(' atau ')} yang bisa mengubah Master.`;
}
const POLA_PIN = /^\d{4,8}$/;
const hashPin = (pin, garam) => crypto.scryptSync(String(pin), garam, 32).toString('hex');

let versiPaket = '';
try { versiPaket = require('../package.json').version; } catch (e) { /* tak terbawa ke fungsi: biarkan kosong */ }

/* Vercel mengisi VERCEL_ENV sendiri; di Cloud Run, CI GitLab mengisi APP_ENV saat deploy. */
const lingkungan = () => process.env.VERCEL_ENV || process.env.APP_ENV || 'lokal';
const lewatHttps = req => req.headers['x-forwarded-proto'] === 'https' || !!process.env.VERCEL;
const tidur = ms => new Promise(r => setTimeout(r, ms));

/* Jeda setelah PIN salah: memperlambat tebak-tebakan, bukan pengganti pembatas laju.
   JEDA_PIN_SALAH_MS hanya untuk tes. */
function jedaPinSalah() {
  const n = Number(process.env.JEDA_PIN_SALAH_MS);
  return Number.isFinite(n) && n >= 0 ? n : 700;
}

function kirim(res, kode, isi, cookie) {
  if (res.storageRequestId && kode >= 400) diagnostik.catat('WRITE_REQUEST_REJECTED', { requestId: res.storageRequestId, backend: module.exports.backend(), action: 'simpanReal', httpStatus: kode, errorCode: isi.kode || 'RPC_REJECTED' });
  res.statusCode = kode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (cookie) res.setHeader('Set-Cookie', cookie);
  res.end(JSON.stringify(isi));
}

async function bacaBody(req) {
  let b;
  try { b = req.body; } catch (e) { return {}; }   // Vercel melempar di sini kalau JSON-nya rusak
  if (b && typeof b === 'object' && !Buffer.isBuffer(b)) return b;
  if (typeof b === 'string' || Buffer.isBuffer(b)) {
    try { return JSON.parse(String(b)) || {}; } catch (e) { return {}; }
  }
  return await new Promise(resolve => {
    let data = '';
    req.on('data', c => { data += c; });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

/* Aksi di balik gerbang. Argumen dari browser diteruskan sesuai urutan. */
const AKSI = {
  async diagnostikPenyimpanan() {
    let k = { backend: module.exports.backend() }, sumber = 'unknown', sourceError = '';
    try { k = await sheet.klien(); sumber = await sheet.sumberData(k, sheet.idSpreadsheet()); }
    catch (err) {
      sourceError = diagnostik.errorCode(err);
      diagnostik.catat('STORAGE_SOURCE_CHECK_FAILED', { requestId: this.requestId, backend: diagnostik.backend(k), errorCode: sourceError });
    }
    return { diagnostik: diagnostik.baca({ k, sumber, sourceError, id: this.requestId, lingkungan: lingkungan() }) };
  },
  async status() {
    const k = await sheet.klien();
    return { akun: k.email, spreadsheet: await sheet.periksa(k, sheet.idSpreadsheet()) };
  },
  async siapkan() {
    const k = await sheet.klien();
    const hasil = await sheet.siapkan(k, sheet.idSpreadsheet());
    return {
      akun: k.email,
      spreadsheet: hasil,
      message: hasil.berubah ? 'Penanda v2 terpasang.' : 'Spreadsheet ini sudah milik v2.',
    };
  },
  /* Data yang sedang aktif (mode: 'contoh' atau 'real'), dalam bentuk yang langsung dipakai.
     Data contoh: data null = belum pernah diimpor (npm run impor:v1). Data real: perubahan
     sesudah opsi.realSejak (nomor urut di browser ini) kalau generasinya sama, selain itu semua. */
  /* Mode uji Dev (2.25.0): opsi.uji dari sesi Dev = data contoh untuk browser itu saja, sementara
     sumber data semua pengguna (global) tetap. Diminta dari sesi yang bukan Dev (mis. sesi Dev
     sudah berakhir): diabaikan, jadi browser itu kembali ke sumber global. */
  /* fitur (2.63.0) = kemampuan server ini, dibaca klien agen sebelum memakai isian baru (Inti.FITUR). */
  async muatContoh(opsi) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const o = opsi && typeof opsi === 'object' ? opsi : {};
    const global = await sheet.sumberData(k, id);
    const uji = !!o.uji && !!this.dev;
    if (global === 'real' && !uji) {
      const [orang, master, pin, real] = await Promise.all([
        sheet.bacaOrang(k, id), sheet.bacaMaster(k, id), sheet.bacaPin(k, id), dataReal.sejak(k, id, o.realSejak, o.generasi),
      ]);
      return { mode: 'real', fitur: Inti.FITUR, global, uji, versi: '', sumber: 'Data real', data: null, orang, master, berpin: [...pin.keys()], me: await meSah(this, k), real };
    }
    const contoh = await sheet.bacaContoh(k, id);
    // Profil ber-PIN (tanpa hash-nya) dan profil yang sudah terbukti di sesi ini.
    if (!contoh.data) return { ...contoh, mode: 'contoh', fitur: Inti.FITUR, global, uji };
    const pin = await sheet.bacaPin(k, id);
    return { ...contoh, mode: 'contoh', fitur: Inti.FITUR, global, uji, berpin: [...pin.keys()], me: await meSah(this, k) };
  },
  /* Komunikasi bersama (0.10.0), terpisah per sumber data (2.16.0); mode uji memakai obrolan
     data contoh. */
  async muatObrolan(sejak, opsi) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    return await sheet.bacaObrolan(k, id, sejak, await modeSesi(this, k, id, opsi));
  },
  /* Tarikan berkala browser: sumber data aktif (kalau Dev menggantinya, browser memuat ulang),
     obrolan, dan perubahan data real sejak nomor urut yang sudah dimiliki browser. */
  async sinkron(opsi) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const o = opsi && typeof opsi === 'object' ? opsi : {};
    const uji = !!o.uji && !!this.dev;
    const mode = await modeSesi(this, k, id, o);
    const [obrolan, real] = await Promise.all([
      sheet.bacaObrolan(k, id, o.obrolanSejak, mode),
      mode === 'real' ? dataReal.sejak(k, id, o.realSejak, o.generasi) : null,
    ]);
    return { mode, uji, obrolan, ...(real ? { real } : {}) };
  },
  /* Satu perubahan data real. Pelakunya profil yang terbukti di sesi ini (bukan isian browser);
     perintahnya dijalankan dengan aturan aplikasi dan hanya yang lolos yang disimpan. */
  async simpanReal(perintah) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    if (await sheet.sumberData(k, id, { segar: true }) !== 'real') {
      throw Object.assign(new GalatIzin('Aplikasi sedang memakai data contoh, jadi perubahan ini tidak masuk data real. Muat ulang halaman.'), { kode: 'SUMBER' });
    }
    const me = await meSah(this, k);
    if (!me) {
      if (this.meKlaim) await wajibProfil(this, k, this.meKlaim);   // profil ber-PIN: minta PIN-nya lagi
      throw new GalatIzin('Pilih profil dulu: setiap perubahan data real dicatat atas nama profil.');
    }
    await terapkanOrang(k);
    Inti.aturMaster(await sheet.bacaMaster(k, id));
    let bersih;
    try { bersih = Inti.periksaPerintah(perintah); } catch (err) { throw new GalatIsian(err.message); }
    if (this.agen && !Inti.AKSI_AGEN.includes(bersih.aksi)) {
      throw new GalatIzin(`Agen AI tidak boleh melakukan "${bersih.aksi}". Itu dikerjakan ${Inti.orang(me).pendek} sendiri di aplikasi.`);
    }
    // Pulihkan task (2.44.0): isinya dari riwayat data real di server, bukan dari browser.
    if (bersih.aksi === 'pulihkanTask') {
      const tid = String(bersih.isi.task || '');
      const x = /^PRD-\d+$/.test(tid) ? await dataReal.taskTerhapus(k, id, tid) : null;
      if (!x) throw new GalatIsian(`${tid || 'Task itu'} tidak ada di riwayat task yang terhapus, atau sudah dipulihkan.`);
      bersih.isi.asal = x.task;
    }
    try {
      return { peristiwa: await dataReal.simpan(k, id, bersih, me, { ai: !!this.agen, requestId: this.requestId }),
        penyimpanan: { backend: diagnostik.backend(k), target: diagnostik.target(k), requestId: this.requestId } };
    } catch (err) {
      if (err instanceof dataReal.GalatAturan) throw new GalatIsian(err.message);
      throw err;
    }
  },
  /* Task yang terhapus di data real (2.44.0): isi terakhirnya dan siapa yang menghapus, untuk
     tombol Pulihkan. Siapa pun yang sudah memilih profil boleh membacanya, seperti data real. */
  async taskTerhapus(tid) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    if (await sheet.sumberData(k, id) !== 'real') return { terhapus: null };
    const me = await meSah(this, k);
    if (!me && !this.dev) throw new GalatIzin('Pilih profil dulu.');
    const t = String(tid || '');
    if (!/^PRD-\d+$/.test(t)) throw new GalatIsian('ID task tidak valid.');
    return { terhapus: await dataReal.taskTerhapus(k, id, t) };
  },
  /* Mode Dev: sumber data untuk semua pengguna. */
  async aturSumber(sumber) {
    hanyaDev(this);
    const mode = String(sumber || '');
    if (!['contoh', 'real'].includes(mode)) throw new GalatIsian('Sumber data hanya "contoh" atau "real".');
    const k = await sheet.klien();
    await sheet.tulisSetelan(k, sheet.idSpreadsheet(), 'sumber_data', mode, Inti.DEV);
    return { mode };
  },
  async kirimObrolan(peristiwa, opsi) {
    const k = await sheet.klien();
    // Moderasi hanya dari sesi Dev, dan selalu atas nama Dev (apa pun yang dikirim browser).
    const moderasi = peristiwa && typeof peristiwa === 'object' && peristiwa.jenis === 'moderasi';
    if (moderasi) hanyaDev(this);
    else {
      await terapkanOrang(k);
      if (peristiwa && typeof peristiwa === 'object') await wajibProfil(this, k, String(peristiwa.oleh || ''));
    }
    if (this.agen && !(peristiwa && Inti.PESAN_AGEN.includes(peristiwa.jenis))) throw new GalatIzin('Agen AI tidak boleh mengirim peristiwa itu.');
    let bersih;
    try { bersih = Inti.periksaPeristiwa(moderasi ? { ...peristiwa, oleh: Inti.DEV } : peristiwa); } catch (err) { throw new GalatIsian(err.message); }
    // Pesan dan suntingan dari agen ditandai AI (kolom kode hanya dipakai reaksi).
    if (this.agen && (bersih.jenis === 'pesan' || bersih.jenis === 'ubah')) bersih = { ...bersih, kode: Inti.KODE_AI };
    const id = sheet.idSpreadsheet();
    return { peristiwa: await sheet.tulisObrolan(k, id, bersih, await modeSesi(this, k, id, opsi)) };
  },
  /* Foto profil (0.12.0): tab foto di spreadsheet v2, satu baris per orang. */
  async muatFoto(sejak) {
    const k = await sheet.klien();
    return await sheet.bacaFoto(k, sheet.idSpreadsheet(), sejak);
  },
  async simpanFoto(foto) {
    const k = await sheet.klien();
    await terapkanOrang(k);
    // Dev boleh menghapus foto siapa pun (moderasi); mengganti foto profil ber-PIN perlu PIN-nya.
    const hapus = foto && typeof foto === 'object' && !foto.gambar;
    if (!(this.dev && hapus) && foto && typeof foto === 'object') await wajibProfil(this, k, String(foto.orang || ''));
    let bersih;
    try { bersih = Inti.periksaFoto(foto); } catch (err) { throw new GalatIsian(err.message); }
    return { foto: await sheet.tulisFoto(k, sheet.idSpreadsheet(), bersih) };
  },
  /* Tampilan pribadi & status (2.21.0): tab tampilan, satu baris per orang. Setelan semua orang
     ikut ditarik (status terlihat semua orang); sampul dibaca terpisah. */
  async muatTampilan(sejak) {
    const k = await sheet.klien();
    const h = await sheet.bacaTampilan(k, sheet.idSpreadsheet(), sejak);
    return { tampilan: h.tampilan.map(t => ({ ...t, setelan: Inti.periksaTampilan(t.setelan) })), waktu: h.waktu };
  },
  async muatSampul(orang) {
    const k = await sheet.klien();
    const h = await sheet.bacaSampul(k, sheet.idSpreadsheet(), String(orang || ''));
    return { ...h, sampul: Inti.sampulSah(h.sampul) ? h.sampul : '' };
  },
  async simpanTampilan(isian) {
    const x = isian && typeof isian === 'object' ? isian : {};
    const orang = String(x.orang || '');
    const k = await sheet.klien();
    await terapkanOrang(k);
    if (!Inti.ORANG.some(o => o.id === orang)) throw new GalatIsian('Profil tidak dikenal. Akun Dev memakai tampilan bawaan.');
    // Seperti foto: profil ber-PIN hanya diubah dari sesi yang sudah memasukkan PIN-nya.
    await wajibProfil(this, k, orang);
    let setelan;
    try { setelan = Inti.periksaTampilan(x.setelan, { ketat: true }); } catch (err) { throw new GalatIsian(err.message); }
    let sampul;
    if (x.sampul !== undefined && x.sampul !== null) {
      sampul = String(x.sampul);
      if (sampul.length > Inti.SAMPUL_MAKS) throw new GalatIsian('Gambar sampul terlalu besar. Pilih gambar lain.');
      if (sampul && !Inti.sampulSah(sampul)) throw new GalatIsian('Format gambar sampul tidak dikenal. Pakai JPG, PNG, atau WebP.');
    }
    return { tampilan: await sheet.tulisTampilan(k, sheet.idSpreadsheet(), { orang, setelan, sampul }) };
  },
  /* ----- Kalender Saya (2.28.0) -----
     Hanya untuk profil yang terbukti di sesi ini (lewat PIN-nya, atau tak ber-PIN); tiap profil
     hanya melihat dan mengubah agendanya sendiri. Sesi agen dan akun Dev tak punya kalender. */
  async muatAgenda() {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const me = await profilAgenda(this, k);
    const [semua, pribadi] = await Promise.all([semuaAgenda(k, id), sheet.bacaPribadi(k, id, me)]);
    // Acara bersama (2.33.0): miliknya, yang ia ikuti, dan yang Terbuka; acara yang ia ikuti dan
    // dibatalkan dua pekan terakhir dikirim sebagai "batal" (untuk notifikasinya).
    const agenda = [], batal = [];
    const sejak = Date.now() - 14 * 864e5;
    for (const a of semua) {
      if (!a.dihapus) { if (Inti.bolehLihatAgenda(a, me)) agenda.push(a); continue; }
      if (a.pemilik !== me && a.peserta.includes(me) && a.diperbarui > sejak) {
        batal.push({ id: a.id, judul: a.judul, tanggal: a.tanggal, mulai: a.mulai, pemilik: a.pemilik, peserta: [me], at: a.diperbarui });
      }
    }
    return { orang: me, agenda, batal, pribadi };
  },
  async simpanAgenda(isian) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const me = await profilAgenda(this, k);
    let a;
    try { a = Inti.periksaAgenda(isian); } catch (err) { throw new GalatIsian(err.message); }
    const baru = !a.id;
    let lama = null;
    if (!baru) {
      lama = (await semuaAgenda(k, id)).find(x => x.id === a.id && !x.dihapus) || null;
      // Agenda pribadi orang lain tak pernah disebut ada.
      if (!lama || (lama.pemilik !== me && !Inti.ikutAcara(lama, me))) throw new GalatIsian('Agenda tidak ditemukan. Muat ulang halaman.');
      if (lama.pemilik !== me) throw new GalatIsian(`Hanya ${Inti.orang(lama.pemilik).pendek}, pembuat acara ini, yang bisa mengubahnya.`);
    }
    try { a.peserta = Inti.periksaPeserta(a.peserta, me, lama ? lama.peserta : []); } catch (err) { throw new GalatIsian(err.message); }
    // Mengundang orang baru atau membuka acara untuk semua mengikuti izin acara.undang.
    if (a.peserta.some(p => !(lama && lama.peserta.includes(p))) || (a.terbuka && !(lama && lama.terbuka))) {
      Inti.aturMaster(await sheet.bacaMaster(k, id));
      if (!Inti.izin(me, 'acara.undang')) throw new GalatIzin(Inti.tolakIzin('acara.undang').message);
    }
    if (baru) a.id = 'ag' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const hasil = Inti.gabungAcara(lama, a, Date.now());
    if (!(await sheet.tulisAgenda(k, id, { ...hasil, orang: me }, baru))) throw new GalatIsian('Agenda tidak ditemukan. Muat ulang halaman.');
    return { agenda: { ...hasil, pemilik: me } };
  },
  /* Peserta menjawab undangan (Hadir/Mungkin/Tidak) dan memilih pengingatnya sendiri; acara
     Terbuka boleh diikuti siapa pun. isian { jawaban?, pengingat? } (pengingat 'bawaan' = ikut
     pilihan pembuat). */
  async jawabAcara(idAcara, isian) {
    return ubahAcara(this, idAcara, (a, me, waktu) => Inti.jawabAcara(a, me, isian, waktu), true);
  },
  /* Notulen & tindak lanjut (pembuat atau peserta). isian { notulen, tindak, versi }. */
  async simpanNotulen(idAcara, isian) {
    return ubahAcara(this, idAcara, (a, me, waktu) => Inti.ubahNotulen(a, me, isian, waktu));
  },
  /* Task yang dibuat dari satu butir tindak lanjut. */
  async tandaiTindak(idAcara, idTindak, idTask) {
    return ubahAcara(this, idAcara, (a, me) => Inti.tandaiTindak(a, me, String(idTindak || ''), String(idTask || '')));
  },
  /* Siapa yang sudah punya acara bersama di tanggal & jam itu, untuk form acara. Judulnya hanya
     untuk acara yang boleh dilihat penanya; agenda pribadi tak pernah dihitung. */
  async sibukAcara(isian) {
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const me = await profilAgenda(this, k);
    const x = isian && typeof isian === 'object' ? isian : {};
    let w;
    try { w = Inti.periksaAgenda({ judul: 'cek', tanggal: x.tanggal, mulai: x.mulai, selesai: x.selesai }); } catch (err) { throw new GalatIsian(err.message); }
    const orang = [...new Set((Array.isArray(x.orang) ? x.orang : []).map(String))].filter(p => Inti.ORANG.some(o => o.id === p)).slice(0, 60);
    const semua = (await semuaAgenda(k, id)).filter(a => !a.dihapus);
    const sibuk = {};
    for (const p of orang) {
      const daftar = Inti.bentrokAcara(semua, p, w.tanggal, w.mulai, w.selesai, String(x.kecuali || ''));
      if (daftar.length) sibuk[p] = daftar.map(a => ({ mulai: a.mulai, selesai: a.selesai, judul: Inti.bolehLihatAgenda(a, me) ? a.judul : '' }));
    }
    return { sibuk };
  },
  async hapusAgenda(idAgenda) {
    const k = await sheet.klien();
    const me = await profilAgenda(this, k);
    const id = sheet.idSpreadsheet();
    const ada = (await sheet.bacaAgenda(k, id, me)).find(a => a.id === String(idAgenda || ''));
    if (!ada) throw new GalatIsian('Agenda tidak ditemukan.');
    await sheet.tulisAgenda(k, id, { ...ada, dihapus: true }, false);
    return { id: ada.id };
  },
  async simpanPribadi(isian) {
    const k = await sheet.klien();
    const me = await profilAgenda(this, k);
    let email;
    try { email = Inti.periksaEmail(isian && isian.email); } catch (err) { throw new GalatIsian(err.message); }
    await sheet.tulisPribadi(k, sheet.idSpreadsheet(), { orang: me, email });
    return { pribadi: { email } };
  },
  /* ----- Catatan Saya & Link Saya (2.57.0) -----
     opsi.rev dan opsi.n = yang sudah dimiliki browser: tak ada yang berubah, isinya tak dikirim. */
  async muatMilik(opsi) {
    const k = await sheet.klien();
    const me = await profilMilik(this, k);
    const butir = await sheet.bacaMilik(k, sheet.idSpreadsheet(), me);
    const ringkas = Inti.ringkasMilik(butir);
    if (opsi && opsi.rev === ringkas.rev && opsi.n === ringkas.n) return { orang: me, sama: true, ...ringkas };
    return { orang: me, butir, ...ringkas };
  },
  async simpanMilik(ubah) {
    const k = await sheet.klien();
    const me = await profilMilik(this, k);
    let bersih;
    try { bersih = Inti.periksaMilik(ubah, me); } catch (err) { throw new GalatIsian(err.message); }
    const hasil = await sheet.tulisMilik(k, sheet.idSpreadsheet(), me, bersih);
    return { orang: me, ...hasil, ...Inti.ringkasMilik(hasil.butir) };
  },
  /* ----- Master & PIN (0.14.0) ----- */
  async simpanMaster(jenis, isian) {
    // Izin per peran (2.29.0) hanya diatur mode Dev.
    if (String(jenis) === 'izin') hanyaDev(this);
    const k = await sheet.klien();
    await terapkanOrang(k);   // Lead yang ditambah lewat mode Dev ikut terhitung
    const id = sheet.idSpreadsheet();
    const baris = await sheet.bacaMaster(k, id);
    Inti.aturMaster(baris);
    await bolehMaster(this, k);
    let bersih;
    try { bersih = Inti.periksaMaster(String(jenis || ''), isian && typeof isian === 'object' ? isian : {}, baris); } catch (err) { throw new GalatIsian(err.message); }
    // Hapus sub-stage (2.24.0): hanya yang belum dipakai task di data yang sedang dipakai semua
    // pengguna (2.25.0: data real saja kalau sumbernya real; dulu data contoh juga diperiksa).
    if (bersih.jenis === 'substage' && bersih.dihapus) {
      const salah = Inti.salahHapusSub(bersih.kunci, [await taskSumber(k, id)]);
      if (salah) throw new GalatIsian(salah);
    }
    return { master: await sheet.tulisMaster(k, id, bersih) };
  },
  /* Pindahkan sub-stage ke kode lain (2.25.0): nama, tim, dan review pindah ke kode baru; alur
     paket ikut; kode lama dihapus kalau belum dipakai task, selain itu dinonaktifkan. Baris
     ditulis berurutan (kode baru, alur, kode lama), jadi tak pernah ada rujukan ke kode yang
     belum ada. */
  async pindahSub(dari, ke) {
    const k = await sheet.klien();
    await terapkanOrang(k);
    const id = sheet.idSpreadsheet();
    const baris = await sheet.bacaMaster(k, id);
    Inti.aturMaster(baris);
    await bolehMaster(this, k);
    const kode = String(dari || '').trim().toUpperCase();
    const sumber = await taskSumber(k, id);
    let tulis;
    try { tulis = Inti.pindahSub(kode, ke, baris, sumber.tasks.filter(t => t.sub === kode).length); } catch (err) { throw new GalatIsian(err.message); }
    let master = baris;
    for (const x of tulis) master = await sheet.tulisMaster(k, id, x);
    return { master, tulis: tulis.map(x => [x.jenis, x.kunci]) };
  },
  async aturPin(orang, pin) {
    hanyaDev(this);
    const k = await sheet.klien();
    await terapkanOrang(k);
    const siapa = String(orang || '');
    if (!Inti.ORANG.some(o => o.id === siapa)) throw new GalatIsian('Profil tidak dikenal.');
    const baru = String(pin == null ? '' : pin).trim();
    if (baru && !POLA_PIN.test(baru)) throw new GalatIsian('PIN 4–8 angka.');
    const garam = baru ? crypto.randomBytes(16).toString('hex') : '';
    const peta = await sheet.tulisPin(k, sheet.idSpreadsheet(), siapa, baru ? hashPin(baru, garam) : '', garam);
    return { berpin: [...peta.keys()] };
  },
  /* ----- Mode Dev (0.13.0) ----- */
  async sistem() {
    hanyaDev(this);
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const [spreadsheet, tab, sumber, real] = await Promise.all([sheet.periksa(k, id), sheet.hitungTab(k, id), sheet.sumberData(k, id), dataReal.ringkasan(k, id)]);
    return {
      akun: k.email, spreadsheet, tab, versi: versiPaket, lingkungan: lingkungan(),
      wilayah: process.env.VERCEL_REGION || '', waktuServer: Date.now(), devSampai: this.devSampai,
      sumber, real, agen: sesi.setelanAgen(),
    };
  },
  async simpanOrang(baris) {
    hanyaDev(this);
    const k = await sheet.klien();
    const id = sheet.idSpreadsheet();
    const lain = await sheet.bacaOrang(k, id, { segar: true });
    let bersih;
    try { bersih = Inti.periksaOrang(baris, lain); } catch (err) { throw new GalatIsian(err.message); }
    return { orang: await sheet.tulisOrang(k, id, bersih) };
  },
};

function kodeUntuk(err) {
  if (err instanceof GalatIsian) return 400;
  if (err instanceof GalatIzin) return 403;
  if (err instanceof sheet.GalatSetelan) return 503;
  if (err instanceof sheet.GalatDitolak) return 409;
  if (err && (err.response || err.config || err.status)) return 502;   // dari Google
  return 500;
}

module.exports = async (req, res) => {
  const requestId = diagnostik.requestId(res);
  if (req.method === 'GET') {
    return kirim(res, 200, {
      ok: true,
      app: sheet.PENANDA.app,
      env: lingkungan(),
      versi: versiPaket,
      backend: module.exports.backend(),
      setelan: { ...sheet.setelanAda(), ...sesi.setelanAda() },
    });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return kirim(res, 405, { success: false, message: 'Metode tidak didukung.' });
  }

  const body = await bacaBody(req);
  const aksi = typeof body.action === 'string' ? body.action : '';
  const args = Array.isArray(body.args) ? body.args : [];
  if (aksi === 'simpanReal') {
    res.storageRequestId = requestId;
    diagnostik.catat('WRITE_REQUEST_RECEIVED', { requestId, backend: module.exports.backend(), action: 'simpanReal' });
  }

  // Gerbang yang belum disetel berarti TERTUTUP. Lihat catatan di _sesi.js.
  const kurang = sesi.kurangnya();
  if (kurang.length) {
    return kirim(res, 503, { success: false, kode: 'SETELAN', message: 'Gerbang PIN belum disetel. ' + kurang.join(' ') });
  }

  if (aksi === 'masuk') {
    if (!sesi.cocokPin(args[0])) {
      await tidur(jedaPinSalah());
      return kirim(res, 401, { success: false, kode: 'PIN', message: 'PIN salah.' });
    }
    return kirim(res, 200, { success: true, message: 'Berhasil masuk.' },
      sesi.cookieMasuk(sesi.terbitkan(), lewatHttps(req)));
  }
  if (aksi === 'keluar') {
    return kirim(res, 200, { success: true, message: 'Sudah keluar.' }, sesi.cookieKeluar(lewatHttps(req)));
  }
  /* Mode Dev: PIN Dev sendiri (env DEV_PIN). Boleh dari layar PIN, tanpa sesi biasa. */
  if (aksi === 'masukDev') {
    if (!sesi.setelanAda().pinDev) {
      return kirim(res, 403, { success: false, kode: 'DEV_MATI', message: 'Mode Dev belum diaktifkan. Isi DEV_PIN di Vercel (Settings → Environment Variables), lalu Redeploy.' });
    }
    if (!sesi.cocokPinDev(args[0])) {
      await tidur(jedaPinSalah());
      return kirim(res, 401, { success: false, kode: 'PIN_DEV', message: 'PIN Dev salah.' });
    }
    const lama = sesi.isiSesi(sesi.bacaCookie(req)) || {};
    const token = sesi.terbitkan(Date.now(), { dev: true, me: lama.me, meSidik: lama.meSidik });
    return kirim(res, 200, { success: true, dev: true, devSampai: sesi.akhirDev(token), message: 'Mode Dev aktif.' },
      sesi.cookieMasuk(token, lewatHttps(req)));
  }

  /* Agen AI: kunci sendiri (env AGEN_KUNCI), sesinya terkunci pada profil AGEN_PROFIL. */
  if (aksi === 'masukAgen') {
    const agen = sesi.setelanAgen();
    if (!agen.aktif) {
      return kirim(res, 403, { success: false, kode: 'AGEN_MATI', message: agen.pendek ? 'AGEN_KUNCI terlalu pendek: minimal 32 karakter acak.' : 'Agen AI belum diaktifkan. Isi AGEN_KUNCI di server.' });
    }
    if (!sesi.cocokKunciAgen(args[0])) {
      await tidur(jedaPinSalah());
      return kirim(res, 401, { success: false, kode: 'KUNCI_AGEN', message: 'Kunci agen salah.' });
    }
    try {
      const k = await sheet.klien();
      await terapkanOrang(k);
      const o = Inti.ORANG.find(x => x.id === agen.profil);
      if (!o || o.aktif === false) return kirim(res, 403, { success: false, kode: 'AGEN_PROFIL', message: `Profil agen "${agen.profil}" tidak dikenal atau nonaktif.` });
    } catch (err) {
      const kode = kodeUntuk(err);
      if (kode === 500 || kode === 502) console.error('[rpc] aksi=masukAgen', err);
      return kirim(res, kode, { success: false, message: sheet.jelaskanGalat(err, sheet.emailAkun()) });
    }
    return kirim(res, 200, { success: true, me: agen.profil, agen: true, message: `Agen AI masuk sebagai ${Inti.orang(agen.profil).pendek}.` },
      sesi.cookieMasuk(sesi.terbitkan(Date.now(), { agen: true }), lewatHttps(req)));
  }

  const cookie = sesi.bacaCookie(req);
  if (!sesi.sah(cookie)) {
    return kirim(res, 401, { success: false, kode: 'MASUK', message: 'Perlu PIN.' });
  }
  const dev = sesi.dev(cookie);
  const isi = sesi.isiSesi(cookie) || {};
  // Sesi agen yang kuncinya sudah diganti tak pernah turun jadi sesi biasa: ditolak seluruhnya.
  const agen = isi.agen ? sesi.agen(cookie) : '';
  if (isi.agen && !agen) {
    return kirim(res, 401, { success: false, kode: 'AGEN', message: 'Sesi agen tidak berlaku lagi (kunci agen diganti atau dimatikan). Masuk ulang dengan kunci agen.' });
  }
  if (agen && !AKSI_SESI_AGEN.has(aksi)) {
    return kirim(res, 403, { success: false, kode: 'AGEN', message: `Sesi agen AI tidak boleh memakai "${aksi || '(kosong)'}".` });
  }
  if (aksi === 'keluarDev') {
    return kirim(res, 200, { success: true, dev: false, message: 'Keluar dari mode Dev.' },
      sesi.cookieMasuk(sesi.terbitkan(Date.now(), { me: isi.me, meSidik: isi.meSidik }), lewatHttps(req)));
  }
  /* Pilih profil: yang ber-PIN harus dengan PIN-nya. Sesi baru membawa profil itu (lihat sesi.sidikMe). */
  if (aksi === 'masukProfil') {
    try {
      const k = await sheet.klien();
      await terapkanOrang(k);
      const orang = String(args[0] || '');
      if (!Inti.ORANG.some(o => o.id === orang)) return kirim(res, 400, { success: false, message: 'Profil tidak dikenal.' });
      const p = (await sheet.bacaPin(k, sheet.idSpreadsheet())).get(orang);
      if (p) {
        const masukan = String(args[1] == null ? '' : args[1]).trim();
        const cocok = POLA_PIN.test(masukan) && crypto.timingSafeEqual(Buffer.from(hashPin(masukan, p.garam), 'hex'), Buffer.from(p.hash, 'hex'));
        if (!cocok) {
          await tidur(jedaPinSalah());
          return kirim(res, 401, { success: false, kode: 'PIN_PROFIL', message: `PIN ${Inti.orang(orang).pendek} salah.` });
        }
      }
      const token = sesi.terbitkan(Date.now(), { dev, devExp: isi.devExp, me: orang, meSidik: sesi.sidikMe(orang, p ? p.hash : '') });
      return kirim(res, 200, { success: true, me: orang, dev }, sesi.cookieMasuk(token, lewatHttps(req)));
    } catch (err) {
      const kode = kodeUntuk(err);
      if (kode === 500 || kode === 502) console.error('[rpc] aksi=masukProfil', err);
      return kirim(res, kode, { success: false, message: sheet.jelaskanGalat(err, sheet.emailAkun()) });
    }
  }

  const fungsi = Object.prototype.hasOwnProperty.call(AKSI, aksi) ? AKSI[aksi] : null;
  if (!fungsi) return kirim(res, 400, { success: false, message: `Aksi tidak dikenal: ${aksi || '(kosong)'}` });

  try {
    const konteks = { dev, devSampai: dev ? sesi.akhirDev(cookie) : 0, meKlaim: isi.me || '', meSidik: isi.meSidik || '', agen, requestId };
    return kirim(res, 200, { success: true, env: lingkungan(), dev, ...(dev ? { devSampai: konteks.devSampai } : {}), ...(await fungsi.apply(konteks, args)) });
  } catch (err) {
    const kode = kodeUntuk(err);
    if ((kode === 500 || kode === 502) && aksi !== 'simpanReal') console.error(`[rpc] aksi=${aksi}`, err);
    const akun = sheet.emailAkun();
    // Isian dan izin yang ditolak sudah berupa kalimat untuk orang; selain itu dijelaskan dari galat Google.
    const message = err instanceof GalatIsian || err instanceof GalatIzin ? err.message : sheet.jelaskanGalat(err, akun);
    return kirim(res, kode, { success: false, env: lingkungan(), akun, dev, message, ...(err && err.kode ? { kode: err.kode } : {}) });
  }
};
module.exports.backend = () => typeof sheet.backend === 'function' ? sheet.backend() : 'sheets';
