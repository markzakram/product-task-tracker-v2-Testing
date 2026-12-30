/* Permintaan antartim (2.67.0): Lead meminta tim lain tanpa task dasar; Lead tujuan menjawab,
   pengirim meninjau. Permintaan ke DAE (kuota, nilai, KPI) tidak berubah. */
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/inti');

const W = Date.parse('2026-12-28T03:00:00Z'), H = '2026-12-28';
const kirim = (d, f = {}, me = 'alya', p = null) => I.kirimMintaTim(d, p, { tujuan: 'CO', judul: '50 soal latihan', kebutuhan: 'TWK 20', due: '2027-01-08', ...f }, me, W, H);
const terima = (d, m, f = {}, me = 'dhea') => I.terimaMintaTim(d, m, { pic: 'nadya', ...f }, me, W + 1, H);
const aksi = (d, t, k, me, at = W + 2, c = '') => I.terapkanAksi(d, t, k, me, at, c);
const kerjakan = (d, t, me = 'nadya', at = W + 2) => { if (t.status === 'Antre') aksi(d, t, 'mulai', me, at); t.output = '50 soal'; aksi(d, t, 'ajukan', me, at); };
const jenis = (d, me) => I.notifikasi(d, me).map(n => n.jenis);

test('alur utuh tanpa task dan tanpa proyek: kirim, terima, kembalikan, setujui', () => {
  const d = I.dataKosong(), m = kirim(d);
  assert.deepEqual([m.id, m.tujuan, m.timPeminta, m.dari, m.jenis, m.status], ['MTM-001', 'CO', 'LA', 'alya', '', 'menunggu']);
  assert.equal(I.mintaTimMenunggu(d, 'dhea').length, 1);
  assert.equal(I.mintaTimMenunggu(d, 'ali').length, 0);
  assert.equal(I.notifikasi(d, 'dhea').find(n => n.jenis === 'daeBaru').tujuan, 'CO');
  for (const me of ['ali', 'andika', 'nynda']) assert.ok(!jenis(d, me).includes('daeBaru'), me);
  const t = terima(d, m);
  assert.deepEqual([t.pic, t.lane, t.project, t.due, t.permintaanDae, t.peminta, t.inisiatif], ['nadya', 'rutin', '', '2027-01-08', 'MTM-001', 'alya', '']);
  assert.ok(!('tinjauLead' in t));
  assert.equal(I.peninjau(t, I.indeks(d)), 'alya');
  assert.ok(jenis(d, 'alya').includes('daeTerima'));
  aksi(d, t, 'mulai', 'nadya');
  assert.throws(() => aksi(d, t, 'ajukan', 'nadya'), /output/i, 'output wajib');
  kerjakan(d, t);
  assert.equal(I.langkahMintaDae(d, m).kunci, 'ditinjau');
  for (const me of ['dhea', 'nynda', 'nadya', 'kiki']) assert.ok(!I.aksiUntuk(t, me, I.indeks(d)).some(a => a.kunci === 'setujui'), me);
  aksi(d, t, 'kembalikan', 'alya', W + 3, 'Kurang TIU');
  assert.deepEqual([m.revisi, I.langkahMintaDae(d, m).tambahan], [1, 'revisi']);
  kerjakan(d, t, 'nadya', W + 4);
  aksi(d, t, 'setujui', 'alya', W + 5);
  assert.deepEqual([t.status, m.status, m.selesaiAt], ['Selesai', 'selesai', W + 5]);
  assert.ok(!m.penilaian && !I.belumDinilaiDae(m), 'tanpa penilaian');
  aksi(d, t, 'buka', 'nadya', W + 6);
  assert.equal(m.status, 'diterima');
});

test('hanya Lead yang mengirim, ke tim lain selain DAE dan Manager, dengan tenggat hari kerja', () => {
  const d = I.dataKosong();
  for (const me of ['kiki', 'nynda', 'dev']) assert.throws(() => kirim(d, {}, me), /dikirim Lead/, me);
  assert.deepEqual(I.tujuanMintaTim('alya').sort(), ['AK', 'CO']);
  assert.deepEqual(I.tujuanMintaTim('ali').sort(), ['AK', 'CO', 'LA']);
  for (const tujuan of ['LA', 'SI', 'MG', 'XX']) assert.throws(() => kirim(d, { tujuan }), /tidak bisa dipilih/, tujuan);
  assert.throws(() => kirim(d, { tujuan: '' }), /Pilih tim/);
  assert.throws(() => kirim(d, { due: '' }), /tenggat/);
  assert.throws(() => kirim(d, { due: '2027-01-09' }), /Sabtu|akhir pekan|hari kerja/i);
  assert.throws(() => kirim(d, { judul: ' ' }), /diminta/);
  assert.equal(d.permintaanDae.length, 0);
});

test('hanya Lead tujuan yang menjawab; tanya, balas, sunting, dan tolak', () => {
  const d = I.dataKosong(), m = kirim(d);
  for (const me of ['ali', 'nadya', 'alya', 'nynda']) {
    assert.throws(() => terima(d, m, {}, me), /dijawab Lead CLO/, me);
    assert.throws(() => I.tolakMintaDae(d, m, 'penuh', me, W), /dijawab Lead CLO/, me);
  }
  assert.throws(() => I.terimaMintaDae(d, m, {}, 'ali', W, H), /bukan untuk tim DAE/);
  I.tanyaMintaDae(d, m, 'Level apa?', 'dhea', W + 1);
  assert.equal(I.mintaDaeDitanya(d, 'alya').length, 1);
  assert.ok(jenis(d, 'alya').includes('daeTanya'));
  I.balasMintaDae(d, m, 'C3 dan C4', 'alya', W + 2);
  assert.ok(jenis(d, 'dhea').includes('daeBalas'));
  I.ubahMintaDae(d, m, { judul: '60 soal' }, 'alya', W + 3, H);
  assert.deepEqual([m.judul, m.tujuan], ['60 soal', 'CO']);
  assert.throws(() => I.ubahMintaDae(d, m, { due: '' }, 'alya', W + 3, H), /tenggat/);
  assert.throws(() => terima(d, m, { pic: 'uma' }), /anggota tim CLO/);
  I.tolakMintaDae(d, m, 'Antrean penuh', 'dhea', W + 4);
  assert.throws(() => terima(d, m), /sudah dijawab/);
  assert.ok(jenis(d, 'alya').includes('daeTolak'));
});

test('yang melihat: kedua tim dan Manager; tim lain tidak', () => {
  const d = I.dataKosong(), m = kirim(d);
  for (const me of ['alya', 'kiki', 'dhea', 'nadya', 'nynda', 'dev']) assert.ok(I.lihatMintaDae(m, me), me);
  for (const me of ['ali', 'andika', 'uma']) assert.ok(!I.lihatMintaDae(m, me), me);
  I.komentariMintaDae(d, m, 'Mohon segera', 'nynda', W);
  assert.throws(() => I.komentariMintaDae(d, m, 'Halo', 'andika', W), /ditulis pengirimnya/);
});

test('di proyek ADDIE: sub-stage tim tujuan tanpa yang direview Manager; proyek dihapus = menunggu lagi', () => {
  const d = I.dataKosong(), p = I.proyekBaru(d, { name: 'Paket SKD', platform: 'CPNS' }, 'nynda', W);
  assert.throws(() => kirim(d, {}, 'alya', p), /punya task tim LNA/);
  const milik = I.SUB_TAHAP.find(s => s.tim === 'LA' && s.tahap !== 'R').kode;
  I.taskBaru(d, { title: 'Dasar', project: p.id, sub: milik, pic: 'alya' }, 'alya', W, H);
  const m = kirim(d, {}, 'alya', p);
  assert.ok(I.subTerimaMinta(m).length && I.subTerimaMinta(m).every(s => s.tim === 'CO' && !s.reviewManager));
  assert.throws(() => terima(d, m), /jenis pekerjaan/);
  assert.throws(() => terima(d, m, { sub: milik }), /jenis pekerjaan/);
  const t = terima(d, m, { sub: I.subTerimaMinta(m)[0].kode });
  assert.deepEqual([t.project, t.lane, I.peninjau(t, I.indeks(d))], [p.id, 'proyek', 'alya']);
  I.hapusProyek(d, p, 'nynda', W + 3);
  assert.deepEqual([m.status, m.task], ['menunggu', '']);
  assert.equal(terima(d, m).project, '', 'proyeknya sudah tak ada: di luar proyek');
});

test('Proyek umum dan proyek yang diarsipkan', () => {
  const d = I.dataKosong();
  const p = I.proyekBaru(d, { jenis: 'umum', name: 'Lomba', tim: ['LA'], tahap: [] }, 'alya', W);
  const a = kirim(d, {}, 'alya', p), b = kirim(d, {}, 'alya', p);
  const t = terima(d, a);
  assert.deepEqual([t.project, I.peninjau(t, I.indeks(d))], [p.id, 'alya']);
  p.arsip = true;
  assert.equal(terima(d, b).project, '');
});

test('hapus lalu pulihkan task: tertaut lagi tanpa inisiatif', () => {
  const d = I.dataKosong(), m = kirim(d), t = terima(d, m), asal = structuredClone(t);
  I.hapusTask(d, [t.id], 'dhea', W + 2);
  assert.equal(m.status, 'menunggu');
  const u = I.pulihkanTask(d, { task: asal.id, asal }, 'nynda', W + 3);
  assert.deepEqual([m.status, m.task, u.permintaanDae, u.inisiatif, I.peninjau(u, I.indeks(d))], ['diterima', u.id, 'MTM-001', '', 'alya']);
  assert.ok(!('luarKuota' in m));
});

test('tidak menyentuh kuota, rekap, dan lencana DAE', () => {
  const d = I.dataKosong();
  for (let i = 0; i < 6; i++) terima(d, kirim(d));
  kirim(d);
  assert.deepEqual([I.kuotaDae(d, W + 1).semua, I.mintaDaeMenunggu(d).length], [0, 0]);
  assert.equal(I.rekapLayananDae(d, I.kuartalDari(H)).selesai, 0);
  const x = I.kirimMintaDae(d, null, { judul: 'Generator', jenis: 'generator' }, 'kiki', W, H);
  assert.deepEqual([x.id, I.mintaKeDae(x), I.mintaDaeMenunggu(d).length], ['MDA-001', true, 1]);
});

test('perpanjangan diputuskan peminta; perintah data real sama dengan aturannya', () => {
  const d = I.dataKosong(), t = terima(d, kirim(d));
  assert.equal(I.ajukanPerpanjangan(d, t, { due: '2027-01-11', alasan: 'Menunggu bahan' }, 'nadya', W + 2, H).ke, 'alya');
  const a = I.dataKosong(), lama = structuredClone(a);
  I.AKSI_DATA.kirimMintaTim(a, { proyek: '', f: { tujuan: 'CO', judul: 'Soal', due: '2027-01-08' } }, 'alya', W, H);
  I.AKSI_DATA.terimaMintaTim(a, { permintaan: 'MTM-001', f: { pic: 'dhea' } }, 'dhea', W + 1, H);
  const b = I.terapkanUbah(lama, I.bedaData(lama, a));
  assert.deepEqual([b.permintaanDae[0].tujuan, b.tasks[0].peminta], ['CO', 'alya']);
});

test('usulan PIC: opsional, hanya anggota tim tujuan, Lead tujuan tetap memutuskan', () => {
  const d = I.dataKosong();
  assert.ok(!('usulan' in kirim(d)), 'tanpa usulan tidak menyimpan field');
  assert.throws(() => kirim(d, { usulan: 'uma' }), /Usulan PIC adalah anggota tim CLO/);
  assert.equal(d.permintaanDae.length, 1, 'yang ditolak tidak tersimpan');
  const m = kirim(d, { usulan: 'nadya' });
  assert.equal(m.usulan, 'nadya');
  assert.deepEqual(jenis(d, 'nadya'), [], 'yang diusulkan belum diberi tahu');
  const t = terima(d, m, { pic: 'bagas' });
  assert.deepEqual([t.pic, m.pic, m.usulan], ['bagas', 'bagas', 'nadya']);
  assert.deepEqual(jenis(d, 'nadya'), []);
  const n = kirim(d, { usulan: 'nadya' });
  assert.equal(terima(d, n, { pic: undefined }).pic, 'dhea', 'usulan tidak dipakai diam-diam');
  terima(d, kirim(d, { usulan: 'nadya' }));
  assert.ok(jenis(d, 'nadya').length, 'diberi tahu lewat task-nya');
});

test('usulan PIC: disunting, dikosongkan, dipertahankan; permintaan DAE tidak memakainya', () => {
  const d = I.dataKosong(), m = kirim(d, { usulan: 'nadya' });
  I.ubahMintaDae(d, m, { judul: 'Baru' }, 'alya', W + 1, H);
  assert.equal(m.usulan, 'nadya', 'suntingan lain tidak menghapusnya');
  assert.throws(() => I.ubahMintaDae(d, m, { judul: 'Lain', usulan: 'kiki' }, 'alya', W + 1, H), /anggota tim CLO/);
  assert.equal(m.judul, 'Baru');
  I.ubahMintaDae(d, m, { usulan: 'bagas' }, 'alya', W + 1, H);
  assert.equal(m.usulan, 'bagas');
  I.ubahMintaDae(d, m, { usulan: '' }, 'alya', W + 1, H);
  assert.ok(!('usulan' in m));
  m.usulan = 'sudah-keluar';
  I.ubahMintaDae(d, m, { judul: 'Lagi' }, 'alya', W + 2, H);
  assert.ok(!('usulan' in m), 'orang yang tak aktif lagi dilepas');
  const x = I.kirimMintaDae(d, null, { judul: 'Generator', jenis: 'generator', usulan: 'ali' }, 'kiki', W, H);
  I.ubahMintaDae(d, x, { usulan: 'ali' }, 'kiki', W, H);
  assert.ok(!('usulan' in x));
});
