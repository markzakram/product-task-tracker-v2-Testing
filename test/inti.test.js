const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../public/inti');

const HARI = '2026-10-07';
const WAKTU = Date.UTC(2026, 9, 7, 3, 0, 0);

let n = 0;
function task(o) {
  n++;
  return {
    id: 'PRD-' + String(n).padStart(3, '0'), project: '', lane: 'rutin', kategori: 'QC', title: 'Task ' + n, platform: 'ASN',
    stage: '', sub: '', detail: '', pic: 'kiki', support: [], priority: 'Normal', start: '2026-10-01', due: '', status: 'Antre',
    tertahan: false, alasanTertahan: '', output: '', deps: [], notes: '', assignedBy: 'alya', cycle: 1,
    createdAt: WAKTU, updatedAt: WAKTU, selesaiAt: 0, subtasks: [], comments: [], tinjauan: [], evidence: [], ...o,
  };
}
/* Proyek uji memakai urutan ADDIE ketat (2.43.0: bawaan proyek kini fleksibel), supaya aturan
   fase dan gerbang yang menahan tetap teruji di sini; yang fleksibel diuji di test/addie-fleksibel.test.js. */
const proyek = o => ({ id: 'PRJ-1', name: 'Paket Uji', platform: 'PCPM', stage: 'V', cycle: 1, decision: 'Build', goal: '', lead: 'alya', history: [], ketat: true, ...o });
const data = (tasks, projects = []) => ({ tasks, projects, log: [], packages: [], setoran: [], dashboards: [], links: [], notes: [] });
/* Task proyek yang syarat ajukannya lengkap: output dan tautan bukti terisi. */
const siap = o => task({ lane: 'proyek', output: 'Hasil kerja', evidence: [{ id: 'e1', label: 'Bukti', url: 'https://contoh.id/bukti' }], ...o });

test.beforeEach(() => { n = 0; });

test('peninjau: rutin tanpa tinjauan; staff ditinjau Lead-nya; Lead ditinjau Manager; Manager tidak', () => {
  assert.equal(I.peninjau(task({ lane: 'rutin', pic: 'kiki' })), null);
  assert.equal(I.peninjau(task({ lane: 'proyek', pic: 'kiki' })), 'alya');
  assert.equal(I.peninjau(task({ lane: 'proyek', pic: 'uma' })), 'andika');
  assert.equal(I.peninjau(task({ lane: 'proyek', pic: 'alya' })), 'nynda');
  assert.equal(I.peninjau(task({ lane: 'proyek', pic: 'nynda' })), null);
  assert.equal(I.peninjau(task({ lane: 'proyek', pic: 'Arifah' })), 'nynda', 'di luar organogram → Manager');
});

test('alur rutin: Antre → Dikerjakan → Selesai, langsung oleh PIC', () => {
  const t = task({ lane: 'rutin', pic: 'kiki' });
  const d = data([t]);
  I.terapkanAksi(d, t, 'mulai', 'kiki', WAKTU);
  assert.equal(t.status, 'Dikerjakan');
  assert.deepEqual(I.aksiUntuk(t, 'kiki', I.indeks(d)).map(a => a.kunci), ['selesai', 'tahan']);
  I.terapkanAksi(d, t, 'selesai', 'kiki', WAKTU + 1);
  assert.equal(t.status, 'Selesai');
  assert.equal(t.selesaiAt, WAKTU + 1);
  assert.equal(d.log[0].detail, 'Ditandai selesai');
});

test('alur proyek: staff mengajukan, hanya Lead-nya (atau Manager) yang menyetujui', () => {
  const t = siap({ project: 'PRJ-1', stage: 'V', sub: 'DV8', pic: 'kiki', status: 'Dikerjakan' });
  const d = data([t], [proyek()]);
  assert.deepEqual(I.aksiUntuk(t, 'kiki', I.indeks(d)).map(a => a.kunci), ['ajukan', 'tahan'], 'tak ada jalan pintas ke Selesai');
  I.terapkanAksi(d, t, 'ajukan', 'kiki', WAKTU);
  assert.equal(t.status, 'Ditinjau');
  assert.throws(() => I.terapkanAksi(d, t, 'setujui', 'andika', WAKTU), /tidak tersedia/, 'Lead lain tak bisa menyetujui');
  assert.throws(() => I.terapkanAksi(d, t, 'setujui', 'kiki', WAKTU), /tidak tersedia/, 'PIC tak bisa menyetujui sendiri');
  I.terapkanAksi(d, t, 'setujui', 'alya', WAKTU + 5);
  assert.equal(t.status, 'Selesai');
  assert.deepEqual(t.tinjauan.map(r => [r.action, r.by]), [['Diajukan', 'kiki'], ['Disetujui', 'alya']]);
});

test('syarat ajukan (PRD): output, ceklis pengerjaan, dependency, tidak tertahan; tautan opsional (2.28.0)', () => {
  const dulu = task({ pic: 'tri', status: 'Dikerjakan' });
  const t = task({ lane: 'proyek', sub: 'DV1', pic: 'uma', status: 'Dikerjakan', deps: [dulu.id],
    subtasks: [{ id: 's1', title: 'Soal 1–20', pic: 'uma', due: '', done: false }] });
  const d = data([dulu, t]);
  const ajukan = () => I.aksiUntuk(t, 'uma', I.indeks(d)).find(a => a.kunci === 'ajukan');
  assert.equal(ajukan().nonaktif, true);
  assert.equal(ajukan().alasan, 'Lengkapi dulu: output terisi, semua ceklis pengerjaan selesai, task yang ditunggu sudah diajukan, tertahan, atau selesai');
  I.isiOutput(d, t, '20 soal TIU + pembahasan', 'uma', WAKTU);
  t.subtasks[0].done = true;
  dulu.status = 'Selesai';
  assert.equal(ajukan().nonaktif, false, 'tanpa tautan pun boleh diajukan: tautan opsional');
  I.tambahBukti(d, t, { url: 'docs.google.com/spreadsheets/d/soal' }, 'uma', WAKTU);
  assert.deepEqual(t.evidence.map(e => [e.label, e.url]), [['Google Sheets', 'https://docs.google.com/spreadsheets/d/soal']]);
  assert.throws(() => I.tambahBukti(d, t, { url: 'javascript:alert(1)' }, 'uma', WAKTU), /tidak valid/);
  assert.throws(() => I.isiOutput(d, t, 'x', 'kiki', WAKTU), /Hanya PIC/);
  const rutin = task({ status: 'Dikerjakan' });
  assert.equal(I.aksiUntuk(rutin, 'kiki', I.indeks(data([rutin]))).find(a => a.kunci === 'selesai').nonaktif, false, 'rutin tanpa gate, tanpa syarat');
});

test('keadaan turunan: Siap / Menunggu dari dependency, Revisi sesudah dikembalikan', () => {
  const dulu = task({ status: 'Dikerjakan' });
  const t = task({ deps: [dulu.id] });
  const p = siap({ sub: 'DV1', pic: 'uma', status: 'Dikerjakan' });
  const d = data([dulu, t, p]);
  const k = x => I.labelKeadaan(x, I.indeks(d));
  assert.equal(k(t), 'Menunggu');
  dulu.status = 'Selesai';
  assert.equal(k(t), 'Siap');
  I.terapkanAksi(d, p, 'ajukan', 'uma', WAKTU);
  I.terapkanAksi(d, p, 'kembalikan', 'andika', WAKTU + 1, 'Pembahasan nomor 5 salah');
  assert.equal(k(p), 'Revisi');
  I.terapkanAksi(d, p, 'ajukan', 'uma', WAKTU + 2);
  assert.equal(k(p), '');
});

test('mengembalikan wajib memberi alasan, dan task kembali Dikerjakan', () => {
  const t = task({ lane: 'proyek', pic: 'kiki', status: 'Ditinjau' });
  const d = data([t]);
  assert.throws(() => I.terapkanAksi(d, t, 'kembalikan', 'alya', WAKTU, '  '), /alasannya/);
  I.terapkanAksi(d, t, 'kembalikan', 'alya', WAKTU, 'Bobot skor paket 3 belum diganti');
  assert.equal(t.status, 'Dikerjakan');
  assert.equal(t.tinjauan[0].note, 'Bobot skor paket 3 belum diganti');
});

test('dependency belum selesai: Mulai nonaktif, dengan alasan yang menyebut task-nya', () => {
  const dulu = task({ pic: 'tri', status: 'Dikerjakan' });
  const t = task({ pic: 'kiki', deps: [dulu.id] });
  const d = data([dulu, t]);
  const mulai = I.aksiUntuk(t, 'kiki', I.indeks(d)).find(a => a.kunci === 'mulai');
  assert.equal(mulai.nonaktif, true);
  assert.equal(mulai.alasan, 'Menunggu PRD-001 "Task 1" (Tri)');
  assert.throws(() => I.terapkanAksi(d, t, 'mulai', 'kiki', WAKTU), /Menunggu PRD-001/);
  dulu.status = 'Selesai';
  I.terapkanAksi(d, t, 'mulai', 'kiki', WAKTU);
  assert.equal(t.status, 'Dikerjakan');
});

test('tertahan adalah tanda: status tetap, alasan wajib, Selesai terkunci sampai dilepas', () => {
  const t = task({ status: 'Dikerjakan' });
  const d = data([t]);
  I.terapkanAksi(d, t, 'tahan', 'kiki', WAKTU, 'Menunggu tabel konversi');
  assert.equal(t.status, 'Dikerjakan');
  assert.equal(t.tertahan, true);
  assert.throws(() => I.terapkanAksi(d, t, 'selesai', 'kiki', WAKTU), /Lepas tanda tertahan/);
  I.terapkanAksi(d, t, 'lanjutkan', 'kiki', WAKTU);
  I.terapkanAksi(d, t, 'selesai', 'kiki', WAKTU);
  assert.equal(t.status, 'Selesai');
});

test('hak ubah: staff hanya task-nya; Lead task timnya; Manager semua', () => {
  const t = task({ pic: 'kiki', assignedBy: 'nynda' });
  assert.equal(I.bolehUbah(t, 'kiki'), true);
  assert.equal(I.bolehUbah(t, 'bilar'), false);
  assert.equal(I.bolehUbah(t, 'alya'), true, 'Kiki tim Alya');
  assert.equal(I.bolehUbah(t, 'andika'), false);
  assert.equal(I.bolehUbah(t, 'nynda'), true);
  assert.deepEqual(I.aksiUntuk(t, 'bilar', I.indeks(data([t]))), []);
});

test('pindah kolom papan memakai aturan yang sama', () => {
  const rutin = task({ status: 'Dikerjakan' });
  const proj = siap({ status: 'Dikerjakan' });
  const kosong = task({ lane: 'proyek', status: 'Dikerjakan', pic: 'kiki' });
  const d = data([rutin, proj, kosong]);
  const perId = I.indeks(d);
  assert.deepEqual(I.aksiPindah(rutin, 'Selesai', 'kiki', perId), { kunci: 'selesai', perluCatatan: false });
  assert.match(I.aksiPindah(proj, 'Selesai', 'kiki', perId).galat, /perlu ditinjau Alya/);
  assert.deepEqual(I.aksiPindah(proj, 'Ditinjau', 'kiki', perId), { kunci: 'ajukan', perluCatatan: false });
  assert.match(I.aksiPindah(kosong, 'Ditinjau', 'kiki', perId).galat, /Lengkapi dulu: output terisi/, 'seret tak bisa melewati syarat');
  assert.match(I.aksiPindah(rutin, 'Antre', 'kiki', perId).galat, /Tidak bisa memindah/);
  proj.status = 'Ditinjau';
  assert.deepEqual(I.aksiPindah(proj, 'Dikerjakan', 'alya', perId), { kunci: 'kembalikan', perluCatatan: true });
  assert.deepEqual(I.aksiPindah(proj, 'Dikerjakan', 'kiki', perId), { kunci: 'tarik', perluCatatan: false });
});

test('Hari Ini: dikelompokkan per tenggat, yang terhambat dan yang ditinjau terpisah', () => {
  const tasks = [
    task({ pic: 'kiki', due: '2026-10-05', title: 'telat' }),
    task({ pic: 'kiki', due: '2026-10-07', title: 'hari ini' }),
    task({ pic: 'kiki', due: '2026-10-09', title: 'minggu' }),
    task({ pic: 'kiki', due: '2026-11-02', title: 'nanti' }),
    task({ pic: 'kiki', due: '2026-10-01', tertahan: true, alasanTertahan: 'tunggu Tri', title: 'tertahan' }),
    task({ lane: 'proyek', pic: 'kiki', status: 'Ditinjau', title: 'ditinjau' }),
    task({ pic: 'bilar', support: ['kiki'], title: 'bantu' }),
    task({ pic: 'alya', subtasks: [{ id: 's1', title: 'Input 20 soal', pic: 'kiki', due: '', done: false }], title: 'induk' }),
    task({ pic: 'kiki', status: 'Selesai', selesaiAt: WAKTU, title: 'beres' }),
    task({ pic: 'bilar', title: 'bukan milik' }),
  ];
  const h = I.pekerjaanSaya(data(tasks), 'kiki', HARI);
  const peta = Object.fromEntries(h.grup.map(g => [g.kunci, g.isi.map(x => x.t.title)]));
  assert.deepEqual(peta, {
    telat: ['telat'], hari: ['hari ini'], minggu: ['minggu'], nanti: ['nanti'],
    tunggu: ['tertahan', 'ditinjau'], bantu: ['bantu'],
  });
  assert.equal(h.grup.find(g => g.kunci === 'tunggu').isi[0].alasan, 'Tertahan: tunggu Tri');
  assert.equal(h.grup.find(g => g.kunci === 'tunggu').isi[1].alasan, 'Menunggu tinjauan Alya');
  assert.deepEqual(h.selesaiHariIni.map(t => t.title), ['beres']);
  const lead = I.pekerjaanSaya(data(tasks), 'alya', HARI);
  assert.deepEqual(lead.grup.find(g => g.kunci === 'tinjau').isi.map(x => x.t.title), ['ditinjau']);
});

test('papan: kolom Selesai hanya 7 hari terakhir; lingkup tim mengikuti Lead', () => {
  const lama = Date.UTC(2026, 8, 1);
  const tasks = [
    task({ pic: 'kiki', status: 'Selesai', selesaiAt: WAKTU, title: 'baru' }),
    task({ pic: 'kiki', status: 'Selesai', selesaiAt: lama, title: 'arsip' }),
    task({ pic: 'uma', status: 'Dikerjakan', title: 'tim lain' }),
  ];
  const kol = I.kolomPapan(data(tasks), { orang: I.lingkupOrang('alya', 'tim') }, HARI);
  assert.deepEqual(kol.map(k => [k.status, k.isi.map(t => t.title)]), [['Antre', []], ['Dikerjakan', []], ['Ditinjau', []], ['Selesai', ['baru']]]);
  assert.deepEqual(I.lingkupOrang('alya', 'tim'), ['alya', 'kiki', 'bilar']);
});

test('lingkup Task dari proyek: "Semua tim" hanya selagi disaring ke satu proyek (2.35.1)', () => {
  // Keluhan user: proyek menulis "2 terlambat", Task (Tim saya) menampilkan 0 karena keduanya tim lain.
  const tasks = [
    task({ id: 'T1', project: 'PRJ-1', pic: 'kiki', due: '2026-05-01', status: 'Dikerjakan', title: 'tim sendiri' }),
    task({ id: 'T2', project: 'PRJ-1', pic: 'uma', due: '2026-05-01', status: 'Dikerjakan', title: 'tim lain' }),
  ];
  const telat = orang => I.daftarTask(data(tasks), { orang, proyek: 'PRJ-1', fokus: 'telat', status: 'aktif' }, HARI).map(t => t.id);
  assert.deepEqual(telat(I.lingkupTask('alya', 'tim', 'PRJ-1')), ['T1'], 'Tim saya tetap tim sendiri');
  assert.deepEqual(telat(I.lingkupTask('alya', 'proyek', 'PRJ-1')), ['T1', 'T2'], 'Semua tim = angka di halaman proyek');
  assert.equal(I.lingkupTask('kiki', 'proyek', 'PRJ-1'), null, 'staff juga, karena halaman proyek terbuka bagi semua');
  assert.deepEqual(I.lingkupTask('alya', 'proyek', ''), ['alya', 'kiki', 'bilar'], 'tanpa saringan proyek jatuh ke bawaan peran');
});

test('lingkup per peran: Staff hanya Saya, Lead + Tim saya, Manager + Semua', () => {
  assert.deepEqual(['kiki', 'alya', 'nynda'].map(I.lingkupBoleh), [['saya'], ['saya', 'tim'], ['saya', 'tim', 'semua']]);
  assert.deepEqual(['kiki', 'alya', 'nynda'].map(I.lingkupAwal), ['saya', 'tim', 'semua']);
  assert.deepEqual(I.lingkupOrang('kiki', 'tim'), ['kiki'], 'staff: "tim" jatuh ke dirinya sendiri');
  assert.deepEqual(I.lingkupOrang('kiki', 'semua'), ['kiki']);
  assert.deepEqual(I.lingkupOrang('alya', 'semua'), ['alya', 'kiki', 'bilar'], 'Lead tak punya "semua": jatuh ke timnya');
  assert.deepEqual(I.lingkupOrang('nynda', 'tim'), ['nynda', 'ali', 'andika', 'alya', 'dhea'], 'tim Manager = para Lead');
  assert.equal(I.lingkupOrang('nynda', 'semua'), null, 'Manager: seluruh divisi');
  assert.equal(I.lingkupSah('alya', ''), 'tim');
  assert.equal(I.lingkupKom('kiki', 'tim'), 'terlibat');
});

test('tahap proyek dihitung dari task terbuka paling awal; perpindahannya tercatat', () => {
  const p = proyek({ stage: 'A' });
  const a = siap({ project: 'PRJ-1', stage: 'V', sub: 'DV1', pic: 'uma', status: 'Dikerjakan' });
  const b = siap({ project: 'PRJ-1', stage: 'I', sub: 'I1', pic: 'kiki' });
  const d = data([a, b], [p]);
  assert.equal(I.tahapDihitung(d, p), 'V');
  I.segarkanTahap(d, WAKTU, 'uma');
  assert.equal(p.stage, 'V');
  assert.deepEqual(p.history.map(h => [h.dari, h.ke]), [['A', 'V']]);
  I.terapkanAksi(d, a, 'ajukan', 'uma', WAKTU);
  I.terapkanAksi(d, a, 'setujui', 'andika', WAKTU);
  I.segarkanTahap(d, WAKTU + 1, 'andika');
  assert.equal(p.stage, 'I', 'Produksi tuntas → tahap ikut task terbuka berikutnya, tanpa klik Manager');
  assert.match(d.log[0].detail, /Produksi → Tayang/);
  b.status = 'Selesai';
  assert.equal(I.tahapDihitung(d, p), 'I', 'semua selesai → tahap terakhir yang dikerjakan');
  assert.equal(I.ringkasProyek(d, p, HARI).keadaan, 'sepi');
});

test('siklus ditutup task E12 yang disetujui; Manager memulai siklus berikutnya', () => {
  const p = proyek({ stage: 'E' });
  const e12 = siap({ project: 'PRJ-1', stage: 'E', sub: 'E12', pic: 'alya', status: 'Dikerjakan' });
  const d = data([e12], [p]);
  assert.equal(I.peninjau(e12), 'nynda', 'E12 bertanda Manager');
  assert.throws(() => I.mulaiSiklus(d, p, 'nynda', WAKTU), /penutupan proyeknya/);
  I.terapkanAksi(d, e12, 'ajukan', 'alya', WAKTU);
  I.terapkanAksi(d, e12, 'setujui', 'nynda', WAKTU);
  assert.deepEqual(I.antreKeputusan(d, HARI).map(x => x.id), ['PRJ-1']);
  assert.equal(I.ringkasProyek(d, p, HARI).keadaan, 'tunggu');
  assert.throws(() => I.mulaiSiklus(d, p, 'alya', WAKTU), /Hanya Manager/);
  I.mulaiSiklus(d, p, 'nynda', WAKTU);
  assert.deepEqual([p.stage, p.cycle, p.history[0].ke], ['A', 2, 'A']);
  assert.deepEqual(I.antreKeputusan(d, HARI), [], 'siklus baru belum ditutup');
  assert.equal(I.tahapDihitung(d, p), 'A', 'task siklus lama tak menentukan tahap siklus baru');
});

test('keadaan proyek: risiko kalau ada yang telat; ditahan tak masuk antrean keputusan', () => {
  const p = proyek();
  const d = data([task({ lane: 'proyek', project: 'PRJ-1', stage: 'V', due: '2026-10-01' })], [p]);
  assert.equal(I.ringkasProyek(d, p, HARI).keadaan, 'risiko');
  d.tasks[0].status = 'Selesai';
  I.setKeputusan(d, p, 'Hold', 'nynda', WAKTU);
  assert.equal(I.ringkasProyek(d, p, HARI).keadaan, 'ditahan');
  assert.deepEqual(I.antreKeputusan(d, HARI), []);
});

test('membuat task: sub-stage wajib & menentukan tahap; Lead untuk timnya atau Lead tim pemilik', () => {
  const p = proyek();
  const d = data([task({})], [p]);
  const t = I.taskBaru(d, { title: 'QC paket 4', project: 'PRJ-1', sub: 'E4', pic: 'kiki', due: '2026-10-09' }, 'alya', WAKTU, HARI);
  assert.deepEqual([t.id, t.lane, t.stage, t.sub, t.status, t.assignedBy], ['PRD-002', 'proyek', 'E', 'E4', 'Antre', 'alya']);
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', pic: 'kiki' }, 'alya', WAKTU, HARI), /Pilih jenis pekerjaan/);
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', sub: 'R1', pic: 'kiki' }, 'alya', WAKTU, HARI), /Pilih jenis pekerjaan proyek/);
  assert.throws(() => I.taskBaru(d, { title: 'x', sub: 'DV1', pic: 'kiki' }, 'alya', WAKTU, HARI), /jenis pekerjaan rutin/);
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', sub: 'E4', pic: 'uma' }, 'alya', WAKTU, HARI), /di luar tim/);
  const serah = I.taskBaru(d, { title: 'Produksi soal batch 2', project: 'PRJ-1', sub: 'DV1', pic: 'andika' }, 'alya', WAKTU, HARI);
  assert.equal(serah.pic, 'andika', 'Alya menyerahkan DV1 ke Andika, Lead tim pemiliknya');
  assert.equal(I.bolehBuatTask('kiki'), true, 'staff boleh menambah task (untuk dirinya)');
  const r = I.taskBaru(d, { title: 'Rekap fee guru', sub: 'R1', pic: 'nadya' }, 'nynda', WAKTU, HARI);
  assert.deepEqual([r.lane, r.stage, r.sub, r.kategori], ['rutin', '', 'R1', 'Rekap & administrasi']);
});

test('staff menambah task untuk dirinya: rutin, atau proyek di sub-stage timnya; Lead diberi tahu', () => {
  const d = data([], [proyek({ lead: '' })]);
  const r = I.taskBaru(d, { title: 'Show/hide harian', sub: 'R3', pic: 'kiki' }, 'kiki', WAKTU, HARI);
  assert.deepEqual([r.lane, r.pic, r.assignedBy], ['rutin', 'kiki', 'kiki']);
  const p = I.taskBaru(d, { title: 'Input revisi soal', project: 'PRJ-1', sub: 'DV8', pic: 'kiki' }, 'kiki', WAKTU + 1, HARI);
  assert.deepEqual([p.lane, p.stage, I.peninjau(p)], ['proyek', 'V', 'alya'], 'task proyek staff tetap ditinjau Lead-nya');
  assert.ok(I.taskBaru(d, { title: 'Revisi QC', project: 'PRJ-1', sub: 'E11', pic: 'kiki' }, 'kiki', WAKTU + 2, HARI), 'E11 milik siapa saja');
  assert.throws(() => I.taskBaru(d, { title: 'x', sub: 'R1', pic: 'bilar' }, 'kiki', WAKTU, HARI), /dirinya sendiri/);
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', sub: 'E1', pic: 'kiki' }, 'kiki', WAKTU, HARI), /tim lain/, 'E1 milik AK');
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', sub: 'D1', pic: 'kiki' }, 'kiki', WAKTU, HARI), /direview Manager/);
  assert.deepEqual(['R1', 'DV8', 'E1', 'D1', 'E11'].map(k => I.subBolehBagi('kiki', k)), [true, true, false, false, true]);
  assert.ok(['E1', 'D1', 'A1'].every(k => I.subBolehBagi('alya', k)), 'Lead tak dibatasi');
  // Staff boleh mengubah task buatannya sendiri, tapi tak bisa menyerahkannya ke orang lain.
  assert.ok(I.bolehUbahTask(p, 'kiki'));
  I.ubahTask(d, p, { title: 'Input revisi soal batch 2', due: '2026-10-12' }, 'kiki', WAKTU + 3);
  assert.equal(p.title, 'Input revisi soal batch 2');
  assert.throws(() => I.ubahTask(d, p, { pic: 'bilar' }, 'kiki', WAKTU), /di luar tim/);
  assert.throws(() => I.ubahTask(d, p, { sub: 'E1' }, 'kiki', WAKTU), /tim lain/);
  const dariLead = I.taskBaru(d, { title: 'QC web', project: 'PRJ-1', sub: 'E5', pic: 'kiki' }, 'alya', WAKTU + 4, HARI);
  assert.equal(I.bolehUbahTask(dariLead, 'kiki'), false, 'task dari Lead tetap diubah Lead');
  // Lead-nya diberi tahu; orang lain tidak. Task yang dibuat Lead untuk staff bukan "tambah".
  const tambah = me => I.notifikasi(d, me).filter(n => n.jenis === 'tambah').map(n => n.task);
  assert.deepEqual(tambah('alya').sort(), [r.id, p.id, d.tasks.find(t => t.sub === 'E11').id].sort());
  assert.deepEqual(tambah('andika'), []);
  assert.deepEqual(tambah('nynda'), []);
});

test('ubah task: PIC Lead dan staff bisa diganti, sub-stage menentukan tahap, batas PIC & jalur', () => {
  const t = task({ lane: 'proyek', project: 'PRJ-1', stage: 'V', sub: 'DV8', pic: 'alya', assignedBy: 'andika' });
  const d = data([t], [proyek({ lead: '' })]);
  const antrean = I.pekerjaanSaya(d, 'alya', HARI).grup.find(g => g.kunci === 'antrean');
  assert.equal(antrean.isi.length, 1);
  assert.match(antrean.judul + ' ' + antrean.isi[0].alasan, /siap dibagi.*task turunan/);
  I.ubahTask(d, t, { pic: 'kiki' }, 'alya', WAKTU);
  assert.equal(t.pic, 'kiki', 'Lead bisa menyerahkan task ke staff');
  I.ubahTask(d, t, { pic: 'bilar' }, 'nynda', WAKTU);
  assert.equal(t.pic, 'bilar', 'Manager bisa mengganti PIC dalam tim');
  assert.throws(() => I.ubahTask(d, t, { pic: 'uma' }, 'alya', WAKTU), /di luar tim/);
  assert.throws(() => I.ubahTask(d, t, { sub: 'R3' }, 'alya', WAKTU), /jenis pekerjaan proyek/);
  assert.throws(() => I.ubahTask(d, t, { title: ' ' }, 'alya', WAKTU), /Judul/);
  I.ubahTask(d, t, { sub: 'I1' }, 'alya', WAKTU);
  assert.deepEqual([t.sub, t.stage], ['I1', 'I']);
  assert.throws(() => I.ubahTask(d, t, { title: 'x' }, 'kiki', WAKTU), /Hanya Lead atau Manager/);

  const lepas = task({ sub: 'A2', kategori: 'RnD', pic: 'uma', assignedBy: 'andika' });
  d.tasks.push(lepas);
  I.ubahTask(d, lepas, { title: 'Riset kompetitor' }, 'andika', WAKTU);
  assert.equal(lepas.sub, 'A2', 'kode ADDIE task lepas warisan v1 boleh tetap');
  assert.throws(() => I.ubahTask(d, lepas, { sub: 'A3' }, 'andika', WAKTU), /jenis pekerjaan rutin/);
  I.ubahTask(d, lepas, { sub: 'R2' }, 'andika', WAKTU);
  assert.deepEqual([I.jenisJalur(lepas), lepas.kategori], ['rutin', 'Report berkala']);
  assert.deepEqual(I.cari(d, 'r2').map(x => x.id), [lepas.id], 'kode sub-stage ikut dicari');
});

test('notifikasi: task baru, siap, tinjauan, disetujui, task turunan, serah, komentar, dikembalikan, siklus selesai', () => {
  const d = data([], [proyek({ lead: '' })]);
  const dv1 = I.taskBaru(d, { title: 'DV1 soal', project: 'PRJ-1', sub: 'DV1', pic: 'uma' }, 'andika', WAKTU, HARI);
  const i1 = I.taskBaru(d, { title: 'I1 generate', project: 'PRJ-1', sub: 'I1', pic: 'alya' }, 'andika', WAKTU + 1, HARI);
  I.aturTunggu(d, i1, { tunggu: [dv1.id] }, 'alya', WAKTU + 1);   // serah-terima: LNA menunggu soal dari RAD
  const jenis = me => I.notifikasi(d, me).map(n => `${n.jenis}:${n.task}`);
  assert.deepEqual(jenis('uma'), [`baru:${dv1.id}`]);
  assert.deepEqual(jenis('alya'), [`baru:${i1.id}`]);
  assert.deepEqual(jenis('andika'), [], 'pembuatnya sendiri tak diberi tahu');

  Object.assign(dv1, { output: 'Soal', evidence: [{ id: 'e1', label: 'Bukti', url: 'https://contoh.id/b' }] });
  I.terapkanAksi(d, dv1, 'mulai', 'uma', WAKTU + 2);
  I.terapkanAksi(d, dv1, 'ajukan', 'uma', WAKTU + 3);
  assert.deepEqual(jenis('andika'), [`tinjau:${dv1.id}`]);
  I.terapkanAksi(d, dv1, 'setujui', 'andika', WAKTU + 4);
  assert.deepEqual(jenis('andika'), [], 'sudah ditinjau: tak lagi ditagih');
  assert.equal(jenis('uma')[0], `setuju:${dv1.id}`);
  assert.equal(jenis('alya')[0], `siap:${i1.id}`, 'yang ditunggu tuntas: langkah LNA masuk antrean Alya');

  const anak = I.taskAnak(d, i1, { title: 'Generate paket 1–5', pic: 'kiki' }, 'alya', WAKTU + 5, HARI);
  assert.deepEqual(jenis('kiki'), [`baru:${anak.id}`], 'task turunan dibuat untuk Kiki');
  assert.ok(!jenis('ali').length, 'nama mirip (Ali / Alya) tak tertukar');
  I.ubahTask(d, anak, { pic: 'bilar' }, 'alya', WAKTU + 5);
  assert.equal(jenis('bilar')[0], `serah:${anak.id}`, 'task turunan boleh pindah ke staff lain di tim yang sama');
  I.ubahTask(d, anak, { pic: 'kiki' }, 'alya', WAKTU + 5);

  anak.comments.push({ id: 'k1', author: 'alya', text: 'Cek kisi-kisi dulu', at: WAKTU + 6 });
  assert.deepEqual(I.notifikasi(d, 'kiki')[0], {
    id: 'komentar-k1', jenis: 'komentar', ruang: `task:${anak.id}`, pesan: 'k1', task: anak.id, proyek: '', at: WAKTU + 6, oleh: 'alya', teks: 'Cek kisi-kisi dulu',
  });
  assert.ok(!jenis('alya').some(x => x.startsWith('komentar')), 'komentar sendiri tak jadi notifikasi');

  Object.assign(anak, { output: 'Input', evidence: [{ id: 'e2', label: 'Bukti', url: 'https://contoh.id/c' }] });
  I.terapkanAksi(d, anak, 'mulai', 'kiki', WAKTU + 7);
  I.terapkanAksi(d, anak, 'ajukan', 'kiki', WAKTU + 8);
  assert.equal(jenis('alya')[0], `tinjau:${anak.id}`, 'task turunan ditinjau Lead yang membaginya');
  I.terapkanAksi(d, anak, 'kembalikan', 'alya', WAKTU + 9, 'Urutan soal tertukar');
  assert.equal(I.notifikasi(d, 'kiki')[0].jenis, 'kembali');
  assert.equal(I.notifikasi(d, 'kiki')[0].teks, 'Urutan soal tertukar');

  const e12 = siap({ project: 'PRJ-1', stage: 'E', sub: 'E12', pic: 'alya', status: 'Ditinjau' });
  d.tasks.push(e12);
  I.terapkanAksi(d, e12, 'setujui', 'nynda', WAKTU + 10);
  assert.deepEqual(I.notifikasi(d, 'nynda').filter(n => n.jenis === 'siklus').map(n => n.proyek), ['PRJ-1'], 'Manager: siklus selesai, perlu keputusan');
});

test('ADDIE per tim: fase tiap tim berurutan; tim lain hanya menunggu gerbang Manager; E12 menutup siklus', () => {
  const d = data([], [proyek({ lead: '' })]);
  const baru = (sub, pic, me = 'nynda', deps = []) => I.taskBaru(d, { title: sub + ' uji', project: 'PRJ-1', sub, pic, deps }, me, WAKTU, HARI);
  const a1 = baru('A1', 'nynda');
  const a2 = baru('A2', 'uma', 'andika');
  const dv1 = baru('DV1', 'uma', 'andika');
  const dv8 = baru('DV8', 'alya', 'nynda', [dv1.id]);
  const i1 = baru('I1', 'alya');
  const i6 = baru('I6', 'dhea');
  const perId = () => I.indeks(d);
  const tunggu = t => I.depsBelum(t, perId()).map(x => x.id).sort();
  const jenis = t => I.ditunggu(t, perId()).map(x => `${x.jenis}:${x.t.sub}`).sort();
  assert.deepEqual([dv8.tunggu, dv8.lepasFase], [[], false], 'task baru tanpa urutan yang diatur');
  assert.deepEqual([tunggu(a1), tunggu(a2)], [[], []], 'Riset jalan bersamaan, termasuk gerbang Manager');
  assert.deepEqual(jenis(dv1), ['fase:A2', 'gerbang:A1'], 'Produksi RAD menunggu Riset RAD dan gerbang Manager');
  assert.deepEqual(jenis(dv8), ['gerbang:A1'], 'LNA tak menunggu RAD; deps ke DV1 hanya catatan');
  assert.deepEqual(jenis(i1), ['fase:DV8', 'gerbang:A1']);
  assert.deepEqual(jenis(i6), ['gerbang:A1'], 'CLO menjalankan fasenya sendiri');
  assert.equal(I.alasanTunggu(dv1, perId()), `Menunggu persetujuan Manager: ${a1.id} "A1 uji" (MG · Nynda) dan 1 task lain`);
  assert.equal(I.tungguSingkat(dv1, perId()), 'Menunggu persetujuan Manager');
  assert.equal(I.labelKeadaan(dv8, perId()), 'Menunggu');
  const menahan = id => I.laporan(d, HARI).perOrang.find(o => o.id === id).menahan;
  assert.equal(menahan('uma'), 1, 'A2 hanya menahan RAD');
  assert.deepEqual(I.faseTim(d, d.projects[0], perId(), HARI).map(f => [I.singkatTim(f.kode), f.fase, f.total, f.menunggu]),
    [['DAE', '', 0, 0], ['RAD', 'A', 2, 1], ['LNA', 'V', 2, 2], ['CLO', 'I', 1, 1]], 'tab tim urut DAE · RAD · LNA · CLO');
  assert.deepEqual(I.gerbangProyek(d, d.projects[0]).map(t => t.id), [a1.id]);

  Object.assign(a1, { status: 'Selesai', selesaiAt: WAKTU + 1 });
  assert.deepEqual([tunggu(dv8), tunggu(i6)], [[], []], 'gerbang lolos: LNA dan CLO mulai tanpa menunggu Riset RAD');
  assert.equal(I.alasanTunggu(dv1, perId()), `Menunggu Riset RAD selesai: ${a2.id} "A2 uji" (RAD · Uma)`);
  I.terapkanAksi(d, dv8, 'mulai', 'alya', WAKTU + 2);
  assert.equal(I.alasanTunggu(i1, perId()), `Menunggu Produksi LNA selesai: ${dv8.id} "DV8 uji" (LNA · Alya)`);
  assert.equal(I.tungguSingkat(i1, perId()), 'Menunggu Produksi LNA');
  const ajukan = I.aksiUntuk(siap({ id: 'PRD-900', project: 'PRJ-1', stage: 'I', sub: 'I4', pic: 'kiki', status: 'Dikerjakan' }), 'kiki', perId()).find(a => a.kunci === 'ajukan');
  assert.equal(ajukan.alasan, 'Lengkapi dulu: task yang ditunggu sudah diajukan, tertahan, atau selesai');

  // Siklus lain tak ditunggu; task rutin tetap memakai deps-nya.
  const siklus2 = task({ id: 'PRD-901', lane: 'proyek', project: 'PRJ-1', stage: 'V', sub: 'DV1', pic: 'uma', cycle: 2 });
  const rutin = task({ id: 'PRD-902', sub: 'R3', pic: 'kiki', deps: [dv1.id] });
  d.tasks.push(siklus2, rutin);
  assert.deepEqual([tunggu(siklus2), tunggu(rutin)], [[], [dv1.id]]);
  assert.equal(I.tungguSingkat(rutin, perId()), 'Menunggu ' + dv1.id);

  // E12 menutup siklus: menunggu semua task lain di siklusnya, juga yang setahap; task turunannya tak menutup siklus.
  const e1 = baru('E1', 'andika');
  const e12 = baru('E12', 'alya');
  assert.ok(tunggu(e12).includes(e1.id) && !tunggu(e1).includes(e12.id), 'E12 menunggu E1 walau setahap');
  assert.equal(I.alasanTunggu(e12, perId()), `Menunggu semua task lain di siklus ini selesai (${tunggu(e12).length} lagi)`);
  assert.deepEqual(I.gerbangProyek(d, d.projects[0]).map(t => t.sub).sort(), ['A1', 'E12']);
  const anakE12 = I.taskAnak(d, e12, { title: 'Rekap penutupan', pic: 'kiki' }, 'alya', WAKTU + 3, HARI);
  assert.ok(!tunggu(e12).includes(anakE12.id) && !tunggu(anakE12).includes(e12.id), 'induk dan anak E12 tak saling menunggu');
  Object.assign(anakE12, { status: 'Selesai', selesaiAt: WAKTU + 4 });
  assert.equal(I.siklusTutup(d, d.projects[0]), false, 'task turunan E12 tak menutup siklus');
});

test('aturTunggu: Lead tim mengatur siapa yang ditunggu task timnya; urutan yang saling menunggu ditolak', () => {
  const d = data([], [proyek({ lead: '' }), proyek({ id: 'PRJ-2', lead: '' })]);
  const baru = (sub, pic, project = 'PRJ-1') => I.taskBaru(d, { title: sub + ' uji', project, sub, pic }, 'nynda', WAKTU, HARI);
  const dv1 = baru('DV1', 'andika');
  const dv8 = baru('DV8', 'alya');
  const i1 = baru('I1', 'alya');
  const e4 = baru('E4', 'alya');
  const e12 = baru('E12', 'nynda');
  const lain = baru('DV1', 'andika', 'PRJ-2');
  const perId = () => I.indeks(d);
  const jenis = t => I.ditunggu(t, perId()).map(x => `${x.jenis}:${x.t.sub}`).sort();

  assert.deepEqual(['alya', 'nynda', 'andika', 'kiki'].map(me => I.bolehAturTunggu(dv8, me, perId())), [true, true, false, false],
    'Lead tim pemilik task, atau Manager');
  assert.equal(I.bolehAturTunggu(e12, 'nynda', perId()), false, 'E12 selalu menunggu semua task lain');
  assert.throws(() => I.aturTunggu(d, dv8, { tunggu: [dv1.id] }, 'andika', WAKTU), /Lead tim pemilik task ini, atau Manager/);

  // Serah-terima lintas tim: input LNA menunggu produksi soal RAD. Lewat AKSI_DATA, seperti dari RPC.
  I.AKSI_DATA.aturTunggu(d, { task: dv8.id, tunggu: [dv1.id] }, 'alya', WAKTU + 1);
  assert.deepEqual([dv8.tunggu, dv8.lepasFase, dv8.updatedAt], [[dv1.id], false, WAKTU + 1]);
  assert.deepEqual(jenis(dv8), ['atur:DV1']);
  assert.equal(I.alasanTunggu(dv8, perId()), `Menunggu ${dv1.id} "DV1 uji" (RAD · Andika)`);
  assert.equal(I.tungguSingkat(dv8, perId()), `Menunggu RAD · ${dv1.id}`);
  assert.equal(d.log[0].detail, `Urutan tunggu diatur: ikut urutan LNA, menunggu ${dv1.id}`);

  // Setim ke fase lebih lambat: I1 yang menunggu QC berdiri di Evaluation, jadi E4 tak balik menunggunya.
  I.aturTunggu(d, i1, { tunggu: [e4.id] }, 'alya', WAKTU + 2);
  assert.deepEqual(jenis(i1), ['atur:E4', 'fase:DV8']);
  assert.deepEqual(jenis(e4), ['fase:DV8']);
  I.aturTunggu(d, i1, { tunggu: [], lepasFase: true }, 'alya', WAKTU + 3);
  assert.deepEqual(jenis(i1), [], 'lepas dari urutan LNA: tak menunggu DV8');
  assert.equal(d.log[0].detail, 'Urutan tunggu diatur: lepas dari urutan LNA');
  assert.deepEqual(jenis(e4), ['fase:DV8', 'fase:I1']);

  // Saling menunggu ditolak dan tak mengubah apa pun: DV1 → E4 → (fase) DV8 → DV1.
  assert.throws(() => I.aturTunggu(d, dv1, { tunggu: [e4.id] }, 'andika', WAKTU + 4),
    new RegExp(`saling menunggu: ${dv1.id} → ${e4.id} → ${dv8.id} → ${dv1.id}\\. Ubah salah satunya`));
  assert.deepEqual([dv1.tunggu, dv1.updatedAt], [[], WAKTU]);

  for (const [pilih, pola] of [
    [[lain.id], /bukan task lain di proyek dan siklus yang sama/],
    [[i1.id], /bukan task lain/],
    [[e12.id], /Penutupan proyek dikerjakan paling akhir/],
    [['PRD-999'], /bukan task lain/],
  ]) assert.throws(() => I.aturTunggu(d, i1, { tunggu: pilih }, 'alya', WAKTU), pola, pilih.join());
  const anak = I.taskAnak(d, dv1, { title: 'Soal 1–10', pic: 'uma' }, 'andika', WAKTU + 5, HARI);
  assert.throws(() => I.aturTunggu(d, i1, { tunggu: [anak.id] }, 'alya', WAKTU), new RegExp(`task turunan: pilih induknya, ${dv1.id}`));
  assert.equal(I.bolehAturTunggu(anak, 'andika', perId()), false, 'task turunan mengikuti induknya');
  assert.throws(() => I.aturTunggu(d, anak, { tunggu: [] }, 'andika', WAKTU), /Task turunan mengikuti urutan induknya/);
  assert.ok(I.ditunggu(dv8, perId()).every(x => x.t !== anak), 'yang menunggu induk tak ikut menunggu turunannya satu per satu');

  // Gerbang Manager yang menunggu riset RAD: memindah riset itu ke Development akan saling mengunci.
  const a1 = baru('A1', 'nynda');
  const a2 = baru('A2', 'andika');
  I.aturTunggu(d, a1, { tunggu: [a2.id] }, 'nynda', WAKTU + 6);
  assert.throws(() => I.ubahTask(d, a2, { sub: 'DV2' }, 'nynda', WAKTU + 7), /Perubahan ini membuat task saling menunggu/);
  assert.deepEqual([a2.sub, a2.stage], ['A2', 'A'], 'dikembalikan');

  // Data real: perintah yang sama dijalankan server; perubahannya hanya baris task itu.
  const sebelum = JSON.parse(JSON.stringify(d));
  const r = I.jalankanPerintah(d, { aksi: 'aturTunggu', isi: { task: e4.id, tunggu: [dv1.id] }, oleh: 'alya', at: WAKTU + 8, hari: HARI });
  assert.equal(r.ok, true, r.galat);
  assert.deepEqual(I.bedaData(sebelum, d).tasks.pasang.map(t => [t.id, t.tunggu, t.lepasFase]), [[e4.id, [dv1.id], false]]);

  // Putaran yang lolos dari pemeriksaan (mis. tab diubah manual) tetap terlihat di halaman proyek.
  assert.deepEqual(I.putaranProyek(d, d.projects[0]), []);
  dv1.tunggu = [e4.id];
  assert.deepEqual(I.putaranProyek(d, d.projects[0]).map(k => k.slice().sort()), [[dv1.id, dv8.id, e4.id].sort()]);
});

test('task turunan: Lead membagi task-nya ke staff tim; anak ditinjau Lead itu, induk menunggu turunannya', () => {
  const d = data([], [proyek({ lead: '' }), proyek({ id: 'PRJ-2', lead: '' })]);
  const induk = I.taskBaru(d, { title: 'DV1 soal', project: 'PRJ-1', sub: 'DV1', pic: 'andika', priority: 'High' }, 'nynda', WAKTU, HARI);
  assert.deepEqual(['andika', 'nynda', 'uma', 'alya'].map(me => I.bolehBuatAnak(induk, me)), [true, false, false, false], 'hanya Lead yang memegangnya');
  const anak = I.taskAnak(d, induk, { title: 'Soal Fisika 1–20', pic: 'uma', due: '2026-10-12' }, 'andika', WAKTU + 1, HARI);
  assert.deepEqual([anak.induk, anak.project, anak.sub, anak.stage, anak.cycle, anak.pic, anak.assignedBy, anak.priority, anak.due],
    [induk.id, 'PRJ-1', 'DV1', 'V', 1, 'uma', 'andika', 'High', '2026-10-12']);
  assert.equal(induk.status, 'Dikerjakan', 'induk yang antre ikut mulai begitu dibagi');
  assert.deepEqual(I.anakTask(I.indeks(d), induk.id).map(x => x.id), [anak.id]);
  assert.deepEqual([I.peninjau(anak), I.peninjau(induk)], ['andika', 'nynda']);
  const e1 = I.taskBaru(d, { title: 'E1 QC', project: 'PRJ-1', sub: 'E1', pic: 'andika' }, 'nynda', WAKTU, HARI);
  assert.equal(I.peninjau(I.taskAnak(d, e1, { title: 'QC paket 1', pic: 'tri' }, 'andika', WAKTU + 1, HARI)), 'andika');
  assert.equal(e1.status, 'Antre', 'induk yang masih menunggu tahap sebelumnya tetap antre');
  const a1 = I.taskBaru(d, { title: 'A1 intake', project: 'PRJ-2', sub: 'A1', pic: 'andika' }, 'nynda', WAKTU, HARI);
  assert.equal(I.peninjau(a1), 'nynda');
  assert.equal(I.peninjau(I.taskAnak(d, a1, { title: 'Rekap request', pic: 'wildan' }, 'andika', WAKTU + 1, HARI)), 'andika',
    'anak di sub-stage bertanda Manager pun ditinjau Lead yang membaginya');
  assert.ok(!I.bolehBuatAnak(anak, 'andika'), 'task turunan tak beranak lagi');
  assert.throws(() => I.taskAnak(d, induk, { title: 'x', pic: 'kiki' }, 'andika', WAKTU + 2, HARI), /Tulis catatan/, 'PIC tim lain perlu catatan (2.56.0)');
  assert.throws(() => I.taskAnak(d, induk, { title: 'x', pic: 'kiki' }, 'alya', WAKTU + 2, HARI), /Lead yang memegang task itu atau Lead tim pemiliknya/);

  // Induk baru bisa diajukan setelah semua turunannya selesai.
  Object.assign(induk, { output: 'Soal', evidence: [{ id: 'e1', label: 'Bukti', url: 'https://contoh.id/b' }] });
  const ajukan = () => I.aksiUntuk(induk, 'andika', I.indeks(d)).find(a => a.kunci === 'ajukan');
  assert.equal(ajukan().alasan, 'Lengkapi dulu: semua task turunan selesai (0/1)');
  Object.assign(anak, { output: 'Soal 1–20', evidence: [{ id: 'e2', label: 'Bukti', url: 'https://contoh.id/c' }] });
  I.terapkanAksi(d, anak, 'mulai', 'uma', WAKTU + 3);
  I.terapkanAksi(d, anak, 'ajukan', 'uma', WAKTU + 4);
  assert.throws(() => I.terapkanAksi(d, anak, 'setujui', 'alya', WAKTU + 5));
  I.terapkanAksi(d, anak, 'setujui', 'andika', WAKTU + 5);
  assert.equal(ajukan().nonaktif, false);

  // PIC induk dan turunan bisa diganti dalam tim pembaginya; tahap keduanya tetap.
  assert.throws(() => I.ubahTask(d, anak, { pic: 'kiki' }, 'nynda', WAKTU + 6), /Tulis catatan/, 'PIC tim lain perlu catatan (2.56.0)');
  I.ubahTask(d, anak, { pic: 'tri' }, 'andika', WAKTU + 6);
  assert.throws(() => I.ubahTask(d, induk, { pic: 'alya' }, 'nynda', WAKTU + 7), /sudah dibagi/);
  assert.throws(() => I.ubahTask(d, anak, { sub: 'E1' }, 'andika', WAKTU + 7), /tetap di kelompok Produksi/);
  assert.throws(() => I.ubahTask(d, induk, { sub: 'E1' }, 'andika', WAKTU + 7), /tetap di kelompok Produksi/);
  // Form Tambah dengan task induk memakai aturan yang sama.
  const lain = I.taskBaru(d, { title: 'Soal Kimia', project: 'PRJ-1', sub: 'DV2', pic: 'wildan', induk: induk.id }, 'andika', WAKTU + 8, HARI);
  assert.equal(lain.induk, induk.id);
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', sub: 'E1', pic: 'wildan', induk: induk.id }, 'andika', WAKTU + 9, HARI), /kelompok yang sama/);
  // Task turunan rutin: Lead menandai induknya selesai setelah turunannya beres.
  const r = I.taskBaru(d, { title: 'Show/hide harian', sub: 'R3', pic: 'alya' }, 'alya', WAKTU, HARI);
  const ra = I.taskAnak(d, r, { title: 'Show/hide Senin', pic: 'kiki' }, 'alya', WAKTU + 1, HARI);
  assert.equal(I.peninjau(ra), null, 'jalur rutin tanpa tinjauan');
  assert.equal(I.aksiUntuk(r, 'alya', I.indeks(d)).find(a => a.kunci === 'selesai').alasan, 'Selesaikan dulu task turunannya: ' + ra.id);

  // 2.21.0: Lead boleh memegang turunannya sendiri; turunan itu tak ditinjau lagi (induknya tetap ke Manager).
  const sendiri = I.taskAnak(d, induk, { title: 'Cek akhir soal', pic: 'andika' }, 'andika', WAKTU + 10, HARI);
  assert.deepEqual([sendiri.pic, sendiri.induk, I.peninjau(sendiri), I.peninjau(induk)], ['andika', induk.id, null, 'nynda']);
  Object.assign(sendiri, { output: 'Soal dicek', evidence: [{ id: 'e9', label: 'Bukti', url: 'https://contoh.id/e' }] });
  I.terapkanAksi(d, sendiri, 'mulai', 'andika', WAKTU + 11);
  assert.deepEqual(I.aksiUntuk(sendiri, 'andika', I.indeks(d)).filter(a => a.utama).map(a => a.kunci), ['selesai'], 'langsung ditandai selesai');
  I.ubahTask(d, anak, { pic: 'andika' }, 'andika', WAKTU + 12);
  assert.equal(anak.pic, 'andika', 'turunan staff boleh diambil Lead-nya');
  assert.throws(() => I.taskAnak(d, induk, { title: 'x', pic: 'alya' }, 'andika', WAKTU + 13, HARI), /Tulis catatan/, 'Lead tim lain juga (2.56.0)');
  // Lead tanpa staff pun bisa memecah task-nya untuk dirinya sendiri.
  I.aturOrang([{ id: 'dhea', nama: 'Dhea', pendek: 'Dhea', peran: 'lead', tim: 'CO', lead: 'nynda', aktif: true },
    { id: 'nadya', nama: 'Nadya', pendek: 'Nadya', peran: 'staff', lead: 'dhea', aktif: false },
    { id: 'bagas', nama: 'Bagas', pendek: 'Bagas', peran: 'staff', lead: 'dhea', aktif: false }]);
  try {
    assert.deepEqual(I.timDari('dhea'), []);
    const dv3 = I.taskBaru(d, { title: 'DV3 materi', project: 'PRJ-1', sub: 'DV3', pic: 'dhea' }, 'nynda', WAKTU, HARI);
    assert.equal(I.bolehBuatAnak(dv3, 'dhea'), true);
    assert.equal(I.taskAnak(d, dv3, { title: 'Bab 1', pic: 'dhea' }, 'dhea', WAKTU + 14, HARI).pic, 'dhea');
  } finally { I.aturOrang([]); }
});

test('ceklis pengerjaan (dulu sub-task): PIC, Lead-nya, atau Manager menambah, mengubah, dan menghapus; butirnya milik PIC task (2.29.0)', () => {
  const t = task({ lane: 'proyek', pic: 'kiki', status: 'Dikerjakan' });
  const d = data([t]);
  const s = I.tambahSubtask(d, t, { title: ' Cek urutan soal ', pic: 'kiki' }, 'kiki', WAKTU);
  assert.deepEqual([s.title, s.pic, s.done, t.subtasks.length], ['Cek urutan soal', 'kiki', false, 1]);
  assert.throws(() => I.tambahSubtask(d, t, { title: ' ' }, 'kiki', WAKTU), /wajib/);
  assert.throws(() => I.tambahSubtask(d, t, { title: 'x' }, 'uma', WAKTU), /Hanya PIC/);
  assert.equal(I.tambahSubtask(d, t, { title: 'Cek kunci', pic: 'bilar' }, 'alya', WAKTU).pic, 'kiki', 'PIC isian diabaikan: butir ceklis milik PIC task');
  I.ubahSubtask(d, t, s.id, { title: 'Cek urutan & kunci', pic: 'bilar' }, 'alya', WAKTU + 1);
  assert.deepEqual([s.title, s.pic], ['Cek urutan & kunci', 'kiki']);
  assert.match(d.log[0].detail, /Cek urutan soal → Cek urutan & kunci/);
  I.hapusSubtask(d, t, t.subtasks[1].id, 'alya', WAKTU + 1);
  assert.throws(() => I.ubahSubtask(d, t, 'tak-ada', { title: 'x' }, 'kiki', WAKTU), /tidak ditemukan/);
  assert.throws(() => I.hapusSubtask(d, t, s.id, 'uma', WAKTU), /Hanya PIC/);
  // Mencentang: PIC task, Lead-nya, atau Manager; butir tak lagi punya PIC sendiri.
  s.pic = 'uma';   // data lama dengan PIC butir lain
  assert.throws(() => I.centangSubtask(d, t, s.id, true, 'uma', WAKTU), /Hanya PIC task, Lead-nya, atau Manager/);
  assert.equal(I.centangSubtask(d, t, s.id, true, 'kiki', WAKTU).done, true);
  I.hapusSubtask(d, t, s.id, 'nynda', WAKTU + 2);
  assert.equal(t.subtasks.length, 0);
  assert.match(d.log[0].detail, /Ceklis dihapus: Cek urutan & kunci/);
});

test('ceklis pengerjaan: tautan opsional (2.24.0), dirapikan dan diperiksa; bisa ditambah, diganti, dan dihapus', () => {
  const t = task({ lane: 'proyek', pic: 'kiki', status: 'Dikerjakan' });
  const d = data([t]);
  const tanpa = I.tambahSubtask(d, t, { title: 'Tanpa tautan' }, 'kiki', WAKTU);
  assert.equal(tanpa.link, '');
  const s = I.tambahSubtask(d, t, { title: 'Cek soal', link: ' docs.google.com/document/d/abc ' }, 'kiki', WAKTU + 1);
  assert.equal(s.link, 'https://docs.google.com/document/d/abc', 'https:// ditambahkan sendiri');
  assert.throws(() => I.tambahSubtask(d, t, { title: 'x', link: 'javascript:alert(1)' }, 'kiki', WAKTU), /Tautan butir ceklis tidak valid/);
  assert.throws(() => I.tambahSubtask(d, t, { title: 'x', link: 'bukan tautan' }, 'kiki', WAKTU), /tidak valid/);
  assert.throws(() => I.tambahSubtask(d, t, { title: 'x', link: 'https://a.co/' + 'x'.repeat(2000) }, 'kiki', WAKTU), /paling panjang 2000/);
  // Mengubah judul saja tak menyentuh tautannya.
  I.ubahSubtask(d, t, s.id, { title: 'Cek soal bab 1' }, 'kiki', WAKTU + 2);
  assert.equal(s.link, 'https://docs.google.com/document/d/abc');
  assert.doesNotMatch(d.log[0].detail, /tautan/);
  I.ubahSubtask(d, t, s.id, { title: 'Cek soal bab 1', link: 'https://drive.google.com/x' }, 'kiki', WAKTU + 3);
  assert.equal(s.link, 'https://drive.google.com/x');
  assert.match(d.log[0].detail, /tautan diganti$/);
  I.ubahSubtask(d, t, s.id, { title: 'Cek soal bab 1', link: '' }, 'alya', WAKTU + 4);
  assert.equal(s.link, '');
  assert.match(d.log[0].detail, /tautan dihapus$/);
  I.ubahSubtask(d, t, tanpa.id, { title: 'Tanpa tautan', link: 'https://drive.google.com/y' }, 'kiki', WAKTU + 5);
  assert.match(d.log[0].detail, /tautan ditambah$/);
});

test('antrean tim: langkah yang sudah dibagi ke task turunan tak lagi "siap dibagi"', () => {
  const d = data([], [proyek({ lead: '' })]);
  const dv = I.taskBaru(d, { title: 'DV8 input', project: 'PRJ-1', sub: 'DV8', pic: 'kiki' }, 'alya', WAKTU, HARI);
  const i1 = I.taskBaru(d, { title: 'I1 generate', project: 'PRJ-1', sub: 'I1', pic: 'alya' }, 'nynda', WAKTU, HARI);
  I.taskAnak(d, i1, { title: 'Generate 1–5', pic: 'kiki' }, 'alya', WAKTU + 1, HARI);
  assert.equal(i1.status, 'Antre', 'dibagi selagi menunggu Produksi: tetap antre');
  Object.assign(dv, { status: 'Selesai', selesaiAt: WAKTU + 2 });
  const grup = I.pekerjaanSaya(d, 'alya', HARI).grup;
  assert.equal(grup.find(g => g.kunci === 'antrean'), undefined, 'sudah dibagi, bukan antrean');
  assert.ok(grup.some(g => g.isi.some(x => x.t === i1)), 'tetap tampil di Hari Ini Alya');
});

test('task turunan tak dibuka lagi selagi induknya ditinjau atau sudah selesai', () => {
  const d = data([], [proyek({ lead: '' })]);
  const induk = I.taskBaru(d, { title: 'DV1 soal', project: 'PRJ-1', sub: 'DV1', pic: 'andika' }, 'nynda', WAKTU, HARI);
  const anak = I.taskAnak(d, induk, { title: 'Soal 1–20', pic: 'uma' }, 'andika', WAKTU + 1, HARI);
  for (const t of [anak, induk]) Object.assign(t, { output: 'Hasil', evidence: [{ id: 'e' + t.id, label: 'Bukti', url: 'https://contoh.id/' + t.id }] });
  I.terapkanAksi(d, anak, 'mulai', 'uma', WAKTU + 2);
  I.terapkanAksi(d, anak, 'ajukan', 'uma', WAKTU + 3);
  I.terapkanAksi(d, anak, 'setujui', 'andika', WAKTU + 4);
  I.terapkanAksi(d, induk, 'ajukan', 'andika', WAKTU + 5);
  const buka = () => I.aksiUntuk(anak, 'andika', I.indeks(d)).find(a => a.kunci === 'buka');
  assert.equal(buka().alasan, `Induknya ${induk.id} sedang ditinjau: buka kembali atau kembalikan induknya dulu.`);
  assert.throws(() => I.terapkanAksi(d, anak, 'buka', 'andika', WAKTU + 6), /sedang ditinjau/);
  I.terapkanAksi(d, induk, 'setujui', 'nynda', WAKTU + 7);
  assert.match(buka().alasan, /sudah selesai/);
  I.terapkanAksi(d, induk, 'buka', 'nynda', WAKTU + 8);
  assert.equal(buka().nonaktif, false);
  I.terapkanAksi(d, anak, 'buka', 'andika', WAKTU + 9);
  assert.equal(anak.status, 'Dikerjakan');
  assert.equal(I.aksiUntuk(induk, 'andika', I.indeks(d)).find(a => a.kunci === 'ajukan').alasan, 'Lengkapi dulu: semua task turunan selesai (0/1)');
});

test('link favorit dan catatan yang disematkan: hanya milik sendiri', () => {
  const d = data([]);
  const l = I.simpanLink(d, 'kiki', { url: 'docs.google.com/spreadsheets/d/x' }, '', WAKTU);
  assert.equal(l.title, 'Google Sheets', 'judul terisi sendiri dari alamatnya');
  I.tandaiLink(d, 'kiki', l.id, true);
  assert.equal(l.favorit, true);
  assert.throws(() => I.tandaiLink(d, 'uma', l.id, false), /bukan milik Anda/);
  const n = I.simpanCatatan(d, 'kiki', { title: 'Rapat', body: 'Agenda' }, '', WAKTU);
  assert.deepEqual([n.createdAt, n.pin], [WAKTU, false]);
  I.sematkanCatatan(d, 'kiki', n.id, true);
  I.simpanCatatan(d, 'kiki', { title: 'Rapat Senin', body: 'Agenda baru' }, n.id, WAKTU + 1);
  assert.deepEqual([n.pin, n.createdAt, n.updatedAt], [true, WAKTU, WAKTU + 1], 'menyunting tak melepas sematan atau mengubah tanggal dibuat');
});

test('riwayat tahap: perpindahan otomatis dan siklus baru dibedakan', () => {
  const p = proyek({ stage: 'A' });
  const e12 = siap({ project: 'PRJ-1', stage: 'E', sub: 'E12', pic: 'alya', status: 'Selesai' });
  const d = data([e12], [p]);
  I.segarkanTahap(d, WAKTU, 'nynda');
  I.mulaiSiklus(d, p, 'nynda', WAKTU + 1);
  assert.deepEqual(p.history.map(h => [h.jenis, h.dari, h.ke, h.siklus]), [['siklus', 'E', 'A', 2], ['otomatis', 'A', 'E', 1]]);
});

test('sub-stage & tim: kode → tahap, tim pemilik, Lead pendelegasi; saringan platform', () => {
  assert.equal(I.SUB_TAHAP.length, 46);
  assert.deepEqual(['A4', 'D7', 'DV8', 'I4', 'E12', 'R2'].map(I.tahapDariKode), ['A', 'D', 'V', 'I', 'E', 'R']);
  assert.deepEqual(['DV1', 'DV8', 'DV3', 'DV6', 'A1'].map(I.leadSub), ['andika', 'alya', 'dhea', 'ali', 'nynda']);
  assert.equal(I.peninjau(task({ lane: 'proyek', sub: 'D1', pic: 'kiki' })), 'nynda', 'D1 direview Manager walau PIC staff');
  assert.deepEqual([I.timOrang('kiki').kode, I.timOrang('ali').kode, I.timOrang('nynda').kode], ['LA', 'SI', 'MG']);
  assert.equal(I.rumpunDari, undefined, 'rumpun dihapus (0.14.0)');
  assert.ok(I.ORANG_BAWAAN.every(o => !/rumpun/i.test(o.jabatan)), 'jabatan bawaan tanpa rumpun (2.16.1)');
  assert.deepEqual([I.jenisJalur(task({ lane: 'proyek' })), I.jenisJalur(task({ sub: 'R3' })), I.jenisJalur(task({ sub: 'E4' })), I.jenisJalur(task({}))], ['proyek', 'rutin', 'lepas', 'rutin']);
  const d = data([task({ sub: 'E4', platform: 'OJK' }), task({ sub: 'DV1', pic: 'uma', platform: 'ASN' }), task({ sub: 'R2', platform: 'OJK' })]);
  const judul = f => I.daftarTask(d, f, HARI).map(t => t.sub);
  assert.deepEqual(judul({ tim: 'LA' }), ['E4']);
  assert.deepEqual(judul({ platform: 'OJK' }), ['E4', 'R2']);
  assert.deepEqual(judul({ rumpun: 'BUMN & Keuangan' }), ['E4', 'DV1', 'R2'], 'saringan rumpun lama (tersimpan di browser) diabaikan');
  assert.deepEqual(judul({ jalur: 'lepas' }), ['E4', 'DV1']);
  assert.deepEqual(judul({ sub: 'R2' }), ['R2']);
});

test('laporan: hitungan aktif, telat, dan selesai per minggu', () => {
  const tasks = [
    task({ due: '2026-10-01' }),
    task({ status: 'Selesai', selesaiAt: WAKTU }),
    task({ status: 'Selesai', selesaiAt: Date.UTC(2026, 8, 30, 3) }),
  ];
  const r = I.laporan(data(tasks), HARI);
  assert.deepEqual(r.kpi, { aktif: 1, telat: 1, tertahan: 0, ditinjau: 0, selesai30: 2 });
  assert.equal(r.mingguan.length, 8);
  assert.equal(r.mingguan[7].jumlah, 1, 'minggu ini (mulai Senin 5 Okt)');
  assert.equal(r.mingguan[6].jumlah, 1, 'minggu lalu');
});

test('proyek arsip tak masuk antrean keputusan; task rutin bawaan Review PM ditinjau Manager', () => {
  const p = proyek({ arsip: true, stage: 'E' });
  const d = data([task({ lane: 'proyek', project: 'PRJ-1', stage: 'E', sub: 'E12', status: 'Selesai' })], [p]);
  assert.equal(I.ringkasProyek(d, p, HARI).keadaan, 'arsip');
  assert.deepEqual(I.antreKeputusan(d, HARI), []);
  I.setArsip(d, p, false, 'nynda', WAKTU);
  assert.deepEqual(I.antreKeputusan(d, HARI).map(x => x.id), ['PRJ-1']);
  assert.throws(() => I.setKeputusan(d, p, 'Lanjut', 'nynda', WAKTU), /tidak dikenal/);
  I.setKeputusan(d, p, 'Improve', 'nynda', WAKTU);
  assert.equal(p.decision, 'Improve');
  const r = task({ lane: 'rutin', status: 'Ditinjau', pic: 'kiki' });
  assert.equal(I.peninjau(r), 'nynda');
  assert.equal(I.peninjau({ ...r, status: 'Dikerjakan' }), null);
});

test('proyek tanpa Lead tetap: tim yang terlibat dihitung dari task terbuka', () => {
  const p = proyek({ lead: '' });
  const d = data([
    task({ lane: 'proyek', project: 'PRJ-1', sub: 'DV1', pic: 'andika' }),
    task({ lane: 'proyek', project: 'PRJ-1', sub: 'DV8', pic: 'alya' }),
    task({ lane: 'proyek', project: 'PRJ-1', sub: 'E10', pic: 'dhea', status: 'Selesai' }),
  ], [p]);
  assert.deepEqual(I.timProyek(d, p), ['AK', 'LA']);
  const baru = I.proyekBaru(d, { name: 'UTBK 2027' }, 'nynda', WAKTU);
  assert.equal(baru.lead, '');
});

test('target paket: status dihitung dari target dan yang sudah ada, kelebihan tetap terlihat', () => {
  const pilih = h => [h.target, h.terpenuhi, h.digarap, h.sisa, h.lebih, h.status, h.persen];
  assert.deepEqual(pilih(I.hitungTarget({ target: 5, awal: 0 })), [5, 0, 0, 5, 0, 'belum', 0]);
  assert.equal(I.hitungTarget({ target: 5, awal: 2 }).status, 'sebagian');
  assert.equal(I.hitungTarget({ target: 5, awal: 5 }).status, 'penuh');
  assert.deepEqual(pilih(I.hitungTarget({ target: 5, awal: 7 })), [5, 7, 0, 0, 2, 'lebih', 100]);
  const r = I.ringkasPaket({ items: [{ target: 5, awal: 5 }, { target: 10, awal: 4 }, { target: 2, awal: 3 }], latsol: 'DL 28 Sept', tryout: '' });
  assert.deepEqual([r.target, r.terpenuhi, r.sisa, r.penuh, r.lebih, r.kurang, r.isiProduk], [17, 11, 6, 1, 1, 1, 1],
    'kelebihan tak menambah persentase di atas target');
});

test('capaian berbobot (PRD): konten 40%, input 60%, QC 85%, tayang 100%; batch dihitung sekali', () => {
  const t = (selesaiKah, tahap, batch) => ({ jumlah: 4, tahap, batch, selesai: selesaiKah, hilang: false });
  const it = { target: 8, awal: 0 };
  // Batch A (4) sudah ter-input; batch B (4) baru konten siap.
  const h = I.hitungTarget(it, [t(true, 'konten', 'A'), t(true, 'input', 'A'), t(false, 'qc', 'A'), t(false, 'tayang', 'A'), t(true, 'konten', 'B'), t(false, 'input', 'B'), t(false, 'tayang', 'B')]);
  assert.deepEqual([h.terpenuhi, h.digarap, h.capaian.input, h.capaian.konten], [0, 8, 4, 8]);
  assert.equal(h.kemajuan, 4 * 0.6 + 4 * 0.4);
  assert.equal(h.persen, 50);
  assert.equal(h.status, 'digarap');
  const r = I.ringkasPaket({ items: [{ id: 'x', ...it }] }, new Map([['x', [t(true, 'tayang'), t(false, 'tayang'), t(true, 'konten')]]]));
  assert.deepEqual([r.terpenuhi, r.persen, r.persenTayang, r.persenDigarap], [4, 70, 50, 30],
    'setoran lama tanpa tahap = tayang; batang: 70% berbobot, sisa batch berjalan 30%');
  const b = I.batchSetoran([t(true, 'konten', 'A'), t(false, 'tayang', 'A'), t(true, 'input', 'A'), { ...t(true, 'tayang', 'B'), hilang: true }]);
  assert.equal(b.length, 1, 'setoran yang task-nya hilang tak membentuk batch');
  assert.deepEqual([b[0].capai, b[0].tertunda, b[0].berikut.tahap, b[0].setoran.map(k => k.tahap)], ['input', true, 'tayang', ['konten', 'input', 'tayang']]);
});

test('dashboard: per tahap, per tim, dan skor bottleneck', () => {
  const blok = task({ lane: 'proyek', sub: 'DV1', stage: 'V', pic: 'uma', status: 'Dikerjakan', due: '2026-10-01' });
  const tunggu = task({ lane: 'proyek', sub: 'DV8', stage: 'V', pic: 'kiki', deps: [blok.id] });
  const tinjau = siap({ sub: 'E1', stage: 'E', pic: 'tri', status: 'Ditinjau' });
  const r = I.laporan(data([blok, tunggu, tinjau, task({ sub: 'R2', platform: 'OJK' })]), HARI);
  assert.deepEqual(r.perTahap.map(x => [x.id, x.jumlah]), [['A', 0], ['D', 0], ['V', 2], ['I', 0], ['E', 1], ['R', 1]]);
  assert.deepEqual(r.perTim.map(x => [x.kode, x.jumlah]), [['MG', 0], ['AK', 2], ['LA', 1], ['CO', 1], ['SI', 0]]);
  assert.equal(r.perRumpun, undefined);
  const o = id => r.perOrang.find(x => x.id === id);
  assert.deepEqual([o('uma').menahan, o('uma').telat, o('uma').bottleneck], [1, 1, 3], 'menahan 1 task × 2 + 1 telat');
  assert.deepEqual([o('andika').tinjau, o('andika').bottleneck], [1, 2], 'gate menunggu review × 2');
});

test('paket: Lead/Manager menyusun, PIC Produk menyunting paketnya, staff lain tidak', () => {
  const d = data([]);
  d.packages = [];
  const p = I.paketBaru(d, { namaPaket: 'PCPM Tahap III', platform: 'PCPM', produkPic: 'kiki' }, 'alya', WAKTU);
  assert.deepEqual([p.id, p.namaPaket, p.mirror], ['PKG-001', 'PCPM Tahap III', false]);
  assert.throws(() => I.paketBaru(d, { namaPaket: 'x' }, 'kiki', WAKTU), /Hanya Lead atau Manager/);
  assert.equal(I.bolehUbahPaket(p, 'kiki'), true);
  assert.equal(I.bolehUbahPaket(p, 'bilar'), false);
  assert.equal(I.bolehUbahPaket(p, 'andika'), true);
});

test('task turunan (2.25.0): Lead tim pemilik juga membagi task yang PIC-nya staff timnya, di semua tahap ADDIE', () => {
  const d = data([], [proyek({ lead: '' })]);
  // Task Design tim LNA yang langsung diberikan ke staff (kiki), dan task RAD milik staff tim lain.
  const d5 = I.taskBaru(d, { title: 'D5 desain alur', project: 'PRJ-1', sub: 'D5', pic: 'kiki' }, 'alya', WAKTU, HARI);
  const a2 = I.taskBaru(d, { title: 'A2 riset', project: 'PRJ-1', sub: 'A2', pic: 'uma' }, 'andika', WAKTU, HARI);
  assert.deepEqual(['alya', 'andika', 'kiki', 'nynda'].map(me => I.bolehBuatAnak(d5, me)), [true, false, false, false]);
  assert.deepEqual(['andika', 'alya'].map(me => I.bolehBuatAnak(a2, me)), [true, false]);
  const anak = I.taskAnak(d, d5, { title: 'Wireframe bab 1', pic: 'bilar' }, 'alya', WAKTU + 1, HARI);
  assert.deepEqual([anak.induk, anak.stage, anak.sub, anak.pic, I.peninjau(anak)], [d5.id, 'D', 'D5', 'bilar', 'alya']);
  // Rutin staff: Lead-nya.
  const rutin = I.taskBaru(d, { title: 'Rekap', sub: 'R1', pic: 'kiki' }, 'kiki', WAKTU, HARI);
  assert.deepEqual(['alya', 'andika'].map(me => I.bolehBuatAnak(rutin, me)), [true, false]);

  // Alasan untuk detail task.
  assert.equal(I.alasanTakBisaBagi(d5, 'alya'), '');
  assert.match(I.alasanTakBisaBagi(d5, 'kiki'), /dibuat Alya sebagai Lead tim pemilik/);
  assert.match(I.alasanTakBisaBagi(anak, 'alya'), /tak beranak lagi/);
  d5.status = 'Ditinjau';
  assert.match(I.alasanTakBisaBagi(d5, 'alya'), /sedang ditinjau/);
  d5.status = 'Selesai';
  assert.match(I.alasanTakBisaBagi(d5, 'alya'), /sudah selesai/);
});

test('PIC task turunan boleh dipindah dari Lead ke staff timnya (2.29.0)', () => {
  const d = data([], [proyek({ lead: '' })]);
  const induk = I.taskBaru(d, { title: 'I1 generate', project: 'PRJ-1', sub: 'I1', pic: 'alya' }, 'nynda', WAKTU, HARI);
  const anak = I.taskAnak(d, induk, { title: 'Generate 3 paket', pic: 'alya' }, 'alya', WAKTU + 1, HARI);
  const butir = I.tambahSubtask(d, anak, { title: 'Cek format' }, 'alya', WAKTU + 1);
  I.ubahTask(d, anak, { pic: 'kiki' }, 'alya', WAKTU + 2);
  assert.equal(anak.pic, 'kiki');
  assert.equal(butir.pic, 'kiki', 'butir ceklis ikut PIC task-nya');
  assert.equal(I.centangSubtask(d, anak, butir.id, true, 'kiki', WAKTU + 2).done, true);
  assert.equal(I.peninjau(anak), 'alya', 'turunan yang dipegang staff ditinjau Lead-nya');
  I.ubahTask(d, induk, { pic: 'bilar' }, 'alya', WAKTU + 3);
  assert.equal(induk.pic, 'bilar', 'PIC induk yang sudah dibagi juga bisa diganti');
  assert.equal(anak.pic, 'kiki', 'PIC turunan tetap');
});

test('yang diajukan tak lagi menahan (2.30.0): langkah berikutnya jalan sejajar selagi ditinjau; E12 tetap menunggu', () => {
  const d = data([], [proyek({ lead: '' })]);
  const baru = (sub, pic, me = 'nynda') => I.taskBaru(d, { title: sub + ' uji', project: 'PRJ-1', sub, pic }, me, WAKTU, HARI);
  const a1 = baru('A1', 'nynda');
  Object.assign(a1, { status: 'Selesai', selesaiAt: WAKTU + 1 });
  const d2 = baru('D2', 'andika');
  const dv7 = baru('DV7', 'ali');
  const dv1 = baru('DV1', 'andika');
  const e12 = baru('E12', 'nynda');
  I.aturTunggu(d, dv7, { tunggu: [d2.id] }, 'ali', WAKTU + 2);
  const perId = () => I.indeks(d);
  const tunggu = t => I.depsBelum(t, perId()).map(x => x.id);
  assert.deepEqual([tunggu(dv7), tunggu(dv1)], [[d2.id], [d2.id]], 'serah-terima dan fase menunggu D2');
  // Andika mengajukan D2 ke Manager: DV7 (tim lain) dan DV1 (fase berikutnya) langsung bisa mulai.
  I.terapkanAksi(d, d2, 'mulai', 'andika', WAKTU + 3);
  Object.assign(d2, { output: 'Blueprint' });
  I.terapkanAksi(d, d2, 'ajukan', 'andika', WAKTU + 4);
  assert.equal(d2.status, 'Ditinjau');
  assert.deepEqual([tunggu(dv7), tunggu(dv1)], [[], []]);
  assert.equal(I.labelKeadaan(dv7, perId()), 'Siap');
  assert.ok(I.syaratAjukan(dv7, perId()).find(s => s.kunci === 'deps').ok);
  const siap = I.notifikasi(d, 'ali').find(x => x.jenis === 'siap' && x.task === dv7.id);
  assert.equal(siap && siap.at, WAKTU + 4, 'Ali diberi tahu saat D2 diajukan');
  assert.ok(tunggu(e12).includes(d2.id), 'E12 tetap menunggu D2 disetujui');
  I.terapkanAksi(d, dv7, 'mulai', 'ali', WAKTU + 5);
  // Manager mengembalikan D2: DV7 tetap berjalan, tetapi terbaca terhambat lagi.
  I.terapkanAksi(d, d2, 'kembalikan', 'nynda', WAKTU + 6, 'Norma skor belum lengkap');
  assert.equal(dv7.status, 'Dikerjakan');
  assert.deepEqual(tunggu(dv7), [d2.id]);
  assert.ok(I.terhambat(dv7, perId()));
});

test('duplikat rancangan paket (2.30.0): isi dan target ikut dengan ID baru; jadwal, bagikan, dan setoran tidak', () => {
  const d = data([]);
  const p = I.paketBaru(d, { namaPaket: 'TO CPNS 2026', platform: 'ASN' }, 'alya', WAKTU);
  I.simpanPaket(d, p, { namaPaket: 'TO CPNS 2026', mirror: true, daftarBuka: '2026-11-01', daftarTutup: '2026-11-30', latsol: 'Catatan latsol',
    items: [{ kategori: 'Tryout', nama: 'TO SKD', target: 10, satuan: 'Paket', awal: 3 }], links: [{ label: 'Brief', url: 'https://contoh.id/brief' }] }, 'alya', WAKTU + 1);
  d.setoran.push({ id: 'st1', paket: p.id, item: p.items[0].id, task: 'PRD-001', jumlah: 2 });
  const b = I.duplikatPaket(d, p, {}, 'alya', WAKTU + 2);
  assert.notEqual(b.id, p.id);
  assert.equal(d.packages[0], b);
  assert.equal(b.namaPaket, 'TO CPNS 2026 (salinan)');
  assert.deepEqual([b.mirror, b.daftarBuka, b.daftarTutup, b.latsol, b.platform], [false, '', '', 'Catatan latsol', p.platform]);
  assert.deepEqual(b.items.map(i => [i.nama, i.target, i.awal]), [['TO SKD', 10, 0]], '"sudah ada" kembali 0');
  assert.notEqual(b.items[0].id, p.items[0].id);
  assert.deepEqual(b.links.map(l => l.url), ['https://contoh.id/brief']);
  assert.equal(d.setoran.filter(s => s.paket === b.id).length, 0, 'setoran tak ikut');
  assert.equal(I.duplikatPaket(d, p, { namaPaket: 'TO CPNS 2027', bawaAwal: true }, 'nynda', WAKTU + 3).items[0].awal, 3);
  assert.throws(() => I.duplikatPaket(d, p, {}, 'kiki', WAKTU), /Hanya Lead atau Manager yang membuat paket/);
});

test('duplikat proyek (2.30.0): task siklus aktif jadi rencana baru — turunan, urutan tunggu, ceklis, tenggat digeser', () => {
  const d = data([], [proyek({ lead: '', cycle: 1 })]);
  const asal = d.projects[0];
  const baru = (sub, pic, due) => I.taskBaru(d, { title: sub + ' uji', project: 'PRJ-1', sub, pic, due }, 'nynda', WAKTU, HARI);
  const a1 = baru('A1', 'nynda', '2026-10-08');
  const d2 = baru('D2', 'andika', '2026-10-12');
  const dv7 = baru('DV7', 'ali', '2026-10-20');
  I.aturTunggu(d, dv7, { tunggu: [d2.id] }, 'ali', WAKTU + 1);
  const anak = I.taskAnak(d, d2, { title: 'Bagian blueprint', pic: 'uma' }, 'andika', WAKTU + 2, HARI);
  I.tambahSubtask(d, d2, { title: 'Cek norma', link: 'contoh.id/norma' }, 'andika', WAKTU + 3);
  Object.assign(a1, { status: 'Selesai', selesaiAt: WAKTU + 4, output: 'Intake' });
  d2.subtasks[0].done = true;
  d.setoran.push({ id: 'st1', paket: 'PKG-001', item: 'x', task: d2.id, jumlah: 1 });
  const { project, tasks } = I.duplikatProyek(d, asal, { name: 'Paket Uji 2027' }, 'nynda', WAKTU + 10 * 864e5, '2026-10-17');
  assert.deepEqual([project.name, project.paket, project.cycle, tasks.length], ['Paket Uji 2027', '', 1, 4]);
  const per = sub => tasks.find(t => t.sub === sub && !t.induk);
  assert.ok(tasks.every(t => t.status === 'Antre' && !t.selesaiAt), 'semua mulai lagi dari antre (gerbang A1 baru belum lewat)');
  assert.ok(tasks.every(t => !t.output && !t.evidence.length && !t.tinjauan.length && !t.comments.length && t.project === project.id));
  assert.equal(per('DV7').tunggu[0], per('D2').id, 'urutan tunggu menunjuk task baru');
  const anakBaru = tasks.find(t => t.induk);
  assert.deepEqual([anakBaru.induk, anakBaru.pic, anakBaru.title], [per('D2').id, 'uma', anak.title]);
  assert.deepEqual(per('D2').subtasks.map(s => [s.title, s.done, s.link, s.pic]), [['Cek norma', false, 'https://contoh.id/norma', 'andika']]);
  assert.deepEqual([per('A1').due, per('D2').due, per('DV7').due], ['2026-10-20', '2026-10-22', '2026-10-30'],
    'tenggat digeser dengan jarak hari kerja yang sama dari awal proyek, selalu di hari kerja (2.59.0; dulu A1 jatuh Minggu 18 Okt)');
  assert.equal((d.setoran || []).filter(s => tasks.some(t => t.id === s.task)).length, 0, 'setoran tak ikut');
  const kosong = I.duplikatProyek(d, asal, { tasks: false }, 'nynda', WAKTU + 11 * 864e5, '2026-10-18');
  assert.deepEqual([kosong.project.name, kosong.tasks.length], ['Paket Uji (salinan)', 0]);
  const tanpaTenggat = I.duplikatProyek(d, asal, { tenggat: 'kosong' }, 'nynda', WAKTU + 12 * 864e5, '2026-10-18');
  assert.ok(tanpaTenggat.tasks.every(t => t.due === ''));
  assert.throws(() => I.duplikatProyek(d, asal, {}, 'alya', WAKTU), /Hanya Manager yang membuat proyek/);
  // Lewat perintah data real juga.
  const r = I.jalankanPerintah(d, { aksi: 'duplikatProyek', isi: { proyek: 'PRJ-1', f: { name: 'Lewat perintah' } }, oleh: 'nynda', at: WAKTU + 13 * 864e5, hari: '2026-10-20' });
  assert.ok(r.ok, r.galat);
  assert.deepEqual(I.ringkasHasil(r.hasil).tasks.length, 4);
});

test('sudah diajukan = sudah dikumpulkan (2.30.0): tak dihitung telat; tepat waktu dinilai dari saat diajukan', () => {
  const lewat = '2026-10-05';
  const t = siap({ project: 'PRJ-1', stage: 'V', sub: 'DV8', pic: 'kiki', status: 'Dikerjakan', due: lewat });
  const d = data([t], [proyek()]);
  assert.equal(I.telat(t, HARI), true, 'masih dikerjakan sesudah tenggat: telat');
  // Diajukan sebelum tenggat, disetujui sesudahnya.
  I.terapkanAksi(d, t, 'ajukan', 'kiki', Date.UTC(2026, 9, 4, 3));
  assert.equal(t.status, 'Ditinjau');
  assert.equal(I.telat(t, HARI), false, 'sudah diajukan: tak telat walau tinjauannya lewat tenggat');
  assert.equal(I.laporan(d, HARI).perOrang.find(o => o.id === 'kiki').telat, 0);
  assert.ok(!(I.pekerjaanSaya(d, 'kiki', HARI).grup.find(g => g.kunci === 'telat') || { isi: [] }).isi.length);
  I.terapkanAksi(d, t, 'setujui', 'alya', WAKTU);
  assert.equal(I.waktuKumpul(t), Date.UTC(2026, 9, 4, 3));
  const lp = I.laporanPeriode(d, ['kiki'], '2026-10-01', HARI, HARI);
  assert.deepEqual([lp.baris[0].selesai.length, lp.baris[0].tepat], [1, 1], 'tepat waktu: dikumpulkan sebelum tenggat');
  // Dikembalikan: terbaca telat lagi.
  const u = siap({ project: 'PRJ-1', stage: 'V', sub: 'DV8', pic: 'kiki', status: 'Dikerjakan', due: lewat });
  d.tasks.push(u);
  I.terapkanAksi(d, u, 'ajukan', 'kiki', WAKTU - 1000);
  I.terapkanAksi(d, u, 'kembalikan', 'alya', WAKTU, 'Revisi kunci');
  assert.equal(I.telat(u, HARI), true);
  // Tanpa tinjauan (rutin): dinilai dari saat ditandai selesai.
  const r = task({ status: 'Selesai', selesaiAt: WAKTU, due: lewat });
  assert.equal(I.waktuKumpul(r), WAKTU);
});

test('inisiatif (2.31.0): dideklarasikan tim DAE atau Manager; pembaruannya task rutin tanpa tinjauan yang terhitung', () => {
  const d = data([]);
  assert.equal(I.bolehLihatInisiatif('ali'), true);
  assert.equal(I.bolehLihatInisiatif('nynda'), true);
  assert.equal(I.bolehLihatInisiatif('alya'), false, 'sementara khusus DAE');
  assert.throws(() => I.inisiatifBaru(d, { nama: 'Coba' }, 'alya', WAKTU), /khusus tim DAE dan Manager/);
  assert.throws(() => I.inisiatifBaru(d, { nama: 'Coba' }, 'kiki', WAKTU), /Hanya Lead atau Manager yang mengelola inisiatif/);
  assert.throws(() => I.inisiatifBaru(d, { nama: 'X' }, 'ali', WAKTU), /2–120/);
  const x = I.inisiatifBaru(d, { nama: ' ProductTrack v2 ', tujuan: 'Task tracker ADDIE', links: [{ label: 'Repo', url: 'gitlab.cerehub.id/x' }] }, 'ali', WAKTU);
  assert.deepEqual([x.id, x.nama, x.tim, x.pic, x.status, x.links[0].url], ['INI-001', 'ProductTrack v2', 'SI', 'ali', 'aktif', 'https://gitlab.cerehub.id/x']);
  assert.equal(I.inisiatifBaru(d, { nama: 'Product Knowledge', pic: 'ali' }, 'nynda', WAKTU + 1).id, 'INI-002', 'Manager juga boleh');
  assert.throws(() => I.inisiatifBaru(d, { nama: 'Salah PIC', pic: 'kiki' }, 'nynda', WAKTU), /anggota tim DAE/);
  // Pembaruan = task rutin: tanpa jenis rutin pun boleh, tanpa tinjauan, kategori = nama inisiatif.
  const t = I.taskBaru(d, { title: 'Rilis fitur Inisiatif', pic: 'ali', due: '2026-10-05', inisiatif: x.id }, 'ali', WAKTU, HARI);
  assert.deepEqual([t.inisiatif, t.lane, t.project, t.kategori, I.peninjau(t)], [x.id, 'rutin', '', 'ProductTrack v2', null]);
  assert.equal(I.telat(t, HARI), true, 'terhitung telat seperti task lain');
  assert.equal(I.laporan(d, HARI).perOrang.find(o => o.id === 'ali').aktif, 1, 'terhitung di beban');
  assert.ok(I.aksiUntuk(t, 'ali', I.indeks(d)).some(a => a.kunci === 'mulai'));
  I.terapkanAksi(d, t, 'mulai', 'ali', WAKTU + 2);
  I.terapkanAksi(d, t, 'selesai', 'ali', WAKTU + 3);
  assert.equal(t.status, 'Selesai', 'langsung selesai, tanpa diajukan');
  const r = I.ringkasInisiatif(d, x, HARI);
  assert.deepEqual([r.buka.length, r.beres.length, r.selesai30], [0, 1, 1]);
  // Task proyek tak ditempel; task lama di luar proyek bisa ditempel dan dilepas.
  assert.throws(() => I.taskBaru(d, { title: 'x', project: 'PRJ-1', sub: 'DV6', pic: 'ali', inisiatif: x.id }, 'nynda', WAKTU, HARI), /Proyek tidak ditemukan|Task proyek tak ditempel/);
  const lama = task({ pic: 'ali', sub: '', kategori: 'Data & Intelligence', title: 'Membangun ProductTrack V2' });
  d.tasks.push(lama);
  I.tempelInisiatif(d, lama, x.id, 'ali', WAKTU + 4);
  assert.deepEqual([lama.inisiatif, lama.kategori], [x.id, 'ProductTrack v2']);
  assert.throws(() => I.tempelInisiatif(d, lama, x.id, 'kiki', WAKTU), /Hanya PIC, Lead-nya, atau Manager/);
  I.tempelInisiatif(d, lama, '', 'ali', WAKTU + 5);
  assert.equal(lama.inisiatif, '');
  // Ubah: nama ikut ke kategori task-nya; selesai = tak menerima pembaruan baru.
  I.ubahInisiatif(d, x, { nama: 'ProductTrack', status: 'selesai' }, 'ali', WAKTU + 6);
  assert.equal(t.kategori, 'ProductTrack');
  assert.throws(() => I.taskBaru(d, { title: 'y', pic: 'ali', inisiatif: x.id }, 'ali', WAKTU, HARI), /sudah selesai/);
  // Hapus: hanya yang belum punya task.
  assert.throws(() => I.hapusInisiatif(d, x, 'ali', WAKTU), /punya 1 task/);
  I.hapusInisiatif(d, d.inisiatif.find(y => y.id === 'INI-002'), 'ali', WAKTU + 7);
  assert.equal(I.inisiatifBaru(d, { nama: 'Baru lagi' }, 'ali', WAKTU + 8).id, 'INI-003', 'nomor tak dipakai ulang');
  // Lewat perintah data real juga (koleksi inisiatif ikut).
  assert.ok(I.KOLEKSI_REAL.includes('inisiatif'));
  const kosong = I.dataKosong();
  const r2 = I.jalankanPerintah(kosong, { aksi: 'inisiatifBaru', isi: { f: { nama: 'Lewat perintah' } }, oleh: 'ali', at: WAKTU, hari: HARI });
  assert.ok(r2.ok, r2.galat);
  assert.equal(I.bedaData(I.dataKosong(), kosong).inisiatif.pasang.length, 1);
});


test('singkatTahap: fase ditulis singkat di chip tim, V tak tertukar dengan D (2.33.0)', () => {
  assert.deepEqual(['A', 'D', 'V', 'I', 'E', 'R'].map(I.singkatTahap), ['Riset', 'Rancang', 'Produksi', 'Tayang', 'QC', 'Rutin']);
  assert.notEqual(I.singkatTahap('V'), I.singkatTahap('D'));
  // Setiap fase ADDIE punya singkatan, dan singkatannya awalan nama lengkapnya.
  for (const t of I.TAHAP) assert.ok(I.namaTahap(t.id).startsWith(I.singkatTahap(t.id)), t.id);
  assert.equal(I.singkatTahap('X'), 'X', 'kode tak dikenal apa adanya');
  assert.equal(I.singkatTahap(''), '');
});

test('yang ditandai tertahan juga tak menahan (2.34.2): langkah berikutnya tetap jalan, seperti yang ditinjau; E12 tetap menunggu', () => {
  const d = data([], [proyek({ lead: '' })]);
  const baru = (sub, pic) => I.taskBaru(d, { title: sub + ' uji', project: 'PRJ-1', sub, pic }, 'nynda', WAKTU, HARI);
  const a1 = baru('A1', 'nynda');
  Object.assign(a1, { status: 'Selesai', selesaiAt: WAKTU + 1 });
  const d2 = baru('D2', 'andika');
  const dv7 = baru('DV7', 'ali');
  const dv1 = baru('DV1', 'andika');
  const e12 = baru('E12', 'nynda');
  I.aturTunggu(d, dv7, { tunggu: [d2.id] }, 'ali', WAKTU + 2);
  const perId = () => I.indeks(d);
  const tunggu = t => I.depsBelum(t, perId()).map(x => x.id);
  assert.deepEqual([tunggu(dv7), tunggu(dv1)], [[d2.id], [d2.id]]);
  // D2 tertahan (menunggu akses): DV7 (tim lain) dan DV1 (fase berikutnya) tetap bisa mulai.
  I.terapkanAksi(d, d2, 'tahan', 'andika', WAKTU + 4, 'Menunggu akses SIADU');
  assert.deepEqual([tunggu(dv7), tunggu(dv1)], [[], []]);
  assert.deepEqual([I.labelKeadaan(dv7, perId()), I.labelKeadaan(d2, perId())], ['Siap', 'Tertahan']);
  assert.ok(I.syaratAjukan(dv7, perId()).find(s => s.kunci === 'deps').ok);
  const siap = I.notifikasi(d, 'ali').find(x => x.jenis === 'siap' && x.task === dv7.id);
  assert.equal(siap && siap.at, WAKTU + 4, 'Ali diberi tahu saat D2 ditandai tertahan');
  assert.ok(tunggu(e12).includes(d2.id), 'E12 tetap menunggu D2 disetujui');
  // D2 sendiri tetap tertahan sampai tandanya dilepas.
  assert.equal(I.aksiUntuk(d2, 'andika', perId()).find(a => a.kunci === 'mulai').alasan, 'Lepas tanda tertahan dulu');
  I.terapkanAksi(d, dv7, 'mulai', 'ali', WAKTU + 5);
  // Tanda tertahan dilepas sebelum D2 diajukan: DV7 tetap berjalan, tetapi terbaca terhambat lagi.
  I.terapkanAksi(d, d2, 'lanjutkan', 'andika', WAKTU + 6);
  assert.equal(dv7.status, 'Dikerjakan');
  assert.deepEqual(tunggu(dv7), [d2.id]);
  assert.ok(I.terhambat(dv7, perId()));
  assert.equal(I.labelKeadaan(dv1, perId()), 'Menunggu');
});
