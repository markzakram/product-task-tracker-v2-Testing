/* Permintaan ke tim DAE 2.64.0 (permintaan user): tanpa proyek, jenis baru, hak lihat per tim,
   penilaian hasil oleh penyetujunya, kuota bulanan, dan rekap KPI Layanan per kuartal. Alur
   dasarnya (terima, tanya, tolak, tinjauan, revisi) tetap diuji di permintaan-dae.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JEDA_PIN_SALAH_MS = '0';
const I = require('../public/inti');
const rpc = require('../api/rpc');
const sheet = require('../api/_sheets');
const { sheetPalsu } = require('./bantu/sheet-palsu');

const JAM = 3600e3, HARI_MS = 24 * JAM;
const wib = teks => Date.parse(teks + ':00+07:00');
const galat = (fn, pola) => assert.throws(fn, typeof pola === 'string' ? { message: pola } : pola);
const AWAL = wib('2026-12-01T08:00');
const orangUji = (id, peran, lead, aktif = true) => ({ id, nama: id, pendek: id, peran, jabatan: '-', lead, aktif });

test.afterEach(() => { I.aturOrang([]); I.aturMaster([]); });

/* Satu proyek yang hanya punya task RAD, dan satu inisiatif DAE. */
function dasar() {
  const d = I.dataKosong();
  const p = I.proyekBaru(d, { name: 'Riset OJK', platform: 'OJK' }, 'nynda', AWAL);
  I.taskBaru(d, { title: 'Riset pola soal', project: p.id, sub: 'A2', pic: 'andika' }, 'nynda', AWAL, '2026-12-01');
  const ini = I.inisiatifBaru(d, { nama: 'Generator Soal', pic: 'ali' }, 'ali', AWAL).id;
  return { d, p, ini };
}
const kirim = (d, dari, w, f = {}, p = null) => I.kirimMintaDae(d, p, { judul: 'Dashboard stok soal', jenis: 'dashboard', kebutuhan: 'Stok masih dihitung manual.', ...f }, dari, w, I.hariWib(w));
const terima = (b, m, w, f = {}) => I.terimaMintaDae(b.d, m, { inisiatif: b.ini, pic: 'ali', ...f }, 'ali', w, I.hariWib(w));
const NILAI = (waktu, hasil = waktu, komunikasi = waktu, komentar = '') => ({ waktu, hasil, komunikasi, komentar });
/* Diterima → dikerjakan → diajukan pada `aju`. */
function kerjakan(d, t, aju) {
  if (t.status === 'Antre') I.terapkanAksi(d, t, 'mulai', t.pic, aju - 2 * JAM);
  if (!t.output) I.isiOutput(d, t, 'Dashboard siap dipakai', t.pic, aju - JAM);
  I.terapkanAksi(d, t, 'ajukan', t.pic, aju);
}
/* Satu permintaan sampai disetujui: { dari, terima, setuju, aju, due, nilai, luarKuota }. */
function tuntas(b, o) {
  const m = kirim(b.d, o.dari, o.terima - JAM);
  const t = terima(b, m, o.terima, { due: o.due || '', luarKuota: o.luarKuota });
  kerjakan(b.d, t, o.aju || o.setuju - JAM);
  I.terapkanAksi(b.d, t, 'setujui', o.dari, o.setuju, '', { nilai: o.nilai || null });
  return m;
}

test('tanpa proyek: semua anggota aktif RAD, LNA, dan CLO boleh mengirim; DAE, Manager, Dev, dan yang nonaktif tidak', () => {
  const { d, p } = dasar();
  for (const dari of ['andika', 'uma', 'tri', 'wildan', 'alya', 'kiki', 'bilar', 'dhea', 'nadya', 'bagas']) {
    assert.equal(I.alasanTakBisaMintaDae(d, null, dari), '', dari);
    assert.ok(I.timPengirimDae(dari), dari);
  }
  assert.match(I.alasanTakBisaMintaDae(d, null, 'ali'), /Anggota tim DAE membuat task biasa/);
  for (const dari of ['nynda', I.DEV, 'tidakada']) assert.match(I.alasanTakBisaMintaDae(d, null, dari), /Manager hanya mengawasi/, dari);
  I.aturOrang([orangUji('uma', 'staff', 'andika', false)]);
  galat(() => kirim(d, 'uma', AWAL), /anggota tim RAD, LNA, atau CLO/);
  I.aturOrang([]);

  // Aturan "timnya punya task di proyek" hanya berlaku bila proyeknya dipilih.
  galat(() => kirim(d, 'kiki', AWAL, {}, p), /yang punya task tim LNA/);
  const m = kirim(d, 'kiki', AWAL, { hasil: ' Halaman jumlah soal per mapel. ' });
  assert.deepEqual([m.id, m.proyek, m.timPeminta, m.dari, m.hasil, m.status], ['MDA-001', '', 'LA', 'kiki', 'Halaman jumlah soal per mapel.', 'menunggu']);
  assert.match(d.log[0].detail, /tidak terkait proyek/);
  assert.equal('hasil' in kirim(d, 'kiki', AWAL), false, 'isian opsional yang kosong tidak menambah kolom');
  galat(() => kirim(d, 'kiki', AWAL, { hasil: 'x'.repeat(2001) }), /paling panjang 2\.000 huruf/);
  assert.deepEqual(I.proyekMintaDae(d, 'uma').map(x => x.id), [p.id]);
  assert.deepEqual(I.proyekMintaDae(d, 'kiki'), [], 'hanya proyek yang punya task timnya');
});

test('proyek di permintaan bisa diganti atau dilepas pengirimnya; yang tak diubah tak diperiksa ulang', () => {
  const { d, p } = dasar();
  const ubah = (m, f) => I.ubahMintaDae(d, m, f, 'uma', AWAL + JAM, '2026-12-01');
  const m = kirim(d, 'uma', AWAL, {}, p);
  ubah(m, { proyek: '' });
  assert.equal(m.proyek, '');
  ubah(m, { proyek: p.id, hasil: 'Satu halaman' });
  assert.deepEqual([m.proyek, m.hasil], [p.id, 'Satu halaman']);
  p.arsip = true;
  ubah(m, { proyek: p.id, judul: 'Judul baru', hasil: '' });
  assert.deepEqual([m.judul, 'hasil' in m], ['Judul baru', false]);
  galat(() => ubah(m, { proyek: 'PRJ-99' }), 'Proyek PRJ-99 tidak ditemukan.');
  const lain = I.proyekBaru(d, { name: 'Proyek LNA' }, 'nynda', AWAL);
  galat(() => ubah(m, { proyek: lain.id }), /yang punya task tim RAD/);
});

test('jenis: enam pilihan, kunci lama dan peta jenis → inisiatif yang tersimpan tetap terbaca', () => {
  assert.deepEqual(I.JENIS_MINTA_DAE.map(([, label]) => label), ['Generator soal', 'Generator materi & HTML', 'Sistem/Dashboard', 'Scraping & analisis data', 'Otomasi', 'Lainnya']);
  for (const lama of ['generator', 'scraper', 'dashboard', 'lainnya']) assert.notEqual(I.labelJenisMinta(lama), lama, lama);
  const { d, ini } = dasar();
  d.inisiatif[0].menerima = ['generator', 'scraper', 'dashboard', 'lainnya'];   // tersimpan sebelum 2.64.0
  assert.deepEqual(I.petaMintaDae(d), { generator: ini, scraper: ini, dashboard: ini, lainnya: ini });
  I.aturPetaMintaDae(d, { materi: ini, otomasi: ini, scraper: ini }, 'ali', AWAL);
  assert.deepEqual(I.petaMintaDae(d), { materi: ini, otomasi: ini, scraper: ini });
  for (const [jenis] of I.JENIS_MINTA_DAE) {
    assert.equal(kirim(d, 'uma', AWAL, { jenis }).jenis, jenis);
    assert.ok(jenis.length <= 20, `${jenis}: muat di kolom jenis MySQL`);
  }
});

test('tanpa proyek: peninjau pengirim → Lead → anggota lain; keterangan, notifikasi, Hari Ini, cari, hapus, dan pulihkan aman', () => {
  const b = dasar(), { d } = b;
  const m = kirim(d, 'uma', AWAL, { hasil: 'Satu halaman ringkas' });
  const t = terima(b, m, AWAL + JAM, { due: '2026-12-10' });
  assert.deepEqual([t.project, t.platform, t.permintaanDae, t.peminta], ['', 'All Platform', m.id, 'uma']);
  assert.match(t.detail, /Hasil yang diharapkan:\nSatu halaman ringkas/);
  const peninjau = () => I.peninjau(t, I.indeks(d));
  assert.equal(peninjau(), 'uma');
  I.aturOrang([orangUji('uma', 'staff', 'andika', false)]);
  assert.equal(peninjau(), 'andika');
  // Lead juga nonaktif (stafnya sementara di bawah Manager): anggota aktif lain, walau tak ada proyek asal.
  I.aturOrang([{ ...orangUji('andika', 'lead', 'nynda', false), tim: 'AK' }, orangUji('uma', 'staff', 'nynda', false), orangUji('tri', 'staff', 'nynda'), orangUji('wildan', 'staff', 'nynda')]);
  assert.equal(peninjau(), 'tri');
  I.aturOrang([]);
  kerjakan(d, t, AWAL + 5 * JAM);
  for (const me of ['ali', 'uma', 'andika', 'nynda', 'kiki']) {
    assert.ok(Array.isArray(I.notifikasi(d, me, 300)), me);
    assert.ok(I.pekerjaanSaya(d, me, '2026-12-02').grup, me);
  }
  assert.ok(I.notifikasi(d, 'uma', 300).some(n => n.jenis === 'daeTerima' && n.proyek === '' && n.mintaDae === m.id));
  assert.deepEqual(I.pekerjaanSaya(d, 'uma', '2026-12-02').grup.map(g => g.kunci), ['tinjau']);
  assert.ok(I.cari(d, 'stok soal', 20).some(x => x.id === t.id));
  assert.deepEqual(I.mintaDaeProyek(d, ''), [], 'yang tanpa proyek tak menempel ke proyek mana pun');

  const asal = JSON.parse(JSON.stringify(t));
  I.hapusTask(d, t.id, 'ali', AWAL + 6 * JAM);
  assert.deepEqual([m.status, m.task, m.jawabAt], ['menunggu', '', 0]);
  const pulih = I.pulihkanTask(d, { task: t.id, asal }, 'ali', AWAL + 7 * JAM);
  assert.deepEqual([pulih.status, pulih.project, m.status, m.proyek, m.task], ['Ditinjau', '', 'diterima', '', t.id]);
  I.terapkanAksi(d, pulih, 'setujui', 'uma', AWAL + 8 * JAM);
  assert.equal(m.status, 'selesai');
});

test('hak lihat: tim pengirim hanya melihat permintaan timnya; DAE, Manager, dan Dev melihat semuanya', () => {
  const { d } = dasar();
  const rad = kirim(d, 'uma', AWAL), lna = kirim(d, 'kiki', AWAL), clo = kirim(d, 'dhea', AWAL);
  const lihat = me => I.mintaDaeTerlihat(d, me).map(m => m.id).sort();
  assert.deepEqual(lihat('andika'), [rad.id], 'Lead RAD melihat yang dikirim staff-nya');
  assert.deepEqual(lihat('tri'), [rad.id], 'satu tim');
  assert.deepEqual(lihat('bilar'), [lna.id]);
  assert.deepEqual(lihat('bagas'), [clo.id]);
  for (const me of ['ali', 'nynda', I.DEV]) assert.equal(lihat(me).length, 3, me);
  assert.deepEqual(lihat('tidakada'), []);
  // Komentar tetap seperti semula: pengirim, anggota DAE, dan Manager.
  assert.deepEqual(['uma', 'andika', 'ali', 'nynda', 'kiki'].map(me => I.bolehKomentarMintaDae(rad, me)), [true, false, true, true, false]);
});

test('menilai: sekaligus saat menyetujui; isian salah membatalkan semuanya; komentar wajib bila ada nilai 5 ke bawah', () => {
  const b = dasar(), { d } = b;
  const m = kirim(d, 'uma', AWAL);
  const t = terima(b, m, AWAL + JAM, { due: '2026-12-10' });
  galat(() => I.nilaiMintaDae(d, m, NILAI(8), 'uma', AWAL + 2 * JAM), 'Permintaan dinilai setelah hasilnya disetujui.');
  kerjakan(d, t, AWAL + 4 * JAM);
  const setujui = nilai => I.terapkanAksi(d, t, 'setujui', 'uma', AWAL + 5 * JAM, '', { nilai });
  for (const [isi, pola] of [[NILAI(0, 8, 8), /Ketepatan waktu/], [NILAI(8, 11, 8), /Kesesuaian hasil/], [NILAI(8, 8, 7.5), /Komunikasi/], [{ waktu: 8 }, /Kesesuaian hasil/],
    [NILAI(5, 9, 9), 'Tulis komentarnya, karena ada nilai 5 ke bawah.'], [NILAI(9, 9, 9, 'x'.repeat(1001)), /1\.000 huruf/]]) galat(() => setujui(isi), pola);
  assert.deepEqual([t.status, m.status, (m.penilaian || []).length], ['Ditinjau', 'diterima', 0], 'belum ada yang berubah');
  galat(() => I.terapkanAksi(d, t, 'kembalikan', 'uma', AWAL + 5 * JAM, 'Perbaiki', { nilai: NILAI(8) }), /Penilaian hanya untuk/);
  setujui(NILAI(5, 8, 9, 'Lewat dua hari dari janji.'));
  const r = I.penilaianDae(m);
  assert.deepEqual([t.status, m.status, r.oleh, r.waktu, r.hasil, r.komunikasi, r.komentar, r.due], ['Selesai', 'selesai', 'uma', 5, 8, 9, 'Lewat dua hari dari janji.', '2026-12-10']);
  assert.equal(I.rataNilaiDae(r), 22 / 3);
  assert.deepEqual([1, 4, 5, 7, 8, 9, 10].map(I.artiNilai), ['Kurang', 'Kurang', 'Cukup', 'Cukup', 'Sesuai harapan', 'Melebihi harapan', 'Melebihi harapan']);
  assert.ok(d.log.some(l => /Hasil dinilai: Ketepatan waktu 5, Kesesuaian hasil 8, Komunikasi 9/.test(l.detail)));
});

test('hak menilai: hanya penyetujunya; PIC, anggota DAE, Manager, Dev, dan rekan setim ditolak', () => {
  const b = dasar(), { d } = b;
  const m = tuntas(b, { dari: 'uma', terima: AWAL, setuju: AWAL + HARI_MS });
  const w = AWAL + 2 * HARI_MS;
  for (const me of ['ali', 'nynda', I.DEV, 'tidakada']) galat(() => I.nilaiMintaDae(d, m, NILAI(9), me, w), /PIC, anggota DAE, Manager, dan Dev tidak bisa/);
  for (const me of ['andika', 'tri', 'kiki']) galat(() => I.nilaiMintaDae(d, m, NILAI(9), me, w), 'Nilai hanya diisi Uma, yang menyetujui hasilnya.');
  I.nilaiMintaDae(d, m, NILAI(9), 'uma', w);
  for (const me of ['ali', 'nynda', I.DEV, 'andika']) galat(() => I.nilaiMintaDae(d, m, NILAI(10), me, w), /Nilai hanya diisi/);
  assert.equal(I.penilaianDae(m).waktu, 9);
  // Pengirim yang tak aktif digantikan Lead-nya: yang menilai adalah yang menyetujui, bukan pengirimnya.
  const m2 = kirim(d, 'uma', w), t2 = terima(b, m2, w);
  kerjakan(d, t2, w + 5 * JAM);
  I.aturOrang([orangUji('uma', 'staff', 'andika', false)]);
  I.terapkanAksi(d, t2, 'setujui', 'andika', w + 6 * JAM, '', { nilai: NILAI(8) });
  I.aturOrang([]);
  assert.equal(I.penilaianDae(m2).oleh, 'andika');
  assert.equal(I.bolehNilaiDae(m2, 'uma', w + 7 * JAM), false);
  // Penyetuju yang kemudian pindah ke DAE juga tak bisa lagi.
  assert.equal(I.bolehNilaiDae(m, 'uma', w + JAM), true);
  I.aturOrang([orangUji('uma', 'staff', 'ali')]);
  assert.equal(I.bolehNilaiDae(m, 'uma', w + JAM), false);
});

test('dilewati: persetujuan tetap berlaku, "Belum dinilai" menunggu penyetujunya sampai diisi', () => {
  const b = dasar(), { d } = b;
  const m = tuntas(b, { dari: 'uma', terima: AWAL, setuju: AWAL + HARI_MS });
  assert.deepEqual([m.status, I.belumDinilaiDae(m), I.sudahDinilaiDae(m)], ['selesai', true, false]);
  assert.deepEqual(I.mintaDaeBelumDinilai(d, 'uma').map(x => x.id), [m.id]);
  for (const me of ['andika', 'ali', 'nynda', I.DEV]) assert.deepEqual(I.mintaDaeBelumDinilai(d, me), [], me);
  I.nilaiMintaDae(d, m, NILAI(8), 'uma', AWAL + 40 * HARI_MS);   // pengisian pertama tak dibatasi waktu
  assert.deepEqual([I.mintaDaeBelumDinilai(d, 'uma').length, I.sudahDinilaiDae(m)], [0, true]);
  // Yang ditolak dan yang belum selesai tidak dinilai.
  const tolak = kirim(d, 'uma', AWAL);
  I.tolakMintaDae(d, tolak, 'Antrean penuh', 'ali', AWAL + JAM);
  galat(() => I.nilaiMintaDae(d, tolak, NILAI(8), 'uma', AWAL + 2 * JAM), 'Permintaan dinilai setelah hasilnya disetujui.');
  const jalan = kirim(d, 'uma', AWAL);
  terima(b, jalan, AWAL + JAM);
  assert.deepEqual([I.penilaianDae(tolak), I.penilaianDae(jalan)], [null, null]);
  assert.deepEqual(I.mintaDaeBelumDinilai(d, 'uma'), []);
});

test('mengubah nilai: 7 hari sejak diisi (hari Jakarta), riwayatnya tercatat, sesudah itu terkunci', () => {
  const b = dasar(), { d } = b;
  const m = tuntas(b, { dari: 'uma', terima: AWAL, setuju: wib('2026-12-08T09:00') });
  I.nilaiMintaDae(d, m, NILAI(9, 7, 9), 'uma', wib('2026-12-08T10:00'));
  assert.equal(I.batasUbahNilaiDae(I.penilaianDae(m)), '2026-12-15');
  I.nilaiMintaDae(d, m, NILAI(9, 8, 9, 'Rapi'), 'uma', wib('2026-12-10T10:00'));
  I.nilaiMintaDae(d, m, NILAI(9, 8, 9, 'Rapi'), 'uma', wib('2026-12-11T10:00'));   // tanpa perubahan: tak dicatat
  I.nilaiMintaDae(d, m, NILAI(10, 8, 9, 'Rapi'), 'uma', wib('2026-12-15T23:59'));
  const r = I.penilaianDae(m);
  assert.deepEqual([r.waktu, r.hasil, r.komunikasi, r.nilaiAt, r.ubahAt], [10, 8, 9, wib('2026-12-08T10:00'), wib('2026-12-15T23:59')]);
  assert.deepEqual(r.riwayat.map(x => [x.waktu, x.hasil, x.komunikasi, x.komentar, x.at]), [[9, 7, 9, '', wib('2026-12-08T10:00')], [9, 8, 9, 'Rapi', wib('2026-12-10T10:00')]]);
  assert.ok(d.log.some(l => l.detail === 'Nilai hasil diubah: Kesesuaian hasil 7 → 8, komentar'));
  galat(() => I.nilaiMintaDae(d, m, NILAI(1, 1, 1, 'Berubah pikiran'), 'uma', wib('2026-12-16T00:01')), 'Nilai hanya bisa diubah selama 7 hari sejak diisi.');
  assert.equal(r.waktu, 10);
});

test('dibuka kembali: nilai lama jadi riwayat dan tak dihitung; persetujuan berikutnya meminta nilai baru', () => {
  const b = dasar(), { d } = b;
  const m = tuntas(b, { dari: 'uma', terima: AWAL, setuju: AWAL + HARI_MS, nilai: NILAI(4, 4, 4, 'Belum sesuai') });
  const t = d.tasks.find(x => x.id === m.task);
  I.terapkanAksi(d, t, 'buka', 'ali', AWAL + 2 * HARI_MS);
  assert.deepEqual([m.status, I.penilaianDae(m), m.penilaian.length, m.penilaian[0].batalAt], ['diterima', null, 1, AWAL + 2 * HARI_MS]);
  assert.equal(I.rekapLayananDae(d, '2026-Q4').nilai, null);
  galat(() => I.nilaiMintaDae(d, m, NILAI(8), 'uma', AWAL + 2 * HARI_MS), 'Permintaan dinilai setelah hasilnya disetujui.');
  I.terapkanAksi(d, t, 'ajukan', 'ali', AWAL + 3 * HARI_MS);
  I.terapkanAksi(d, t, 'setujui', 'uma', AWAL + 3 * HARI_MS + JAM);
  assert.deepEqual(I.mintaDaeBelumDinilai(d, 'uma').map(x => x.id), [m.id], 'diminta lagi');
  I.nilaiMintaDae(d, m, NILAI(9), 'uma', AWAL + 3 * HARI_MS + 2 * JAM);
  assert.deepEqual(m.penilaian.map(r => [r.id, r.waktu, !!r.batalAt]), [['MDA-001-n1', 4, true], ['MDA-001-n2', 9, false]]);
  const r = I.rekapLayananDae(d, '2026-Q4');
  assert.deepEqual([r.nilai, r.dinilai, r.selesai], [9, 1, 1], 'nilai 4 yang lama tak ikut');
});

test('data lama: permintaan yang selesai sebelum fitur ini tetap terbaca, tak diminta dinilai, dan tak dihitung belum dinilai', () => {
  const b = dasar(), { d } = b;
  const m = tuntas(b, { dari: 'uma', terima: AWAL, setuju: AWAL + HARI_MS, due: '2026-12-10' });
  delete m.penilaian;   // bentuk sebelum 2.64.0
  assert.deepEqual([I.penilaianDae(m), I.belumDinilaiDae(m), I.mintaDaeBelumDinilai(d, 'uma').length], [null, false, 0]);
  galat(() => I.nilaiMintaDae(d, m, NILAI(9), 'uma', AWAL + 2 * HARI_MS), /selesai sebelum ada penilaian/);
  const r = I.rekapLayananDae(d, '2026-Q4');
  assert.deepEqual([r.diterima, r.selesai, r.belum, r.dinilai, r.sebelumFitur, r.tepat, r.bertenggat, r.nilai], [1, 1, 0, 0, 1, 1, 1, null]);
  // Dibuka kembali sesudah fitur ini ada, lalu disetujui lagi: kini diminta dinilai.
  const t = d.tasks.find(x => x.id === m.task);
  I.terapkanAksi(d, t, 'buka', 'ali', AWAL + 2 * HARI_MS);
  I.terapkanAksi(d, t, 'ajukan', 'ali', AWAL + 2 * HARI_MS + JAM);
  I.terapkanAksi(d, t, 'setujui', 'uma', AWAL + 2 * HARI_MS + 2 * JAM);
  assert.equal(I.belumDinilaiDae(m), true);
});

test('menerima: tujuan hanya inisiatif DAE yang Aktif, urut jalur, disaring per kata di jalur atau ID (2.65.1)', () => {
  const d = I.dataKosong();
  const baru = (nama, induk = '') => I.inisiatifBaru(d, { nama, pic: 'ali', ...(induk ? { induk } : {}) }, 'ali', AWAL).id;
  const scraping = baru('Scraping'), generator = baru('Generator'), lain = baru('Permintaan Tim Lain');
  const skd = baru('SKD', generator), ukp = baru('UKP', scraping), logo = baru('Logo', generator);
  const ids = cari => I.tujuanMintaDae(d, cari).map(x => x.id);
  assert.deepEqual(ids(), [generator, logo, skd, lain, scraping, ukp], 'subinisiatif tepat di bawah induknya');
  assert.equal(I.tujuanMintaDae(d, 'skd')[0].jalur, 'Generator › SKD');
  assert.deepEqual(ids('Generator › SKD'), [skd], 'jalur lengkap bisa diketik atau ditempel');
  assert.deepEqual(ids('  skd   gen '), [skd], 'urutan kata dan spasi bebas');
  assert.deepEqual(ids(skd.toLowerCase()), [skd], 'menurut ID');
  assert.deepEqual(ids('tidak ada'), []);
  d.inisiatif.find(x => x.id === skd).status = 'ditunda';
  assert.deepEqual(ids('skd'), [], 'yang ditunda tak bisa dituju');
  assert.deepEqual(I.tujuanMintaDae({}), []);
});

test('kuota: 4 diterima per bulan menurut waktu Jakarta; ke-5 perlu konfirmasi dan ditandai; bulan berikutnya mulai dari nol', () => {
  const b = dasar(), { d } = b;
  const w = wib('2026-12-31T23:30');
  for (let i = 1; i <= 4; i++) {
    const m = kirim(d, 'uma', w - 10 * HARI_MS);
    assert.equal(I.kuotaDae(d, w).dalam, i - 1);
    terima(b, m, i < 4 ? w - 9 * HARI_MS : w, { luarKuota: true });
    assert.equal('luarKuota' in m, false, 'masih dalam kuota, walau konfirmasinya dikirim');
  }
  const lima = kirim(d, 'kiki', w - HARI_MS);
  galat(() => terima(b, lima, w), 'Kuota DAE bulan ini sudah penuh (4 dari 4). Konfirmasi dulu untuk menerimanya di luar kuota.');
  galat(() => terima(b, lima, w, { luarKuota: 'ya' }), /sudah penuh/);
  assert.deepEqual([lima.status, d.tasks.length], ['menunggu', 5], 'ditolak tanpa membuat task');
  terima(b, lima, w, { luarKuota: true });
  assert.equal(lima.luarKuota, true);
  assert.deepEqual(I.kuotaDae(d, w), { bulan: '2026-12', kuota: 4, dalam: 4, luar: 1, semua: 5, penuh: true });
  // 1 Januari 00.30 WIB masih 31 Desember di UTC: tetap dihitung bulan Januari.
  const januari = wib('2027-01-01T00:30');
  assert.equal(new Date(januari).getUTCMonth(), 11);
  assert.deepEqual(I.kuotaDae(d, januari), { bulan: '2027-01', kuota: 4, dalam: 0, luar: 0, semua: 0, penuh: false });
  const enam = kirim(d, 'dhea', januari);
  terima(b, enam, januari);
  assert.equal('luarKuota' in enam, false);
  assert.equal(I.kuotaDae(d, w).semua, 5, 'Desember tak berubah');
});

test('kuota: task yang dihapus mengosongkan tempatnya; dipulihkan dihitung lagi menurut sisa kuota bulannya', () => {
  const b = dasar(), { d } = b;
  const daftar = [1, 2, 3, 4].map(i => { const m = kirim(d, 'uma', AWAL); terima(b, m, AWAL + i * JAM); return m; });
  const t = d.tasks.find(x => x.id === daftar[0].task), asal = JSON.parse(JSON.stringify(t));
  I.hapusTask(d, t.id, 'ali', AWAL + 5 * JAM);
  assert.equal(I.kuotaDae(d, AWAL).dalam, 3);
  const baru = kirim(d, 'kiki', AWAL + 5 * JAM);
  terima(b, baru, AWAL + 6 * JAM);
  assert.equal('luarKuota' in baru, false, 'memakai tempat yang kosong');
  I.pulihkanTask(d, { task: asal.id, asal }, 'ali', AWAL + 7 * JAM);
  assert.deepEqual([daftar[0].status, daftar[0].luarKuota, I.kuotaDae(d, AWAL).dalam], ['diterima', true, 4], 'tempatnya sudah terisi');
  I.hapusTask(d, asal.id, 'ali', AWAL + 8 * JAM);
  assert.equal('luarKuota' in daftar[0], false, 'penandanya ikut lepas');
});

test('rekap kuartal: rumus user (RAD 9, LNA 8, CLO 7 → 8, 100%), rata-rata per tim dulu, yang belum dinilai tak dihitung nol', () => {
  const b = dasar(), { d } = b;
  const bulan = (n, o) => tuntas(b, { terima: wib(`2027-0${n}-05T09:00`), setuju: wib(`2027-0${n}-12T09:00`), ...o });
  bulan(1, { dari: 'uma', nilai: NILAI(10, 9, 8) });
  bulan(1, { dari: 'andika', nilai: NILAI(9) });
  bulan(1, { dari: 'tri', nilai: NILAI(9) });
  bulan(2, { dari: 'kiki', nilai: NILAI(8) });
  bulan(2, { dari: 'dhea', nilai: NILAI(6, 7, 8) });
  const susul = bulan(3, { dari: 'alya' });   // disetujui, belum dinilai
  const r = I.rekapLayananDae(d, '2027-Q1');
  assert.deepEqual(r.tim.map(x => [I.singkatTim(x.kode), x.diterima, x.selesai, x.dinilai, x.belum, x.nilai]), [['RAD', 3, 3, 3, 0, 9], ['LNA', 2, 2, 1, 1, 8], ['CLO', 1, 1, 1, 0, 7]]);
  assert.deepEqual([r.nilai, r.pencapaian, r.belum, r.dinilai, r.ujiCoba], [8, 100, 1, 5, false], 'rata-rata tim, bukan rata-rata semua permintaan (8,4)');
  assert.ok(Math.abs(r.tim[0].kriteria.waktu - 28 / 3) < 1e-9);
  // Kuartal tanpa nilai: null ("Belum ada penilaian"), bukan 0.
  const q2 = I.rekapLayananDae(d, '2027-Q2');
  assert.deepEqual([q2.nilai, q2.pencapaian, q2.diterima, q2.selesai, q2.revisi], [null, null, 0, 0, null]);
  I.nilaiMintaDae(d, susul, NILAI(10), 'alya', wib('2027-04-02T09:00'));
  const lagi = I.rekapLayananDae(d, '2027-Q1');
  assert.deepEqual([lagi.tim[1].nilai, lagi.belum], [9, 0], 'dinilai belakangan tetap masuk kuartal disetujuinya');
  assert.ok(lagi.pencapaian > 100, 'boleh di atas 100%');
  galat(() => I.rekapLayananDae(d, '2027-Q5'), 'Kuartal tidak dikenal.');
});

test('rekap kuartal: tepat waktu dari pengajuan terakhir terhadap tenggat task, putaran revisi, kuota per bulan, dan bahan Improvement', () => {
  const b = dasar(), { d } = b;
  const w = t => wib('2027-02-' + t);
  const tepat = tuntas(b, { dari: 'uma', terima: w('01T09:00'), due: '2027-02-05', aju: w('05T23:30'), setuju: w('09T09:00'), nilai: NILAI(9) });
  const telat = tuntas(b, { dari: 'uma', terima: w('01T10:00'), due: '2027-02-05', aju: w('06T00:30'), setuju: w('09T10:00'), nilai: NILAI(8) });
  const tanpa = tuntas(b, { dari: 'kiki', terima: w('01T11:00'), setuju: w('09T11:00'), nilai: NILAI(8) });
  assert.deepEqual([tepat, telat, tanpa].map(m => I.tepatMintaDae(d, m)), [true, false, null], 'diajukan 5 Feb 23.30 WIB masih tepat; disetujui belakangan tak berpengaruh');
  // Satu putaran revisi.
  const m4 = kirim(d, 'dhea', w('02T09:00')), t4 = terima(b, m4, w('02T10:00'), { due: '2027-02-12' });
  kerjakan(d, t4, w('03T15:00'));
  I.terapkanAksi(d, t4, 'kembalikan', 'dhea', w('04T09:00'), 'Tambahkan filter');
  kerjakan(d, t4, w('05T09:00'));
  I.terapkanAksi(d, t4, 'setujui', 'dhea', w('05T10:00'), '', { nilai: NILAI(7) });
  // Di luar kuota: satu selesai di bulan yang sama, satu selesai bulan berikutnya, satu belum selesai.
  const cepat = tuntas(b, { dari: 'alya', terima: w('20T09:00'), setuju: w('26T09:00'), luarKuota: true });
  const lambat = tuntas(b, { dari: 'alya', terima: w('21T09:00'), setuju: wib('2027-03-01T00:30'), luarKuota: true });
  terima(b, kirim(d, 'alya', w('21T09:00')), w('22T09:00'), { luarKuota: true });
  assert.deepEqual([cepat.luarKuota, lambat.luarKuota], [true, true]);
  const r = I.rekapLayananDae(d, '2027-Q1');
  assert.deepEqual([r.diterima, r.selesai, r.tepat, r.bertenggat, r.luarKuota, r.belum], [7, 6, 2, 3, 3, 2]);
  assert.equal(r.revisi, 1 / 6);
  assert.deepEqual(r.kuota.map(k => [k.bulan, k.dalam, k.luar]), [['2027-01', 0, 0], ['2027-02', 4, 3], ['2027-03', 0, 0]]);
  assert.deepEqual(r.improvement.map(m => m.id), [cepat.id]);
  // Task-nya dihapus sesudah selesai: hitungan tepat waktunya tetap.
  I.hapusTask(d, [tepat.task, telat.task], 'ali', wib('2027-03-02T09:00'));
  const sesudah = I.rekapLayananDae(d, '2027-Q1');
  assert.deepEqual([sesudah.tepat, sesudah.bertenggat, sesudah.selesai, sesudah.nilai], [r.tepat, r.bertenggat, r.selesai, r.nilai]);
});

test('31 Desember 2026 → 1 Januari 2027: masa uji coba dan awal KPI menurut tanggal DISETUJUI, waktu Jakarta', () => {
  assert.equal(I.MULAI_KPI_LAYANAN, '2027-01-01');
  const b = dasar(), { d } = b;
  const akhir = tuntas(b, { dari: 'uma', terima: wib('2026-12-28T09:00'), setuju: wib('2026-12-31T23:59'), nilai: NILAI(6) });
  const lintas = tuntas(b, { dari: 'kiki', terima: wib('2026-12-29T09:00'), setuju: wib('2027-01-01T00:01'), nilai: NILAI(10) });
  assert.equal(new Date(lintas.selesaiAt).getUTCFullYear(), 2026, 'di server (UTC) masih 2026');
  const q4 = I.rekapLayananDae(d, '2026-Q4'), q1 = I.rekapLayananDae(d, '2027-Q1');
  assert.deepEqual([q4.ujiCoba, q4.diterima, q4.selesai, q4.nilai], [true, 2, 1, 6], 'uji coba: tetap direkap, diberi label');
  assert.deepEqual([q1.ujiCoba, q1.diterima, q1.selesai, q1.nilai, q1.pencapaian], [false, 0, 1, 10, 125], 'diterima Desember, disetujui Januari → kuartal 1');
  assert.ok(I.penilaianDae(akhir).nilaiAt > 0, 'data uji coba tetap tersimpan');
  // Baru dinilai Januari, tetapi disetujui Desember: tetap kuartal 4.
  const susul = tuntas(b, { dari: 'dhea', terima: wib('2026-12-28T09:00'), setuju: wib('2026-12-30T09:00') });
  I.nilaiMintaDae(d, susul, NILAI(8), 'dhea', wib('2027-01-04T09:00'));
  assert.deepEqual([I.rekapLayananDae(d, '2026-Q4').nilai, I.rekapLayananDae(d, '2027-Q1').nilai], [7, 10]);
  assert.deepEqual(I.daftarKuartalDae(d, '2027-01-02'), ['2026-Q4', '2027-Q1']);
  assert.deepEqual(I.daftarKuartalDae(I.dataKosong(), '2026-12-17'), ['2026-Q4']);
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-03-31', '2027-04-01'].map(I.kuartalDari), ['2026-Q4', '2027-Q1', '2027-Q1', '2027-Q2']);
  assert.deepEqual([I.rentangKuartal('2026-Q4').sampai, I.rentangKuartal('2027-Q1').sampai, I.rentangKuartal('2026-Q4').berikut], ['2026-12-31', '2027-03-31', '2027-Q1']);
});

/* ---------- Lewat server: izin diperiksa di sana, bukan hanya di tampilan ---------- */

const PIN = '135790', PIN_DEV = '908172';
const EMAIL = 'producttrack-v2@contoh.iam.gserviceaccount.com';
function panggil({ body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, h: {},
      setHeader(k, v) { this.h[k.toLowerCase()] = v; },
      end(teks) { resolve({ status: this.statusCode, headers: this.h, teks, json: JSON.parse(teks) }); },
    };
    Promise.resolve(rpc({ method: 'POST', headers: cookie ? { cookie } : {}, body }, res)).catch(reject);
  });
}
const pakai = r => r.headers['set-cookie'].split(';')[0];
const rpcAksi = (cookie, action, ...args) => panggil({ body: { action, args }, cookie });
let nomorPerintah = 0;
const klienAsli = sheet.klien;
test.beforeEach(() => {
  process.env.ACCESS_PIN = PIN;
  process.env.SESSION_SECRET = 's'.repeat(48);
  process.env.SPREADSHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd';
  process.env.DEV_PIN = PIN_DEV;
  for (const k of ['GOOGLE_SERVICE_ACCOUNT_JSON', 'GOOGLE_APPLICATION_CREDENTIALS', 'VERCEL', 'VERCEL_ENV', 'APP_ENV']) delete process.env[k];
  sheet.klien = klienAsli;
});

/* ---------- Atas nama tim lain (2.65.0, permintaan user) ---------- */
const catat = (d, atasNama, w, f = {}, p = null, me = 'ali') => I.kirimMintaDae(d, p, { atasNama, judul: 'Dashboard stok soal', jenis: 'dashboard', ...f }, me, w, I.hariWib(w));

test('atas nama: Lead DAE mencatat, pengirimnya tetap orang tim peminta; yang lain ditolak', () => {
  I.aturOrang([orangUji('rio', 'staff', 'ali')]);
  const b = dasar();
  const m = catat(b.d, 'uma', AWAL);
  assert.deepEqual([m.dari, m.timPeminta, m.dicatat, m.status, m.proyek], ['uma', 'AK', 'ali', 'menunggu', '']);
  assert.ok(b.d.log.some(l => l.by === 'ali' && /dicatat Ali atas nama Uma/.test(JSON.stringify(l))), 'log menyebut pencatat dan pengirimnya');
  assert.ok(!('dicatat' in kirim(b.d, 'uma', AWAL)), 'permintaan biasa tanpa pencatat');
  assert.ok(!('dicatat' in catat(b.d, 'uma', AWAL, {}, null, 'uma')), 'atas nama diri sendiri = permintaan biasa');

  // Hanya penerima permintaan: bukan staff DAE, Manager, Dev, atau tim lain (termasuk untuk rekan setimnya).
  for (const me of ['rio', 'nynda', I.DEV, 'andika', 'alya', 'tri']) {
    assert.equal(I.bolehCatatMintaDae(me), false, me);
    galat(() => catat(b.d, 'uma', AWAL, {}, null, me), 'Permintaan atas nama orang lain hanya dicatat Lead DAE.');
  }
  // Pengirimnya anggota aktif RAD, LNA, atau CLO.
  for (const x of ['rio', 'nynda', I.DEV, 'tidakada']) galat(() => catat(b.d, x, AWAL), /atas nama anggota aktif tim RAD, LNA, atau CLO/);
  galat(() => catat(b.d, '', AWAL), /Anggota tim DAE membuat task biasa/);
  // Izinnya mengikuti permintaan.terima: staff DAE yang diberi izin itu boleh mencatat.
  I.aturMaster([I.periksaMaster('izin', { kunci: 'permintaan.terima', peran: ['lead', 'staff'] })]);
  assert.equal(catat(b.d, 'kiki', AWAL, {}, null, 'rio').dicatat, 'rio');
});

test('atas nama: pilihan pengirim per tim, tanpa DAE, Manager, Dev, dan yang tidak aktif', () => {
  I.aturOrang([orangUji('uma', 'staff', 'andika', false), orangUji('rio', 'staff', 'ali')]);
  const semua = new Map(I.calonPemintaDae());
  assert.deepEqual([...semua.keys()].sort(), ['AK', 'CO', 'LA']);
  assert.ok(semua.get('AK').includes('andika') && semua.get('LA').includes('alya') && semua.get('CO').includes('dhea'));
  const ids = [...semua.values()].flat();
  for (const x of ['uma', 'rio', 'ali', 'nynda', I.DEV]) assert.ok(!ids.includes(x), x);
  for (const x of ids) assert.equal(I.alasanTakBisaMintaDae(I.dataKosong(), null, x), '', x);
});

test('atas nama: proyek mengikuti tim pengirimnya, saat mencatat dan saat menyunting', () => {
  const { d, p } = dasar();
  galat(() => catat(d, 'kiki', AWAL, {}, p), /yang punya task tim LNA/);
  assert.equal(catat(d, 'uma', AWAL, {}, p).proyek, p.id);
  const m = catat(d, 'kiki', AWAL);
  galat(() => I.ubahMintaDae(d, m, { proyek: p.id }, 'ali', AWAL + JAM, '2026-12-01'), /yang punya task tim LNA/);
  assert.equal(m.proyek, '');
});

test('atas nama: pencatat dan pengirim bisa menyunting sampai dijawab; rekan setim dan staff lain tidak', () => {
  const b = dasar();
  const m = catat(b.d, 'uma', AWAL);
  for (const me of ['nynda', 'andika', 'tri', I.DEV]) assert.equal(I.bolehUbahMintaDae(m, me), false, me);
  I.ubahMintaDae(b.d, m, { judul: 'Dashboard stok' }, 'ali', AWAL + JAM, '2026-12-01');
  I.ubahMintaDae(b.d, m, { kebutuhan: 'Per mapel' }, 'uma', AWAL + 2 * JAM, '2026-12-01');
  assert.deepEqual([m.judul, m.kebutuhan, m.dari, m.dicatat], ['Dashboard stok', 'Per mapel', 'uma', 'ali']);
  assert.deepEqual(m.utas.map(u => [u.oleh, u.teks]), [['ali', 'Pencatat menyunting permintaan.'], ['uma', 'Pengirim menyunting permintaan.']]);
  const biasa = kirim(b.d, 'uma', AWAL);
  assert.equal(I.bolehUbahMintaDae(biasa, 'ali'), false, 'Lead DAE tak menyunting permintaan yang dikirim orang lain sendiri');
  terima(b, m, AWAL + 3 * JAM);
  for (const me of ['ali', 'uma']) assert.equal(I.bolehUbahMintaDae(m, me), false, me);
});

test('atas nama: pengirimnya diberi tahu, membalas, meninjau, dan menilai; pencatatnya tidak menilai', () => {
  I.aturOrang([orangUji('rio', 'staff', 'ali')]);
  I.aturMaster([]);
  const b = dasar();
  const m = catat(b.d, 'uma', AWAL);
  const jenis = me => I.notifikasi(b.d, me, 50).map(n => n.jenis);
  const n = I.notifikasi(b.d, 'uma', 50).find(x => x.jenis === 'daeCatat');
  assert.deepEqual([n.oleh, n.minta, n.mintaDae, n.at], ['ali', 'Dashboard stok soal', m.id, AWAL]);
  for (const me of ['ali', 'nynda', 'andika', 'tri']) assert.ok(!jenis(me).some(j => /^dae/.test(j)), me);
  assert.ok(I.lihatMintaDae(m, 'tri') && !I.lihatMintaDae(m, 'kiki'), 'terlihat oleh tim pengirimnya');

  I.tanyaMintaDae(b.d, m, 'Per mapel?', 'ali', AWAL + JAM);
  galat(() => I.balasMintaDae(b.d, m, 'Ya', 'ali', AWAL + 2 * JAM), /Hanya pengirim permintaan yang membalas/);
  I.balasMintaDae(b.d, m, 'Ya, per mapel', 'uma', AWAL + 2 * JAM);
  const t = terima(b, m, AWAL + 3 * JAM);
  assert.equal(t.peminta, 'uma');
  kerjakan(b.d, t, AWAL + HARI_MS);
  assert.equal(I.peninjau(t, I.indeks(b.d)), 'uma');
  galat(() => I.terapkanAksi(b.d, t, 'setujui', 'ali', AWAL + HARI_MS + JAM, '', { nilai: NILAI(10) }), /tidak tersedia untuk Anda/);
  I.terapkanAksi(b.d, t, 'setujui', 'uma', AWAL + HARI_MS + JAM, '', { nilai: NILAI(8) });
  galat(() => I.nilaiMintaDae(b.d, m, NILAI(10), 'ali', AWAL + HARI_MS + 2 * JAM), /PIC, anggota DAE, Manager, dan Dev tidak bisa/);
  const r = I.rekapLayananDae(b.d, '2026-Q4');
  assert.deepEqual(r.tim.map(x => [x.kode, x.nilai]).filter(([, n]) => n !== null), [['AK', 8]], 'masuk rekap tim pengirimnya');
  assert.equal(I.penilaianDae(m).oleh, 'uma');
});

test('atas nama lewat server: hanya Lead DAE, pencatatnya dari sesi (bukan kiriman browser), dan agen AI tidak bisa', async () => {
  const p = sheetPalsu([{ title: '_meta', sheetId: 1, values: [['app', 'producttrack-v2']] }], { email: EMAIL });
  sheet.klien = async () => p.k;
  const dev = pakai(await rpcAksi(null, 'masukDev', PIN_DEV));
  await rpcAksi(dev, 'aturSumber', 'real');
  const biasa = pakai(await rpcAksi(null, 'masuk', PIN));
  const sesi = {};
  for (const id of ['nynda', 'ali', 'uma', 'andika']) sesi[id] = pakai(await rpcAksi(biasa, 'masukProfil', id, ''));
  const simpan = async (siapa, aksi, isi, status = 200) => {
    const r = await rpcAksi(sesi[siapa], 'simpanReal', { id: 'atn' + String(++nomorPerintah).padStart(5, '0'), aksi, isi, at: Date.now(), hari: I.hariWib(Date.now()) });
    assert.equal(r.status, status, r.teks);
    return status === 200 ? r.json.peristiwa : r.json.message;
  };
  const isiCatat = { proyek: '', f: { atasNama: 'uma', dicatat: 'nynda', dari: 'kiki', judul: 'Dashboard stok', jenis: 'dashboard' } };
  for (const siapa of ['nynda', 'andika']) assert.match(await simpan(siapa, 'kirimMintaDae', isiCatat, 400), /hanya dicatat Lead DAE/, siapa);
  const m = (await simpan('ali', 'kirimMintaDae', isiCatat)).hasil;
  const sinkron = await rpcAksi(sesi.uma, 'sinkron', {});
  const d = I.dataKosong();
  for (const e of sinkron.json.real.peristiwa) if (e.sah !== false) I.terapkanUbah(d, e.ubah);
  const x = d.permintaanDae.find(y => y.id === m.id);
  assert.deepEqual([x.dari, x.timPeminta, x.dicatat], ['uma', 'AK', 'ali']);
  assert.ok(!I.AKSI_AGEN.includes('kirimMintaDae'), 'agen AI (profil Ali) tidak mencatat permintaan');
});

test('data real lewat server: tanpa proyek, konfirmasi kuota, dan hak menilai ditegakkan; nilainya sampai ke browser lain', async () => {
  const p = sheetPalsu([{ title: '_meta', sheetId: 1, values: [['app', 'producttrack-v2']] }], { email: EMAIL });
  sheet.klien = async () => p.k;
  const dev = pakai(await rpcAksi(null, 'masukDev', PIN_DEV));
  await rpcAksi(dev, 'aturSumber', 'real');
  const biasa = pakai(await rpcAksi(null, 'masuk', PIN));
  const sesi = {};
  for (const id of ['nynda', 'ali', 'uma', 'tri', 'kiki']) sesi[id] = pakai(await rpcAksi(biasa, 'masukProfil', id, ''));
  const simpan = async (siapa, aksi, isi, status = 200) => {
    const r = await rpcAksi(sesi[siapa], 'simpanReal', { id: 'lyn' + String(++nomorPerintah).padStart(5, '0'), aksi, isi, at: Date.now(), hari: I.hariWib(Date.now()) });
    assert.equal(r.status, status, r.teks);
    return status === 200 ? r.json.peristiwa : r.json.message;
  };
  const ini = (await simpan('ali', 'inisiatifBaru', { f: { nama: 'Dashboard', pic: 'ali' } })).hasil.id;
  const isiKirim = { proyek: '', f: { judul: 'Dashboard stok', jenis: 'dashboard', kebutuhan: 'Stok per mapel', hasil: 'Satu halaman' } };
  assert.match(await simpan('ali', 'kirimMintaDae', isiKirim, 400), /Anggota tim DAE membuat task biasa/);
  assert.match(await simpan('nynda', 'kirimMintaDae', isiKirim, 400), /Manager hanya mengawasi/);
  const id = [];
  for (const dari of ['uma', 'uma', 'kiki', 'kiki', 'uma']) id.push((await simpan(dari, 'kirimMintaDae', isiKirim)).hasil.id);
  const task = [];
  for (const x of id.slice(0, 4)) task.push((await simpan('ali', 'terimaMintaDae', { permintaan: x, f: { inisiatif: ini, pic: 'ali' } })).hasil.id);
  assert.match(await simpan('ali', 'terimaMintaDae', { permintaan: id[4], f: { inisiatif: ini, pic: 'ali' } }, 400), /Kuota DAE bulan ini sudah penuh/);
  await simpan('ali', 'terimaMintaDae', { permintaan: id[4], f: { inisiatif: ini, pic: 'ali', luarKuota: true } });

  for (const t of task.slice(0, 2)) {
    await simpan('ali', 'terapkanAksi', { task: t, kunci: 'mulai' });
    await simpan('ali', 'isiOutput', { task: t, isi: 'Dashboard siap' });
    await simpan('ali', 'terapkanAksi', { task: t, kunci: 'ajukan' });
  }
  const nilai = NILAI(9, 8, 9);
  assert.equal(await simpan('ali', 'terapkanAksi', { task: task[0], kunci: 'setujui', nilai }, 400), 'Aksi ini tidak tersedia untuk Anda.');
  assert.match(await simpan('uma', 'terapkanAksi', { task: task[0], kunci: 'setujui', nilai: NILAI(3, 8, 9) }, 400), /Tulis komentarnya/);
  await simpan('uma', 'terapkanAksi', { task: task[0], kunci: 'setujui', nilai });
  await simpan('uma', 'terapkanAksi', { task: task[1], kunci: 'setujui' });
  for (const [siapa, pola] of [['ali', /PIC, anggota DAE, Manager, dan Dev/], ['nynda', /PIC, anggota DAE, Manager, dan Dev/], ['tri', /Nilai hanya diisi Uma/], ['kiki', /Nilai hanya diisi Uma/]]) {
    assert.match(await simpan(siapa, 'nilaiMintaDae', { permintaan: id[1], nilai }, 400), pola, siapa);
    assert.match(await simpan(siapa, 'nilaiMintaDae', { permintaan: id[0], nilai }, 400), pola, `${siapa} mengubah nilai`);
  }
  assert.match(await simpan('kiki', 'nilaiMintaDae', { permintaan: id[2], nilai }, 400), /dinilai setelah hasilnya disetujui/);

  const sinkron = await rpcAksi(sesi.nynda, 'sinkron', {});
  const d = I.dataKosong();
  for (const e of sinkron.json.real.peristiwa) if (e.sah !== false) I.terapkanUbah(d, e.ubah);
  const m = x => d.permintaanDae.find(y => y.id === x);
  assert.deepEqual([m(id[0]).proyek, m(id[0]).hasil, m(id[4]).luarKuota, I.penilaianDae(m(id[0])).hasil, I.penilaianDae(m(id[0])).oleh], ['', 'Satu halaman', true, 8, 'uma']);
  assert.deepEqual([I.belumDinilaiDae(m(id[1])), I.mintaDaeBelumDinilai(d, 'uma').map(x => x.id)], [true, [id[1]]]);
  assert.ok(!p.tabs.map(t => t.title).includes('permintaan_dae'), 'tetap di jurnal data_real, tanpa tab atau kolom baru');
  assert.ok(!I.AKSI_AGEN.includes('nilaiMintaDae'), 'agen AI tidak menilai');
});
