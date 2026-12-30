/* Pembaruan 2027 (2.69.0, permintaan Manager): tiga tanggal, QC oleh orang lain, kabar ke tim
   berikutnya sesudah QC disetujui, Task hanya task utama, alur kerja, libur 2027, dan KPI contoh. */
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/inti');

const HARI = '2027-01-04';
const WAKTU = Date.UTC(2027, 0, 4, 3, 0, 0);
const JAM = 3600e3;

function dasar() {
  const d = { tasks: [], projects: [], log: [], dashboards: [], links: [], notes: [], setoran: [], packages: [] };
  const p = I.proyekBaru(d, { name: 'Latsol 2027', platform: 'Cerebrum' }, 'nynda', WAKTU);
  return { d, p };
}
const baru = (d, p, sub, pic, x = {}) => I.taskBaru(d, { title: `${sub} · Verbal`, project: p.id, sub, pic, ...x }, 'nynda', WAKTU, HARI);
function rangkai(d, p) {
  const [a, b, c] = [baru(d, p, 'DV1', 'andika'), baru(d, p, 'E1', 'andika'), baru(d, p, 'DV8', 'alya')];
  b.tunggu = [a.id]; c.tunggu = [b.id];
  return [a, b, c];
}
function beres(d, t, w) {
  if (t.status === 'Antre') I.terapkanAksi(d, t, 'mulai', t.pic, w);
  I.isiOutput(d, t, 'Hasil', t.pic, w);
  I.terapkanAksi(d, t, 'ajukan', t.pic, w);
  I.terapkanAksi(d, t, 'setujui', I.peninjau(t), w + 1);
}

test('tiga tanggal: mulai diisi atau hari ini, tak boleh sesudah tenggat; selesai dari persetujuan', () => {
  const { d, p } = dasar();
  assert.equal(baru(d, p, 'DV1', 'andika').start, HARI);
  const t = baru(d, p, 'DV1', 'andika', { start: '2027-01-11', due: '2027-01-15' });
  assert.deepEqual([t.start, t.due, I.hariEfektif(t)], ['2027-01-11', '2027-01-15', '']);
  assert.throws(() => baru(d, p, 'DV1', 'andika', { start: '2027-01-18', due: '2027-01-15' }), /mulai tidak boleh sesudah tenggat/);
  assert.throws(() => baru(d, p, 'DV1', 'andika', { start: 'besok' }), /mulai tidak sah/);
  I.ubahTask(d, t, { start: '2027-01-12' }, 'nynda', WAKTU);
  assert.equal(t.start, '2027-01-12');
  assert.throws(() => I.ubahTask(d, t, { start: '2027-01-20' }, 'nynda', WAKTU), /sesudah tenggat/);
  // Tanggal lama yang sudah terbalik tak menghalangi perubahan lain.
  t.start = '2027-01-29';
  I.ubahTask(d, t, { title: 'Judul baru', start: '2027-01-29', due: t.due }, 'nynda', WAKTU);
  assert.equal(t.title, 'Judul baru');
  const a = I.taskAnak(d, t, { title: 'Bagian', pic: 'uma', start: '2027-01-13', due: '2027-01-14' }, 'andika', WAKTU, HARI);
  assert.equal(a.start, '2027-01-13');
});

test('QC soal ditolak untuk siapa pun yang ikut membuat soalnya: saat dibagi, diganti, dan dikerjakan', () => {
  const { d, p } = dasar();
  const [a, b] = rangkai(d, p);
  I.taskAnak(d, a, { title: 'Soal 1', pic: 'uma' }, 'andika', WAKTU, HARI);
  I.taskAnak(d, a, { title: 'Soal 2', pic: 'wildan' }, 'andika', WAKTU, HARI);
  assert.throws(() => I.taskAnak(d, b, { title: 'QC', pic: 'uma' }, 'andika', WAKTU, HARI), /Uma ikut membuat kontennya/);
  const qc = I.taskAnak(d, b, { title: 'QC', pic: 'tri' }, 'andika', WAKTU, HARI);
  assert.throws(() => I.ubahTask(d, qc, { pic: 'wildan' }, 'andika', WAKTU), /Wildan ikut membuat kontennya/);
  // Pembuatnya baru ditambah sesudah QC dibagi: ketahuan saat QC-nya mau dikerjakan.
  const perId = () => I.indeks(d);
  assert.equal(I.salahQc(qc, 'tri', perId()), '');
  I.taskAnak(d, a, { title: 'Soal 3', pic: 'tri' }, 'andika', WAKTU, HARI);
  assert.match(I.salahQc(qc, 'tri', perId()), /Tri ikut membuat/);
});

test('tim berikutnya menunggu QC disetujui, lalu diberi tahu', () => {
  const { d, p } = dasar();
  const [a, b, c] = rangkai(d, p);
  const soal = I.taskAnak(d, a, { title: 'Soal', pic: 'uma' }, 'andika', WAKTU, HARI);
  beres(d, soal, WAKTU + JAM); beres(d, a, WAKTU + 2 * JAM);
  const qc = I.taskAnak(d, b, { title: 'QC', pic: 'tri' }, 'andika', WAKTU + 3 * JAM, HARI);
  beres(d, qc, WAKTU + 4 * JAM);
  I.isiOutput(d, b, 'Lolos', 'andika', WAKTU + 5 * JAM);
  I.terapkanAksi(d, b, 'ajukan', 'andika', WAKTU + 5 * JAM);
  const siap = () => I.notifikasi(d, 'alya').filter(n => n.jenis === 'siap' && n.task === c.id);
  assert.equal(siap().length, 0, 'baru diajukan: belum');
  assert.throws(() => I.terapkanAksi(d, c, 'mulai', 'alya', WAKTU + 5 * JAM), /Menunggu/);
  I.terapkanAksi(d, b, 'setujui', I.peninjau(b), WAKTU + 6 * JAM);
  assert.deepEqual(siap().map(n => n.at), [WAKTU + 6 * JAM]);
  I.terapkanAksi(d, c, 'mulai', 'alya', WAKTU + 7 * JAM);
});

test('daftar Task hanya task utama: turunan diwakili induknya, kecuali turunan milik sendiri', () => {
  const { d, p } = dasar();
  const [a] = rangkai(d, p);
  const x = I.taskAnak(d, a, { title: 'Soal', pic: 'uma', due: '2027-01-05' }, 'andika', WAKTU, HARI);
  const id = f => I.daftarTask(d, { status: 'aktif', ...f }, '2027-01-08').map(t => t.id).sort();
  assert.equal(id({}).length, 4);
  assert.ok(!id({ utama: '' }).includes(x.id));
  assert.deepEqual(id({ orang: ['uma'], utama: 'uma' }), [x.id]);
  assert.deepEqual(id({ orang: ['uma'], utama: '' }), [a.id]);
  assert.deepEqual(id({ fokus: 'telat', utama: '' }), [a.id], 'turunan yang telat menandai induknya');
  assert.equal(I.kolomPapan(d, { utama: '' }, HARI).flatMap(k => k.isi).length, 3);
});

test('alur kerja: task yang saling menunggu jadi satu rangkaian berurutan; giliran hanya satu', () => {
  const { d, p } = dasar();
  const [a, b, c] = rangkai(d, p);
  const lepas = baru(d, p, 'A2', 'andika');
  const r = I.alurKerja([c, lepas, b, a], I.indeks(d), HARI);
  assert.deepEqual(r.lepas.map(t => t.id), [lepas.id]);
  assert.equal(r.alur.length, 1);
  const [x] = r.alur;
  assert.deepEqual(x.langkah.map(y => [y.t.id, y.keadaan]), [[a.id, 'giliran'], [b.id, 'kunci'], [c.id, 'kunci']]);
  assert.deepEqual([x.judul, x.selesai, x.total], ['Verbal', 0, 3]);
  // Urutan yang memutar tak membuatnya macet.
  a.tunggu = [c.id];
  assert.equal(I.alurKerja(d.tasks, I.indeks(d), HARI).alur[0].total, 3);
});

/* ---------- Alur fleksibel seperti Task Collaboration v1 ---------- */
const JUDUL = ['Riset', 'Produksi soal', 'QC', 'Input', 'Desain cover'];
const LANGKAH = [
  { nama: 'Riset', sub: 'A2', pic: 'andika' }, { nama: 'Produksi soal', sub: 'DV1', pic: 'andika' }, { nama: 'QC', sub: 'E1', pic: 'tri' },
  { nama: 'Input', sub: 'DV8', pic: 'alya' }, { nama: 'Desain cover', sub: 'DV5', pic: 'dhea', posisi: 'bebas' },
];
const alurDari = (d, id) => I.alurKerja(d.tasks, I.indeks(d), HARI).alur.find(a => a.id === id);

test('menyusun alur sekali jalan: langkah berurutan, bersamaan, dan di luar urutan', () => {
  const { d, p } = dasar();
  const r = I.simpanAlur(d, p, { nama: 'Verbal', langkah: LANGKAH }, 'nynda', WAKTU, HARI);
  const a = alurDari(d, r.id);
  assert.deepEqual([a.judul, a.total, a.langkah.map(x => [x.t.title, x.urut, x.keadaan]), a.bebas.map(x => [x.t.title, x.keadaan])],
    ['Verbal', 5, [['Riset', 1, 'giliran'], ['Produksi soal', 2, 'tunggu'], ['QC', 3, 'tunggu'], ['Input', 4, 'kunci']], [['Desain cover', 'bebas']]]);
  // Diubah: QC bersamaan dengan produksi, desain masuk urutan, riset dikeluarkan (task-nya tetap ada).
  const id = n => d.tasks.find(t => t.title === n).id;
  I.simpanAlur(d, p, { id: r.id, nama: 'Verbal A', langkah: [{ task: id('Produksi soal') }, { task: id('QC'), posisi: 'bareng' }, { task: id('Desain cover') }, { task: id('Input') }] }, 'nynda', WAKTU + JAM, HARI);
  const b = alurDari(d, r.id);
  assert.deepEqual([b.judul, b.langkah.map(x => [x.t.title, x.urut])], ['Verbal A', [['Produksi soal', 1], ['QC', 1], ['Desain cover', 2], ['Input', 3]]]);
  assert.equal(d.tasks.find(t => t.title === 'Riset').alur, undefined);
  assert.equal(d.tasks.length, 5);
});

test('urutan hanya penunjuk giliran: mendahului boleh dan ditandai; giliran berikutnya dikabarkan', () => {
  const { d, p } = dasar();
  const r = I.simpanAlur(d, p, { nama: 'Verbal', langkah: LANGKAH }, 'nynda', WAKTU, HARI);
  const t = n => d.tasks.find(x => x.title === n);
  I.terapkanAksi(d, t('Produksi soal'), 'mulai', 'andika', WAKTU + JAM);
  I.terapkanAksi(d, t('Desain cover'), 'mulai', 'dhea', WAKTU + JAM);
  const a = alurDari(d, r.id);
  assert.deepEqual(a.langkah.map(x => x.dulu), [false, true, false, false]);
  assert.equal(a.bebas[0].dulu, false, 'di luar urutan tak pernah mendahului');
  const siap = () => I.notifikasi(d, 'tri').filter(n => n.jenis === 'siap').length;
  assert.equal(siap(), 0);
  beres(d, t('Riset'), WAKTU + 2 * JAM); beres(d, t('Produksi soal'), WAKTU + 3 * JAM);
  assert.equal(siap(), 1, 'QC dikabari begitu produksinya beres');
});

test('kunci input: menunggu QC disetujui, dan bisa dibuka Lead atau Manager per alur', () => {
  const { d, p } = dasar();
  const r = I.simpanAlur(d, p, { nama: 'Verbal', langkah: LANGKAH }, 'nynda', WAKTU, HARI);
  const input = d.tasks.find(x => x.title === 'Input');
  assert.throws(() => I.terapkanAksi(d, input, 'mulai', 'alya', WAKTU), /Menunggu PRD-\d+ "QC"/);
  const langkah = JUDUL.map((n, i) => ({ task: d.tasks.find(t => t.title === n).id, posisi: LANGKAH[i].posisi }));
  assert.throws(() => I.simpanAlur(d, p, { id: r.id, nama: 'Verbal', buka: true, langkah }, 'uma', WAKTU, HARI), /Lead atau Manager/);
  I.simpanAlur(d, p, { id: r.id, nama: 'Verbal', buka: true, langkah }, 'andika', WAKTU, HARI);
  I.terapkanAksi(d, input, 'mulai', 'alya', WAKTU + JAM);
  assert.equal(input.status, 'Dikerjakan');
});

test('alur yang gagal disimpan tak meninggalkan perubahan setengah jadi', () => {
  const { d, p } = dasar();
  const sebelum = JSON.stringify(d);
  assert.throws(() => I.simpanAlur(d, p, { nama: 'X', langkah: [LANGKAH[0], { nama: 'Tanpa sub' }] }, 'nynda', WAKTU, HARI), /Langkah 2: pilih jenis pekerjaan/);
  assert.equal(JSON.stringify(d), sebelum);
  // QC oleh staff yang membuat soalnya sendiri ditolak sejak disusun.
  assert.throws(() => I.simpanAlur(d, p, { nama: 'X', langkah: [{ sub: 'DV1', pic: 'uma' }, { sub: 'E1', pic: 'uma' }] }, 'andika', WAKTU, HARI), /Langkah 2: Uma ikut membuat kontennya/);
  assert.equal(JSON.stringify(d), sebelum);
  const r = I.simpanAlur(d, p, { nama: 'X', langkah: [LANGKAH[0]] }, 'nynda', WAKTU, HARI);
  const kini = JSON.stringify(d);
  assert.throws(() => I.simpanAlur(d, p, { id: r.id, nama: 'Y', langkah: [{ task: r.tasks[0].id, nama: 'Ganti' }, { nama: 'Z' }] }, 'nynda', WAKTU, HARI), /Langkah 2/);
  assert.equal(JSON.stringify(d), kini);
});

test('jenis pekerjaan ditebak dari nama langkah; yang tak jelas dibiarkan', () => {
  const harap = { 'Riset': 'A2', 'Mapping kisi-kisi': 'A4', 'Produksi soal Verbal': 'DV1', 'QC soal': 'E1', 'QC materi': 'E2', 'Cek Android': 'E6', 'Input ke SIADU': 'DV8', 'Desain cover': 'DV5', 'Tayang': 'I4', 'Produksi materi/modul': 'DV3', 'Rapat': '', '': '' };
  for (const [nama, kode] of Object.entries(harap)) assert.equal(I.tebakSub(nama), kode, nama);
});

test('rangkaian lama bisa dirapikan jadi alur, tanpa kunci urutannya', () => {
  const { d, p } = dasar();
  const [a, b, c] = rangkai(d, p);
  const r = I.simpanAlur(d, p, { nama: 'Verbal', langkah: [a, b, c].map(t => ({ task: t.id })) }, 'nynda', WAKTU, HARI);
  assert.deepEqual([b.tunggu, c.tunggu], [[], []]);
  assert.deepEqual(alurDari(d, r.id).langkah.map(x => x.keadaan), ['giliran', 'tunggu', 'kunci']);
  assert.match(I.salahQc(b, 'andika', I.indeks(d)), /Andika ikut membuat/);
});

test('libur 2027 menurut SKB 3 Menteri: 18 libur nasional dan 8 cuti bersama', () => {
  const isi = [...I.LIBUR.values()];
  assert.deepEqual([isi.filter(x => !x.cuti).length, isi.filter(x => x.cuti).length], [18, 8]);
  assert.equal(I.liburPada('2027-03-10').nama, 'Idulfitri');
  assert.equal(I.liburPada('2027-03-12').cuti, true);
  assert.equal(I.liburPada('2027-03-16'), null);
});

test('KPI contoh: nilai dari task, dibatasi 120%, indikator tanpa data tak ikut dihitung', () => {
  const butir = (tepat, kembali, hasil, tinjau = true) => ({ tepat, tanpaHasil: !hasil, t: { due: HARI, tinjauan: tinjau ? [{ action: 'Disetujui' }, ...(kembali ? [{ action: 'Dikembalikan' }] : [])] : [] } });
  const r = I.hitungKpi([butir(true, false, true), butir(false, true, true)], [{ id: 'jumlah', target: 1, bobot: 50 }, { id: 'tepat', target: 100, bobot: 50 }]);
  assert.deepEqual(r.baris.map(b => [b.nilai, b.capaian]), [[2, 120], [50, 50]]);
  assert.equal(r.skor, 85);
  const kosong = I.hitungKpi([]);
  assert.equal(kosong.skor, null);
  assert.equal(I.ATURAN_KPI.reduce((n, a) => n + a.bobot, 0), 100);
  const tanpaTinjau = I.hitungKpi([butir(true, false, true, false)]);
  assert.equal(tanpaTinjau.baris.find(b => b.id === 'mutu').nilai, null);
});

test('data pratinjau: server contoh menyusun datanya lewat aturan yang sama', () => {
  const { dataPratinjau } = require('../scripts/pratinjau');
  const { data } = dataPratinjau();
  const p = data.projects.find(x => x.name === 'Latsol CPNS 2027');
  const r = I.alurKerja(data.tasks.filter(t => t.project === p.id), I.indeks(data), I.isoHari(Date.now()));
  assert.deepEqual(r.alur.map(a => [a.judul, a.selesai, a.total]).sort(), [['Latsol Figural, 5 paket', 6, 6], ['Latsol Numerik, 10 paket', 4, 6], ['Latsol Verbal, 10 paket', 3, 8]]);
});
