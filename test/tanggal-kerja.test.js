/* Tanggal kerja untuk input susulan (2.63.0, permintaan user). Pekerjaan yang diinput belakangan
   membawa waktu pengerjaannya (mulaiKerja, selesaiKerja; waktu Asia/Jakarta). Rekap, laporan, dan
   riwayat memakai tanggal kerja; createdAt, selesaiAt, log, dan notifikasi tetap waktu input.
   Contoh utama user: pekerjaan 25 November yang diinput 17 Desember. */
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JEDA_PIN_SALAH_MS = '0';
const I = require('../public/inti');
const rpc = require('../api/rpc');
const sheet = require('../api/_sheets');
const { sheetPalsu } = require('./bantu/sheet-palsu');

const wib = teks => Date.parse(teks + ':00+07:00');
const H = '2026-12-17';                     // Kamis
const W = wib('2026-12-17T10:00');
const NOV = { dari: '2026-11-01', sampai: '2026-11-30', hariIni: H };
const DES = { dari: '2026-12-01', sampai: H, hariIni: H };

function dasar(w = W) {
  const d = I.dataKosong();
  const x = I.inisiatifBaru(d, { nama: 'Generator Soal SKD' }, 'ali', w - 60 * 864e5);
  return { d, x };
}
/* Menjalankan satu perintah seperti server: aturan yang sama, waktu dari `at`. */
let nomor = 0;
const jalankan = (d, aksi, isi, oleh = 'ali', at = W, hari = H) => I.jalankanPerintah(d, { id: 'uji' + (++nomor), aksi, isi, oleh, at, hari });
const harus = r => { assert.equal(r.ok, true, r.galat); return r.hasil; };
/* Pembaruan Pengembangan milik Ali: dibuat, dimulai, lalu ditandai selesai. */
function pembaruan(d, x, { mulai = '', selesai = '', due = '', judul = 'Revisi generator', at = W } = {}) {
  const t = harus(jalankan(d, 'taskBaru', { f: { title: judul, pic: 'ali', inisiatif: x.id, due, output: '3 commit, 5 file', ...(mulai ? { mulaiKerja: mulai } : {}) } }, 'ali', at));
  harus(jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'mulai' }, 'ali', at + 1000));
  harus(jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'selesai', ...(selesai ? { selesaiKerja: selesai } : {}) }, 'ali', at + 2000));
  return d.tasks.find(y => y.id === t.id);
}
const idRekap = (d, f) => I.rekapKerja(d, { ids: ['ali'], ...f }).butir.map(b => b.t.id);

test('waktu kerja dibaca sebagai WIB di zona mesin apa pun; yang tak sah ditolak', () => {
  assert.equal(I.bacaWaktuKerja('2026-11-25T09:30'), wib('2026-11-25T09:30'));
  assert.equal(I.teksWaktuKerja(I.bacaWaktuKerja('2026-11-25T09:30')), '2026-11-25T09:30');
  assert.equal(I.teksWaktuKerja(I.bacaWaktuKerja('2026-11-25')), '2026-11-25', 'tanpa jam tetap tanpa jam');
  for (const x of ['', '2026-02-30', '2026-11-25T24:00', '2026-11-25 09:30', '25/11/2026', null, 5]) assert.equal(I.bacaWaktuKerja(x), 0, String(x));
  // Dini hari WIB masih hari sebelumnya di UTC; harinya tetap dihitung di WIB.
  assert.equal(I.hariWib(wib('2026-12-01T00:30')), '2026-12-01');
  assert.equal(I.hariWib(wib('2026-11-30T23:30')), '2026-11-30');
});

test('pekerjaan 25 November yang diinput 17 Desember: masuk rekap November, bukan Desember, dan tidak terlambat', () => {
  const { d, x } = dasar();
  const t = pembaruan(d, x, { mulai: '2026-11-25T09:00', selesai: '2026-11-25T15:00', due: '2026-11-25' });
  // Waktu input yang asli tetap tersimpan.
  assert.deepEqual([t.createdAt, t.selesaiAt, t.mulaiKerja, t.selesaiKerja], [W, W + 2000, wib('2026-11-25T09:00'), wib('2026-11-25T15:00')]);
  assert.deepEqual([I.hariEfektif(t, 'mulai'), I.hariEfektif(t), I.hariInput(t), I.lewatTenggat(t)], ['2026-11-25', '2026-11-25', H, false]);

  // Rekap Saya, rekap tim, dan rekap inisiatif.
  assert.deepEqual([idRekap(d, NOV), idRekap(d, DES)], [[t.id], []]);
  const r = I.rekapKerja(d, { ids: ['ali'], ...NOV });
  assert.deepEqual([r.butir[0].hari, r.butir[0].diinput, r.butir[0].tepat, r.total.selesai, r.total.tepat], ['2026-11-25', H, true, 1, 1]);
  assert.deepEqual(I.rekapKerja(d, { inisiatif: x.id, ...NOV }).butir.map(b => b.t.id), [t.id]);
  assert.deepEqual(I.rekapKerja(d, { inisiatif: x.id, ...DES }).butir, []);

  // Laporan: selesai, tepat waktu, dan task baru di November saja.
  const lap = f => I.laporanPeriode(d, ['ali'], f.dari, f.sampai, H).baris.find(b => b.id === 'ali');
  assert.deepEqual([lap(NOV).selesai.length, lap(NOV).tepat, lap(NOV).baru], [1, 1, 1]);
  const des = lap(DES);
  assert.deepEqual([des ? des.selesai.length : 0, des ? des.baru : 0], [0, 0]);
});

test('tanpa tanggal kerja perilakunya seperti dulu: terhitung Desember dan lewat tenggat', () => {
  const { d, x } = dasar();
  const t = pembaruan(d, x, { due: '2026-11-25' });
  assert.deepEqual(['mulaiKerja' in t, 'selesaiKerja' in t, I.lewatTenggat(t), I.hariInput(t)], [false, false, true, '']);
  assert.deepEqual([idRekap(d, NOV), idRekap(d, DES)], [[], [t.id]]);
});

test('data lama (sebelum 2.63.0) tetap terbaca: waktu efektif = createdAt dan selesaiAt', () => {
  const lama = { id: 'PRD-1', lane: 'rutin', project: '', pic: 'ali', status: 'Selesai', due: '2026-11-20', createdAt: wib('2026-11-19T09:00'), selesaiAt: wib('2026-11-20T16:00'), updatedAt: wib('2026-11-21T08:00') };
  assert.deepEqual([I.waktuEfektif(lama, 'mulai'), I.waktuEfektif(lama), I.hariEfektif(lama), I.terakhirEfektif(lama), I.lewatTenggat(lama)],
    [lama.createdAt, lama.selesaiAt, '2026-11-20', lama.updatedAt, false]);
  const belum = { ...lama, status: 'Dikerjakan', selesaiAt: 0 };
  assert.deepEqual([I.waktuEfektif(belum), I.hariEfektif(belum)], [0, '']);
  // Task proyek yang entah bagaimana membawa tanggal kerja: diabaikan, waktunya tetap waktu input.
  const proyek = { ...lama, lane: 'proyek', project: 'PRJ-1', selesaiKerja: wib('2026-10-01T09:00'), tinjauan: [] };
  assert.deepEqual([I.waktuEfektif(proyek), I.hariInput(proyek)], [lama.selesaiAt, '']);
});

test('pergantian bulan: 30 November malam tetap November, 1 Desember dini hari Desember; tahun baru juga', () => {
  const { d, x } = dasar();
  const a = pembaruan(d, x, { mulai: '2026-11-30T20:00', selesai: '2026-11-30T23:30', judul: 'Akhir bulan' });
  const b = pembaruan(d, x, { mulai: '2026-11-30T22:00', selesai: '2026-12-01T00:30', judul: 'Lewat tengah malam', at: W + 10000 });
  assert.deepEqual([idRekap(d, NOV), idRekap(d, DES)], [[a.id], [b.id]]);
  // 31 Desember yang diinput 4 Januari.
  const jan = wib('2027-01-04T09:00');
  const c = pembaruan(d, x, { mulai: '2026-12-31', selesai: '2026-12-31', judul: 'Akhir tahun', at: jan });
  const r = (dari, sampai) => I.rekapKerja(d, { ids: ['ali'], dari, sampai, hariIni: '2027-01-04' }).butir.map(y => y.t.id);
  assert.deepEqual([r('2026-12-31', '2026-12-31'), r('2027-01-01', '2027-01-31')], [[c.id], []]);
});

test('akhir pekan: dikerjakan Sabtu dengan tenggat Senin tidak terlambat; selesai Selasa terlambat', () => {
  const { d, x } = dasar();
  const sabtu = pembaruan(d, x, { mulai: '2026-11-28', selesai: '2026-11-28', due: '2026-11-30' });
  const selasa = pembaruan(d, x, { mulai: '2026-11-28', selesai: '2026-12-01', due: '2026-11-30', judul: 'Selasa', at: W + 10000 });
  assert.deepEqual([I.hariEfektif(sabtu), I.lewatTenggat(sabtu), I.lewatTenggat(selasa)], ['2026-11-28', false, true]);
});

test('batas: paling lama 60 hari ke belakang dan tidak mendatang, dihitung dari jam server', () => {
  const { d, x } = dasar();
  const buat = (mulaiKerja, hari = H) => jalankan(d, 'taskBaru', { f: { title: 'Uji batas', pic: 'ali', inisiatif: x.id, mulaiKerja } }, 'ali', W, hari);
  assert.equal(I.tambahHari(H, -60), '2026-10-18');
  assert.equal(buat('2026-10-18').ok, true, 'tepat 60 hari');
  assert.match(buat('2026-10-17').galat, /paling lama 60 hari ke belakang/);
  assert.match(buat('2026-12-18').galat, /tidak boleh mendatang/);
  assert.match(buat('2026-12-17T10:01').galat, /tidak boleh mendatang/, 'hari ini tetapi jamnya belum terjadi');
  assert.match(buat('kemarin').galat, /tidak valid/);
  // `hari` dikirim pengirimnya (agen mengirim tanggal rekap), jadi tak boleh menggeser batasnya.
  assert.match(buat('2026-10-17', '2026-11-01').galat, /paling lama 60 hari/);
  assert.match(buat('2026-12-18', '2027-01-01').galat, /mendatang/);
  // Hari ini tanpa jam = waktu input biasa: tak ada yang disimpan.
  assert.equal('mulaiKerja' in harus(buat(H)), false);
});

test('selesai: tidak sebelum mulai, tidak mendatang; dibuka kembali menghapus tanggal selesainya', () => {
  const { d, x } = dasar();
  const t = harus(jalankan(d, 'taskBaru', { f: { title: 'Scraping', pic: 'ali', inisiatif: x.id, mulaiKerja: '2026-11-25T13:00' } }));
  harus(jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'mulai' }));
  const selesai = selesaiKerja => jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'selesai', selesaiKerja });
  assert.match(selesai('2026-11-24').galat, /sebelum tanggal mulai/);
  assert.match(selesai('2026-11-25T12:59').galat, /sebelum tanggal mulai/);
  assert.match(selesai('2026-12-18').galat, /mendatang/);
  const kini = () => d.tasks.find(y => y.id === t.id);
  assert.equal(kini().status, 'Dikerjakan', 'yang ditolak tak mengubah status');
  // Tanggalnya saja pada hari yang sama dengan mulai yang berjam: sah.
  harus(selesai('2026-11-25'));
  assert.deepEqual([kini().status, I.hariEfektif(kini())], ['Selesai', '2026-11-25']);
  assert.match(d.log[0].detail, /dikerjakan 25 Nov 2026$/);
  assert.equal(d.log[0].at, W, 'log tetap waktu input');
  harus(jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'buka' }));
  assert.deepEqual(['selesaiKerja' in kini(), kini().selesaiAt, kini().mulaiKerja], [false, 0, wib('2026-11-25T13:00')]);
  // Ditandai selesai lagi tanpa tanggal = hari inputnya.
  harus(jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'selesai' }));
  assert.equal(I.hariEfektif(kini()), H);
});

test('"Kapan selesai dikerjakan?" hanya ditanyakan untuk task yang dikerjakan sebelum hari ini; bawaannya tanggal kerjanya', () => {
  const { d, x } = dasar();
  const buat = mulaiKerja => harus(jalankan(d, 'taskBaru', { f: { title: 'Uji tanya', pic: 'ali', inisiatif: x.id, ...(mulaiKerja ? { mulaiKerja } : {}) } }));
  const susulan = buat('2026-11-25'), biasa = buat(''), hariIni = buat('2026-12-17T08:00');
  assert.deepEqual([susulan, biasa, hariIni].map(t => I.perluTanyaSelesai(t, 'ali', W)), [true, false, false]);
  assert.equal(I.perluTanyaSelesai(susulan, 'nynda', W), false, 'hanya PIC-nya');
  assert.equal(I.bawaanSelesaiKerja(susulan, W), '2026-11-25');
  assert.equal(I.bawaanSelesaiKerja(susulan, wib('2027-02-01T09:00')), '2027-02-01', 'tanggal kerja yang sudah lewat 60 hari tak ditawarkan');
});

test('hak: hanya PIC-nya sendiri, dan hanya pembaruan Pengembangan dan task rutin', () => {
  const { d, x } = dasar();
  const f = { title: 'Uji hak', mulaiKerja: '2026-11-25' };
  // Membuat untuk orang lain, termasuk penugasan Manager: ditolak.
  assert.match(jalankan(d, 'taskBaru', { f: { ...f, pic: 'ali', inisiatif: x.id } }, 'nynda').galat, /hanya bisa diisi PIC/);
  assert.match(jalankan(d, 'taskBaru', { f: { ...f, pic: 'ali', inisiatif: x.id, penugasan: true } }, 'nynda').galat, /hanya bisa diisi PIC/);
  assert.match(jalankan(d, 'taskBaru', { f: { ...f, pic: 'kiki', sub: 'R3' } }, 'alya').galat, /hanya bisa diisi PIC/);
  // Task rutin milik sendiri boleh, di tim mana pun; Manager untuk pembaruannya sendiri juga.
  assert.equal(harus(jalankan(d, 'taskBaru', { f: { ...f, pic: 'kiki', sub: 'R3' } }, 'kiki')).mulaiKerja, wib('2026-11-25T00:00'));
  assert.equal(harus(jalankan(d, 'taskBaru', { f: { ...f, pic: 'nynda', inisiatif: x.id, penugasan: true } }, 'nynda')).mulaiKerja, wib('2026-11-25T00:00'));
  // Task proyek ditinjau: ditolak saat dibuat maupun dikoreksi.
  const p = harus(jalankan(d, 'proyekBaru', { f: { name: 'TKA' } }, 'nynda'));
  const fp = { title: 'Skrip', project: p.id, sub: 'DV6', pic: 'ali' };
  assert.match(jalankan(d, 'taskBaru', { f: { ...fp, mulaiKerja: '2026-11-25' } }).galat, /hanya untuk pembaruan Pengembangan dan task rutin/);
  const tp = harus(jalankan(d, 'taskBaru', { f: fp }));
  assert.match(jalankan(d, 'ubahTanggalKerja', { task: tp.id, f: { mulai: '2026-11-25' } }).galat, /task rutin/);
  // Penugasan Manager dan hasil permintaan ke tim DAE juga ditinjau.
  const tugas = harus(jalankan(d, 'taskBaru', { f: { title: 'Tugas', pic: 'ali', inisiatif: x.id, penugasan: true } }, 'nynda'));
  assert.match(jalankan(d, 'ubahTanggalKerja', { task: tugas.id, f: { mulai: '2026-11-25' } }).galat, /task rutin/);
  assert.equal(I.jenisTanggalKerja({ lane: 'rutin', project: '', permintaanDae: 'DAE-1' }), false);
  // Koreksi oleh orang lain: Lead, Manager, dan rekan ditolak.
  const t = pembaruan(d, x, { mulai: '2026-11-25', selesai: '2026-11-25', at: W + 20000 });
  for (const oleh of ['nynda', 'andika', 'kiki']) assert.match(jalankan(d, 'ubahTanggalKerja', { task: t.id, f: { mulai: '2026-11-20' } }, oleh).galat, /hanya bisa diisi PIC/, oleh);
  assert.equal(I.AKSI_AGEN.includes('ubahTanggalKerja'), false, 'koreksi dikerjakan orangnya di aplikasi, bukan agen');
});

test('koreksi oleh PIC: nilai lama dan baru tercatat di log, updatedAt tak maju, batas yang sama berlaku', () => {
  const { d, x } = dasar();
  const t0 = pembaruan(d, x, { due: '2026-11-25' });
  const kini = () => d.tasks.find(y => y.id === t0.id);
  const sebelum = kini().updatedAt;
  const ubah = (f, at = W + 60000) => jalankan(d, 'ubahTanggalKerja', { task: t0.id, f }, 'ali', at);
  assert.match(ubah({ selesai: '2026-11-25' }).galat, /sebelum tanggal mulai/, 'mulainya masih 17 Desember');
  harus(ubah({ mulai: '2026-11-24', selesai: '2026-11-25T16:00' }));
  assert.deepEqual([I.hariEfektif(kini(), 'mulai'), I.hariEfektif(kini()), kini().updatedAt, kini().selesaiAt], ['2026-11-24', '2026-11-25', sebelum, t0.selesaiAt]);
  assert.equal(d.log[0].detail, 'Tanggal kerja diubah: mulai 17 Des 2026 → 24 Nov 2026, selesai 17 Des 2026 → 25 Nov 2026 16.00');
  assert.deepEqual([d.log[0].by, d.log[0].at], ['ali', W + 60000]);
  assert.deepEqual([idRekap(d, NOV), idRekap(d, DES)], [[t0.id], []]);
  assert.match(ubah({ mulai: '2026-10-17' }).galat, /paling lama 60 hari/);
  assert.match(ubah({ selesai: '2026-12-18' }).galat, /mendatang/);
  // Tak ada yang berubah: tak ada catatan baru.
  const n = d.log.length;
  harus(ubah({ mulai: '2026-11-24', selesai: '2026-11-25T16:00' }));
  assert.equal(d.log.length, n);
  // Nilai lama yang kini lewat 60 hari boleh tetap saat yang lain dikoreksi.
  const nanti = wib('2027-01-27T09:00');
  harus(ubah({ mulai: '2026-11-24', selesai: '2026-12-01' }, nanti));
  assert.equal(I.hariEfektif(kini()), '2026-12-01');
  // Dikosongkan = kembali ke waktu input.
  harus(ubah({ mulai: '', selesai: '' }, nanti));
  assert.deepEqual(['mulaiKerja' in kini(), 'selesaiKerja' in kini(), I.hariEfektif(kini())], [false, false, H]);
});

test('task yang belum selesai: hanya tanggal mulai yang bisa dikoreksi', () => {
  const { d, x } = dasar();
  const t = harus(jalankan(d, 'taskBaru', { f: { title: 'Berjalan', pic: 'ali', inisiatif: x.id } }));
  assert.match(jalankan(d, 'ubahTanggalKerja', { task: t.id, f: { selesai: '2026-11-25' } }).galat, /setelah task ditandai selesai/);
  harus(jalankan(d, 'ubahTanggalKerja', { task: t.id, f: { mulai: '2026-11-25' } }));
  assert.equal(I.hariEfektif(d.tasks[0], 'mulai'), '2026-11-25');
  assert.equal(I.rentangTask(d.tasks[0]).mulai, '2026-11-25', 'Timeline memakai tanggal kerja');
});

test('Pengembangan: riwayat, urutan, 30 hari, angka mingguan, dan "terakhir diperbarui" memakai tanggal kerja', () => {
  const { d, x } = dasar();
  const susulan = pembaruan(d, x, { mulai: '2026-11-10', selesai: '2026-11-10', judul: 'November' });
  let r = I.ringkasInisiatif(d, x, H);
  assert.deepEqual([r.selesai30, r.angka7.commit || 0, I.hariWib(r.terakhir)], [0, 0, '2026-11-10'], 'input hari ini tak membuatnya tampak baru diperbarui');
  const baru = pembaruan(d, x, { judul: 'Hari ini', at: W + 10000 });
  const tengah = pembaruan(d, x, { mulai: '2026-12-01', selesai: '2026-12-01', judul: 'Awal Desember', at: W + 20000 });
  r = I.ringkasInisiatif(d, x, H);
  assert.deepEqual(r.beres.map(t => t.id), [baru.id, tengah.id, susulan.id], 'urut menurut tanggal kerja, bukan waktu input');
  assert.deepEqual([r.selesai30, r.angka7.commit, I.hariWib(r.terakhir)], [2, 3, H]);
  assert.deepEqual(I.linimasaInisiatif(r.beres).map(g => g.hari), [H, '2026-12-01', '2026-11-10']);
  // Grafik mingguan Dashboard: minggu pengerjaannya, bukan minggu inputnya.
  const l = I.laporan(d, H, ['ali']);
  assert.deepEqual(l.mingguan.filter(m => m.jumlah).map(m => [m.awal, m.jumlah]), [['2026-11-09', 1], ['2026-11-30', 1], ['2026-12-14', 1]]);
  assert.equal(l.kpi.selesai30, 2);
});

test('terakhir bergerak: task berjalan yang disentuh lagi di hari lain dihitung hari itu', () => {
  const { d, x } = dasar();
  const t = harus(jalankan(d, 'taskBaru', { f: { title: 'Berjalan', pic: 'ali', inisiatif: x.id, mulaiKerja: '2026-11-25' } }));
  harus(jalankan(d, 'terapkanAksi', { task: t.id, kunci: 'mulai' }));
  assert.equal(I.hariWib(I.terakhirEfektif(d.tasks[0])), '2026-11-25');
  harus(jalankan(d, 'isiOutput', { task: t.id, isi: '2 commit' }, 'ali', W + 864e5, '2026-12-18'));
  assert.equal(I.hariWib(I.terakhirEfektif(d.tasks[0])), '2026-12-18');
});

/* ---------- Server ---------- */

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd';
function panggil(cookie, action, ...args) {
  return new Promise((resolve, reject) => {
    const res = { statusCode: 200, h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(teks) { resolve({ status: this.statusCode, headers: this.h, json: JSON.parse(teks) }); } };
    Promise.resolve(rpc({ method: 'POST', headers: cookie ? { cookie } : {}, body: { action, args } }, res)).catch(reject);
  });
}
const kuki = r => r.headers['set-cookie'].split(';')[0];
const klienAsli = sheet.klien;
test.after(() => { sheet.klien = klienAsli; I.aturOrang([]); I.aturMaster([]); });

test('server: mengumumkan dukungan tanggal kerja, menyimpannya di jurnal, dan menolak yang bukan PIC atau lewat batas', async () => {
  Object.assign(process.env, { ACCESS_PIN: '135790', SESSION_SECRET: 's'.repeat(48), SPREADSHEET_ID: ID, DEV_PIN: '908172' });
  for (const k of ['GOOGLE_SERVICE_ACCOUNT_JSON', 'GOOGLE_APPLICATION_CREDENTIALS', 'VERCEL', 'VERCEL_ENV', 'APP_ENV']) delete process.env[k];
  const p = sheetPalsu([{ title: '_meta', sheetId: 1, values: [['app', 'producttrack-v2']] }], { email: 'producttrack-v2@contoh.iam.gserviceaccount.com' });
  sheet.klien = async () => p.k;
  await panggil(kuki(await panggil(null, 'masukDev', '908172')), 'aturSumber', 'real');
  const sebagai = async o => kuki(await panggil(kuki(await panggil(null, 'masuk', '135790')), 'masukProfil', o, ''));
  const ali = await sebagai('ali'), nynda = await sebagai('nynda');
  const muat = (await panggil(ali, 'muatContoh', {})).json;
  assert.deepEqual([muat.mode, muat.fitur], ['real', { tanggalKerja: true }]);

  const kini = Date.now(), hari = I.hariWib(kini), lalu = I.tambahHari(hari, -22);
  let n = 0;
  const kirim = (cookie, aksi, isi, hariKirim = hari) => panggil(cookie, 'simpanReal', { id: 'kerja' + String(++n).padStart(4, '0'), aksi, isi, at: Date.now(), hari: hariKirim });
  const ini = (await kirim(ali, 'inisiatifBaru', { f: { nama: 'Generator' } })).json.peristiwa.hasil.id;
  const buat = await kirim(ali, 'taskBaru', { f: { title: 'Susulan', pic: 'ali', inisiatif: ini, mulaiKerja: lalu + 'T09:00' } });
  assert.equal(buat.status, 200, JSON.stringify(buat.json));
  const id = buat.json.peristiwa.hasil.id;
  await kirim(ali, 'terapkanAksi', { task: id, kunci: 'mulai' });
  const beres = await kirim(ali, 'terapkanAksi', { task: id, kunci: 'selesai', selesaiKerja: lalu + 'T15:00' });
  assert.equal(beres.status, 200, JSON.stringify(beres.json));
  // Klien lain membaca tanggal kerjanya dari jurnal.
  const d = I.dataKosong();
  for (const e of (await panggil(nynda, 'sinkron', { realSejak: 0 })).json.real.peristiwa) if (e.sah !== false) I.terapkanUbah(d, e.ubah);
  const t = d.tasks.find(y => y.id === id);
  assert.deepEqual([t.mulaiKerja, t.selesaiKerja, I.hariEfektif(t)], [wib(lalu + 'T09:00'), wib(lalu + 'T15:00'), lalu]);
  assert.ok(Math.abs(t.selesaiAt - kini) < 6e4, 'waktu input asli tetap');
  // Pemeriksaan di server, apa pun yang dikirim browser (termasuk `hari` palsu).
  const tolak = async (cookie, aksi, isi, pola, hariKirim) => { const r = await kirim(cookie, aksi, isi, hariKirim); assert.equal(r.status, 400, JSON.stringify(r.json)); assert.match(r.json.message, pola); };
  await tolak(nynda, 'ubahTanggalKerja', { task: id, f: { mulai: lalu } }, /hanya bisa diisi PIC/);
  await tolak(ali, 'ubahTanggalKerja', { task: id, f: { mulai: I.tambahHari(hari, -61) } }, /paling lama 60 hari/, I.tambahHari(hari, -10));
  await tolak(ali, 'taskBaru', { f: { title: 'Besok', pic: 'ali', inisiatif: ini, mulaiKerja: I.tambahHari(hari, 1) } }, /mendatang/, I.tambahHari(hari, 5));
});
