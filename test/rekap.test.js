/* Rekap kerja (2.62.0, permintaan user): laporan apa yang sudah dikerjakan dalam satu periode,
   otomatis dari data yang ada. Satu orang, satu tim, seluruh divisi, atau satu inisiatif; yang
   selesai dikelompokkan menurut pilihan (proyek & inisiatif, hari, paket, orang). Inisiatif aktif
   yang tak diperbarui 7 hari diberi peringatan (keputusan user). */
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/inti');

const H = '2026-12-11';                     // Jumat
const jam = (hari, j = 10) => new Date(`${hari}T${String(j).padStart(2, '0')}:00:00`).getTime();
const MINGGU = { dari: '2026-12-07', sampai: H, hariIni: H };
let n = 0;
const task = o => ({
  id: 'PRD-' + String(++n).padStart(4, '0'), project: '', lane: 'rutin', title: 'Task ' + n, pic: 'kiki', status: 'Selesai',
  due: '', tertahan: false, alasanTertahan: '', output: 'Selesai dikerjakan', inisiatif: '', pembaruanProyek: '', cycle: 1,
  createdAt: jam('2026-12-01'), updatedAt: 1, selesaiAt: jam('2026-12-09'), subtasks: [], comments: [], tinjauan: [], evidence: [], ...o,
});
const target = (id, nama, t = 10) => ({ id, kategori: 'Latsol', nama, target: t, awal: 0, satuan: 'Paket' });
function data() {
  const d = I.dataKosong();
  d.packages = [
    { id: 'PKG-001', namaPaket: 'TKA Cerebrum', items: [target('it-1', 'TKP Tingkat A', 20)], links: [] },
    { id: 'PKG-002', namaPaket: 'OJK', items: [target('it-2', 'Materi', 10)], links: [] },
  ];
  d.projects = [
    { id: 'PRJ-1', name: 'Produksi TKA', paket: 'PKG-001', paketLain: [], history: [] },
    { id: 'PRJ-2', name: 'Produksi OJK', paket: 'PKG-002', paketLain: [], history: [] },
  ];
  d.inisiatif = [
    { id: 'INI-1', nama: 'Aplikasi Internal', induk: '', tim: 'SI', pic: 'ali', status: 'aktif', updatedAt: jam('2026-11-01') },
    { id: 'INI-2', nama: 'ProductTrack v2', induk: 'INI-1', tim: 'SI', pic: 'ali', status: 'aktif', updatedAt: jam('2026-11-01') },
    { id: 'INI-3', nama: 'Agent AI', induk: '', tim: 'SI', pic: 'ali', status: 'ditunda', updatedAt: jam('2026-11-01') },
  ];
  d.tasks = [];
  d.setoran = [];
  return d;
}

test('rentang rekap: bulan lalu, pilih tanggal (terbalik ditukar, tak sah jatuh ke minggu ini)', () => {
  assert.deepEqual(I.rentangRekap('minggu', H), { dari: '2026-12-07', sampai: H });
  assert.deepEqual(I.rentangRekap('bulanLalu', '2026-01-15'), { dari: '2025-12-01', sampai: '2025-12-31' });
  assert.deepEqual(I.rentangRekap('bulanLalu', '2026-03-31'), { dari: '2026-02-01', sampai: '2026-02-28' });
  assert.deepEqual(I.rentangRekap('rentang', H, '2026-12-20', '2026-12-01'), { dari: '2026-12-01', sampai: '2026-12-20' });
  assert.deepEqual(I.rentangRekap('rentang', H, '2026-02-31', ''), { dari: '2026-12-07', sampai: H });
  assert.deepEqual(I.rentangRekap('tak-dikenal', H), { dari: '2026-12-07', sampai: H });
});

test('rekap siapa yang boleh dibuka: diri sendiri; Lead timnya; Manager siapa pun', () => {
  assert.equal(I.bolehRekapOrang('kiki', 'kiki'), true);
  assert.equal(I.bolehRekapOrang('kiki', 'bilar'), false, 'staff tak membuka rekap rekan');
  assert.equal(I.bolehRekapOrang('alya', 'kiki'), true);
  assert.equal(I.bolehRekapOrang('alya', 'uma'), false, 'Lead hanya timnya');
  assert.equal(I.bolehRekapOrang('andika', 'alya'), false);
  assert.equal(I.bolehRekapOrang('nynda', 'uma'), true);
  assert.equal(I.bolehRekapInisiatif('ali'), true, 'tim DAE');
  assert.equal(I.bolehRekapInisiatif('nynda'), true, 'Manager');
  assert.equal(I.bolehRekapInisiatif('kiki'), false, 'sama dengan akses Pengembangan');
});

test('rekap satu orang: selesai dalam periode, tepat waktu, hasil, setoran, dan keadaan hari ini', () => {
  const d = data();
  const a = task({ project: 'PRJ-1', lane: 'proyek', due: '2026-12-10', selesaiAt: jam('2026-12-09') });
  const b = task({ project: 'PRJ-1', lane: 'proyek', due: '2026-12-08', selesaiAt: jam('2026-12-10'), output: '' });
  const c = task({ project: 'PRJ-2', lane: 'proyek', selesaiAt: jam('2026-12-11'), output: '', evidence: [{ url: 'https://contoh.id/x', label: 'Draf' }] });
  const lama = task({ selesaiAt: jam('2026-12-04') });
  const orangLain = task({ pic: 'bilar', selesaiAt: jam('2026-12-09') });
  const rutin = task({ kategori: 'Rapat', selesaiAt: jam('2026-12-08') });
  const jalan = task({ status: 'Dikerjakan', due: '2026-12-15', selesaiAt: 0 });
  const terlambat = task({ status: 'Dikerjakan', due: '2026-12-09', selesaiAt: 0 });
  const tahan = task({ status: 'Dikerjakan', tertahan: true, alasanTertahan: 'Menunggu aset', selesaiAt: 0 });
  d.tasks.push(a, b, c, lama, orangLain, rutin, jalan, terlambat, tahan);
  d.setoran.push({ id: 's1', paket: 'PKG-001', item: 'it-1', task: a.id, jumlah: 5, tahap: 'tayang' });
  d.setoran.push({ id: 's2', paket: 'PKG-002', item: 'it-2', task: c.id, jumlah: 2, tahap: 'tayang' });
  const r = I.rekapKerja(d, { ...MINGGU, ids: ['kiki'] });
  assert.deepEqual(r.butir.map(x => x.t.id), [c.id, b.id, a.id, rutin.id], 'terbaru dulu; di luar periode dan milik orang lain tak ikut');
  assert.deepEqual([r.total.selesai, r.total.tepat], [4, 3], 'b dikumpulkan sesudah tenggat');
  assert.deepEqual(r.tanpaHasil.map(t => t.id), [b.id], 'tautan bukti sudah dihitung hasil');
  assert.deepEqual([r.total.setoran, r.total.paket], [2, 2]);
  assert.deepEqual(r.butir.find(x => x.t.id === a.id).setoran[0], { paket: 'PKG-001', item: 'it-1', jumlah: 5, tahap: 'tayang', namaPaket: 'TKA Cerebrum', namaItem: 'TKP Tingkat A', satuan: 'Paket' });
  const tka = r.kontribusi.find(k => k.paket.id === 'PKG-001');
  assert.deepEqual([tka.sebelum, tka.sesudah], [0, 25], 'progres naik 5 dari 20 karena rekap ini');
  assert.deepEqual([r.berjalan.map(t => t.id), r.telat.map(t => t.id), r.tertahan.map(t => t.id)], [[jalan.id], [terlambat.id], [tahan.id]]);
  assert.deepEqual(r.orang.map(o => [o.id, o.selesai, o.berjalan, o.telat, o.tertahan]), [['kiki', 4, 1, 1, 1]]);
  assert.equal(r.inisiatif.length, 0, 'Kiki tak memegang inisiatif');
});

test('pengelompokan: proyek (Rutin terakhir), hari (terbaru dulu), paket (di luar paket terakhir), orang', () => {
  const d = data();
  d.tasks.push(
    task({ project: 'PRJ-1', lane: 'proyek', selesaiAt: jam('2026-12-09') }),
    task({ project: 'PRJ-1', lane: 'proyek', selesaiAt: jam('2026-12-10') }),
    task({ project: 'PRJ-2', lane: 'proyek', selesaiAt: jam('2026-12-08') }),
    task({ selesaiAt: jam('2026-12-10') }),
    task({ selesaiAt: jam('2026-12-07') }),
    task({ selesaiAt: jam('2026-12-07') }),
    task({ pic: 'bilar', project: 'PRJ-2', lane: 'proyek', selesaiAt: jam('2026-12-11') }),
  );
  const r = I.rekapKerja(d, { ...MINGGU, ids: ['alya', 'kiki', 'bilar'], setim: true });
  assert.deepEqual(I.kelompokRekap(r.butir, 'proyek').map(g => [g.kunci, g.isi.length]), [['p:PRJ-2', 2], ['p:PRJ-1', 2], ['rutin', 3]], 'sama banyak: menurut nama');
  assert.deepEqual(I.kelompokRekap(r.butir, 'hari').map(g => g.kunci), ['2026-12-11', '2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07']);
  assert.deepEqual(I.kelompokRekap(r.butir, 'paket').map(g => [g.kunci, g.isi.length]), [['PKG-001', 2], ['PKG-002', 2], ['', 3]]);
  assert.deepEqual(I.kelompokRekap(r.butir, 'orang').map(g => [g.kunci, g.isi.length]), [['kiki', 6], ['bilar', 1]]);
  assert.deepEqual(I.kelompokRekap(r.butir, 'aneh').map(g => g.kunci), ['p:PRJ-2', 'p:PRJ-1', 'rutin'], 'pilihan tak dikenal = proyek');
  assert.deepEqual(r.orang.map(o => [o.id, o.selesai]), [['alya', 0], ['kiki', 6], ['bilar', 1]], 'rekap tim memuat semua anggotanya');
});

test('pembaruan Pengembangan: wadah dengan jalur, angka kerja, tanggapan cepat, dan pertanyaan yang belum dijawab', () => {
  const d = data();
  const p1 = task({ pic: 'ali', inisiatif: 'INI-2', output: '7 commit, 1 sesi', selesaiAt: jam('2026-12-09') });
  const p2 = task({ pic: 'ali', inisiatif: 'INI-2', output: '2 commit', selesaiAt: jam('2026-12-10') });
  const p3 = task({ pic: 'ali', pembaruanProyek: 'PRJ-2', output: 'Notulen', selesaiAt: jam('2026-12-10') });
  d.tasks.push(p1, p2, p3);
  const perRuang = new Map([
    [I.ruangTask(p1.id), [
      { id: 'm1', oleh: 'nynda', at: 1, teks: '**Bagus** · rapi', tanya: [] },
      { id: 'm2', oleh: 'ali', at: 2, teks: 'catatan saya', tanya: [] },
    ]],
    [I.ruangTask(p2.id), [{ id: 'm3', oleh: 'nynda', at: 3, teks: '**Pertanyaan** · sudah dipakai RAD?', tanya: ['ali'] }]],
  ]);
  const r = I.rekapKerja(d, { ...MINGGU, ids: ['ali'], perRuang });
  const w = r.butir.find(x => x.t.id === p1.id).wadah;
  assert.deepEqual([w.jenis, w.nama, w.jalur], ['inisiatif', 'ProductTrack v2', 'Aplikasi Internal › ProductTrack v2']);
  assert.equal(r.butir.find(x => x.t.id === p3.id).wadah.jenis, 'pembaruan');
  assert.deepEqual(r.total.angka, { commit: 9, file: 0, sesi: 1 });
  assert.deepEqual([r.total.pembaruan, r.total.ditanggapi, r.total.perluJawab], [3, 2, 1]);
  assert.deepEqual(r.butir.find(x => x.t.id === p1.id).tanggapan.map(m => [m.oleh, m.cepat, m.tanya]), [['nynda', 'Bagus', false]], 'pesan PIC sendiri bukan tanggapan');
  perRuang.get(I.ruangTask(p2.id)).push({ id: 'm4', oleh: 'ali', at: 4, teks: 'Sudah, sejak Senin.', tanya: [] });
  assert.equal(I.rekapKerja(d, { ...MINGGU, ids: ['ali'], perRuang }).total.perluJawab, 0, 'terjawab setelah PIC membalas');
  assert.equal(I.cepatTanggapan('**Perlu dibahas**'), 'Perlu dibahas');
  assert.equal(I.cepatTanggapan('**Tebal biasa** saja'), '');
});

test('inisiatif yang dipegang: peringatan bila yang aktif tak diperbarui 7 hari; yang ditunda tidak', () => {
  const d = data();
  d.tasks.push(task({ pic: 'ali', inisiatif: 'INI-2', selesaiAt: jam('2026-12-05'), updatedAt: jam('2026-12-05') }));
  let r = I.rekapKerja(d, { ...MINGGU, ids: ['ali'] });
  const per = id => r.inisiatif.find(y => y.x.id === id);
  assert.deepEqual([per('INI-1').hari, per('INI-1').peringatan], [6, false], 'induk ikut terbarui lewat turunannya');
  assert.equal(per('INI-3').peringatan, false, 'ditunda tak diberi peringatan');
  r = I.rekapKerja(d, { ...MINGGU, hariIni: '2026-12-12', sampai: '2026-12-12', ids: ['ali'] });
  assert.deepEqual([per('INI-2').hari, per('INI-2').peringatan], [7, true]);
  assert.equal(I.BATAS_DIAM_INISIATIF, 7);
});

test('rekap inisiatif: semua PIC, termasuk turunan atau di sini saja; penugasan Manager terbaca', () => {
  const d = data();
  const atas = task({ pic: 'ali', inisiatif: 'INI-1', selesaiAt: jam('2026-12-08') });
  const bawah = task({ pic: 'nadya', inisiatif: 'INI-2', selesaiAt: jam('2026-12-09') });
  const tugas = task({ pic: 'ali', inisiatif: 'INI-2', status: 'Dikerjakan', penugasan: 'nynda', due: '2026-12-18', selesaiAt: 0 });
  d.tasks.push(atas, bawah, tugas, task({ pic: 'ali', inisiatif: 'INI-3', selesaiAt: jam('2026-12-09') }));
  const r = I.rekapKerja(d, { ...MINGGU, inisiatif: 'INI-1' });
  assert.deepEqual(r.butir.map(x => x.t.id), [bawah.id, atas.id]);
  assert.deepEqual(r.orang.map(o => o.id), ['nadya', 'ali']);
  assert.deepEqual(r.penugasan.map(t => t.id), [tugas.id]);
  assert.deepEqual(r.inisiatif.map(y => [y.x.id, y.pembaruan]), [['INI-1', 1], ['INI-2', 1]], 'per subinisiatif: pembaruannya sendiri');
  assert.equal(r.total.orang, 2);
  assert.ok(r.diam && r.diam.hari === 2);
  const langsung = I.rekapKerja(d, { ...MINGGU, inisiatif: 'INI-1', langsung: true });
  assert.deepEqual(langsung.butir.map(x => x.t.id), [atas.id]);
});

test('rekap tim: bantuan dari tim lain ikut tim pembaginya, seperti Laporan', () => {
  const d = data();
  const bantu = task({ pic: 'nadya', induk: 'PRD-9999', bantuan: 'alya', project: 'PRJ-1', lane: 'proyek', selesaiAt: jam('2026-12-10') });
  d.tasks.push(bantu);
  const tim = I.rekapKerja(d, { ...MINGGU, ids: ['alya', 'kiki', 'bilar'], setim: true });
  assert.deepEqual(tim.butir.map(x => x.t.id), [bantu.id]);
  const sendiri = I.rekapKerja(d, { ...MINGGU, ids: ['nadya'] });
  assert.deepEqual(sendiri.butir.map(x => x.t.id), [bantu.id], 'tetap terbaca di rekap orangnya sendiri');
});
