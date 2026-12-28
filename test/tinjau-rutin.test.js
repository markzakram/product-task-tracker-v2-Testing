/* Task rutin yang dibuat staff sendiri (2.66.0): langsung dikerjakan, tapi ditinjau Lead-nya
   sebelum selesai. R3, pemberian Lead, dan task lama tidak berubah. */
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/inti');

const W = Date.parse('2026-12-28T03:00:00Z'), H = '2026-12-28', HARI = 864e5;
const buat = (d, f = {}, me = 'kiki', at = W) => I.taskBaru(d, { title: 'Rekap nilai', sub: 'R1', pic: me, ...f }, me, at, H);
const kunci = (d, t, me) => I.aksiUntuk(t, me, I.indeks(d)).map(a => a.kunci);
const aksi = (d, t, k, me, at = W + 1, catatan = '', lain) => I.terapkanAksi(d, t, k, me, at, catatan, lain);
const ajukan = (d, t, me = 'kiki', at = W + 1, lain) => { if (t.status === 'Antre') aksi(d, t, 'mulai', me, at); aksi(d, t, 'ajukan', me, at, '', lain); };

test('buatan staff sendiri: tanpa izin di awal, diajukan ke Lead, baru selesai setelah disetujui', () => {
  const d = I.dataKosong(), t = buat(d);
  assert.equal(I.peninjau(t, I.indeks(d)), 'alya');
  aksi(d, t, 'mulai', 'kiki');
  const a = I.aksiUntuk(t, 'kiki', I.indeks(d)).find(x => x.utama);
  assert.deepEqual([a.kunci, a.label, a.nonaktif], ['ajukan', 'Ajukan tinjau ke Alya', false], 'output dan tautan opsional');
  assert.throws(() => aksi(d, t, 'selesai', 'kiki'), /tidak tersedia/);
  assert.throws(() => aksi(d, t, 'selesai', 'alya'), /tidak tersedia/);
  assert.equal(I.aksiPindah(t, 'Selesai', 'kiki', I.indeks(d)).galat, 'Task ini perlu ditinjau Alya dulu. Pindahkan ke Ditinjau.');
  aksi(d, t, 'ajukan', 'kiki', W + 2);
  assert.ok(I.notifikasi(d, 'alya').some(n => n.jenis === 'tinjau'));
  for (const me of ['kiki', 'bilar', 'andika']) assert.ok(!kunci(d, t, me).includes('setujui'), me);
  aksi(d, t, 'kembalikan', 'alya', W + 3, 'Masih ada yang ganda');
  assert.equal(I.labelKeadaan(t, I.indeks(d)), 'Revisi');
  aksi(d, t, 'ajukan', 'kiki', W + 4);
  aksi(d, t, 'setujui', 'alya', W + 5);
  assert.equal(t.status, 'Selesai');
});

test('tanpa jenis rutin ikut ditinjau; R3, pemberian Lead, task Lead, dan task lama tidak', () => {
  const d = I.dataKosong();
  assert.equal(I.peninjau(buat(d, { sub: '' })), 'alya');
  const lama = buat(d);
  delete lama.tinjauLead;
  const daftar = [['R3', buat(d, { sub: 'R3' }), 'kiki'], ['pemberian Lead', I.taskBaru(d, { title: 'X', sub: 'R1', pic: 'kiki' }, 'alya', W, H), 'kiki'],
    ['task Lead', buat(d, {}, 'alya'), 'alya'], ['task lama', lama, 'kiki']];
  for (const [nama, t, me] of daftar) {
    assert.equal(I.perluTinjau(t, I.indeks(d)), false, nama);
    aksi(d, t, 'mulai', me); aksi(d, t, 'selesai', me);
    assert.equal(t.status, 'Selesai', nama);
  }
});

test('mengganti jenis tidak bisa dipakai melewati tinjauan', () => {
  const d = I.dataKosong();
  const a = buat(d);
  I.ubahTask(d, a, { sub: 'R3' }, 'kiki', W + 1);
  assert.equal(I.peninjau(a), 'alya', 'R1 → R3 tetap ditinjau');
  const b = buat(d, { sub: 'R3' });
  I.ubahTask(d, b, { title: 'Judul baru' }, 'kiki', W + 1);
  assert.equal(I.peninjau(b), null, 'mengubah judul R3 tak mengubah aturannya');
  I.ubahTask(d, b, { sub: 'R2' }, 'kiki', W + 2);
  assert.equal(I.peninjau(b), 'alya', 'R3 → R2 jadi ditinjau');
  const c = buat(d, { sub: 'R3' });
  aksi(d, c, 'mulai', 'kiki'); aksi(d, c, 'selesai', 'kiki');
  const sebelum = structuredClone(d);
  assert.throws(() => I.ubahTask(d, c, { sub: 'R1' }, 'kiki', W + 3), /Buka kembali/);
  assert.deepEqual(d, sebelum);
  const lama = buat(d, { sub: 'R3' });
  delete lama.tinjauLead;
  I.ubahTask(d, lama, { sub: 'R1' }, 'kiki', W + 3);
  assert.equal(I.peninjau(lama), null, 'task lama tetap aturan lama');
});

test('kiriman browser tak bisa mematikan tinjauan', () => {
  const d = I.dataKosong();
  const t = buat(d, { tinjauLead: false });
  assert.equal(t.tinjauLead, true);
  I.ubahTask(d, t, { tinjauLead: false }, 'kiki', W + 1);
  assert.equal(I.peninjau(t), 'alya');
});

test('PIC dialihkan: ikut Lead PIC barunya; dipegang Lead tidak ditinjau; Lead nonaktif jatuh ke Manager', () => {
  const d = I.dataKosong(), t = buat(d);
  I.ubahTask(d, t, { pic: 'bilar' }, 'alya', W + 1);
  assert.equal(I.peninjau(t), 'alya');
  I.ubahTask(d, t, { pic: 'alya' }, 'alya', W + 2);
  assert.equal(I.peninjau(t), null);
  const u = buat(d);
  const o = I.ORANG_PER_ID ? I.ORANG_PER_ID.get('kiki') : I.ORANG.find(x => x.id === 'kiki'), semula = o.lead;
  o.lead = 'sudahkeluar';
  try { assert.equal(I.peninjau(u), I.MANAGER); } finally { o.lead = semula; }
});

test('permintaan lanjutan dari orang lain yang diterima staff bukan task buatan sendiri', () => {
  const d = I.dataKosong();
  const asal = I.taskBaru(d, { title: 'Asal', sub: 'R1', pic: 'uma' }, 'andika', W, H);
  aksi(d, asal, 'mulai', 'uma'); aksi(d, asal, 'selesai', 'uma');
  const m = I.mintaLanjutan(d, asal, { ke: 'kiki', judul: 'Lanjutan', sub: 'R2' }, 'uma', W + 3, H);
  const t = I.terimaPermintaan(d, m, {}, 'kiki', W + 4, H);
  assert.equal(I.peninjau(t), null);
});

test('tepat waktu dari saat diajukan, bukan disetujui dan bukan tanggal pengerjaan yang diisi', () => {
  const d = I.dataKosong();
  const tepat = buat(d, { due: H });
  ajukan(d, tepat, 'kiki', W + 1);
  aksi(d, tepat, 'setujui', 'alya', W + 3 * HARI);
  assert.equal(I.lewatTenggat(tepat), false, 'Lead lambat tidak membuat telat');

  const mundur = buat(d, { due: '2026-12-24', mulaiKerja: '2026-12-23' });
  assert.equal(I.perluTanyaSelesai(mundur, 'kiki', W), true);
  ajukan(d, mundur, 'kiki', W + 1, { selesaiKerja: '2026-12-24' });
  assert.equal(I.hariEfektif(mundur), '2026-12-24', 'Lead melihat tanggal pengerjaannya');
  assert.equal(I.hariKumpul(mundur), H, 'dan tanggal pengajuannya');
  assert.throws(() => I.ubahTanggalKerja(d, mundur, { mulai: '2026-12-22' }, 'kiki', W + 2), /selama ditinjau/);
  aksi(d, mundur, 'setujui', 'alya', W + HARI);
  assert.equal(I.hariEfektif(mundur), '2026-12-24', 'rekap memakai tanggal pengerjaan');
  assert.equal(I.hariInput(mundur), H);
  assert.equal(I.lewatTenggat(mundur), true, 'tanggal mundur tidak menutupi keterlambatan');
  assert.throws(() => I.ubahTanggalKerja(d, mundur, { selesai: '2026-12-23' }, 'kiki', W + HARI), /sesudah disetujui/);
});

test('dikembalikan, ditarik, atau dibuka kembali: tanggal selesainya ditanyakan lagi', () => {
  for (const [k, me] of [['kembalikan', 'alya'], ['tarik', 'kiki']]) {
    const d = I.dataKosong(), t = buat(d, { mulaiKerja: '2026-12-23' });
    ajukan(d, t, 'kiki', W + 1, { selesaiKerja: '2026-12-24' });
    aksi(d, t, k, me, W + 2, 'cek');
    assert.equal(t.selesaiKerja, undefined, k);
    assert.equal(t.mulaiKerja > 0, true);
  }
});

test('Lead menyetujui beberapa task rutin timnya sekaligus; task proyek dan tim lain tidak ikut', () => {
  const d = I.dataKosong();
  const a = buat(d), b = buat(d, { sub: 'R2' }, 'bilar'), lain = buat(d, {}, 'uma');
  const p = I.proyekBaru(d, { name: 'Riset', platform: 'CPNS' }, 'nynda', W);
  const proyek = I.taskBaru(d, { title: 'Input', sub: 'DV8', pic: 'kiki', project: p.id, output: 'ada' }, 'alya', W, H);
  ajukan(d, a); ajukan(d, b, 'bilar'); ajukan(d, lain, 'uma');
  Object.assign(proyek, { status: 'Ditinjau', tinjauan: [{ id: 'r1', action: 'Diajukan', by: 'kiki', at: W }] });
  assert.equal(I.peninjau(proyek, I.indeks(d)), 'alya');
  assert.deepEqual(d.tasks.filter(t => I.bolehSetujuiBanyak(t, 'alya', I.indeks(d))).map(t => t.id).sort(), [a.id, b.id].sort());
  const versi = Object.fromEntries(d.tasks.map(t => [t.id, I.versiTinjauan(t)]));
  for (const [me, ids] of [['alya', [a.id, proyek.id]], ['alya', [a.id, lain.id]], ['andika', [a.id]], ['kiki', [a.id]], [I.DEV, [a.id]]]) {
    const sebelum = structuredClone(d);
    assert.throws(() => I.setujuiBanyak(d, ids, versi, me, W + 5));
    assert.deepEqual(d, sebelum, `${me}: tidak disetujui sebagian`);
  }
  assert.equal(I.setujuiBanyak(d, [a.id, b.id], versi, 'alya', W + 5).disetujui, 2);
  assert.ok([a, b].every(t => t.status === 'Selesai' && t.tinjauan.at(-1).by === 'alya'));
  assert.equal(I.bolehSetujuiBanyak(lain, 'nynda', I.indeks(d)), true, 'Manager tetap bisa');
});
