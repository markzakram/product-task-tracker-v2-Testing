/* =============================================================================
   inti.js — aturan alur ProductTrack v2, tanpa tampilan.

   Dipakai dua tempat: app.js di browser (window.Inti) dan tes di Node
   (require). Semua aturan yang menentukan apa yang boleh terjadi ada di sini,
   supaya tampilan tak bisa menyimpang dari tes.

   Alur yang dijalankan (selaras PRD v3, 7 Okt 2026):
   - Task punya empat status: Antre → Dikerjakan → Ditinjau → Selesai.
     "Tertahan" adalah tanda, bukan status: task tetap di statusnya, dengan alasan.
     Keadaan lain dari PRD (Siap, Menunggu, Revisi) dihitung, bukan diklik.
   - Setiap task punya SUB-STAGE berkode (A1–A6, D1–D7, DV1–DV9, I1–I8, E1–E12,
     R1–R4; sejak 0.14.0 daftarnya diatur di Master). Kodenya menentukan tahap ADDIE, tim
     pemilik, dan peninjaunya.
   - Jalur PROYEK: task-nya ditinjau sebelum selesai (staff oleh Lead-nya, Lead oleh
     Manager; sub-stage bertanda Manager selalu oleh Manager), dan baru bisa diajukan
     bila syaratnya lengkap: output, tautan bukti, ceklis, task turunan, tahap sebelumnya.
     Jalur RUTIN (kode R, di luar proyek) tanpa tinjauan, kecuali yang dibuat staff untuk
     dirinya sendiri: ditinjau Lead-nya sesudah beres (2.66.0, lihat tinjauRutin).
   - Sejak 0.15.0 task proyek di tahap ADDIE yang sama dikerjakan PARALEL; yang berurutan
     hanya tahapnya: task menunggu tahap sebelumnya di siklus itu selesai. Lead bisa membagi
     task jadi task turunan untuk timnya, atau mengganti PIC ke staff lewat Ubah task.
   - Proyek tak punya Lead tetap: tanggung jawabnya mengikuti tim pemilik sub-stage.
     Tahap proyek dihitung dari task terbuka paling awal; siklus ditutup oleh task
     E12 yang disetujui, lalu Manager memulai siklus berikutnya.
   ========================================================================== */

(function (akar, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else akar.Inti = buat();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MANAGER = 'nynda';
  const KAPASITAS = 6;
  const STATUS = ['Antre', 'Dikerjakan', 'Ditinjau', 'Selesai'];
  const TAHAP = [
    { id: 'A', nama: 'Riset' },
    { id: 'D', nama: 'Rancangan' },
    { id: 'V', nama: 'Produksi' },
    { id: 'I', nama: 'Tayang' },
    { id: 'E', nama: 'QC' },
  ];
  const PERAN = { manager: 'Manager', lead: 'Lead', staff: 'Staff' };

  /* ---------- Izin per peran (2.29.0, permintaan user) ----------
     Semua yang boleh dilakukan Manager, Lead, dan Staff, dalam satu daftar. Yang tanpa "tetap"
     diatur Dev di Panel Dev → Izin (centang per peran), tersimpan di tab master (jenis izin) dan
     berlaku di browser dan server. Yang "tetap" mengikuti struktur tim dan alur tinjauan (siapa
     Lead tim pemiliknya, siapa peninjaunya), jadi hanya ditampilkan supaya daftarnya lengkap.
     aksi = sisa kalimat penolakan: "Hanya Manager yang <aksi>."
     tanpaManager (2.46.0): izin yang tak pernah berlaku bagi Manager, berapa pun centangnya; kolom
     Manager-nya tak bisa dicentang di Panel Dev dan dibuang saat disimpan atau dibaca. */
  const PERAN_IZIN = ['manager', 'lead', 'staff'];
  const IZIN = [
    { kunci: 'proyek.buat', grup: 'Proyek', label: 'Membuat proyek', aksi: 'membuat proyek', peran: ['manager'] },
    { kunci: 'proyek.buatUmum', grup: 'Proyek', label: 'Membuat Proyek umum (di luar alur produk dan rancangan paket); Lead untuk timnya', aksi: 'membuat Proyek umum', peran: ['manager', 'lead'] },
    { kunci: 'proyek.ubah', grup: 'Proyek', label: 'Mengubah nama, platform, dan tujuan proyek', aksi: 'mengubah proyek', peran: ['manager'] },
    { kunci: 'proyek.urutan', grup: 'Proyek', label: 'Mengetatkan atau melonggarkan urutan proyek', aksi: 'mengatur urutan proyek', peran: ['manager', 'lead'] },
    // Sejak 2.42.0 (permintaan user) Lead juga boleh menghapus proyek.
    { kunci: 'proyek.hapus', grup: 'Proyek', label: 'Menghapus proyek', aksi: 'menghapus proyek', peran: ['manager', 'lead'] },
    { kunci: 'proyek.arsip', grup: 'Proyek', label: 'Mengarsipkan dan mengaktifkan lagi proyek', aksi: 'mengarsipkan proyek', peran: ['manager'] },
    { kunci: 'proyek.siklus', grup: 'Proyek', label: 'Memulai siklus baru', aksi: 'memulai siklus baru', peran: ['manager'] },
    { kunci: 'proyek.keputusan', grup: 'Proyek', label: 'Mengubah keputusan proyek (Build, Improve, Maintain, Hold)', aksi: 'memutuskan', peran: ['manager'] },
    { kunci: 'proyek.paket', grup: 'Proyek', label: 'Menautkan proyek ke rancangan paket', aksi: 'menautkan proyek ke paket', peran: ['manager'] },
    { kunci: 'paket.buat', grup: 'Rancangan Paket', label: 'Membuat rancangan paket', aksi: 'membuat paket', peran: ['manager', 'lead'] },
    { kunci: 'paket.bagikan', grup: 'Rancangan Paket', label: 'Membagikan paket ke Lintas Divisi', aksi: 'bisa membagikan paket', peran: ['manager', 'lead'] },
    { kunci: 'paket.hapus', grup: 'Rancangan Paket', label: 'Menghapus rancangan paket', aksi: 'menghapus paket', peran: ['manager'] },
    { kunci: 'paket.elaborasi', grup: 'Rancangan Paket', label: 'Mengelaborasi paket jadi proyek', aksi: 'mengelaborasi paket', peran: ['manager', 'lead'] },
    { kunci: 'paket.setoran', grup: 'Rancangan Paket', label: 'Mengatur setoran task ke paket (pada task yang boleh ia ubah)', aksi: 'mengatur setoran', peran: ['manager', 'lead'] },
    { kunci: 'task.hapusSemua', grup: 'Task', label: 'Menghapus task siapa pun', aksi: 'menghapus task siapa pun', peran: ['manager'] },
    // 2.44.0: yang boleh menghapus proyek juga bisa mengembalikan task yang ikut terhapus.
    { kunci: 'task.pulihkan', grup: 'Task', label: 'Memulihkan task yang terhapus (data real) sebagai task rutin', aksi: 'memulihkan task yang terhapus', peran: ['manager', 'lead'] },
    { kunci: 'task.urutanSemua', grup: 'Task', label: 'Mengatur urutan tunggu task tim mana pun', aksi: 'mengatur urutan tunggu semua tim', peran: ['manager'] },
    { kunci: 'master.ubah', grup: 'Pengaturan', label: 'Mengubah Master (jenis pekerjaan, kategori, platform, label)', aksi: 'bisa mengubah Master', peran: ['manager', 'lead'] },
    { kunci: 'tautanTim.kelola', grup: 'Pengaturan', label: 'Mengelola Tautan tim', aksi: 'mengelola tautan tim', peran: ['manager'] },
    { kunci: 'halaman.laporan', grup: 'Halaman', label: 'Membuka Laporan', aksi: 'membuka Laporan', peran: ['manager', 'lead'] },
    { kunci: 'halaman.riwayat', grup: 'Halaman', label: 'Membuka Riwayat Aktivitas', aksi: 'membuka Riwayat Aktivitas', peran: ['manager'] },
    { kunci: 'inisiatif.kelola', grup: 'Inisiatif', label: 'Mendeklarasikan, mengubah, dan menghapus inisiatif timnya (sementara hanya tim DAE)', aksi: 'mengelola inisiatif', peran: ['manager', 'lead'] },
    // 2.46.0: Manager hanya mengawasi permintaan ke DAE: tak pernah menerima atau memetakan (tanpaManager); bawaannya Lead (yang di tim DAE).
    { kunci: 'permintaan.terima', grup: 'Permintaan ke DAE', label: 'Menerima (jadi task), bertanya, dan menolak permintaan ke tim DAE, serta mencatatnya atas nama tim lain (Lead DAE)', aksi: 'menerima permintaan ke tim DAE', peran: ['lead'], tanpaManager: true },
    { kunci: 'permintaan.peta', grup: 'Permintaan ke DAE', label: 'Mengatur peta jenis permintaan → inisiatif DAE (Lead DAE)', aksi: 'mengatur peta jenis permintaan', peran: ['lead'], tanpaManager: true },
    { kunci: 'acara.undang', grup: 'Kalender', label: 'Membuat acara bersama: mengundang peserta dari tim mana pun, atau membukanya untuk semua orang', aksi: 'membuat acara bersama', peran: ['manager', 'lead', 'staff'] },
    // Tetap: mengikuti struktur tim dan alur tinjauan.
    { kunci: 'task.buat', grup: 'Task', label: 'Menambah task (staff: untuk dirinya sendiri)', peran: ['manager', 'lead', 'staff'], tetap: true },
    { kunci: 'task.ubah', grup: 'Task', label: 'Mengubah task: Manager semua, Lead task timnya, staff yang ia buat sendiri', peran: ['manager', 'lead', 'staff'], tetap: true },
    { kunci: 'task.kerjakan', grup: 'Task', label: 'Mengisi output, tautan, dan ceklis pengerjaan task yang dipegangnya', peran: ['manager', 'lead', 'staff'], tetap: true },
    { kunci: 'task.turunan', grup: 'Task', label: 'Membagi task jadi task turunan (Lead tim pemiliknya)', peran: ['lead'], tetap: true },
    { kunci: 'task.tinjau', grup: 'Task', label: 'Meninjau task: Lead untuk staff timnya, Manager untuk Lead dan jenis pekerjaan bertanda Manager', peran: ['manager', 'lead'], tetap: true },
    { kunci: 'task.hapusTim', grup: 'Task', label: 'Menghapus task di tab timnya sendiri', peran: ['lead'], tetap: true },
    { kunci: 'task.urutanTim', grup: 'Task', label: 'Mengatur urutan tunggu task timnya sendiri', peran: ['lead'], tetap: true },
    { kunci: 'permintaan.kirim', grup: 'Permintaan ke DAE', label: 'Mengirim permintaan ke tim DAE, dengan atau tanpa proyek (Lead dan staff tim lain; Manager hanya mengawasi)', peran: ['lead', 'staff'], tetap: true },
    { kunci: 'permintaan.tinjau', grup: 'Permintaan ke DAE', label: 'Meninjau hasil permintaannya sendiri: menyetujui (lalu menilai) atau mengembalikan untuk revisi (bila pengirimnya tak aktif: Lead tim peminta, lalu anggota aktif lain tim itu)', peran: ['lead', 'staff'], tetap: true },
    { kunci: 'permintaan.tim', grup: 'Permintaan antartim', label: 'Mengirim permintaan ke tim RAD, LNA, atau CLO, meninjau hasilnya, dan menjawab permintaan yang masuk ke timnya (Lead; Manager hanya mengawasi)', peran: ['lead'], tetap: true },
    { kunci: 'kalender.saya', grup: 'Ruang Saya', label: 'Kalender Saya, Link Saya, Catatan Saya, dan tampilan pribadi', peran: ['manager', 'lead', 'staff'], tetap: true },
    { kunci: 'dev.atur', grup: 'Pengaturan', label: 'Orang, PIN profil, sumber data, dan izin ini (hanya mode Dev)', peran: [], tetap: true },
  ];
  const IZIN_PER = new Map(IZIN.map(x => [x.kunci, x]));
  /* Peran yang sedang berlaku per izin yang bisa diatur (dari tab master; kosong = bawaan). */
  const IZIN_KINI = new Map();
  function izinPeran(kunci) {
    const x = IZIN_PER.get(kunci);
    const peran = IZIN_KINI.get(kunci) || (x || {}).peran || [];
    return x && x.tanpaManager ? peran.filter(p => p !== 'manager') : peran;
  }
  // Dev (akun teknis) selalu boleh: dialah yang mengatur izin ini.
  const izin = (me, kunci) => me === DEV || izinPeran(kunci).includes(orang(me).peran);
  /* Galat penolakan: "Hanya Lead atau Manager yang membuat paket." (urutan staff, lead, manager). */
  function tolakIzin(kunci) {
    const x = IZIN_PER.get(kunci);
    const nama = ['staff', 'lead', 'manager'].filter(p => izinPeran(kunci).includes(p)).map(p => PERAN[p]);
    const daftar = nama.length > 2 ? `${nama.slice(0, -1).join(', ')}, atau ${nama[nama.length - 1]}` : nama.join(' atau ');
    return new Error(nama.length ? `Hanya ${daftar} yang ${x.aksi}.` : `Tak ada peran yang boleh ${x.aksi} (diatur di Panel Dev → Izin).`);
  }
  const wajibIzin = (me, kunci) => { if (!izin(me, kunci)) throw tolakIzin(kunci); };

  /* Organogram Divisi Produk (sama dengan PRD). Sejak 0.13.0 mode Dev bisa mengubah dan
     menambah orang: perubahannya disimpan di tab `orang` spreadsheet v2 dan diterapkan lewat
     aturOrang (di browser dan di server). ORANG dan ORANG_PER_ID diubah di tempat, jadi semua
     rujukan ke keduanya ikut berubah. tim = kode tim yang dipimpin (Lead dan Manager). */
  const ORANG_BAWAAN = [
    { id: 'nynda', nama: 'Nynda Ramadhanti', pendek: 'Nynda', peran: 'manager', jabatan: 'Manager Produk', lead: null, tim: 'MG' },
    { id: 'ali', nama: 'Ali', pendek: 'Ali', peran: 'lead', jabatan: 'Data & Automation Engineer', lead: 'nynda', tim: 'SI' },
    { id: 'andika', nama: 'Andika', pendek: 'Andika', peran: 'lead', jabatan: 'Riset & Akademik', lead: 'nynda', tim: 'AK' },
    { id: 'alya', nama: 'Alya', pendek: 'Alya', peran: 'lead', jabatan: 'Learning Architecture', lead: 'nynda', tim: 'LA' },
    { id: 'dhea', nama: 'Dhea', pendek: 'Dhea', peran: 'lead', jabatan: 'Content & Learning Operations', lead: 'nynda', tim: 'CO' },
    { id: 'uma', nama: 'Uma', pendek: 'Uma', peran: 'staff', jabatan: 'Akademik', lead: 'andika' },
    { id: 'tri', nama: 'Tri', pendek: 'Tri', peran: 'staff', jabatan: 'Akademik', lead: 'andika' },
    { id: 'wildan', nama: 'Wildan', pendek: 'Wildan', peran: 'staff', jabatan: 'Akademik', lead: 'andika' },
    { id: 'kiki', nama: 'Kiki', pendek: 'Kiki', peran: 'staff', jabatan: 'Input & QC Output', lead: 'alya' },
    { id: 'bilar', nama: 'Bilar', pendek: 'Bilar', peran: 'staff', jabatan: 'Liveclass', lead: 'alya' },
    { id: 'nadya', nama: 'Nadya', pendek: 'Nadya', peran: 'staff', jabatan: 'Guru', lead: 'dhea' },
    { id: 'bagas', nama: 'Bagas', pendek: 'Bagas', peran: 'staff', jabatan: 'Kreatif', lead: 'dhea' },
  ];
  const ORANG = ORANG_BAWAAN.map(o => ({ ...o, aktif: true }));
  const ORANG_PER_ID = new Map(ORANG.map(o => [o.id, o]));
  /* Orang yang dinonaktifkan mode Dev: tak bisa dipilih lagi, tapi namanya tetap terbaca di
     riwayat, task, dan pesan lamanya. */
  const NONAKTIF = new Map();

  /* Mode Dev (0.13.0): akun teknis, bukan anggota organogram. Tak bisa jadi PIC dan tak muncul
     di laporan, dashboard, atau @sebut; hak lihatnya setara Manager. */
  const DEV = 'dev';
  const ORANG_DEV = Object.freeze({ id: DEV, nama: 'Dev', pendek: 'Dev', peran: 'manager', jabatan: 'Mode Dev', lead: null, dev: true });

  /* Nama dari v1 yang tak ada di organogram (mis. Arifah) tetap tampil, sebagai
     staff tanpa tim. Tinjauannya jatuh ke Manager. */
  function orang(id) {
    if (id === DEV) return ORANG_DEV;
    const o = ORANG_PER_ID.get(id) || NONAKTIF.get(id);
    if (o) return o;
    const nama = String(id || '').trim() || '—';
    return { id, nama, pendek: nama, peran: 'staff', jabatan: 'Di luar organogram', lead: null, luar: true };
  }
  const timDari = leadId => ORANG.filter(o => o.lead === leadId && o.peran === 'staff').map(o => o.id);
  const inisial = id => (id === DEV ? 'DEV' : orang(id).pendek.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || '?');

  /* ---------- Tim & sub-stage (PRD v3, daftar resmi 7 Okt 2026) ---------- */

  /* Sejak 2.19.0 tim tampil dengan singkatannya: DAE (SI), RAD (AK), LNA (LA), CLO (CO). Kode
     lamanya tetap dipakai di data (sub-stage, ruang tim, organogram, Master), jadi tak ada data
     yang perlu diubah. Nama dan singkatan bisa diganti Manager di Master. */
  const SINGKAT_TIM = { MG: 'MG', AK: 'RAD', LA: 'LNA', CO: 'CLO', SI: 'DAE' };
  const TIM = {
    MG: { kode: 'MG', singkat: 'MG', nama: 'Manager', lead: 'nynda' },
    AK: { kode: 'AK', singkat: 'RAD', nama: 'Research, Academic & Development', lead: 'andika' },
    LA: { kode: 'LA', singkat: 'LNA', nama: 'Learning & Architecture', lead: 'alya' },
    CO: { kode: 'CO', singkat: 'CLO', nama: 'Content & Learning Operation', lead: 'dhea' },
    SI: { kode: 'SI', singkat: 'DAE', nama: 'Data & AI Engineer', lead: 'ali' },
  };
  const singkatTim = kode => (TIM[kode] ? TIM[kode].singkat || kode : kode || '');
  /* "LNA · Learning & Architecture": untuk judul ruang tim dan keterangan. */
  const labelTim = kode => (TIM[kode] ? `${singkatTim(kode)} · ${TIM[kode].nama}` : kode || '');
  /* Tim yang punya tab di halaman proyek, berurutan: DAE, RAD, LNA, CLO. Task Manager (A1, A6,
     I8, E12) menjadi gerbang proyek, bukan tab. */
  const TIM_PROYEK = ['SI', 'AK', 'LA', 'CO'];
  const timOrang = id => {
    const o = orang(id);
    const lead = o.peran === 'manager' ? o.id : o.peran === 'lead' ? o.id : o.lead;
    return Object.values(TIM).find(x => x.lead === lead) || null;
  };
  /* Tab yang terbuka saat halaman proyek dibuka (2.23.0, permintaan user): tab tim sendiri untuk
     Lead dan staff; Ringkasan untuk Manager dan orang yang timnya tak punya tab proyek. */

  /* ---------- Kelola orang (mode Dev, 0.13.0) ----------
     Satu baris tab `orang` = satu orang lengkap (bawaan yang diubah, atau orang baru):
     { id, nama, pendek, peran, jabatan, lead (atasan), tim (kode tim untuk Lead), aktif }.
     Organogram harus tetap utuh: satu Manager (MANAGER, selalu aktif), paling banyak satu Lead
     per tim, atasan staff adalah Lead atau Manager yang aktif, dan nama panggilan unik karena
     dipakai untuk @sebut. Tim tanpa Lead sementara dipegang Manager. */
  const PERAN_ORANG = ['staff', 'lead', 'manager'];
  const TIM_LEAD = ['AK', 'LA', 'CO', 'SI'];
  const POLA_ID_ORANG = /^[a-z][a-z0-9]{1,19}$/;
  const POLA_PENDEK = /^[A-Za-z]{2,20}$/;
  const PENDEK_TERLARANG = ['dev', 'manager', 'lead', 'leader', 'staff', 'semua'];
  const ya = v => v === true || /^(ya|true|1|aktif)$/i.test(String(v == null ? '' : v).trim());

  /* Bentuk bersih satu baris; ketat = untuk isian mode Dev (galat bila tak sah), longgar = untuk
     baris yang dibaca dari tab (yang tak sah dilewati supaya aplikasi tetap jalan). */
  function bersihOrang(b, ketat) {
    const x = b && typeof b === 'object' ? b : {};
    const salah = pesan => { if (ketat) throw new Error(pesan); return null; };
    const id = String(x.id || '').trim().toLowerCase();
    if (!POLA_ID_ORANG.test(id) || id === DEV) return salah('ID orang tidak sah (huruf kecil dan angka, 2–20 karakter).');
    const nama = String(x.nama == null ? '' : x.nama).replace(/\s+/g, ' ').trim();
    if (nama.length < 2 || nama.length > 60) return salah('Nama lengkap wajib diisi (2–60 karakter).');
    const pendek = String(x.pendek == null ? '' : x.pendek).trim();
    if (!POLA_PENDEK.test(pendek)) return salah('Nama panggilan hanya huruf, 2–20 karakter, tanpa spasi (dipakai untuk @sebut).');
    if (PENDEK_TERLARANG.includes(pendek.toLowerCase())) return salah(`Nama panggilan "${pendek}" sudah dipakai sistem untuk @sebut peran.`);
    const peran = String(x.peran || '');
    if (!PERAN_ORANG.includes(peran)) return salah('Peran harus Staff, Lead, atau Manager.');
    const jabatan = String(x.jabatan == null ? '' : x.jabatan).replace(/\s+/g, ' ').trim();
    if (jabatan.length > 80) return salah('Jabatan paling panjang 80 karakter.');
    const tim = peran === 'manager' ? 'MG' : peran === 'lead' ? String(x.tim || '').toUpperCase() : '';
    if (peran === 'lead' && !TIM_LEAD.includes(tim)) return salah('Lead harus memegang salah satu tim: DAE, RAD, LNA, atau CLO.');
    const lead = peran === 'manager' ? null : peran === 'lead' ? MANAGER : String(x.lead || '').trim().toLowerCase();
    if (peran === 'staff' && !lead) return salah('Pilih atasan untuk staff.');
    return { id, nama, pendek, peran, jabatan, lead, ...(tim ? { tim } : {}), aktif: x.aktif === undefined || x.aktif === null || x.aktif === '' ? true : ya(x.aktif) };
  }

  /* Bawaan + baris tab orang (yang sama id-nya menimpa) → daftar lengkap, urut bawaan dulu. */
  function susunOrang(baris) {
    const per = new Map(ORANG_BAWAAN.map(o => [o.id, { ...o, aktif: true }]));
    for (const b of baris || []) {
      const x = bersihOrang(b, false);
      if (x) per.set(x.id, x);
    }
    return [...per.values()];
  }

  /* '' kalau organogram utuh; kalau tidak, kalimat yang menjelaskan apa yang harus dibetulkan. */
  function salahOrganogram(daftar) {
    const aktif = daftar.filter(o => o.aktif);
    const per = new Map(aktif.map(o => [o.id, o]));
    const m = per.get(MANAGER);
    if (!m || m.peran !== 'manager') return 'Manager (Nynda) harus tetap aktif dan berperan Manager; tinjauan jatuh kepadanya.';
    const lain = aktif.find(o => o.peran === 'manager' && o.id !== MANAGER);
    if (lain) return `Hanya ada satu Manager. Jadikan ${lain.pendek} Lead atau Staff.`;
    for (const kode of TIM_LEAD) {
      const lead = aktif.filter(o => o.peran === 'lead' && o.tim === kode);
      if (lead.length > 1) return `Tim ${kode} punya ${lead.length} Lead (${lead.map(o => o.pendek).join(', ')}). Satu tim satu Lead: ubah dulu salah satunya.`;
    }
    for (const o of aktif) {
      if (o.peran !== 'staff') continue;
      const atasan = per.get(o.lead);
      if (atasan && atasan.peran !== 'staff') continue;
      const dulu = daftar.find(x => x.id === o.lead);
      return `Atasan ${o.pendek} harus Lead atau Manager yang aktif.${dulu ? ` ${dulu.pendek} ${dulu.aktif ? 'kini Staff' : 'nonaktif'}: pindahkan dulu staff-nya ke atasan lain.` : ''}`;
    }
    const pendek = new Map();
    for (const o of aktif) {
      const k = o.pendek.toLowerCase();
      if (pendek.has(k)) return `Nama panggilan "${o.pendek}" dipakai ${pendek.get(k)} dan ${o.nama}. Nama panggilan harus unik karena dipakai untuk @sebut.`;
      pendek.set(k, o.nama);
    }
    return '';
  }

  /* Isian mode Dev → baris bersih; galat kalau baris itu atau organogram hasilnya tak sah. */
  function periksaOrang(b, barisLain = []) {
    const x = bersihOrang(b, true);
    const salah = salahOrganogram(susunOrang([...(barisLain || []).filter(r => r && String(r.id).toLowerCase() !== x.id), x]));
    if (salah) throw new Error(salah);
    return x;
  }

  /* Terapkan baris tab orang ke daftar hidup (di tempat) dan Lead tiap tim. Organogram yang
     rusak (mis. tab diubah manual) tak diterapkan: kembali ke bawaan, dan alasannya dikembalikan. */
  function aturOrang(baris) {
    const daftar = susunOrang(baris);
    const salah = salahOrganogram(daftar);
    const pakai = salah ? susunOrang([]) : daftar;
    ORANG.length = 0;
    ORANG_PER_ID.clear();
    NONAKTIF.clear();
    for (const o of pakai) {
      if (o.aktif) { ORANG.push(o); ORANG_PER_ID.set(o.id, o); } else NONAKTIF.set(o.id, o);
    }
    for (const kode of TIM_LEAD) {
      const l = ORANG.find(o => o.peran === 'lead' && o.tim === kode);
      TIM[kode].lead = l ? l.id : MANAGER;
    }
    return salah;
  }
  const nonaktif = () => [...NONAKTIF.values()];

  /* Kode → tahap ADDIE. DV = Development (id 'V'); R = jalur rutin, di luar ADDIE. */
  const tahapDariKode = kode => (/^DV/.test(kode) ? 'V' : /^[ADIE]/.test(kode) ? kode[0] : /^R/.test(kode) ? 'R' : '');
  /* [kode, nama, tim pemilik, direview Manager]. E11 dipegang tim pemilik output yang gagal QC. */
  const SUB_TAHAP = [
    ['A1', 'Intake kebutuhan/request', 'MG', true], ['A2', 'Riset pengguna dan kompetitor', 'AK'],
    ['A3', 'Analisis data dan gap', 'SI'], ['A4', 'Mapping kurikulum/kisi-kisi', 'AK'], ['A5', 'Analisis kebutuhan guru', 'CO'],
    ['A6', 'Penentuan target dan indikator keberhasilan', 'MG', true],
    ['D1', 'Rancangan produk/fitur', 'LA', true], ['D2', 'Blueprint soal', 'AK'], ['D3', 'Rancangan materi dan video', 'CO'],
    ['D4', 'Rancangan sistem/generator/plugin', 'SI'], ['D5', 'Rancangan journey dan Dibimbing', 'LA'], ['D6', 'Panduan/SOP/template', 'LA'],
    ['D7', 'Perencanaan paket TO/latsol', 'LA'],
    ['DV1', 'Produksi soal manual', 'AK'], ['DV2', 'Produksi soal dengan generator', 'AK'], ['DV3', 'Produksi materi/modul', 'CO'],
    ['DV4', 'Produksi video/syuting', 'CO'], ['DV5', 'Editing video/desain kreatif', 'CO'], ['DV6', 'Pengembangan sistem/plugin', 'SI'],
    ['DV7', 'Pembuatan prototype', 'SI'], ['DV8', 'Input ke SIADU/Markaz', 'LA'], ['DV9', 'Migrasi/perbaikan data', 'LA'],
    ['I1', 'Generate paket TO/latsol', 'LA'], ['I2', 'Setup course/category/chapter', 'LA'], ['I3', 'Setup journey/Dibimbing', 'LA'],
    ['I4', 'Show/hide dan publikasi', 'LA'], ['I5', 'Deploy sistem/fitur', 'SI'], ['I6', 'Distribusi pekerjaan ke guru', 'CO'],
    ['I7', 'Pelaksanaan live class', 'LA'], ['I8', 'Komunikasi peluncuran', 'MG', true],
    ['E1', 'QC soal', 'AK'], ['E2', 'QC materi/modul', 'AK'], ['E3', 'QC video', 'CO'], ['E4', 'QC SIADU', 'LA'], ['E5', 'QC Web', 'LA'],
    ['E6', 'QC Android', 'LA'], ['E7', 'QC iOS', 'LA'], ['E8', 'QC akun dan sistem penilaian', 'SI'], ['E9', 'Monitoring dan evaluasi guru', 'CO'],
    ['E10', 'Analisis report/feedback', 'CO'], ['E11', 'Revisi dan validasi ulang', ''], ['E12', 'Final approval dan penutupan', 'MG', true],
    ['R1', 'Rekap & administrasi', 'CO'], ['R2', 'Report berkala', 'CO'], ['R3', 'Show/hide harian', 'LA'], ['R4', 'Pemeliharaan data', 'LA'],
  ].map(([kode, nama, tim, manager]) => ({ kode, nama, tim, reviewManager: !!manager, tahap: tahapDariKode(kode), aktif: true }));
  const SUB_PER_KODE = new Map(SUB_TAHAP.map(s => [s.kode, s]));
  const subTahap = kode => SUB_PER_KODE.get(kode) || null;
  /* Lead yang mendelegasikan task di sub-stage itu (tim pemiliknya). */
  const leadSub = kode => { const s = subTahap(kode); return s && TIM[s.tim] ? TIM[s.tim].lead : ''; };
  /* Judul task untuk layar (2.69.0): kode di depan judul lama ("DV8 · Latsol") diganti nama pekerjaannya,
     atau dibuang bila nama itu sudah tampil di sampingnya. */
  const judulPokok = t => { const awal = `${t.sub} · `, j = String(t.title || ''); const s = subTahap(t.sub), p = t.sub && j.startsWith(awal) ? j.slice(awal.length) : j; return s && p.startsWith(s.nama + ' · ') ? p.slice(s.nama.length + 3) : p; };
  const judulTask = t => { const s = subTahap(t.sub), p = judulPokok(t); return s && p !== t.title ? (p.startsWith(s.nama) ? p : `${s.nama} · ${p}`) : p; };
  const namaSub = kode => { const s = subTahap(kode); return s ? `${s.kode} · ${s.nama}` : ''; };


  /* ---------- Tanggal (YYYY-MM-DD, zona lokal) ---------- */

  const pad2 = n => String(n).padStart(2, '0');
  function isoHari(waktu) {
    if (!waktu) return '';
    const d = new Date(waktu);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function keTanggal(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function selisihHari(dari, ke) {
    return Math.round((keTanggal(ke) - keTanggal(dari)) / 864e5);
  }
  function tambahHari(iso, n) {
    const d = keTanggal(iso);
    d.setDate(d.getDate() + n);
    return isoHari(d);
  }

  /* ---------- Hari kerja (2.59.0, permintaan user) ----------
     Sabtu dan Minggu tak dihitung untuk tenggat: tenggat yang dipilih atau diubah harus Senin–
     Jumat (wajibHariKerja), dan jarak serta keterlambatan dihitung dalam hari kerja. Libur
     nasional belum dihitung. Tenggat lama yang sudah jatuh di akhir pekan tetap sah selama tak
     diubah. */
  const urutHari = iso => (keTanggal(iso).getDay() + 6) % 7;   // Senin 0 … Minggu 6
  const akhirPekan = iso => urutHari(iso) >= 5;
  /* Jumlah hari kerja di (dari, ke]; 0 bila ke ≤ dari. Tanpa perulangan per hari (dulu dibatasi
     90 hari supaya tak lambat). */
  function hariKerja(dari, ke) {
    if (!dari || !ke || ke <= dari) return 0;
    const n = selisihHari(dari, ke);
    let kerja = Math.floor(n / 7) * 5;
    for (let i = 0, w = urutHari(dari); i < n % 7; i++) {
      w = (w + 1) % 7;
      if (w < 5) kerja++;
    }
    return kerja;
  }
  /* Seperti hariKerja, bertanda: negatif bila ke sebelum dari. */
  const jarakHariKerja = (dari, ke) => (ke >= dari ? hariKerja(dari, ke) : -hariKerja(ke, dari));
  /* Tanggal itu bila hari kerja; Sabtu atau Minggu menjadi Senin sesudahnya. */
  const hariKerjaBerikut = iso => (iso && akhirPekan(iso) ? tambahHari(iso, 7 - urutHari(iso)) : iso);
  /* n hari kerja sesudah iso (n < 0: sebelumnya), dihitung dari hariKerjaBerikut(iso). Hasilnya
     selalu hari kerja. */
  function tambahHariKerja(iso, n) {
    let d = hariKerjaBerikut(iso);
    const arah = n < 0 ? -1 : 1;
    let sisa = Math.abs(Math.trunc(Number(n) || 0));
    d = tambahHari(d, arah * Math.floor(sisa / 5) * 7);
    sisa %= 5;
    while (sisa > 0) {
      d = tambahHari(d, arah);
      if (!akhirPekan(d)) sisa--;
    }
    return d;
  }
  /* Berapa hari kerja sebuah tenggat terlewati pada hariIni: hari kerja sesudah tenggat sampai
     hariIni, paling sedikit 1 selama sudah lewat. Tenggat Jumat: Sabtu, Minggu, dan Senin sama-sama
     telat 1 hari; Selasa 2 hari. */
  const hariTelat = (due, hariIni) => (due && hariIni && due < hariIni ? Math.max(1, hariKerja(due, hariIni)) : 0);
  const TENGGAT_AKHIR_PEKAN = 'Tenggat tidak boleh hari Sabtu atau Minggu. Pilih hari kerja (Senin–Jumat).';
  /* Tenggat yang dipilih atau diubah (berbeda dari `lama`) harus hari kerja. Dipanggil sebelum
     data diubah. Format tanggalnya diperiksa di tempat masing-masing. */
  function wajibHariKerja(due, lama = '') {
    const d = String(due == null ? '' : due).trim();
    if (d && d !== String(lama == null ? '' : lama).trim() && /^\d{4}-\d{2}-\d{2}$/.test(d) && akhirPekan(d)) throw new Error(TENGGAT_AKHIR_PEKAN);
  }

  /* ---------- Tanggal kerja (2.63.0, permintaan user) ----------
     Pekerjaan yang diinput belakangan (mis. rekap November yang baru dimasukkan Desember) boleh
     membawa waktu pengerjaannya: t.mulaiKerja dan t.selesaiKerja (epoch ms, dibaca sebagai waktu
     Asia/Jakarta). createdAt dan selesaiAt tetap waktu input yang asli; notifikasi, log, dan
     penomoran memakai yang asli. Semua yang menghitung KAPAN pekerjaan terjadi (Laporan, rekap,
     linimasa Pengembangan, grafik mingguan, tepat waktu, urutan) lewat waktuEfektif/hariEfektif.
     Tersimpan di jurnal data real dan _payload MySQL, tanpa kolom baru (seperti penugasan).
     Hari selalu dihitung di WIB, bukan zona mesin: server berjalan di UTC, jadi pukul 00.00–07.00
     WIB di sana masih hari sebelumnya. Jam 00:00 berarti "tanggalnya saja, tanpa jam". */
  const GESER_WIB = 7 * 36e5;
  const BATAS_MUNDUR_KERJA = 60;
  const isoWib = ms => (Number(ms) > 0 ? new Date(Number(ms) + GESER_WIB).toISOString() : '');
  const hariWib = ms => isoWib(ms).slice(0, 10);
  const jamWib = ms => isoWib(ms).slice(11, 16);
  /* "YYYY-MM-DDTHH:MM" atau "YYYY-MM-DD" (waktu Asia/Jakarta) → epoch ms; 0 kalau tak sah. */
  function bacaWaktuKerja(nilai) {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T([01]\d|2[0-3]):([0-5]\d))?$/.exec(String(nilai == null ? '' : nilai).trim());
    if (!m) return 0;
    const ms = Date.parse(`${m[1]}T${m[2] || '00'}:${m[3] || '00'}:00+07:00`);
    return Number.isFinite(ms) && hariWib(ms) === m[1] ? ms : 0;
  }
  const adaJamKerja = ms => !!ms && jamWib(ms) !== '00:00';
  /* Kebalikan bacaWaktuKerja; yang tanpa jam ditulis tanggalnya saja. '' bila kosong. */
  const teksWaktuKerja = ms => (!ms ? '' : adaJamKerja(ms) ? `${hariWib(ms)}T${jamWib(ms)}` : hariWib(ms));
  const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tanggalCatat = ms => {
    const [y, b, h] = hariWib(ms).split('-').map(Number);
    return y ? `${h} ${BULAN_PENDEK[b - 1]} ${y}${adaJamKerja(ms) ? ' ' + jamWib(ms).replace(':', '.') : ''}` : '—';
  };
  /* Hanya task di luar proyek yang tanpa tinjauan: pembaruan Pengembangan dan task rutin. Task
     proyek, hasil permintaan ke tim DAE, dan penugasan Manager ditinjau orang lain, jadi waktunya
     selalu waktu input (memundurkannya akan mengubah hitungan tepat waktunya). */
  /* Task rutin buatan staff yang ditinjau Lead-nya (2.66.0) tetap boleh membawa tanggal kerja:
     Lead melihatnya saat meninjau, dan tepat waktunya memakai saat diajukan (waktuKumpul). */
  const jenisTanggalKerja = t => !!t && t.lane !== 'proyek' && !t.project && !t.permintaanDae && !t.penugasan;
  const bolehTanggalKerja = (t, me) => jenisTanggalKerja(t) && t.status !== 'Ditinjau' && !(tinjauRutin(t) && selesai(t)) && t.pic === me && ORANG_PER_ID.has(me) && !menungguAmbil(t);
  /* SATU fungsi untuk tanggal efektif: waktu pengerjaan kalau ada, selain itu waktu input.
     sisi = 'mulai' atau 'selesai'. 0 bila belum. */
  function waktuEfektif(t, sisi = 'selesai') {
    const kerja = jenisTanggalKerja(t) ? Number(sisi === 'mulai' ? t.mulaiKerja : t.selesaiKerja) || 0 : 0;
    return kerja || Number(sisi === 'mulai' ? t.createdAt : t.selesaiAt) || 0;
  }
  const pakaiTanggalKerja = (t, sisi = 'selesai') => jenisTanggalKerja(t) && !!Number(sisi === 'mulai' ? t.mulaiKerja : t.selesaiKerja);
  /* Harinya (YYYY-MM-DD): waktu pengerjaan di WIB, waktu input seperti biasa. */
  const hariEfektif = (t, sisi = 'selesai') => (pakaiTanggalKerja(t, sisi) ? hariWib(waktuEfektif(t, sisi)) : isoHari(waktuEfektif(t, sisi)));
  /* Hari input yang perlu disebut di samping tanggal kerja ("Diinput 17 Des 2026"); '' bila sama. */
  function hariInput(t, sisi = selesai(t) ? 'selesai' : 'mulai') {
    if (!pakaiTanggalKerja(t, sisi)) return '';
    // Yang ditinjau: hari diajukannya, bukan hari Lead menyetujuinya.
    const input = isoHari(sisi === 'mulai' ? t.createdAt : tinjauRutin(t) ? waktuKumpul(t) : t.selesaiAt);
    return input && input !== hariEfektif(t, sisi) ? input : '';
  }
  /* Terakhir bergerak, menurut tanggal kerjanya. Task yang masih berjalan dan disentuh lagi pada
     hari lain sesudah diinput memang bergerak hari itu, jadi dihitung apa adanya. */
  function terakhirEfektif(t) {
    const asli = Math.max(Number(t.updatedAt) || 0, Number(t.selesaiAt) || 0);
    if (selesai(t)) return pakaiTanggalKerja(t) ? waktuEfektif(t) : asli;
    if (!pakaiTanggalKerja(t, 'mulai') || hariWib(asli) > hariWib(t.createdAt)) return asli;
    return waktuEfektif(t, 'mulai');
  }
  /* Satu isian tanggal kerja yang baru atau diubah: format, tidak mendatang, paling lama 60 hari ke
     belakang. waktu = jam server (bukan p.hari, yang dikirim pengirimnya). */
  function periksaWaktuKerja(nilai, nama, waktu) {
    const ms = bacaWaktuKerja(nilai);
    if (!ms) throw new Error(`${nama} tidak valid. Pakai format YYYY-MM-DD atau YYYY-MM-DDTHH:MM (waktu Asia/Jakarta).`);
    if (ms > waktu) throw new Error(`${nama} tidak boleh mendatang.`);
    if (hariWib(ms) < tambahHari(hariWib(waktu), -BATAS_MUNDUR_KERJA)) throw new Error(`${nama} paling lama ${BATAS_MUNDUR_KERJA} hari ke belakang.`);
    return ms;
  }
  /* Selesai sebelum mulai? Jamnya dibandingkan hanya kalau keduanya memang jam pengerjaan; waktu
     input bukan jam mulai, jadi terhadapnya cukup harinya. */
  function urutKerjaSalah(mulaiKerja, createdAt, selesaiKerja, selesaiAt) {
    const akhir = selesaiKerja || selesaiAt;
    if (adaJamKerja(mulaiKerja) && (!selesaiKerja || adaJamKerja(selesaiKerja))) return akhir < mulaiKerja;
    return hariWib(akhir) < hariWib(mulaiKerja || createdAt);
  }
  const TOLAK_JENIS_KERJA = 'Tanggal pengerjaan hanya untuk pembaruan Pengembangan dan task rutin. Task yang perlu ditinjau memakai waktu input.';
  const TOLAK_PIC_KERJA = 'Tanggal pengerjaan hanya bisa diisi PIC task itu sendiri.';
  const TOLAK_TINJAU_KERJA = 'Tanggal kerja tidak bisa diubah selama ditinjau atau sesudah disetujui. Tarik dari tinjauan atau buka kembali task-nya dulu.';
  const TOLAK_URUT_KERJA = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  /* Isian "Tanggal pengerjaan" saat task dibuat. Hari ini tanpa jam = tak ada yang perlu dicatat. */
  function mulaiKerjaBaru(f, p, me, waktu) {
    if (!teks(f.mulaiKerja)) return 0;
    if (p) throw new Error(TOLAK_JENIS_KERJA);
    if (f.pic !== me) throw new Error(TOLAK_PIC_KERJA);   // termasuk penugasan Manager ke orang lain
    const ms = periksaWaktuKerja(f.mulaiKerja, 'Tanggal pengerjaan', waktu);
    return !adaJamKerja(ms) && hariWib(ms) === hariWib(waktu) ? 0 : ms;
  }
  /* "Kapan selesai dikerjakan?" saat task ditandai selesai. */
  function selesaiKerjaBaru(t, nilai, me, waktu) {
    if (!teks(nilai)) return 0;
    if (!jenisTanggalKerja(t)) throw new Error(TOLAK_JENIS_KERJA);
    if (!bolehTanggalKerja(t, me)) throw new Error(TOLAK_PIC_KERJA);
    const ms = periksaWaktuKerja(nilai, 'Tanggal selesai', waktu);
    if (urutKerjaSalah(Number(t.mulaiKerja) || 0, t.createdAt, ms, waktu)) throw new Error(TOLAK_URUT_KERJA);
    return !adaJamKerja(ms) && hariWib(ms) === hariWib(waktu) ? 0 : ms;
  }
  /* Perlu ditanya kapan selesainya? Task yang dikerjakan sebelum hari ini dan baru ditandai selesai
     sekarang; bawaannya tanggal kerjanya (hari ini bila itu sudah lewat batas 60 hari). */
  const perluTanyaSelesai = (t, me, waktu) => bolehTanggalKerja(t, me) && !!t.mulaiKerja && hariWib(t.mulaiKerja) < hariWib(waktu);
  const bawaanSelesaiKerja = (t, waktu) => {
    const h = hariEfektif(t, 'mulai');
    return h < tambahHari(hariWib(waktu), -BATAS_MUNDUR_KERJA) ? hariWib(waktu) : h;
  };
  /* Koreksi oleh PIC. f = { mulai, selesai } ("YYYY-MM-DD[THH:MM]"; '' = kembali ke waktu input;
     tak disebut = tetap). Yang tak diubah tak diperiksa batas 60 harinya lagi. Nilai lama dan baru
     dicatat di log; updatedAt sengaja tak disentuh supaya "terakhir diperbarui" tak ikut maju. */
  function ubahTanggalKerja(data, t, f, me, waktu) {
    if (tinjauRutin(t) && (t.status === 'Ditinjau' || selesai(t))) throw new Error(TOLAK_TINJAU_KERJA);
    if (!jenisTanggalKerja(t) || t.status === 'Ditinjau') throw new Error(TOLAK_JENIS_KERJA);
    if (!bolehTanggalKerja(t, me)) throw new Error(TOLAK_PIC_KERJA);
    const baru = (kunci, nama, lama, input) => {
      if (f[kunci] === undefined) return lama;
      const isi = teks(f[kunci]);
      if (!isi) return 0;
      if (lama && isi === teksWaktuKerja(lama)) return lama;
      // Sama dengan hari inputnya dan tanpa jam: tak ada yang berbeda dari waktu input.
      const ms = bacaWaktuKerja(isi);
      if (ms && !adaJamKerja(ms) && hariWib(ms) === hariWib(input)) return 0;
      return periksaWaktuKerja(isi, nama, waktu);
    };
    const lama = { mulai: Number(t.mulaiKerja) || 0, selesai: Number(t.selesaiKerja) || 0 };
    if (!selesai(t) && teks(f.selesai)) throw new Error('Tanggal selesai diisi setelah task ditandai selesai.');
    const mulai = baru('mulai', 'Tanggal mulai', lama.mulai, t.createdAt);
    const akhir = selesai(t) ? baru('selesai', 'Tanggal selesai', lama.selesai, t.selesaiAt) : 0;
    if (selesai(t) && urutKerjaSalah(mulai, t.createdAt, akhir, t.selesaiAt)) throw new Error(TOLAK_URUT_KERJA);
    const ubah = [];
    const catat = (nama, dari, ke, input) => { if (dari !== ke) ubah.push(`${nama} ${tanggalCatat(dari || input)} → ${tanggalCatat(ke || input)}`); };
    catat('mulai', lama.mulai, mulai, bacaWaktuKerja(hariWib(t.createdAt)));
    if (selesai(t)) catat('selesai', lama.selesai, akhir, bacaWaktuKerja(hariWib(t.selesaiAt)));
    if (!ubah.length) return t;
    if (mulai) t.mulaiKerja = mulai; else delete t.mulaiKerja;
    if (akhir) t.selesaiKerja = akhir; else delete t.selesaiKerja;
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Tanggal kerja diubah: ${ubah.join(', ')}`, me, waktu);
    return t;
  }

  /* ---------- Keadaan task ---------- */

  const selesai = t => t.status === 'Selesai';
  const aktif = t => !selesai(t);
  /* Indeks task per ID. Sejak 2.43.0 juga membawa daftar proyeknya (rujukan, bukan salinan),
     supaya aturan tunggu tahu proyek mana yang urutan ADDIE-nya diketatkan. Sejak 2.46.0 juga
     membawa datanya (rujukan), supaya peninjau task hasil permintaan ke DAE bisa mencari
     permintaan dan proyek asalnya (peninjauDae). */
  const indeks = data => { const m = new Map(data.tasks.map(t => [t.id, t])); m.proyekDaftar = data.projects || []; m.sumber = data; return m; };
  const proyekKetat = (perId, id) => !!(perId && perId.proyekDaftar && id && perId.proyekDaftar.some(p => p.id === id && p.ketat));
  /* Kelompok per indeks — task per proyek, anak per induk — dihitung sekali per indeks. Indeks
     dibuat ulang setiap jumlah task berubah, dan proyek atau induk sebuah task tak berubah
     sesudah dibuat; statusnya tetap dibaca langsung dari objek task-nya. */
  const KELOMPOK = new WeakMap();
  function kelompok(perId) {
    let k = KELOMPOK.get(perId);
    if (!k) {
      k = { proyek: new Map(), anak: new Map() };
      const masuk = (peta, kunci, t) => { if (!peta.has(kunci)) peta.set(kunci, []); peta.get(kunci).push(t); };
      for (const x of perId.values()) {
        if (x.project) masuk(k.proyek, x.project, x);
        if (x.induk) masuk(k.anak, x.induk, x);
      }
      KELOMPOK.set(perId, k);
    }
    return k;
  }
  const anakTask = (perId, id) => kelompok(perId).anak.get(id) || [];
  /* ---------- Yang ditunggu sebuah task: ADDIE per tim (2.19.0) ----------
     Halaman proyek dibagi per tim pemilik sub-stage (tab DAE · RAD · LNA · CLO), dan tiap tim
     menjalankan ADDIE-nya sendiri (keputusan user 2026-10-13, menggantikan tahap ADDIE bersama
     sejak 0.15.0). Task proyek menunggu:
       fase    — task tim yang sama di fase lebih awal, siklus sama (bawaan; mati bila lepasFase);
       atur    — task yang dipilih Lead timnya (t.tunggu), boleh dari tim lain: serah-terima;
       gerbang — task Manager di Analysis (A1, A6): Design dan sesudahnya di tiap tim menunggunya;
       tutup   — E12 menunggu semua task lain di siklusnya.
     Sejak 2.43.0 (permintaan user: "ADDIE dibuat fleksibel, ketika masih di A, V tetap bisa
     dikerjakan") fase dan gerbang hanya PENGINGAT (saran: true): tetap terdaftar dan tampil, tapi
     tak menahan. Yang diatur dan tutup tetap menahan. Proyek yang diketatkan (p.ketat) kembali
     memakai fase dan gerbang sebagai penahan.
     Tim yang berbeda tak saling menunggu kecuali lewat gerbang atau yang diatur. Task turunan
     mengikuti induknya. Task yang diatur menunggu task setim di fase lebih lambat (mis. I4 tayang
     menunggu QC E4–E6) berdiri di fase itu (faseUrut), sehingga task fase itu tak balik
     menunggunya: urutan bawaan dan yang diatur tak pernah saling mengunci. Task lain (rutin,
     atau proyek tanpa tahap) tetap menunggu task di deps-nya. */
  const tungguTahap = t => t.lane === 'proyek' && !!t.project && URUT_TAHAP.includes(t.stage);
  const urutFase = s => URUT_TAHAP.indexOf(s);
  /* Tim sebuah task di halaman proyek: tim pemilik sub-stage-nya; task turunan ikut induknya. */
  function timJalur(t, perId) {
    const induk = t.induk && perId ? perId.get(t.induk) : null;
    return timTask(induk || t);
  }
  const akarTask = (t, perId) => (t.induk && perId.get(t.induk)) || t;
  const sesiklus = (t, perId) => (kelompok(perId).proyek.get(t.project) || [])
    .filter(x => (x.cycle || 1) === (t.cycle || 1) && URUT_TAHAP.includes(x.stage));
  /* Fase tempat task berdiri di urutan timnya: fasenya sendiri, atau fase task setim paling
     lambat yang diatur untuk ditunggunya (I4 yang menunggu E6 berdiri di Evaluation). */
  function faseUrut(x, perId, memo = new Map(), jalan = new Set()) {
    const akar = akarTask(x, perId);
    if (memo.has(akar.id)) return memo.get(akar.id);
    let f = urutFase(akar.stage);
    if (jalan.has(akar.id)) return f;   // putaran yang diatur: berhenti di sini
    jalan.add(akar.id);
    const tim = timTask(akar);
    const dulu = akar.alur && akar.alur.urut ? sesiklus(akar, perId).filter(y => !y.induk && y.alur && y.alur.id === akar.alur.id && y.alur.urut && y.alur.urut < akar.alur.urut) : [];
    for (const y of [...(akar.tunggu || []).map(id => perId.get(id)), ...dulu]) {
      if (y && y.project === akar.project && (y.cycle || 1) === (akar.cycle || 1) && timJalur(y, perId) === tim) f = Math.max(f, faseUrut(y, perId, memo, jalan));
    }
    jalan.delete(akar.id);
    memo.set(akar.id, f);
    return f;
  }
  /* Semua yang ditunggu sebuah task, selesai maupun belum: [{ t, jenis }]. */
  function ditunggu(t, perId) {
    if (!tungguTahap(t)) return (t.deps || []).map(id => perId.get(id)).filter(Boolean).map(x => ({ t: x, jenis: 'atur' }));
    const akar = akarTask(t, perId);
    const siklus = sesiklus(akar, perId);
    const out = [];
    const ada = new Set([t.id, akar.id]);
    const tambah = (x, jenis, saran = false) => { if (!ada.has(x.id)) { ada.add(x.id); out.push(saran ? { t: x, jenis, saran: true } : { t: x, jenis }); } };
    const saran = !proyekKetat(perId, akar.project);
    if (akar.sub === 'E12') {
      for (const x of siklus) if (x.sub !== 'E12') tambah(x, 'tutup');
      return out;
    }
    for (const id of akar.tunggu || []) {
      const x = perId.get(id);
      if (x && siklus.includes(x)) tambah(x, 'atur');
    }
    // Alur (2.69.0): input menunggu QC kontennya; langkah lain sebelum task ini hanya
    // pengingat, kecuali di proyek yang urutannya diketatkan.
    if (akar.alur) {
      const isiAlur = siklus.filter(x => x !== akar && !x.induk && x.alur && x.alur.id === akar.alur.id);
      if (kunciInput(akar)) for (const x of isiAlur) if (QC_KONTEN.has(x.sub)) tambah(x, 'atur');
      if (akar.alur.urut) for (const x of isiAlur) if (x.alur.urut && x.alur.urut < akar.alur.urut) tambah(x, saran ? 'alur' : 'atur', saran);
      if (saran) return out;   // urutan alur menggantikan pengingat fase dan gerbang
    }
    const tim = timTask(akar);
    const fase = urutFase(akar.stage);
    if (tim !== 'MG' && fase > 0) for (const x of siklus) if (x.stage === 'A' && timJalur(x, perId) === 'MG') tambah(x, 'gerbang', saran);
    if (!akar.lepasFase) {
      const memo = new Map();
      for (const x of siklus) if (timJalur(x, perId) === tim && faseUrut(x, perId, memo) < fase) tambah(x, 'fase', saran);
    }
    return out;
  }
  /* ---------- QC konten (permintaan Manager) ----------
     QC soal, materi, dan video dikerjakan orang yang berbeda dari pembuat kontennya, dan tim
     berikutnya baru mulai (dan diberi tahu) sesudah QC itu DISETUJUI, bukan sekadar diajukan. */
  const QC_KONTEN = new Set(['E1', 'E2', 'E3']);
  const PRODUKSI_KONTEN = /^DV[1-5]$/;
  const kunciInput = t => t.sub === 'DV8' && !!t.alur && !t.alur.buka;
  // Yang benar-benar mengerjakan: PIC task turunannya, atau PIC task itu bila tak dibagi.
  const pelakuTask = (t, perId) => { const anak = anakTask(perId, t.id); return anak.length ? [...new Set(anak.map(x => x.pic))] : [t.pic]; };
  function pembuatKonten(t, perId) {
    const akar = t && akarTask(t, perId);
    if (!akar || !akar.project || !QC_KONTEN.has(akar.sub)) return [];
    const sealur = akar.alur ? sesiklus(akar, perId).filter(x => !x.induk && x.alur && x.alur.id === akar.alur.id) : [];
    const sumber = [...new Set([...(akar.tunggu || []).map(id => perId.get(id)), ...(akar.deps || []).map(id => perId.get(id)), ...sealur])].filter(x => x && PRODUKSI_KONTEN.test(x.sub));
    return [...new Set(sumber.flatMap(x => pelakuTask(x, perId)))];
  }
  const salahQc = (t, pic, perId) => (pembuatKonten(t, perId).includes(pic) ? `${orang(pic).pendek} ikut membuat kontennya, jadi QC-nya harus orang lain.` : '');

  /* Yang ditunggu masih menahan? Sejak 2.30.0 (permintaan user) task yang sudah diajukan dan
     sedang ditinjau tak lagi menahan: langkah berikutnya, juga di tim lain, boleh berjalan sejajar
     selagi Lead atau Manager meninjaunya. Sejak 2.34.2 (permintaan user) begitu pula task yang
     ditandai tertahan: hambatannya tak ikut menghentikan langkah berikutnya. E12 tetap menunggu
     semua task lain benar-benar selesai (disetujui), supaya siklus tak tertutup sebelum
     tinjauannya beres. */
  const masihMenahan = x => !x.saran && aktif(x.t) && (x.jenis === 'tutup' || QC_KONTEN.has(x.t.sub) || (x.t.status !== 'Ditinjau' && !x.t.tertahan));
  /* Pengingat urutan ADDIE (2.43.0): fase dan gerbang yang belum beres, tapi tak menahan. */
  const pengingatFase = (t, perId) => ditunggu(t, perId).filter(x => x.saran && aktif(x.t) && x.t.status !== 'Ditinjau' && !x.t.tertahan);
  /* Mengetatkan (fase dan gerbang kembali menahan) atau melonggarkan urutan ADDIE satu proyek. */
  function aturUrutanProyek(data, p, ketat, me, waktu) {
    wajibIzin(me, 'proyek.urutan');
    if (!!p.ketat === !!ketat) return p;
    p.ketat = !!ketat;
    catatLog(data, 'gate', `${p.id} · ${p.name}`, ketat ? 'Urutan proyek diketatkan' : 'Urutan proyek dilonggarkan', me, waktu);
    return p;
  }
  const tungguBelum = (t, perId) => ditunggu(t, perId).filter(masihMenahan);
  /* Kapan task terakhir diajukan (0 bila tak sedang ditinjau). */
  const waktuDiajukan = t => (t.status === 'Ditinjau' ? Math.max(0, ...(t.tinjauan || []).filter(r => r.action === 'Diajukan').map(r => r.at || 0)) : 0);
  function depsBelum(t, perId) {
    return tungguBelum(t, perId).map(x => x.t);
  }
  /* Jalur saling menunggu yang kembali ke task ini (mis. urutan yang diatur tak sengaja
     memutar), atau null. Task turunan diwakili induknya. */
  function putaranTunggu(t, perId) {
    const asal = akarTask(t, perId);
    const lihat = new Set([asal.id]);
    const jalur = [asal.id];
    const cari = x => {
      for (const y0 of depsBelum(x, perId)) {
        const y = akarTask(y0, perId);
        if (y === asal) return true;
        if (lihat.has(y.id)) continue;
        lihat.add(y.id);
        jalur.push(y.id);
        if (cari(y)) return true;
        jalur.pop();
      }
      return false;
    };
    return cari(asal) ? [...jalur, asal.id] : null;
  }
  /* terhambat = belum bisa dikerjakan sekarang (ditandai tertahan, atau menunggu task
     lain). ditandaiTertahan = hanya yang sengaja ditandai orang dengan alasan; inilah
     yang dihitung sebagai masalah. Menunggu urutan proses itu wajar, bukan masalah. */
  const terhambat = (t, perId) => aktif(t) && (!!t.tertahan || depsBelum(t, perId).length > 0);
  const ditandaiTertahan = t => aktif(t) && !!t.tertahan;
  /* Sejak 2.30.0 (permintaan user) task yang sudah diajukan (Ditinjau) sudah dikumpulkan: tak
     lagi dihitung telat walau tinjauannya lewat tenggat. Kalau dikembalikan, ia terbaca telat lagi. */
  const telat = (t, hariIni) => aktif(t) && t.status !== 'Ditinjau' && !!t.due && t.due < hariIni;
  /* Kapan hasil kerjanya dikumpulkan: saat diajukan terakhir sebelum disetujui (yang ditinjau),
     atau saat ditandai selesai (yang tanpa tinjauan). 0 bila belum. */
  function waktuKumpul(t) {
    if (t.status === 'Ditinjau') return waktuDiajukan(t);
    if (!selesai(t)) return 0;
    if (pakaiTanggalKerja(t) && !tinjauRutin(t)) return waktuEfektif(t);
    const aju = (t.tinjauan || []).filter(r => r.action === 'Diajukan' && (r.at || 0) <= (t.selesaiAt || Infinity)).map(r => r.at || 0);
    return aju.length ? Math.max(...aju) : t.selesaiAt || 0;
  }
  const hariKumpul = t => (selesai(t) && pakaiTanggalKerja(t) && !tinjauRutin(t) ? hariEfektif(t) : isoHari(waktuKumpul(t)));
  /* Dikumpulkan sesudah tenggatnya? Dipakai Laporan, rekap, dan penandanya di layar. */
  const lewatTenggat = t => !!t.due && hariKumpul(t) > t.due;

  /* Siapa yang meninjau task ini sebelum selesai. null = tanpa tinjauan.
     Task rutin tak perlu ditinjau; yang terlanjur Ditinjau (bawaan "Review PM"
     dari v1) diputuskan Manager. Sub-stage bertanda Manager (A1, A6, D1, I8, E12)
     selalu direview Manager; selainnya output staff oleh Lead-nya, output Lead oleh
     Manager. perId (indeks(data)) hanya dipakai task hasil permintaan ke DAE (peninjauDae); sebaiknya
     selalu dilewatkan supaya semua tempat memilih peninjau yang sama. */
  /* Penugasan Manager di Pengembangan (2.54.0, permintaan user): pembaruan inisiatif yang
     diberikan Manager ke orang lain sebagai penugasan (t.penugasan = ID Manager itu): bertenggat,
     diajukan dengan hasil kerja, dan ditinjau Manager itu sebelum selesai. Pembaruan yang dicatat
     sendiri (juga oleh agen) tetap tanpa tinjauan. Ditandai saat dibuat (form Tambah pembaruan)
     atau lewat Ubah task; tersimpan di jurnal data real dan _payload MySQL, tanpa kolom baru. */
  const penugasanManager = t => !!t && !!t.penugasan && !!t.inisiatif && t.lane !== 'proyek' && !t.permintaanDae
    && t.penugasan !== t.pic && ORANG_PER_ID.has(t.penugasan) && orang(t.penugasan).peran === 'manager';
  /* Task rutin buatan staff sendiri (2.66.0, permintaan user): langsung dikerjakan tanpa izin,
     tapi sebelum selesai ditinjau Lead-nya (Manager bila Lead-nya tak aktif). t.tinjauLead
     dipasang saat dibuat: true = ditinjau; false = R3 (harian, dikecualikan), yang menjadi true
     kalau jenisnya diganti. Task lama tak punya penandanya, jadi aturannya tak berubah. Task
     yang sudah ditandai tetap ditinjau walau jenisnya diganti ke R3. Yang diberikan Lead,
     lahir dari permintaan orang lain, atau dipegang Lead tak ditandai atau tak berlaku. */
  const TANPA_TINJAU_RUTIN = 'R3';
  const tinjauRutin = t => !!t && t.tinjauLead === true && t.lane !== 'proyek' && !t.permintaanDae && !t.induk
    && !penugasanManager(t) && orang(t.pic).peran === 'staff';
  /* Bantuan luar tim (2.56.0, permintaan user): PIC task turunan boleh dari tim lain, mis. Dhea
     (CLO) membantu tim RAD, dan task-nya tetap milik tim pembaginya. t.bantuan = ID Lead pembagi,
     t.bantuanTunggu = PIC belum menjawab. Keduanya hanya ada selama PIC di luar tim pembagi. */
  const bantuanLuarTim = t => !!t && !!t.induk && !!t.bantuan && t.bantuan !== t.pic;
  const menungguAmbil = t => bantuanLuarTim(t) && aktif(t) && !!t.bantuanTunggu;
  // Yang belum diambil ditanggung Lead pemiliknya, bukan PIC yang belum menyetujui (keputusan user).
  const penanggung = t => (menungguAmbil(t) ? t.bantuan : t.pic);
  function peninjau(t, perId) {
    if (t.permintaanDae) return peninjauDae(t, perId);
    if (penugasanManager(t)) return t.penugasan;
    if (tinjauRutin(t)) return ORANG_PER_ID.has(orang(t.pic).lead) ? orang(t.pic).lead : MANAGER;
    if (t.lane !== 'proyek') return t.status === 'Ditinjau' ? MANAGER : null;
    const o = orang(t.pic);
    if (o.peran === 'manager') return null;
    // Bantuan luar tim ditinjau Lead pembaginya, bukan atasan PIC-nya; Lead yang membantu juga ditinjau.
    if (bantuanLuarTim(t)) return ORANG_PER_ID.has(t.bantuan) ? t.bantuan : MANAGER;
    // Task turunan ditinjau atasan PIC-nya (Lead yang membaginya), juga untuk sub-stage bertanda Manager.
    if (t.induk && o.peran === 'staff') return o.lead || MANAGER;
    // Turunan yang dikerjakan Lead itu sendiri (2.21.0) tak ditinjau lagi: induknya tetap
    // mengikuti aturan tinjauan PIC-nya dan menunggu semua turunannya selesai.
    if (t.induk && o.peran === 'lead') return null;
    const s = subTahap(t.sub);
    if (s && s.reviewManager) return MANAGER;
    const minta = peninjauMinta(t);
    if (minta) return minta;
    if (o.peran === 'lead') return MANAGER;
    return o.lead || MANAGER;
  }
  /* Task hasil permintaan lanjutan (2.38.0, permintaan user): ditinjau Lead tim peminta, bukan
     Lead PIC atau Manager. Contoh user: DAE membuat generator dari hasil kerja RAD, maka yang
     menyetujui RAD (Andika); Manager hanya memantau. t.diminta = orang yang meminta, diisi saat
     permintaan diterima. Tak berlaku untuk task turunan, untuk sub-stage yang direview Manager
     (diperiksa peninjau lebih dulu), dan kalau Lead itu PIC-nya sendiri (permintaan di dalam tim). */
  function peninjauMinta(t) {
    if (!t || !t.diminta || t.lane !== 'proyek' || t.induk) return '';
    const lead = leadDari(t.diminta);
    return lead && lead !== t.pic && ORANG_PER_ID.has(lead) ? lead : '';
  }
  /* Task hasil permintaan ke tim DAE (2.46.0, permintaan user): WAJIB ditinjau pengirim
     permintaannya (t.peminta), bukan Lead DAE dan bukan Manager. Rantainya, dihitung ulang setiap
     dibaca (jadi mengikuti organogram saat task diajukan dan saat ditinjau, tak hanya saat Terima):
       1. pengirim, kalau masih aktif dan bukan PIC task-nya;
       2. Lead tim peminta (leadDari tetap terbaca untuk orang yang dinonaktifkan);
       3. anggota aktif lain tim peminta: yang terlibat di proyek asal dulu (PIC atau pendukung salah
          satu task proyek itu), selebihnya menurut urutan organogram.
     Tak pernah PIC task itu sendiri, Manager, atau Dev (akun Dev tak bisa menulis data real, jadi
     tinjauan yang jatuh ke Dev buntu). '' = belum ada peninjau aktif di tim peminta: task tetap
     Ditinjau dengan peringatannya (peringatanPeninjauDae) sampai ada anggota tim itu yang aktif;
     Lead DAE dan Manager hanya memantau, tak bisa menyetujui. perId (indeks(data)) memberi tahu
     permintaan dan proyek asalnya; tanpa itu langkah 3 hanya menurut urutan organogram. */
  function timPemintaDae(t, perId) {
    const m = perId && perId.sumber ? cariMintaDae(perId.sumber, t.permintaanDae) : null;
    if (m && TIM[m.timPeminta]) return m.timPeminta;
    const o = orang(t.peminta);
    return (o.peran === 'lead' && TIM[o.tim] ? o.tim : (timOrang(t.peminta) || {}).kode) || '';
  }
  function peninjauDae(t, perId) {
    if (!t || !t.permintaanDae) return '';
    const sah = id => !!id && id !== t.pic && ORANG_PER_ID.has(id) && orang(id).peran !== 'manager';
    if (sah(t.peminta)) return t.peminta;
    const kode = timPemintaDae(t, perId);
    const lead = kode ? TIM[kode].lead : leadDari(t.peminta);
    if (sah(lead)) return lead;
    const lain = kode ? anggotaTimKode(kode).filter(sah) : [];
    if (lain.length < 2) return lain[0] || '';
    const m = perId && perId.sumber ? cariMintaDae(perId.sumber, t.permintaanDae) : null;
    const terlibat = new Set();
    for (const x of m ? kelompok(perId).proyek.get(m.proyek) || [] : []) for (const id of [x.pic, ...(x.support || [])]) terlibat.add(id);
    return lain.find(id => terlibat.has(id)) || lain[0];
  }
  /* Task ini wajib lewat tinjauan sebelum selesai: ada peninjaunya, atau lahir dari permintaan ke DAE
     (yang peninjaunya bisa saja belum ada, lalu tak boleh ditandai selesai begitu saja). */
  const perluTinjau = (t, perId) => !!t && (!!t.permintaanDae || !!peninjau(t, perId));
  /* Peringatan "belum ada peninjau aktif" untuk task hasil permintaan ke DAE yang menunggu tinjauan ('' bila ada). */
  function peringatanPeninjauDae(t, perId) {
    if (!t || !t.permintaanDae || selesai(t) || peninjauDae(t, perId)) return '';
    return `Belum ada peninjau aktif di tim ${singkatTim(timPemintaDae(t, perId)) || 'peminta'}. Hasilnya tetap menunggu tinjauan; Lead ${singkatTim(tujuanMinta(perId && perId.sumber ? cariMintaDae(perId.sumber, t.permintaanDae) : null))} dan Manager hanya memantau.`;
  }

  function bolehUbah(t, me) {
    const r = orang(me).peran;
    // Bantuan yang belum diambil: PIC dan Lead-nya baru bisa mengisi sesudah mengambilnya.
    if (menungguAmbil(t)) return r === 'manager' || t.bantuan === me;
    if (r === 'manager' || t.pic === me) return true;
    if (r === 'lead') return orang(t.pic).lead === me || t.assignedBy === me || t.bantuan === me;
    return false;
  }

  /* PIC yang boleh dipilih saat membuat atau mengubah task. Staff hanya dirinya sendiri. */
  function picBoleh(me) {
    const r = orang(me).peran;
    if (r === 'manager') return ORANG.map(o => o.id);
    if (r === 'lead') return [me, ...timDari(me)];
    return ORANG_PER_ID.has(me) ? [me] : [];
  }
  /* Delegasi ke tim pemilik sub-stage (PRD): Lead boleh menyerahkan task ke Lead tim
     yang memiliki sub-stage itu, mis. Andika menyerahkan DV8 Input ke Alya. */
  const picSah = (me, pic, sub) => picBoleh(me).includes(pic) || (orang(me).peran === 'lead' && !!pic && pic === leadSub(sub));
  /* Semua profil boleh menambah task. Staff menambah untuk dirinya sendiri (keputusan user
     2026-10-08, menggantikan "Staff tidak membuat task" di PRD v3). */
  const bolehBuatTask = me => ORANG_PER_ID.has(me);
  /* Sub-stage yang boleh dipakai staff: rutin R1–R4, atau sub-stage proyek milik timnya
     (E11 revisi milik siapa saja), kecuali yang direview Manager. Lead & Manager bebas. */
  function subBolehBagi(me, kode) {
    const s = subTahap(kode);
    if (!s) return false;
    if (orang(me).peran !== 'staff' || s.tahap === 'R') return true;
    const tim = timOrang(me);
    return !s.reviewManager && (s.tim === '' || (!!tim && s.tim === tim.kode));
  }
  /* Form Ubah: Lead/Manager untuk task timnya; staff hanya untuk task yang ia buat sendiri. */
  const bolehUbahTask = (t, me) => bolehUbah(t, me) && (orang(me).peran !== 'staff' || (t.assignedBy === me && t.pic === me));

  /* ---------- Task turunan (0.15.0) ----------
     Lead bisa membagi pekerjaan menjadi task turunan untuk staff timnya di bawah task itu
     (sejak 2.56.0 juga untuk anggota tim lain: lihat bantuanLuarTim).
     Anak ada di proyek, siklus, dan tahap yang sama dengan induknya, ditinjau Lead itu,
     dan tak beranak lagi; induknya baru bisa diajukan atau
     ditandai selesai setelah semua turunannya selesai. */
  // Sejak 2.21.0 Lead boleh memegang turunannya sendiri, jadi Lead tanpa staff pun bisa membagi.
  /* Sejak 2.25.0 (permintaan user: task turunan di semua tahap ADDIE, juga sesudah task dibuat)
     Lead tim pemilik task juga membaginya walau PIC-nya staff timnya, mis. task Design yang
     langsung diberikan ke staff. */
  function bolehBuatAnak(t, me) {
    if (!t || t.induk || !aktif(t) || t.status === 'Ditinjau' || jenisJalur(t) === 'lepas' || orang(me).peran !== 'lead') return false;
    if (t.pic === me || orang(t.pic).lead === me) return true;
    const tim = t.project ? TIM[timTask(t)] : null;
    return !!tim && tim.lead === me;
  }
  /* Kenapa task ini tak bisa dibagi oleh me, dalam kalimat untuk detail task ('' = bisa). */
  function alasanTakBisaBagi(t, me) {
    if (!t || bolehBuatAnak(t, me)) return '';
    if (t.induk) return 'Task turunan tak beranak lagi.';
    if (jenisJalur(t) === 'lepas') return 'Pekerjaan lepas warisan v1 tak dibagi jadi task turunan.';
    if (selesai(t)) return 'Task ini sudah selesai. Task turunan ditambah selama task masih berjalan.';
    if (t.status === 'Ditinjau') return 'Task ini sedang ditinjau. Task turunan bisa ditambah lagi kalau dikembalikan untuk revisi.';
    const tim = t.project ? TIM[timTask(t)] : null;
    const lead = tim && orang(tim.lead).peran === 'lead' ? tim.lead : orang(t.pic).peran === 'lead' ? t.pic : orang(t.pic).lead;
    return lead && orang(lead).peran === 'lead'
      ? `Task turunan dibuat ${orang(lead).pendek} sebagai Lead tim pemilik task ini.`
      : 'Task turunan dibuat Lead tim pemilik task ini.';
  }
  /* Siapa yang boleh jadi PIC task turunan dari induk ini: Lead pembaginya (yang memegang induk,
     atau Lead tim/atasan staff pemegangnya, 2.25.0) dan staff timnya. */
  function picTurunan(induk) {
    if (!induk) return [];
    const o = orang(induk.pic);
    const tim = induk.project ? TIM[timTask(induk)] : null;
    const pembagi = o.peran === 'lead' ? induk.pic : tim && orang(tim.lead).peran === 'lead' ? tim.lead : o.lead;
    return [...new Set([pembagi, ...timDari(pembagi)].filter(Boolean))];
  }
  /* Calon PIC bantuan bagi sebuah tim: anggota aktif di luar tim itu, selain Manager. */
  const calonBantuan = tim => ORANG.filter(o => o.peran !== 'manager' && !tim.includes(o.id)).map(o => o.id);
  const isiBantuan = (induk, pic, me) => (induk && pic !== me && !timDari(me).includes(pic) ? { bantuan: me, bantuanTunggu: true } : {});
  // PIC dari tim lain belum tahu konteksnya, jadi catatan dan tenggat wajib.
  const salahBantuan = (catatan, due) => (!teks(catatan) ? 'Tulis catatan untuk PIC dari tim lain: apa yang perlu dibantu.'
    : !teks(due) ? 'Isi tenggat untuk PIC dari tim lain.' : '');
  /* Pilihan PIC form Ubah dan validasi server (2.38.1). Lead dan seluruh staff aktif tim
     pemilik ikut ditawarkan, juga saat PIC sekarang Lead atau task sudah punya turunan.
     Keluarga task tetap di tim pembaginya; mengganti PIC induk tak mengganti PIC turunannya.
     PIC lama tetap terbaca walau nonaktif, tetapi tak ditawarkan untuk penugasan baru. */
  function pilihanPicUbah(t, me, perId, kode = t.sub) {
    if (!bolehUbahTask(t, me)) return [];
    if (orang(me).peran === 'staff') return [t.pic];
    const induk = t.induk ? perId.get(t.induk) : null;
    // Lead tim lain yang membantu hanya mengalihkan ke staff-nya sendiri (2.56.0).
    if (bantuanLuarTim(t) && t.bantuan !== me && orang(me).peran !== 'manager') return [...new Set([...anggotaTimLead(me), t.pic])];
    const dibagi = anakTask(perId, t.id).length > 0;
    const pemilik = leadSub(kode) || (timOrang(t.pic) || {}).lead;
    let daftar = induk ? [...picTurunan(induk), ...calonBantuan(picTurunan(induk))] : dibagi ? picTurunan(t)
      : [pemilik, ...timDari(pemilik), ...picBoleh(me)];
    if (dibagi) {
      const pembagi = picTurunan(t)[0];
      daftar = daftar.filter(pic => picTurunan({ ...t, sub: kode, pic })[0] === pembagi);
    }
    return [...new Set([...daftar.filter(id => ORANG_PER_ID.has(id)), t.pic])];
  }
  function salahInduk(induk, me, anak) {
    if (!induk) return 'Task induk tidak ditemukan.';
    if (!bolehBuatAnak(induk, me)) return 'Task turunan dibuat Lead yang memegang task itu atau Lead tim pemiliknya, selama task itu belum diajukan atau selesai.';
    if (anak.pic !== me && !timDari(me).includes(anak.pic)) {
      if (!calonBantuan([me, ...timDari(me)]).includes(anak.pic)) return 'PIC task turunan: Anda, staff tim Anda, atau anggota aktif tim lain selain Manager.';
      const kurang = salahBantuan(anak.detail, anak.due);
      if (kurang) return kurang;
    }
    if ((induk.project || '') !== (anak.project || '')) return 'Task turunan ada di proyek yang sama dengan induknya.';
    if (induk.project && ((induk.cycle || 1) !== anak.cycle || induk.stage !== anak.stage)) {
      return `Task turunan ada di kelompok yang sama dengan induknya (${namaTahap(induk.stage)}).`;
    }
    return '';
  }

  const potong = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1).trimEnd() + '…' : String(s));

  /* Alasan task belum bisa jalan, dalam kalimat untuk layar. */
  function alasanTunggu(t, perId) {
    if (t.tertahan) return 'Tertahan: ' + (t.alasanTertahan || 'tanpa alasan');
    if (menungguAmbil(t)) return `Menunggu konfirmasi ${orang(t.pic).pendek}`;
    const d = tungguBelum(t, perId);
    if (d.length && tungguTahap(t)) {
      const sebut = x => `${x.id} "${potong(judulTask(x), 40)}" (${singkatTim(timJalur(x, perId))} · ${orang(x.pic).pendek})`;
      const jenis = ['atur', 'gerbang', 'fase', 'tutup'].find(j => d.some(x => x.jenis === j));
      const sejenis = d.filter(x => x.jenis === jenis).map(x => x.t);
      const dan = d.length > 1 ? ` dan ${d.length - 1} task lain` : '';
      if (jenis === 'tutup') return `Menunggu semua task lain di siklus ini selesai (${d.length} lagi)`;
      if (jenis === 'gerbang') return `Menunggu persetujuan Manager: ${sebut(sejenis[0])}${dan}`;
      if (jenis === 'fase') {
        const tahap = URUT_TAHAP.find(s => sejenis.some(x => x.stage === s));
        const satu = sejenis.find(x => x.stage === tahap && !x.induk) || sejenis.find(x => x.stage === tahap);
        return `Menunggu ${namaTahap(tahap)} ${singkatTim(timJalur(t, perId))} selesai: ${sebut(satu)}${dan}`;
      }
      return `Menunggu ${sebut(sejenis[0])}${dan}`;
    }
    if (d.length) return 'Menunggu ' + d.map(x => `${x.t.id} "${potong(judulTask(x.t), 48)}" (${orang(x.t.pic).pendek})`).join(', ');
    if (t.status === 'Ditinjau') {
      const tinjau = peninjau(t, perId);
      // Hasil permintaan ke DAE tanpa peninjau aktif: bukan "Manager" (yang hanya memantau).
      if (!tinjau && t.permintaanDae) return 'Menunggu peninjau: belum ada peninjau aktif di tim ' + (singkatTim(timPemintaDae(t, perId)) || 'peminta');
      return 'Menunggu tinjauan ' + orang(tinjau || MANAGER).pendek;
    }
    return '';
  }
  /* Versi singkat untuk kartu kanban: "Menunggu RAD · PRD-12", "Menunggu fase Design LNA", … */
  function tungguSingkat(t, perId) {
    if (menungguAmbil(t)) return `Menunggu konfirmasi ${orang(t.pic).pendek}`;
    const d = tungguBelum(t, perId);
    if (!d.length) return '';
    if (!tungguTahap(t)) return 'Menunggu ' + d[0].t.id;
    const x = ['atur', 'gerbang', 'fase', 'tutup'].map(j => d.find(y => y.jenis === j)).find(Boolean);
    if (x.jenis === 'tutup') return 'Menunggu semua task lain';
    if (x.jenis === 'gerbang') return 'Menunggu persetujuan Manager';
    if (x.jenis === 'fase') return `Menunggu ${namaTahap(x.t.stage)} ${singkatTim(timJalur(t, perId))}`;
    return `Menunggu ${singkatTim(timJalur(x.t, perId))} · ${x.t.id}`;
  }

  /* Syarat sebelum output task proyek diajukan ke gate (PRD): output terisi, semua ceklis dan
     task turunan beres, tahap sebelumnya (atau task yang ditunggu) selesai, dan tidak tertahan.
     Sejak 2.28.0 (permintaan user) tautan hasil kerja opsional, bukan syarat. */
  function syaratAjukan(t, perId) {
    const anak = t.id ? anakTask(perId, t.id) : [];
    return [
      { kunci: 'output', label: 'Output terisi', ok: !!String(t.output || '').trim() },
      { kunci: 'sub', label: 'Semua ceklis pengerjaan selesai', ok: (t.subtasks || []).every(s => s.done) },
      ...(anak.length ? [{ kunci: 'anak', label: `Semua task turunan selesai (${anak.filter(selesai).length}/${anak.length})`, ok: anak.every(selesai) }] : []),
      { kunci: 'deps', label: 'Task yang ditunggu sudah diajukan, tertahan, atau selesai', ok: depsBelum(t, perId).length === 0 },
      { kunci: 'tahan', label: 'Tidak sedang tertahan', ok: !t.tertahan },
    ];
  }
  // Task hasil permintaan ke tim DAE (2.46.0) juga memakai syarat ini: peminta meninjau hasilnya, jadi outputnya wajib.
  // Penugasan Manager (2.54.0) juga diajukan dengan hasil kerja, seperti task proyek.
  const perluSyarat = t => t.lane === 'proyek' || !!t.permintaanDae || penugasanManager(t);

  /* Keadaan yang di PRD berupa status sendiri (Ready, Revision, Blocked), di sini dihitung:
     orang cukup menggerakkan empat status, sisanya terbaca otomatis. */
  function labelKeadaan(t, perId) {
    if (selesai(t)) return '';
    if (t.tertahan) return 'Tertahan';
    if (menungguAmbil(t)) return 'Menunggu';
    if (t.status === 'Dikerjakan') {
      const akhir = (t.tinjauan || []).reduce((a, r) => (!a || r.at >= a.at ? r : a), null);
      return akhir && akhir.action === 'Dikembalikan' ? 'Revisi' : '';
    }
    if (t.status === 'Antre') return depsBelum(t, perId).length ? 'Menunggu' : 'Siap';
    return '';
  }

  /* ---------- Aksi pada task ---------- */

  /* Daftar aksi yang tersedia bagi `me`, sudah dengan alasan kalau nonaktif. */
  function aksiUntuk(t, me, perId) {
    if (menungguAmbil(t)) return [];   // dijawab dulu lewat ambilBantuan atau tolakBantuan (2.56.0)
    const tinjau = peninjau(t, perId);
    if (selesai(t)) {
      if (!bolehUbah(t, me)) return [];
      // Task turunan tak dibuka lagi selagi induknya sedang ditinjau atau sudah selesai.
      const induk = t.induk ? perId.get(t.induk) : null;
      const kunci = !!induk && (selesai(induk) || induk.status === 'Ditinjau');
      return [{ kunci: 'buka', label: 'Buka kembali', nonaktif: kunci,
        alasan: kunci ? `Induknya ${induk.id} ${selesai(induk) ? 'sudah selesai' : 'sedang ditinjau'}: buka kembali atau kembalikan induknya dulu.` : '' }];
    }
    if (t.status === 'Ditinjau') {
      const daftar = [];
      // Manager boleh menyetujui task siapa pun, kecuali task hasil permintaan lanjutan yang
      // ditinjau tim peminta (2.38.0) dan task hasil permintaan ke tim DAE yang ditinjau
      // pengirimnya (2.46.0): di sana Manager hanya memantau.
      // Tanpa peninjau aktif pun (peninjauDae kosong), tak ada yang boleh menyetujuinya, Manager dan Dev termasuk.
      const pantau = !!t.permintaanDae || (!!tinjau && tinjau !== me && tinjau === peninjauMinta(t));
      if ((!!tinjau && me === tinjau) || (orang(me).peran === 'manager' && !pantau)) {
        daftar.push({ kunci: 'setujui', label: 'Setujui', utama: true }, { kunci: 'kembalikan', label: 'Kembalikan', perluCatatan: true });
      }
      if (t.pic === me) daftar.push({ kunci: 'tarik', label: 'Tarik dari tinjauan' });
      return daftar;
    }
    if (!bolehUbah(t, me)) return [];
    const hambat = depsBelum(t, perId);
    // Induk QC yang dibagi tak dikerjakan PIC-nya sendiri, jadi yang diperiksa turunannya.
    const qc = anakTask(perId, t.id).length ? '' : salahQc(t, t.pic, perId);
    const daftar = [];
    if (t.status === 'Antre') {
      const alasan = t.tertahan ? 'Lepas tanda tertahan dulu' : hambat.length ? alasanTunggu(t, perId) : qc;
      daftar.push({ kunci: 'mulai', label: 'Mulai kerjakan', utama: true, nonaktif: !!alasan, alasan });
    }
    if (t.status === 'Dikerjakan') {
      let alasan = t.tertahan ? 'Lepas tanda tertahan dulu' : qc;
      if (!alasan && perluSyarat(t)) {
        const kurang = syaratAjukan(t, perId).filter(s => !s.ok).map(s => s.label.toLowerCase());
        if (kurang.length) alasan = 'Lengkapi dulu: ' + kurang.join(', ');
      } else if (!alasan) {
        const buka = anakTask(perId, t.id).filter(aktif);
        if (buka.length) alasan = 'Selesaikan dulu task turunannya: ' + buka.map(x => x.id).join(', ');
      }
      daftar.push(perluTinjau(t, perId)
        ? { kunci: 'ajukan', label: tinjau ? 'Ajukan tinjau ke ' + orang(tinjau).pendek : 'Ajukan untuk ditinjau', utama: true, nonaktif: !!alasan, alasan }
        : { kunci: 'selesai', label: 'Tandai selesai', utama: true, nonaktif: !!alasan, alasan });
    }
    daftar.push(t.tertahan
      ? { kunci: 'lanjutkan', label: 'Lepas tanda tertahan' }
      : { kunci: 'tahan', label: 'Tandai tertahan', perluCatatan: true });
    return daftar;
  }

  const DESKRIPSI = {
    mulai: 'Mulai dikerjakan',
    ajukan: 'Diajukan untuk ditinjau',
    selesai: 'Ditandai selesai',
    setujui: 'Disetujui, selesai',
    kembalikan: 'Dikembalikan',
    tarik: 'Ditarik dari tinjauan',
    buka: 'Dibuka kembali',
    tahan: 'Ditandai tertahan',
    lanjutkan: 'Tanda tertahan dilepas',
  };

  /* Menjalankan aksi. Melempar galat kalau aksi itu tak tersedia bagi `me`. */
  function terapkanAksi(data, t, kunci, me, waktu, catatan, { selesaiKerja = '', nilai = null } = {}) {
    const perId = indeks(data);
    const a = aksiUntuk(t, me, perId).find(x => x.kunci === kunci);
    if (!a) throw new Error('Aksi ini tidak tersedia untuk Anda.');
    if (a.nonaktif) throw new Error(a.alasan);
    const teks = String(catatan || '').trim();
    if (a.perluCatatan && !teks) throw new Error('Tulis alasannya dulu.');
    const kapan = kunci === 'selesai' || (kunci === 'ajukan' && tinjauRutin(t)) ? selesaiKerjaBaru(t, selesaiKerja, me, waktu) : 0;
    // Setujui dan nilai sekaligus (2.64.0): diperiksa sebelum ada yang berubah, jadi berlaku dua-duanya atau tidak sama sekali.
    if (nilai && !(kunci === 'setujui' && mintaKeDae(mintaDaeAktif(data, t)))) throw new Error('Penilaian hanya untuk hasil permintaan ke tim DAE yang disetujui.');
    const isiNilai = nilai ? periksaNilaiDae(nilai) : null;
    const catatTinjau = action => t.tinjauan.push({ id: 'r' + waktu + t.tinjauan.length, by: me, action, note: teks, at: waktu });

    switch (kunci) {
      case 'mulai': t.status = 'Dikerjakan'; break;
      case 'ajukan': t.status = 'Ditinjau'; if (kapan) t.selesaiKerja = kapan; else delete t.selesaiKerja; catatTinjau('Diajukan'); break;
      case 'selesai': t.status = 'Selesai'; t.selesaiAt = waktu; if (kapan) t.selesaiKerja = kapan; else delete t.selesaiKerja; break;
      case 'setujui': t.status = 'Selesai'; t.selesaiAt = waktu; catatTinjau('Disetujui'); break;
      case 'kembalikan': t.status = 'Dikerjakan'; delete t.selesaiKerja; catatTinjau('Dikembalikan'); break;
      case 'tarik': t.status = 'Dikerjakan'; delete t.selesaiKerja; catatTinjau('Ditarik'); break;
      case 'buka': t.status = 'Dikerjakan'; t.selesaiAt = 0; delete t.selesaiKerja; break;
      case 'tahan': t.tertahan = true; t.alasanTertahan = teks; break;
      case 'lanjutkan': t.tertahan = false; t.alasanTertahan = ''; break;
    }
    if (['mulai', 'ajukan', 'selesai'].includes(kunci)) { delete t.bantuanDitolak; delete t.bantuanDitolakOleh; }
    t.updatedAt = waktu;
    catatLog(data, ['ajukan', 'setujui', 'kembalikan', 'tarik'].includes(kunci) ? 'tinjau' : 'update',
      `${t.id} · ${t.title}`, DESKRIPSI[kunci] + (kapan ? ` · dikerjakan ${tanggalCatat(kapan)}` : '') + (teks ? ': ' + teks : ''), me, waktu);
    if (t.permintaanDae) selaraskanMintaDae(data, t, kunci, me, waktu);
    if (isiNilai) nilaiMintaDae(data, mintaDaeAktif(data, t), isiNilai, me, waktu);
  }

  /* Persetujuan pilihan Manager (2.50.0). Periksa seluruh pilihan sebelum ada perubahan.
     Sejak 2.66.0 Lead juga, tapi hanya task rutin buatan staff yang ia tinjau; task proyek satu per satu. */
  const MAKS_SETUJUI_BANYAK = 200;
  const bolehSetujuiBanyak = (t, me, perId) => me !== DEV && !!t
    && (orang(me).peran === 'manager' || (orang(me).peran === 'lead' && tinjauRutin(t) && peninjau(t, perId) === me))
    && t.status === 'Ditinjau' && aksiUntuk(t, me, perId).some(a => a.kunci === 'setujui' && !a.nonaktif);
  const versiTinjauan = t => JSON.stringify([t.updatedAt || 0, waktuDiajukan(t)]);
  function setujuiBanyak(data, ids, versi, me, waktu) {
    if (me === DEV || !['manager', 'lead'].includes(orang(me).peran)) throw new Error('Hanya Lead dan Manager yang menyetujui beberapa task sekaligus.');
    if (!Array.isArray(ids) || !ids.length || ids.length > MAKS_SETUJUI_BANYAK) throw new Error('Pilih 1–200 task untuk disetujui.');
    if (new Set(ids).size !== ids.length) throw new Error('Pilihan task tidak boleh berulang.');
    const perId = indeks(data);
    const tasks = ids.map(id => {
      const t = perId.get(id);
      if (!bolehSetujuiBanyak(t, me, perId)) throw new Error('Ada task yang tidak lagi bisa Anda setujui. Tutup jendela ini dan pilih ulang task.');
      if (!versi || versi[id] !== versiTinjauan(t)) throw new Error('Ada task yang berubah sejak daftar dibuka. Tutup jendela ini dan periksa ulang hasilnya.');
      return t;
    });
    for (const t of tasks) terapkanAksi(data, t, 'setujui', me, waktu);
    return { disetujui: tasks.length };
  }

  /* Pindah kolom di papan → aksi yang setara. */
  function aksiPindah(t, ke, me, perId) {
    const dari = t.status;
    const peta = {
      'Antre>Dikerjakan': 'mulai',
      'Dikerjakan>Ditinjau': 'ajukan',
      'Dikerjakan>Selesai': perluTinjau(t, perId) ? null : 'selesai',
      'Ditinjau>Selesai': 'setujui',
      'Ditinjau>Dikerjakan': t.pic === me && me !== peninjau(t, perId) ? 'tarik' : 'kembalikan',
      'Selesai>Dikerjakan': 'buka',
    };
    const kunci = peta[dari + '>' + ke];
    if (kunci === null) {
      const tinjau = peninjau(t, perId);
      return { galat: tinjau ? (t.lane === 'proyek' ? 'Task proyek' : 'Task ini') + ' perlu ditinjau ' + orang(tinjau).pendek + ' dulu. Pindahkan ke Ditinjau.' : 'Task ini perlu ditinjau dulu. Pindahkan ke Ditinjau.' };
    }
    if (!kunci) return { galat: `Tidak bisa memindah dari ${dari} ke ${ke}.` };
    const a = aksiUntuk(t, me, perId).find(x => x.kunci === kunci);
    if (!a) return { galat: 'Anda tidak bisa memindah task ini.' };
    if (a.nonaktif) return { galat: a.alasan };
    return { kunci, perluCatatan: !!a.perluCatatan };
  }

  function catatLog(data, type, task, detail, by, at) {
    data.log.unshift({ id: 'l' + at + data.log.length, type, task, detail, by, at });
    if (data.log.length > 1000) data.log.length = 1000;
  }

  /* ---------- Membuat task & proyek ---------- */

  /* Nomor ID tak dipakai ulang (2.27.0): sesudah proyek, task, atau paket dihapus, yang baru
     tetap melanjutkan nomor tertinggi, bukan mengisi ulang nomor yang dihapus (riwayat, pesan
     Komunikasi, dan tautan lama ke PRD-… itu tak berpindah ke task baru). data.nomor =
     [{ id: 'PRD', n }] mencatat nomor tertinggi saat sesuatu dihapus; selebihnya dari ID yang ada. */
  function nomorBerikut(daftar, awalan, data) {
    let n = 0;
    for (const x of daftar) {
      const m = new RegExp('^' + awalan + '-(\\d+)$').exec(x.id);
      if (m) n = Math.max(n, Number(m[1]));
    }
    const catat = data && (data.nomor || []).find(x => x.id === awalan);
    return Math.max(n, catat ? Number(catat.n) || 0 : 0) + 1;
  }
  /* Dipanggil sebelum menghapus: nomor tertinggi yang ada sekarang dicatat. */
  function catatNomor(data, daftar, awalan) {
    const n = nomorBerikut(daftar, awalan, data) - 1;
    if (!n) return;
    data.nomor = data.nomor || [];
    const ada = data.nomor.find(x => x.id === awalan);
    if (!ada) data.nomor.push({ id: awalan, n });
    else if ((Number(ada.n) || 0) < n) ada.n = n;
  }

  /* Tanggal mulai yang direncanakan (kosong = hari ini); tak boleh sesudah tenggat. Tanggal selesai
     tak pernah diisi orang: ia dari persetujuan (hariEfektif), jadi aman untuk KPI. */
  function mulaiRencana(f, bawaan) {
    const m = teks(f.start);
    if (!m) return bawaan || '';
    if (!hariSah(m)) throw new Error('Tanggal mulai tidak sah.');
    if (teks(f.due) && m > teks(f.due)) throw new Error('Tanggal mulai tidak boleh sesudah tenggat.');
    return m;
  }

  /* Task proyek wajib bersub-stage ADDIE (tahapnya ikut kode, lalu terkunci); task di
     luar proyek adalah jalur rutin, bersub-stage R1–R4. */
  function taskBaru(data, f, me, waktu, hariIni) {
    const p = f.project ? data.projects.find(x => x.id === f.project) : null;
    if (f.project && !p) throw new Error('Proyek tidak ditemukan.');
    if (!String(f.title || '').trim()) throw new Error('Judul task wajib diisi.');
    wajibHariKerja(f.due);   // juga task turunan, task Proyek umum, dan task dari permintaan
    mulaiRencana(f, hariIni);
    const s = subTahap(f.sub);
    if (s && s.dihapus && !teks(f.induk)) throw new Error(`Jenis pekerjaan ${s.kode} sudah dihapus dari Master. Pilih jenis pekerjaan lain.`);
    if (p && !proyekUmum(p) && (!s || s.tahap === 'R')) throw new Error('Pilih jenis pekerjaan proyek untuk task proyek.');
    if (!p && s && s.tahap !== 'R') throw new Error('Task di luar proyek memakai jenis pekerjaan rutin (kode R).');
    if (proyekUmum(p)) return taskUmumBaru(data, p, f, me, waktu, hariIni);
    if (!bolehBuatTask(me)) throw new Error('Pilih profil dulu.');
    if (orang(me).peran === 'staff') {
      if (f.pic !== me) throw new Error('Staff menambah task untuk dirinya sendiri. Penyerahan ke orang lain lewat Lead.');
      if (s && !subBolehBagi(me, s.kode)) throw new Error(`${s.kode} dipegang tim lain atau direview Manager. Staff memakai jenis pekerjaan milik timnya sendiri.`);
    }
    if (!teks(f.induk) && !picSah(me, f.pic, f.sub)) throw new Error('PIC itu di luar tim Anda, dan bukan Lead tim pemilik jenis pekerjaan ini.');
    const pInduk = teks(f.induk) ? data.tasks.find(x => x.id === teks(f.induk)) || null : null;
    const ini = inisiatifUntukTask(data, f.inisiatif, p, me);
    const pb = proyekUntukPembaruan(data, f.pembaruanProyek, p, me);
    if (ini && pb) throw new Error('Pembaruan disambungkan ke satu tempat saja: inisiatif atau proyek.');
    if (teks(f.induk)) {
      const salah = salahInduk(pInduk, me, { pic: f.pic, project: p ? p.id : '', cycle: p ? p.cycle || 1 : 1, stage: p ? s.tahap : '', detail: f.detail, due: f.due });
      if (salah) throw new Error(salah);
      const qc = salahQc(pInduk, f.pic, indeks(data));
      if (qc) throw new Error(qc);
    }
    // Tautan awal pembaruan tersimpan bersama task dalam satu perintah (2.49.0).
    // Validasi sebelum task/nomor/riwayat dibuat; jalur lain mengabaikan isian yang tersembunyi.
    const mulaiKerja = mulaiKerjaBaru(f, p, me, waktu);
    const buktiAwal = (ini || pb) && f.tautan && teks(f.tautan.url) ? bentukBukti(f.tautan, `e${waktu}-0`) : null;
    const t = {
      id: 'PRD-' + String(nomorBerikut(data.tasks, 'PRD', data)).padStart(3, '0'),
      project: p ? p.id : '', lane: p ? 'proyek' : 'rutin', kategori: p ? '' : (s ? s.nama : ini ? ini.nama : pb ? pb.name : f.kategori || 'Umum'),
      title: String(f.title).trim(), platform: f.platform || (p ? p.platform : 'All Platform'),
      stage: p ? s.tahap : '', sub: s ? s.kode : '', detail: String(f.detail || '').trim(),
      pic: f.pic, support: (f.support || []).filter(x => x !== f.pic), priority: f.priority || 'Normal',
      start: mulaiRencana(f, hariIni), due: f.due || '', status: 'Antre', tertahan: false, alasanTertahan: '',
      output: String(f.output || '').trim(), deps: (f.deps || []).slice(), tunggu: [], lepasFase: false,
      notes: '', assignedBy: me, cycle: p ? p.cycle || 1 : 1, induk: pInduk ? pInduk.id : '', inisiatif: ini ? ini.id : '',
      pembaruanProyek: pb ? pb.id : '', permintaanDae: '', peminta: '',
      // Penugasan Manager (2.54.0): hanya pembaruan inisiatif dari Manager untuk orang lain.
      ...(f.penugasan && ini && orang(me).peran === 'manager' && f.pic !== me ? { penugasan: me } : {}),
      ...isiBantuan(pInduk, f.pic, me),
      ...(p && ['perlu', 'tidak'].includes(f.setor) ? { setor: f.setor } : {}),
      ...(mulaiKerja ? { mulaiKerja } : {}),
      // Buatan staff sendiri di luar proyek: ditinjau Lead-nya sebelum selesai, kecuali show/hide harian (2.66.0).
      ...(!p && !pInduk && orang(me).peran === 'staff' ? { tinjauLead: !s || s.kode !== TANPA_TINJAU_RUTIN } : {}),
      createdAt: waktu, updatedAt: waktu, selesaiAt: 0,
      subtasks: [], comments: [], tinjauan: [], evidence: buktiAwal ? [buktiAwal] : [],
    };
    data.tasks.unshift(t);
    catatLog(data, 'create', `${t.id} · ${t.title}`, `Dibuat untuk ${orang(t.pic).pendek}${s ? ' · ' + s.kode : ''}${pInduk ? ' · task turunan ' + pInduk.id : ''}${mulaiKerja ? ' · dikerjakan ' + tanggalCatat(mulaiKerja) : ''}`, me, waktu);
    // Membagi task yang masih antre (dan tak menunggu apa pun) sekaligus memulainya.
    if (pInduk && pInduk.status === 'Antre' && !pInduk.tertahan && !depsBelum(pInduk, indeks(data)).length) {
      pInduk.status = 'Dikerjakan';
      pInduk.updatedAt = waktu;
      catatLog(data, 'update', `${pInduk.id} · ${pInduk.title}`, 'Mulai dikerjakan: dibagi ke task turunan', me, waktu);
    }
    return t;
  }

  /* Task Proyek umum (2.51.0): tanpa sub-stage; tahap bebas opsional; ditinjau seperti task proyek. */
  function taskUmumBaru(data, p, f, me, waktu, hariIni) {
    if (teks(f.sub)) throw new Error('Proyek umum tak memakai jenis pekerjaan. Pilih tahapnya saja.');
    if (!String(f.title || '').trim()) throw new Error('Judul task wajib diisi.');
    if (p.arsip) throw new Error(`Proyek ${p.name} sudah diarsipkan.`);
    if (!bolehTaskUmum(p, me)) throw new Error(orang(me).peran === 'staff' ? `Staff menambah task di Proyek umum yang melibatkan timnya (${(p.timProyek || []).map(singkatTim).join(', ')}).` : 'Pilih profil dulu.');
    const pic = teks(f.pic) || me;
    if (orang(me).peran === 'staff' && pic !== me) throw new Error('Staff menambah task untuk dirinya sendiri. Penyerahan ke orang lain lewat Lead.');
    if (!teks(f.induk) && !pilihanPicUmum(p, me).includes(pic)) throw new Error('PIC itu di luar tim Anda, dan bukan Lead tim yang terlibat di proyek ini.');
    const tahap = teks(f.tahapProyek);
    if (!tahapUmumSah(p, tahap)) throw new Error('Tahap itu tidak ada di proyek ini.');
    // Task baru membatalkan pengajuan penutupan (2.52.0): pekerjaannya ternyata belum beres.
    if (tutupDiajukan(p)) {
      p.penutupan = null;
      catatLog(data, 'gate', `${p.id} · ${p.name}`, 'Pengajuan penutupan dibatalkan: ada task baru', me, waktu);
    }
    const pInduk = teks(f.induk) ? data.tasks.find(x => x.id === teks(f.induk)) || null : null;
    if (teks(f.induk)) {
      const salah = salahInduk(pInduk, me, { pic, project: p.id, cycle: 1, stage: '', detail: f.detail, due: f.due });
      if (salah) throw new Error(salah);
    }
    const t = {
      id: 'PRD-' + String(nomorBerikut(data.tasks, 'PRD', data)).padStart(3, '0'),
      project: p.id, lane: 'proyek', kategori: '', title: String(f.title).trim(), platform: f.platform || p.platform || 'All Platform',
      stage: '', sub: '', detail: String(f.detail || '').trim(), pic, support: (f.support || []).filter(x => x !== pic), priority: f.priority || 'Normal',
      start: mulaiRencana(f, hariIni), due: f.due || '', status: 'Antre', tertahan: false, alasanTertahan: '',
      output: String(f.output || '').trim(), deps: (f.deps || []).slice(), tunggu: [], lepasFase: false,
      notes: '', assignedBy: me, cycle: 1, induk: pInduk ? pInduk.id : '', inisiatif: '', pembaruanProyek: '',
      ...isiBantuan(pInduk, pic, me),
      tahapProyek: pInduk ? pInduk.tahapProyek || '' : tahap,
      createdAt: waktu, updatedAt: waktu, selesaiAt: 0, subtasks: [], comments: [], tinjauan: [], evidence: [],
    };
    data.tasks.unshift(t);
    catatLog(data, 'create', `${t.id} · ${t.title}`, `Dibuat untuk ${orang(t.pic).pendek}${namaTahapUmum(p, t.tahapProyek) ? ' · tahap ' + namaTahapUmum(p, t.tahapProyek) : ''}${pInduk ? ' · task turunan ' + pInduk.id : ''}`, me, waktu);
    if (pInduk && pInduk.status === 'Antre' && !pInduk.tertahan && !depsBelum(pInduk, indeks(data)).length) {
      pInduk.status = 'Dikerjakan';
      pInduk.updatedAt = waktu;
      catatLog(data, 'update', `${pInduk.id} · ${pInduk.title}`, 'Mulai dikerjakan: dibagi ke task turunan', me, waktu);
    }
    return t;
  }

  /* Task turunan dari detail task induk: sub-stage, proyek, siklus, dan platform ikut induknya. */
  function taskAnak(data, induk, f, me, waktu, hariIni) {
    const salah = salahInduk(induk, me, { pic: f.pic, project: induk ? induk.project || '' : '', cycle: induk ? induk.cycle || 1 : 1, stage: induk ? induk.stage : '', detail: f.detail, due: f.due });
    if (salah) throw new Error(salah);
    return taskBaru(data, {
      title: f.title, project: induk.project, sub: induk.sub, pic: f.pic, due: f.due, priority: f.priority || induk.priority, tahapProyek: induk.tahapProyek || '',
      platform: induk.platform, start: f.start, detail: f.detail, kategori: induk.kategori, induk: induk.id, inisiatif: induk.inisiatif || '',
      pembaruanProyek: induk.pembaruanProyek || '',
    }, me, waktu, hariIni);
  }

  /* Jawaban bantuan luar tim (2.56.0): PIC atau Lead-nya mengambil atau menolak. Catatan Lead
     pembagi tetap di Keterangan task. Yang ditolak kembali ke Lead pembagi beserta alasannya. */
  const bolehJawabBantuan = (t, me) => menungguAmbil(t) && ORANG_PER_ID.has(me) && (t.pic === me || leadDari(t.pic) === me);
  const tolakJawabBantuan = () => new Error('Bantuan ini sudah dijawab, atau bukan untuk Anda.');
  function ambilBantuan(data, t, me, waktu) {
    if (!bolehJawabBantuan(t, me)) throw tolakJawabBantuan();
    delete t.bantuanTunggu;
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, t.pic === me ? 'Bantuan diambil' : `Bantuan diambil untuk ${orang(t.pic).pendek}`, me, waktu);
    return t;
  }
  function tolakBantuan(data, t, alasan, me, waktu) {
    if (!bolehJawabBantuan(t, me)) throw tolakJawabBantuan();
    const isi = teks(alasan);
    if (!isi) throw new Error('Tulis alasannya dulu.');
    if (isi.length > 1000) throw new Error('Alasan paling panjang 1000 karakter.');
    const induk = data.tasks.find(x => x.id === t.induk);
    t.pic = ORANG_PER_ID.has(t.bantuan) ? t.bantuan : picTurunan(induk)[0];
    for (const s of t.subtasks || []) s.pic = t.pic;
    t.support = (t.support || []).filter(x => x !== t.pic);
    delete t.bantuan;
    delete t.bantuanTunggu;
    Object.assign(t, { bantuanDitolak: isi, bantuanDitolakOleh: me, updatedAt: waktu });
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Bantuan ditolak: ${isi}`, me, waktu);
    return t;
  }
  /* Sesudah PIC task turunan berganti: Lead yang mengalihkan ke staff-nya sendiri tak perlu konfirmasi lagi. */
  function aturBantuan(t, induk, me) {
    const tim = picTurunan(induk);
    delete t.bantuanDitolak;
    delete t.bantuanDitolakOleh;
    if (tim.includes(t.pic)) {
      delete t.bantuan;
      delete t.bantuanTunggu;
      return;
    }
    t.bantuan = t.bantuan || tim[0];
    if (aktif(t) && leadDari(t.pic) !== me) t.bantuanTunggu = true;
    else delete t.bantuanTunggu;
  }

  /* Ceklis (daftar periksa di dalam task): ditambah, diubah, dan dihapus PIC task, Lead-nya,
     atau Manager. */
  function cariSubtask(t, id) {
    const s = (t.subtasks || []).find(x => x.id === id);
    if (!s) throw new Error('Butir ceklis tidak ditemukan.');
    return s;
  }
  /* Tautan butir ceklis (2.24.0, permintaan user): opsional; kalau diisi harus alamat http(s). */
  const TAUTAN_SUB_MAKS = 2000;
  function tautanSub(u) {
    if (!teks(u)) return '';
    const url = tautanRapi(u);
    if (!url) throw new Error('Tautan butir ceklis tidak valid. Contoh: https://docs.google.com/… (atau kosongkan).');
    if (url.length > TAUTAN_SUB_MAKS) throw new Error(`Tautan butir ceklis paling panjang ${TAUTAN_SUB_MAKS} karakter.`);
    return url;
  }
  function tambahSubtask(data, t, f, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang mengatur ceklis.');
    const judul = teks(f.title).slice(0, 200);
    if (!judul) throw new Error('Judul butir ceklis wajib diisi.');
    // Sejak 2.29.0 butir ceklis tak punya PIC sendiri: selalu PIC task itu.
    const s = { id: `s${waktu}-${t.subtasks.length}`, title: judul, pic: t.pic, due: '', done: false, link: tautanSub(f.link) };
    t.subtasks.push(s);
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, 'Ceklis ditambah: ' + judul, me, waktu);
    return s;
  }
  function ubahSubtask(data, t, id, f, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang mengatur ceklis.');
    const s = cariSubtask(t, id);
    const judul = f.title === undefined ? s.title : teks(f.title).slice(0, 200);
    if (!judul) throw new Error('Judul butir ceklis wajib diisi.');
    const lama = s.title;
    const linkLama = s.link || '';
    const link = f.link === undefined ? linkLama : tautanSub(f.link);
    s.title = judul;
    if (link !== linkLama) s.link = link;
    t.updatedAt = waktu;
    const ket = link === linkLama ? '' : `; tautan ${!link ? 'dihapus' : linkLama ? 'diganti' : 'ditambah'}`;
    catatLog(data, 'update', `${t.id} · ${t.title}`, 'Ceklis diubah: ' + (lama === judul ? judul : `${lama} → ${judul}`) + ket, me, waktu);
    return s;
  }
  function hapusSubtask(data, t, id, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang mengatur ceklis.');
    const s = cariSubtask(t, id);
    t.subtasks.splice(t.subtasks.indexOf(s), 1);
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, 'Ceklis dihapus: ' + s.title, me, waktu);
    return s;
  }
  /* Sejak 2.29.0 butir ceklis milik PIC task: yang mencentang PIC task, Lead-nya, atau Manager. */
  function centangSubtask(data, t, id, done, me, waktu) {
    const s = cariSubtask(t, id);
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC task, Lead-nya, atau Manager yang mencentang ceklisnya.');
    s.done = !!done;
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Ceklis ${s.done ? 'selesai' : 'dibuka lagi'}: ${s.title}`, me, waktu);
    return s;
  }

  /* Output dan tautan bukti diisi PIC sendiri (staff juga), Lead timnya, atau Manager. */
  function isiOutput(data, t, isi, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang mengisi output.');
    t.output = String(isi == null ? '' : isi).trim();
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, t.output ? 'Output diisi: ' + potong(t.output, 100) : 'Output dikosongkan', me, waktu);
  }
  function bentukBukti(f, id) {
    const url = tautanRapi(f.url);
    if (!url) throw new Error('Alamat bukti tidak valid. Contoh: https://docs.google.com/…');
    return { id, label: String(f.label || '').trim() || judulTautan(url), url };
  }
  function tambahBukti(data, t, f, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang menambah bukti.');
    const e = bentukBukti(f, `e${waktu}-${t.evidence.length}`);
    t.evidence.push(e);
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, 'Bukti ditambah: ' + e.label, me, waktu);
    return e;
  }
  function hapusBukti(data, t, id, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang menghapus bukti.');
    const i = t.evidence.findIndex(e => e.id === id);
    if (i < 0) throw new Error('Bukti tidak ditemukan.');
    const [e] = t.evidence.splice(i, 1);
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, 'Bukti dihapus: ' + e.label, me, waktu);
  }

  /* Mengubah task (Lead/Manager; staff hanya task yang ia buat sendiri — selain itu staff
     mengisi output & bukti dari detail). Sub-stage task proyek tetap ADDIE dan tahapnya ikut
     kode; di luar proyek R1–R4, kecuali kode ADDIE task "lepas" warisan v1 yang boleh
     dipertahankan. Mengganti PIC = mendelegasikan ke anggota tim sendiri atau tim pemilik
     sub-stage-nya. Induk dan turunan tetap di tim pembaginya. Staff tak bisa mengganti PIC. */
  function ubahTask(data, t, f, me, waktu) {
    if (!bolehUbahTask(t, me)) throw new Error('Hanya Lead atau Manager yang mengubah task ini; staff hanya task yang ia buat sendiri.');
    const ambil = (k, lama) => (f[k] === undefined ? lama : f[k]);
    const judul = teks(ambil('title', t.title));
    if (!judul) throw new Error('Judul task wajib diisi.');
    wajibHariKerja(ambil('due', t.due), t.due);
    // Tanggal lama yang tak diubah tak diperiksa ulang.
    const mulai = f.start === undefined || (teks(f.start) === (t.start || '') && teks(ambil('due', t.due)) === (t.due || '')) ? t.start : mulaiRencana({ start: f.start, due: ambil('due', t.due) }, t.start);
    const kode = teks(ambil('sub', t.sub));
    const s = subTahap(kode);
    if (kode && !s) throw new Error('Jenis pekerjaan tidak dikenal.');
    if (kode !== t.sub && s && !subBolehBagi(me, kode)) throw new Error(`${kode} dipegang tim lain atau direview Manager. Staff memakai jenis pekerjaan milik timnya sendiri.`);
    // Task Proyek umum (2.51.0): tanpa sub-stage; tahapnya bebas.
    const pU = t.project ? data.projects.find(x => x.id === t.project) : null;
    const umumKah = proyekUmum(pU);
    if (umumKah && kode) throw new Error('Proyek umum tak memakai jenis pekerjaan. Pilih tahapnya saja.');
    if (t.lane === 'proyek' && !umumKah && (!s || s.tahap === 'R')) throw new Error('Pilih jenis pekerjaan proyek untuk task proyek.');
    if (t.lane !== 'proyek' && s && s.tahap !== 'R' && kode !== t.sub) throw new Error('Task di luar proyek memakai jenis pekerjaan rutin (kode R).');
    const tahapU = umumKah ? teks(ambil('tahapProyek', t.tahapProyek || '')) : '';
    if (umumKah && !tahapUmumSah(pU, tahapU)) throw new Error('Tahap itu tidak ada di proyek ini.');
    const pic = teks(ambil('pic', t.pic));
    // Pilihan yang ditampilkan browser juga diperiksa di server.
    const anak = data.tasks.filter(x => x.induk === t.id);
    const induk = t.induk ? data.tasks.find(x => x.id === t.induk) || null : null;
    if (pic !== t.pic && !pilihanPicUbah(t, me, indeks(data), kode).includes(pic) && !(umumKah && !t.induk && !anak.length && pilihanPicUmum(pU, me).includes(pic))) {
      if (induk) throw new Error(bantuanLuarTim(t) && t.bantuan !== me && orang(me).peran !== 'manager' ? 'PIC task turunan: alihkan ke Anda sendiri atau staff tim Anda.' : `PIC task turunan: ${orang(picTurunan(induk)[0]).pendek}, staff timnya, atau anggota aktif tim lain selain Manager.`);
      if (anak.length) throw new Error('Task ini sudah dibagi ke task turunan: pilih Lead atau staff aktif di tim yang sama.');
      throw new Error('PIC itu di luar tim Anda atau tim pemilik jenis pekerjaan ini.');
    }
    if (induk && pic !== t.pic) {
      const qc = salahQc(induk, pic, indeks(data));
      if (qc) throw new Error(qc);
    }
    if (induk && pic !== t.pic && !picTurunan(induk).includes(pic)) {
      if (t.status === 'Ditinjau') throw new Error('Task ini sedang ditinjau: setujui atau kembalikan dulu sebelum menyerahkannya ke tim lain.');
      const kurang = salahBantuan(ambil('detail', t.detail), ambil('due', t.due));
      if (kurang) throw new Error(kurang);
    }
    if (anak.length && (pic !== t.pic || kode !== t.sub)
      && picTurunan({ ...t, pic, sub: kode })[0] !== picTurunan(t)[0]) {
      throw new Error('Task ini sudah dibagi ke task turunan: tim pembaginya tetap sama.');
    }
    if (t.lane === 'proyek' && s && s.tahap !== t.stage && (anak.length || induk)) {
      throw new Error(`Task ${induk ? 'turunan' : 'induk'} tetap di kelompok ${namaTahap(t.stage)}, sama dengan ${induk ? 'induknya' : 'task turunannya'}.`);
    }
    // R3 buatan sendiri yang berganti jenis ikut ditinjau, jadi tak bisa dipakai melewati tinjauan (2.66.0).
    const jadiTinjau = t.tinjauLead === false && kode !== TANPA_TINJAU_RUTIN;
    if (jadiTinjau && selesai(t) && t.pic === me) throw new Error('Jenis task yang sudah selesai tidak bisa diganti karena jenis barunya perlu ditinjau. Buka kembali task-nya dulu.');
    const ubah = [];
    const lama = { sub: t.sub, stage: t.stage, kategori: t.kategori, pic: t.pic };
    if (kode !== t.sub) {
      ubah.push(`jenis pekerjaan ${t.sub || '—'} → ${kode || '—'}`);
      t.sub = kode;
      if (t.lane === 'proyek') t.stage = s.tahap;
      else if (s) t.kategori = s.nama;
    }
    if (jadiTinjau) { t.tinjauLead = true; ubah.push('kini ditinjau Lead'); }
    if (pic !== t.pic) { ubah.push('diserahkan ke ' + orang(pic).pendek); t.pic = pic; }
    // Penugasan Manager (2.54.0): Manager menandai atau melepas pembaruan inisiatif sebagai penugasan.
    if (f.penugasan !== undefined && t.inisiatif && t.lane !== 'proyek' && orang(me).peran === 'manager') {
      const jadi = !!f.penugasan && t.pic !== me;
      if (jadi !== !!t.penugasan) {
        if (t.status === 'Ditinjau') throw new Error('Task ini sedang ditinjau: setujui atau kembalikan dulu sebelum mengubah penugasannya.');
        if (jadi) t.penugasan = me; else delete t.penugasan;
        ubah.push(jadi ? 'jadi penugasan Manager' : 'bukan penugasan lagi');
      }
    }
    // Penanda setoran (2.61.0): 'perlu', 'tidak', atau '' = mengikuti saran sub-stage.
    if (f.setor !== undefined && t.project) {
      const setor = ['perlu', 'tidak'].includes(f.setor) ? f.setor : '';
      if (setor !== (t.setor || '')) {
        if (setor) t.setor = setor; else delete t.setor;
        ubah.push(setor === 'perlu' ? 'perlu setoran ke paket' : setor === 'tidak' ? 'tanpa setoran ke paket' : 'penanda setoran mengikuti jenis pekerjaan');
      }
    }
    if (umumKah && tahapU !== (t.tahapProyek || '')) {
      ubah.push(`tahap ${namaTahapUmum(pU, t.tahapProyek) || 'tanpa tahap'} → ${namaTahapUmum(pU, tahapU) || 'tanpa tahap'}`);
      t.tahapProyek = tahapU;
    }
    // Pindah fase atau tim bisa membuat urutan yang diatur saling mengunci (2.19.0).
    const putar = t.lane === 'proyek' && (t.sub !== lama.sub || t.pic !== lama.pic) ? putaranTunggu(t, indeks(data)) : null;
    if (putar) {
      Object.assign(t, lama);
      throw new Error(`Perubahan ini membuat task saling menunggu: ${putar.join(' → ')}. Atur ulang urutan tunggunya dulu.`);
    }
    if (induk && t.pic !== lama.pic) aturBantuan(t, induk, me);
    // Butir ceklis milik PIC task (2.29.0): ikut pindah bersama task-nya.
    if (t.pic !== lama.pic) for (const s of t.subtasks || []) s.pic = t.pic;
    Object.assign(t, {
      title: judul, start: mulai, due: teks(ambil('due', t.due)), priority: teks(ambil('priority', t.priority)) || 'Normal',
      output: teks(ambil('output', t.output)), detail: teks(ambil('detail', t.detail)), updatedAt: waktu,
    });
    t.support = (t.support || []).filter(x => x !== t.pic);
    catatLog(data, 'update', `${t.id} · ${t.title}`, ubah.length ? 'Diubah: ' + ubah.join(', ') : 'Detail task diubah', me, waktu);
    ikutiTaskMintaDae(data, t, waktu);
    return t;
  }

  /* ---------- Proyek umum (2.51.0, permintaan user) ----------
     Pekerjaan di luar rancangan paket dan ADDIE, untuk semua tim (contoh user: cari guru). Tanpa
     sub-stage, fase, persetujuan Manager, dan E12. Task-nya task proyek biasa (lane proyek, stage dan
     sub kosong): hasil kerja, ceklis, bukti, diskusi; staff mengajukan, Lead-nya menyetujui, task
     Lead ditinjau Manager. Keputusan user: tahap bebas (tahapUmum, hanya pengelompokan, tak
     menahan task berikutnya; task.tahapProyek = ID tahap), task ditinjau Lead, pembuatnya Lead
     (untuk timnya) dan Manager. timProyek = tim yang terlibat, yang pertama pemiliknya; lead =
     Lead proyek; tenggat = tenggat proyek. */
  const JENIS_UMUM = 'umum';
  const proyekUmum = p => !!p && p.jenis === JENIS_UMUM;
  const TAHAP_UMUM_MAKS = 12;
  const TEMPLAT_TAHAP = {
    rekrutmen: ['Lowongan', 'Seleksi', 'Wawancara', 'Onboarding'],
    acara: ['Persiapan', 'Pelaksanaan', 'Tindak lanjut'],
    kerjasama: ['Penjajakan', 'Kesepakatan', 'Pelaksanaan', 'Evaluasi'],
  };
  const timPemilikUmum = p => ((p && p.timProyek) || [])[0] || '';
  /* Lead proyek, Lead tim pemiliknya, dan Manager mengelola Proyek umum (ubah, tahap, tunda, arsip). */
  function bolehKelolaUmum(me, p) {
    if (!proyekUmum(p)) return false;
    if (me === DEV || orang(me).peran === 'manager') return true;
    return orang(me).peran === 'lead' && (p.lead === me || (TIM[timPemilikUmum(p)] || {}).lead === me);
  }
  /* Tahap bebas: nama 1–40 huruf, tak kembar, paling banyak 12. ID tahap lama tetap (task-nya ikut);
     yang baru diberi nomor sesudah yang terbesar. */
  function rapikanTahapUmum(daftar, lama = []) {
    const nomor = [...(lama || []), ...(Array.isArray(daftar) ? daftar : [])].map(x => /^tp(\d+)$/.exec((x && x.id) || '')).filter(Boolean).map(m => Number(m[1]));
    let n = Math.max(0, ...nomor);
    const kenal = new Set((lama || []).map(x => x.id));
    const nama = new Set();
    const out = [];
    for (const x of Array.isArray(daftar) ? daftar : []) {
      const isi = teks(typeof x === 'string' ? x : x && x.nama).replace(/\s+/g, ' ');
      if (!isi) continue;
      if (isi.length > 40) throw new Error(`Nama tahap "${isi.slice(0, 20)}…" paling panjang 40 huruf.`);
      if (nama.has(isi.toLowerCase())) throw new Error(`Tahap "${isi}" tertulis dua kali.`);
      nama.add(isi.toLowerCase());
      const id = x && typeof x === 'object' && /^tp\d+$/.test(x.id || '') && (kenal.has(x.id) || !lama.length) && !out.some(y => y.id === x.id) ? x.id : 'tp' + ++n;
      out.push({ id, nama: isi });
    }
    if (out.length > TAHAP_UMUM_MAKS) throw new Error(`Tahap paling banyak ${TAHAP_UMUM_MAKS}.`);
    return out;
  }
  /* Tim terlibat dan Lead proyek. Lead pembuat: timnya sendiri pemiliknya. */
  function timUmumSah(f, me, lama) {
    const kode = [...new Set((Array.isArray(f.tim) ? f.tim : []).map(teks).filter(k => TIM_PROYEK.includes(k)))];
    const pemilikMinta = teks(f.timPemilik) || kode[0] || '';
    const timKu = orang(me).peran === 'lead' ? (timOrang(me) || {}).kode || '' : '';
    const pemilik = lama ? timPemilikUmum(lama) : timKu || pemilikMinta;
    if (!pemilik || !TIM_PROYEK.includes(pemilik)) throw new Error('Pilih tim pemilik proyek.');
    if (!lama && timKu && pemilikMinta && pemilikMinta !== timKu) throw new Error(`Lead membuat Proyek umum untuk timnya sendiri (${singkatTim(timKu)}).`);
    const tim = [pemilik, ...kode.filter(k => k !== pemilik)];
    const lead = teks(f.lead === undefined ? (lama ? lama.lead : '') : f.lead) || TIM[pemilik].lead;
    const leadTim = tim.map(k => TIM[k].lead);
    if (!leadTim.includes(lead) && orang(lead).peran !== 'manager') throw new Error('Lead proyek adalah Lead salah satu tim yang terlibat, atau Manager.');
    return { tim, lead };
  }
  function proyekUmumBaru(data, f, me, waktu) {
    wajibIzin(me, 'proyek.buatUmum');
    const nama = teks(f.name).replace(/\s+/g, ' ');
    if (!nama) throw new Error('Nama proyek wajib diisi.');
    if (nama.length > 200) throw new Error('Nama proyek paling panjang 200 karakter.');
    const { tim, lead } = timUmumSah(f, me, null);
    const tenggat = teks(f.tenggat);
    if (tenggat && !isoSah(tenggat)) throw new Error('Tenggat proyek tidak sah.');
    wajibHariKerja(tenggat);
    const p = {
      id: 'PRJ-' + nomorBerikut(data.projects, 'PRJ', data), name: nama, platform: teks(f.platform) || 'All Platform',
      stage: '', cycle: 1, decision: 'Build', goal: String(f.goal || '').trim().slice(0, 2000), lead, arsip: false, paket: '', history: [],
      jenis: JENIS_UMUM, timProyek: tim, tahapUmum: rapikanTahapUmum(f.tahap, []), tenggat,
    };
    data.projects.unshift(p);
    catatLog(data, 'create', `${p.id} · ${p.name}`, `Proyek umum dibuat untuk tim ${tim.map(singkatTim).join(', ')}`, me, waktu);
    return p;
  }
  /* Ubah Proyek umum: nama, platform, tujuan, tim, Lead, tenggat, dan tahap. Task di tahap yang
     dihapus jadi "tanpa tahap"; tim pemilik tetap. */
  function ubahProyekUmum(data, p, f, me, waktu) {
    if (!bolehKelolaUmum(me, p)) throw new Error('Hanya Lead proyek, Lead tim pemiliknya, atau Manager yang mengubah Proyek umum ini.');
    const nama = teks(f.name === undefined ? p.name : f.name).replace(/\s+/g, ' ');
    if (!nama) throw new Error('Nama proyek wajib diisi.');
    if (nama.length > 200) throw new Error('Nama proyek paling panjang 200 karakter.');
    const { tim, lead } = f.tim === undefined && f.lead === undefined ? { tim: p.timProyek, lead: p.lead } : timUmumSah({ tim: f.tim === undefined ? p.timProyek : f.tim, lead: f.lead }, me, p);
    const tenggat = f.tenggat === undefined ? p.tenggat || '' : teks(f.tenggat);
    if (tenggat && !isoSah(tenggat)) throw new Error('Tenggat proyek tidak sah.');
    wajibHariKerja(tenggat, p.tenggat);
    const tahap =f.tahap === undefined ? p.tahapUmum || [] : rapikanTahapUmum(f.tahap, p.tahapUmum || []);
    const ubah = [];
    if (nama !== p.name) ubah.push(`nama dari "${p.name}"`);
    if (JSON.stringify(tim) !== JSON.stringify(p.timProyek || [])) ubah.push('tim ' + tim.map(singkatTim).join(', '));
    if (lead !== p.lead) ubah.push('Lead ' + orang(lead).pendek);
    if (tenggat !== (p.tenggat || '')) ubah.push(`tenggat ${tenggat || '—'}`);
    if (JSON.stringify(tahap) !== JSON.stringify(p.tahapUmum || [])) ubah.push('tahap ' + (tahap.map(x => x.nama).join(' › ') || '—'));
    const platform = f.platform === undefined ? p.platform : teks(f.platform) || 'All Platform';
    const goal = f.goal === undefined ? p.goal : String(f.goal || '').trim().slice(0, 2000);
    if (platform !== p.platform) ubah.push(`platform ${platform}`);
    if (goal !== (p.goal || '')) ubah.push('tujuan');
    if (!ubah.length) return p;
    const ada = new Set(tahap.map(x => x.id));
    for (const t of data.tasks) if (t.project === p.id && t.tahapProyek && !ada.has(t.tahapProyek)) { t.tahapProyek = ''; t.updatedAt = waktu; }
    Object.assign(p, { name: nama, platform, goal, timProyek: tim, lead, tenggat, tahapUmum: tahap });
    catatLog(data, 'update', `${p.id} · ${nama}`, 'Proyek umum diubah: ' + ubah.join(', '), me, waktu);
    return p;
  }
  const tahapUmumSah = (p, id) => !teks(id) || ((p && p.tahapUmum) || []).some(x => x.id === teks(id));
  const namaTahapUmum = (p, id) => (((p && p.tahapUmum) || []).find(x => x.id === id) || {}).nama || '';
  /* PIC task Proyek umum: staff dirinya; Lead timnya dan Lead tim lain yang terlibat; Manager siapa pun. */
  function pilihanPicUmum(p, me) {
    const r = orang(me).peran;
    if (r === 'manager' || me === DEV) return ORANG.filter(o => o.aktif !== false).map(o => o.id);
    if (r === 'lead') return [...new Set([me, ...timDari(me), ...((p && p.timProyek) || []).map(k => TIM[k].lead)])].filter(id => ORANG_PER_ID.has(id));
    return ORANG_PER_ID.has(me) ? [me] : [];
  }
  /* Staff menambah task untuk dirinya di Proyek umum yang melibatkan timnya. */
  function bolehTaskUmum(p, me) {
    if (!proyekUmum(p) || p.arsip || !ORANG_PER_ID.has(me)) return false;
    if (orang(me).peran !== 'staff') return true;
    const tim = timOrang(me);
    return !!tim && (p.timProyek || []).includes(tim.kode);
  }
  /* Memindah task Proyek umum ke tahap lain (papan per tahap, detail task). Tak mengubah status. */
  function pindahTahapUmum(data, t, id, me, waktu) {
    const p = t && t.project ? data.projects.find(x => x.id === t.project) : null;
    if (!proyekUmum(p)) throw new Error('Tahap bebas hanya ada di Proyek umum.');
    if (!bolehUbah(t, me) && !bolehKelolaUmum(me, p)) throw new Error('Hanya PIC, Lead-nya, Lead proyek, atau Manager yang memindah tahap task ini.');
    const ke = teks(id);
    if (!tahapUmumSah(p, ke)) throw new Error('Tahap itu tidak ada di proyek ini.');
    if (ke === (t.tahapProyek || '')) return t;
    const dari = namaTahapUmum(p, t.tahapProyek) || 'tanpa tahap';
    t.tahapProyek = ke;
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Pindah tahap: ${dari} → ${namaTahapUmum(p, ke) || 'tanpa tahap'}`, me, waktu);
    return t;
  }
  /* Ringkasan Proyek umum per tahap (task induk dan turunan dihitung), dan tahap yang sedang
     berjalan: tahap pertama yang masih punya task terbuka. */
  function ringkasProyekUmum(data, p, hariIni) {
    const tasks = data.tasks.filter(t => t.project === p.id);
    const grup = id => tasks.filter(t => (t.tahapProyek || '') === id);
    const isi = (id, nama) => { const xs = grup(id); return { id, nama, tasks: xs, total: xs.length, selesai: xs.filter(selesai).length, buka: xs.filter(aktif).length }; };
    const tahap = (p.tahapUmum || []).map(x => isi(x.id, x.nama));
    const ada = new Set((p.tahapUmum || []).map(x => x.id));
    const tanpa = isi('', '');
    tanpa.tasks = tasks.filter(t => !t.tahapProyek || !ada.has(t.tahapProyek));
    Object.assign(tanpa, { total: tanpa.tasks.length, selesai: tanpa.tasks.filter(selesai).length, buka: tanpa.tasks.filter(aktif).length });
    const buka = tasks.filter(aktif);
    return {
      tahap, tanpa, total: tasks.length, selesai: tasks.filter(selesai).length, buka: buka.length,
      telat: buka.filter(t => telat(t, hariIni) && !t.tertahan).length, tertahan: buka.filter(ditandaiTertahan).length,
      ditinjau: buka.filter(t => t.status === 'Ditinjau').length,
      berjalan: (tahap.find(x => x.buka) || {}).id || '',
      tenggat: p.tenggat || '', lewat: !!p.tenggat && !!hariIni && p.tenggat < hariIni && buka.length > 0,
    };
  }

  /* Proyek tidak punya Lead tetap (PRD 7 Okt): tanggung jawabnya mengikuti tim pemilik
     sub-stage task-task di dalamnya. Proyek umum (2.51.0): proyekUmumBaru. */
  function proyekBaru(data, f, me, waktu) {
    if (f && f.jenis === JENIS_UMUM) return proyekUmumBaru(data, f, me, waktu);
    wajibIzin(me, 'proyek.buat');
    if (!String(f.name || '').trim()) throw new Error('Nama proyek wajib diisi.');
    const p = {
      id: 'PRJ-' + nomorBerikut(data.projects, 'PRJ', data), name: String(f.name).trim(), platform: f.platform || 'All Platform',
      stage: 'A', cycle: 1, decision: 'Build', goal: String(f.goal || '').trim(), lead: '', arsip: false, paket: '', history: [],
    };
    data.projects.unshift(p);
    catatLog(data, 'create', `${p.id} · ${p.name}`, 'Proyek dibuat', me, waktu);
    return p;
  }

  /* Ubah proyek (2.28.0, permintaan user): nama, platform, dan tujuan proyek yang sudah dibuat.
     Hanya Manager, yang juga membuat proyek. ID, siklus, tahap, dan task-nya tetap. */
  function ubahProyek(data, p, f, me, waktu) {
    if (proyekUmum(p) && data.projects.indexOf(p) >= 0) return ubahProyekUmum(data, p, f, me, waktu);
    wajibIzin(me, 'proyek.ubah');
    if (!p || data.projects.indexOf(p) < 0) throw new Error('Proyek tidak ditemukan.');
    const nama = teks(f.name === undefined ? p.name : f.name).replace(/\s+/g, ' ');
    if (!nama) throw new Error('Nama proyek wajib diisi.');
    if (nama.length > 200) throw new Error('Nama proyek paling panjang 200 karakter.');
    const platform = f.platform === undefined ? p.platform : teks(f.platform) || 'All Platform';
    const goal = f.goal === undefined ? p.goal : String(f.goal || '').trim().slice(0, 2000);
    const ubah = [nama !== p.name ? `nama dari "${p.name}"` : '', platform !== p.platform ? `platform ${p.platform} → ${platform}` : '', goal !== (p.goal || '') ? 'tujuan' : ''].filter(Boolean);
    if (!ubah.length) return p;
    Object.assign(p, { name: nama, platform, goal });
    catatLog(data, 'update', `${p.id} · ${nama}`, 'Proyek diubah: ' + ubah.join(', '), me, waktu);
    return p;
  }

  /* Tim yang memegang task terbuka sebuah proyek — pengganti "Lead proyek". */
  function timProyek(data, p) {
    const kode = new Set();
    for (const t of data.tasks) {
      if (t.project !== p.id || selesai(t)) continue;
      const tim = timTask(t);
      if (tim) kode.add(tim);
    }
    return Object.keys(TIM).filter(k => kode.has(k));
  }

  /* ---------- Proyek & gate ---------- */

  const namaTahap = id => (TAHAP.find(x => x.id === id) || { nama: '—' }).nama;
  /* Singkatan fase di chip tim (2.33.0): "Dev", bukan "V" yang mudah tertukar dengan D = Design. */
  const SINGKAT_TAHAP = { A: 'Riset', D: 'Rancang', V: 'Produksi', I: 'Tayang', E: 'QC', R: 'Rutin' };
  const singkatTahap = id => SINGKAT_TAHAP[id] || id || '';
  const tahapBerikut = id => ({ A: 'D', D: 'V', V: 'I', I: 'E', E: 'A' })[id] || 'A';

  const URUT_TAHAP = TAHAP.map(x => x.id);
  const tugasSiklus = (data, p) => data.tasks.filter(t => t.project === p.id && (t.cycle || 1) === (p.cycle || 1) && URUT_TAHAP.includes(t.stage));

  /* Tahap proyek dihitung, tak diputuskan (PRD 7 Okt): tahap task terbuka paling awal di
     siklus aktif. Kalau semuanya selesai, tahap terakhir yang pernah dikerjakan. */
  function tahapDihitung(data, p) {
    const kini = tugasSiklus(data, p);
    const buka = kini.filter(aktif);
    if (buka.length) return URUT_TAHAP.find(s => buka.some(t => t.stage === s));
    if (kini.length) return [...URUT_TAHAP].reverse().find(s => kini.some(t => t.stage === s));
    return p.stage || 'A';
  }

  /* Menyamakan tahap tersimpan dengan hasil hitungan, dan mencatat perpindahannya di
     riwayat tahap proyek. Dipanggil setiap kali data berubah. */
  function segarkanTahap(data, waktu, oleh = '') {
    const pindah = [];
    for (const p of data.projects) {
      if (proyekUmum(p)) continue;   // Proyek umum tanpa fase ADDIE (2.51.0)
      const baru = tahapDihitung(data, p);
      if (baru === p.stage) continue;
      const dari = p.stage;
      p.stage = baru;
      if (!waktu) continue;
      p.history = p.history || [];
      // oleh = orang yang tindakannya memicu perpindahan ini (mis. yang menyetujui task terakhir).
      p.history.unshift({ jenis: 'otomatis', dari, ke: baru, siklus: p.cycle || 1, oleh, at: waktu });
      catatLog(data, 'gate', `${p.id} · ${p.name}`, `Tahap berpindah otomatis: ${namaTahap(dari)} → ${namaTahap(baru)}`, oleh, waktu);
      pindah.push(p);
    }
    return pindah;
  }

  /* Siklus ditutup oleh task E12 · Final approval yang sudah disetujui (bukan task turunannya). */
  const penutupSiklus = t => t.sub === 'E12' && !t.induk && selesai(t);
  const siklusTutup = (data, p) => tugasSiklus(data, p).some(penutupSiklus);

  /* Angka terlambat dan tertahan di kepala halaman proyek menurut yang melihat (2.36.0,
     permintaan user): Manager melihat semua tim; Lead dan staff hanya timnya (Lead dan staff-nya,
     menurut PIC). Kalau timnya tak punya yang terlambat, labelnya tak muncul. Profil di luar
     organogram dan mode Dev melihat semua. */
  function sorotProyek(data, p, hariIni, me) {
    const tim = orang(me).peran === 'manager' ? null : timOrang(me);
    const ids = tim ? anggotaTimLead(tim.lead) : null;
    const buka = data.tasks.filter(t => t.project === p.id && (t.cycle || 1) === (p.cycle || 1) && aktif(t) && menanggung(t, ids, true));
    return {
      telat: buka.filter(t => telat(t, hariIni) && !t.tertahan).length, tertahan: buka.filter(ditandaiTertahan).length,
      lingkup: ids ? 'tim' : 'semua', tim: tim ? tim.kode : '',
    };
  }

  function ringkasProyek(data, p, hariIni, perId = indeks(data)) {
    const milik = data.tasks.filter(t => t.project === p.id);
    const siklus = milik.filter(t => (t.cycle || 1) === (p.cycle || 1));
    const kini = siklus.filter(t => t.stage === p.stage);
    const buka = siklus.filter(aktif);
    const nTelat = buka.filter(t => telat(t, hariIni) && !t.tertahan).length;
    const nTertahan = buka.filter(ditandaiTertahan).length;
    const ditahan = p.decision === 'Hold';
    const tutup = siklusTutup(data, p);
    const siapMaju = !p.arsip && !ditahan && tutup;
    // Proyek umum (2.51.0) tak ditutup E12: semua task selesai = tuntas, bukan "sepi".
    // Proyek umum yang tuntas menunggu tinjauan penutupan Manager (2.52.0) bila sudah diajukan.
    const keadaan = p.arsip ? 'arsip' : ditahan ? 'ditahan' : tutup ? 'tunggu' : !siklus.length ? 'kosong'
      : !buka.length ? (proyekUmum(p) ? (tutupDiajukan(p) ? 'tinjauTutup' : 'tuntas') : 'sepi') : (nTelat || nTertahan) ? 'risiko' : 'aman';
    const tenggat = (proyekUmum(p) && p.tenggat) || milik.filter(aktif).map(t => t.due).filter(Boolean).sort().pop() || '';
    return {
      total: kini.length, selesai: kini.filter(selesai).length, telat: nTelat, tertahan: nTertahan, siapMaju, keadaan, tenggat,
      buka: buka.length, tutup, semua: milik.length, semuaSelesai: milik.filter(selesai).length,
      totalSiklus: siklus.length, selesaiSiklus: siklus.length - buka.length,
    };
  }

  /* Antrean keputusan Manager: proyek yang siklusnya sudah ditutup E12. */
  const antreKeputusan = (data, hariIni) => {
    const perId = indeks(data);
    return data.projects.filter(p => ringkasProyek(data, p, hariIni, perId).siapMaju);
  };

  /* Sesudah E12 disetujui, Manager memulai siklus berikutnya: kembali ke Analysis. */
  function mulaiSiklus(data, p, me, waktu) {
    if (proyekUmum(p)) throw new Error('Proyek umum tak memakai siklus kerja.');
    wajibIzin(me, 'proyek.siklus');
    if (!siklusTutup(data, p)) throw new Error('Siklus ditutup setelah penutupan proyeknya disetujui.');
    const dari = p.cycle || 1;
    p.cycle = dari + 1;
    p.history = p.history || [];
    p.history.unshift({ jenis: 'siklus', dari: p.stage, ke: 'A', siklus: p.cycle, oleh: me, at: waktu });
    p.stage = 'A';
    catatLog(data, 'gate', `${p.id} · ${p.name}`, `Siklus ${dari} ditutup, siklus ${p.cycle} dimulai di Riset`, me, waktu);
  }

  /* Keputusan proyek (PRD: dicatat di gate Analysis). Hold juga menahan proyek. */
  const KEPUTUSAN = ['Build', 'Improve', 'Maintain', 'Hold'];
  function setKeputusan(data, p, keputusan, me, waktu) {
    // Proyek umum (2.51.0): Lead proyek dan Lead tim pemiliknya juga boleh menunda dan melanjutkan.
    if (!bolehKelolaUmum(me, p)) wajibIzin(me, 'proyek.keputusan');
    if (!KEPUTUSAN.includes(keputusan)) throw new Error('Keputusan tidak dikenal.');
    p.decision = keputusan;
    catatLog(data, 'gate', `${p.id} · ${p.name}`, keputusan === 'Hold' ? 'Proyek ditahan' : `Keputusan proyek: ${keputusan}`, me, waktu);
  }

  /* Proyek yang seluruh pekerjaannya sudah selesai (termasuk kolaborasi v1 yang
     tuntas) diarsipkan: tak muncul di daftar aktif maupun antrean keputusan. */
  function setArsip(data, p, arsip, me, waktu) {
    // Proyek umum (2.52.0): menutup (mengarsipkan) lewat tinjauan Manager; Lead mengajukan dulu.
    if (proyekUmum(p) && arsip && !peninjauTutup(me)) throw new Error('Penutupan Proyek umum ditinjau Manager. Ajukan penutupan dulu.');
    if (!bolehKelolaUmum(me, p)) wajibIzin(me, 'proyek.arsip');
    p.arsip = !!arsip;
    // Diaktifkan lagi: penutupan sebelumnya tak berlaku; ditutup Manager langsung: tercatat disetujui.
    if (proyekUmum(p)) p.penutupan = arsip ? { ...(p.penutupan || { oleh: me, at: waktu, catatan: '' }), status: 'disetujui', peninjau: me, jawabAt: waktu, alasan: '' } : null;
    catatLog(data, 'gate', `${p.id} · ${p.name}`, arsip ? 'Proyek diarsipkan' : 'Proyek diaktifkan lagi', me, waktu);
  }

  /* ---------- Penutupan Proyek umum (2.52.0, permintaan user) ----------
     "Ketika beres keseluruhan tetap harus ditinjau oleh Manager." Setelah semua task selesai, Lead
     proyek atau Lead tim pemiliknya mengajukan penutupan; Manager menyetujui (proyek diarsipkan)
     atau mengembalikannya dengan alasan. p.penutupan = { status: diajukan | dikembalikan |
     disetujui, oleh, at, catatan, peninjau, jawabAt, alasan }. Task baru membatalkan pengajuan. */
  const peninjauTutup = me => me === DEV || orang(me).peran === 'manager';
  const semuaBeresUmum = (data, p) => { const xs = data.tasks.filter(t => t.project === p.id); return xs.length > 0 && xs.every(selesai); };
  const tutupDiajukan = p => !!(proyekUmum(p) && !p.arsip && p.penutupan && p.penutupan.status === 'diajukan');
  const bolehAjukanTutup = (data, p, me) => proyekUmum(p) && !p.arsip && p.decision !== 'Hold' && !tutupDiajukan(p)
    && bolehKelolaUmum(me, p) && !peninjauTutup(me) && semuaBeresUmum(data, p);
  function ajukanTutupUmum(data, p, catatan, me, waktu) {
    if (!proyekUmum(p)) throw new Error('Pengajuan penutupan hanya untuk Proyek umum.');
    if (!bolehKelolaUmum(me, p)) throw new Error('Hanya Lead proyek atau Lead tim pemiliknya yang mengajukan penutupan.');
    if (peninjauTutup(me)) throw new Error('Manager langsung menyetujui penutupan.');
    if (p.arsip) throw new Error(`Proyek ${p.name} sudah diarsipkan.`);
    if (p.decision === 'Hold') throw new Error('Proyek sedang ditunda. Lanjutkan dulu.');
    if (tutupDiajukan(p)) throw new Error('Penutupan sudah diajukan, menunggu tinjauan Manager.');
    if (!semuaBeresUmum(data, p)) throw new Error('Penutupan diajukan setelah semua task proyek selesai.');
    const isi = teks(catatan);
    if (isi.length > 1000) throw new Error('Catatan paling panjang 1.000 huruf.');
    p.penutupan = { status: 'diajukan', oleh: me, at: waktu, catatan: isi, peninjau: '', jawabAt: 0, alasan: '' };
    catatLog(data, 'gate', `${p.id} · ${p.name}`, 'Penutupan diajukan ke Manager' + (isi ? `: ${isi}` : ''), me, waktu);
    return p;
  }
  /* Manager menyetujui (juga tanpa pengajuan, bila semua task selesai) atau mengembalikan. */
  function jawabTutupUmum(data, p, setuju, alasan, me, waktu) {
    if (!proyekUmum(p)) throw new Error('Penutupan ini hanya untuk Proyek umum.');
    if (!peninjauTutup(me)) throw new Error('Hanya Manager yang meninjau penutupan Proyek umum.');
    if (p.arsip) throw new Error(`Proyek ${p.name} sudah diarsipkan.`);
    const isi = teks(alasan);
    const lama = p.penutupan || { oleh: me, at: waktu, catatan: '' };
    if (setuju) {
      if (!semuaBeresUmum(data, p)) throw new Error('Masih ada task yang belum selesai di proyek ini.');
      p.penutupan = { ...lama, status: 'disetujui', peninjau: me, jawabAt: waktu, alasan: isi };
      p.arsip = true;
      catatLog(data, 'gate', `${p.id} · ${p.name}`, 'Penutupan disetujui Manager; proyek diarsipkan' + (isi ? `: ${isi}` : ''), me, waktu);
      return p;
    }
    if (!tutupDiajukan(p)) throw new Error('Belum ada pengajuan penutupan untuk dikembalikan.');
    if (isi.length < 3) throw new Error('Tulis alasannya, supaya Lead tahu yang perlu dibereskan.');
    if (isi.length > 1000) throw new Error('Alasan paling panjang 1.000 huruf.');
    p.penutupan = { ...lama, status: 'dikembalikan', peninjau: me, jawabAt: waktu, alasan: isi };
    catatLog(data, 'gate', `${p.id} · ${p.name}`, `Penutupan dikembalikan Manager: ${isi}`, me, waktu);
    return p;
  }
  const antreTutupUmum = data => (data.projects || []).filter(tutupDiajukan);

  /* ---------- Hari Ini ---------- */

  const urutTenggat = (a, b) => (a.t.due || '9999').localeCompare(b.t.due || '9999') || a.t.id.localeCompare(b.t.id);

  function pekerjaanSaya(data, me, hariIni) {
    const perId = indeks(data);
    const mau = (t, alasan = '') => ({ t, alasan });
    const milik = data.tasks.filter(t => t.pic === me && aktif(t) && !menungguAmbil(t));
    const tunggu = milik.filter(t => terhambat(t, perId) || t.status === 'Ditinjau');
    /* Antrean tim (PRD): langkah proyek milik tim Lead ini yang sudah bisa dimulai, tetapi
       belum dimulai dan belum dibagi ke staff lewat task turunan. */
    const antrean = orang(me).peran === 'lead' && timDari(me).length
      ? milik.filter(t => t.lane === 'proyek' && t.status === 'Antre' && !tunggu.includes(t) && leadSub(t.sub) === me
        && !anakTask(perId, t.id).length) : [];
    const jalan = milik.filter(t => !tunggu.includes(t) && !antrean.includes(t));
    const batasMinggu = tambahHari(hariIni, 7);

    const grup = [
      ['konfirmasi', 'Perlu konfirmasi bantuan', data.tasks.filter(t => bolehJawabBantuan(t, me)).map(t => mau(t, `Bantuan untuk ${singkatTim((timOrang(t.bantuan) || {}).kode)}, dari ${orang(t.bantuan).pendek}`))],
      ['tinjau', 'Perlu Anda tinjau', data.tasks.filter(t => t.status === 'Ditinjau' && peninjau(t, perId) === me).map(t => mau(t, 'Dari ' + orang(t.pic).pendek))],
      ['antrean', 'Antrean tim · siap dibagi', antrean.map(t => mau(t, `${namaSub(t.sub)} siap. Kerjakan sendiri, atau bagi ke staff lewat task turunan di detail task.`))],
      ['telat', 'Terlambat', jalan.filter(t => t.due && t.due < hariIni).map(t => mau(t))],
      ['hari', 'Hari ini', jalan.filter(t => t.due === hariIni).map(t => mau(t))],
      ['minggu', '7 hari ke depan', jalan.filter(t => t.due > hariIni && t.due <= batasMinggu).map(t => mau(t))],
      ['nanti', 'Nanti', jalan.filter(t => !t.due || t.due > batasMinggu).map(t => mau(t))],
      ['tunggu', 'Belum bisa dikerjakan', tunggu.map(t => mau(t, alasanTunggu(t, perId)))],
      ['jawabBantuan', 'Bantuan belum dijawab', data.tasks.filter(t => menungguAmbil(t) && t.bantuan === me).map(t => mau(t, alasanTunggu(t, perId)))],
      ['bantu', 'Saya bantu', data.tasks.filter(t => aktif(t) && t.pic !== me && (t.support || []).includes(me)).map(t => mau(t, 'PIC: ' + orang(t.pic).pendek))],
      // Pengawasan (2.46.0): hasil permintaan ke DAE yang menunggu peninjau tapi tak ada peninjau aktif; hanya dilihat, tak bisa disetujui.
      ['pantau', 'Menunggu peninjau · dipantau', ORANG_PER_ID.has(me) ? mintaDaeTanpaPeninjau(data, perId).filter(t => pengawasDae(me, asalMintaDae(data, t))).map(t => mau(t, peringatanPeninjauDae(t, perId))) : []],
    ];
    const selesaiHariIni = data.tasks.filter(t => t.pic === me && selesai(t) && hariEfektif(t) === hariIni);
    return {
      grup: grup.map(([kunci, judul, isi]) => ({ kunci, judul, isi: isi.sort(urutTenggat) })).filter(g => g.isi.length),
      selesaiHariIni,
    };
  }

  /* Ringkasan untuk Lead (timnya) dan Manager (seluruh divisi). */
  function perhatian(data, ids, me, hariIni) {
    const dalam = t => menanggung(t, ids, true);
    const perId = indeks(data);
    return {
      tinjau: data.tasks.filter(t => t.status === 'Ditinjau' && peninjau(t, perId) === me).length,
      tertahan: data.tasks.filter(t => dalam(t) && ditandaiTertahan(t)).length,
      telat: data.tasks.filter(t => dalam(t) && telat(t, hariIni) && !t.tertahan).length,
      aktif: data.tasks.filter(t => dalam(t) && aktif(t)).length,
    };
  }

  /* ---------- Papan ---------- */

  /* Lingkup yang boleh dilihat per peran (keputusan user 2026-10-08): Staff hanya dirinya;
     Lead dirinya dan timnya; Manager dirinya, timnya (para Lead), dan seluruh divisi.
     Lingkup yang tak boleh (mis. tersimpan dari profil lain) jatuh ke bawaan perannya. */
  const LINGKUP_PERAN = { staff: ['saya'], lead: ['saya', 'tim'], manager: ['saya', 'tim', 'semua'] };
  const LINGKUP_AWAL = { staff: 'saya', lead: 'tim', manager: 'semua' };
  const lingkupBoleh = me => LINGKUP_PERAN[orang(me).peran] || ['saya'];
  const lingkupAwal = me => LINGKUP_AWAL[orang(me).peran] || 'saya';
  const lingkupSah = (me, lingkup) => (lingkupBoleh(me).includes(lingkup) ? lingkup : lingkupAwal(me));

  /* null = tanpa batas orang. Tim = dirinya + bawahan langsungnya: staff bagi Lead, para Lead bagi Manager. */
  function lingkupOrang(me, lingkup) {
    const l = lingkupSah(me, lingkup);
    if (l === 'saya') return [me];
    if (l === 'semua') return null;
    return [me, ...ORANG.filter(o => o.lead === me).map(o => o.id)];
  }
  /* Halaman Task yang disaring ke satu proyek (2.35.1): lingkup 'proyek' = semua tim di proyek
     itu. Halaman proyek sudah menampilkan task semua tim kepada siapa pun, jadi angka di sana
     (mis. "2 terlambat") harus bisa ditelusuri. Tanpa saringan proyek ia jatuh ke lingkup biasa. */
  /* Sejak 2.36.0 staff juga punya "Tim saya" selagi disaring ke satu proyek: timnya (Lead dan
     staff-nya), sama dengan angka terlambat/tertahan yang ia lihat di kepala proyek (sorotProyek). */
  function lingkupTask(me, lingkup, proyek) {
    if (proyek && lingkup === 'proyek') return null;
    if (proyek && lingkup === 'tim' && orang(me).peran === 'staff') { const tim = timOrang(me); return tim ? anggotaTimLead(tim.lead) : [me]; }
    return lingkupOrang(me, lingkup);
  }
  /* Lingkup setingkat tim, bukan "Saya"? Di sana bantuan luar tim ikut tim pemiliknya (2.56.0). */
  const lingkupSetim = (me, lingkup, proyek) => (!!proyek && lingkup === 'tim' && orang(me).peran === 'staff') || lingkupSah(me, lingkup) === 'tim';
  /* Masuk angka daftar orang ini? Bantuan luar tim dihitung untuk tim pemiliknya; PIC dan timnya
     baru menanggungnya sesudah diambil (keputusan user, 2.56.0). */
  function menanggung(t, ids, setim = false) {
    if (!ids) return true;
    if (bantuanLuarTim(t)) {
      if (setim && ids.includes(t.bantuan)) return true;
      if (menungguAmbil(t)) return false;
    }
    return ids.includes(t.pic);
  }

  /* Tim pemilik sebuah task: dari sub-stage-nya; kalau tak berkode, tim PIC-nya (bantuan luar tim: tim Lead pembaginya). */
  const timTask = t => { const s = subTahap(t.sub); return (s && s.tim) || (timOrang(bantuanLuarTim(t) ? t.bantuan : t.pic) || {}).kode || ''; };
  /* proyek = di dalam proyek · rutin = R1–R4 (atau belum berkode) · lepas = pekerjaan produk
     di luar proyek. "Lepas" hanya ada di data warisan v1; task baru di luar proyek selalu rutin. */
  function jenisJalur(t) {
    if (t.lane === 'proyek') return 'proyek';
    const s = subTahap(t.sub);
    return s && s.tahap !== 'R' ? 'lepas' : 'rutin';
  }

  /* Saringan bersama semua tampilan Task (Daftar, Kanban, Per orang, Timeline, Kalender).
     f.q mencari di ID, judul, PIC, platform, kategori, sub-stage, dan nama proyek. */
  function saring(data, f, hariIni, perId) {
    const kata = String(f.q || '').trim().toLowerCase();
    const namaProyek = kata ? new Map(data.projects.map(p => [p.id, p.name])) : null;
    const cocok = t => [t.id, t.title, orang(t.pic).nama, t.platform, t.kategori, t.sub, namaProyek.get(t.project) || '']
      .join(' ').toLowerCase().includes(kata);
    return data.tasks.filter(t => (!kata || cocok(t))
      && (!f.orang || f.orang.includes(t.pic) || (!!f.setim && bantuanLuarTim(t) && f.orang.includes(t.bantuan)))
      && (!f.proyek || t.project === f.proyek)
      && (!f.jalur || jenisJalur(t) === f.jalur)
      && (!f.platform || t.platform === f.platform)
      && (!f.tim || timTask(t) === f.tim)
      && (!f.tahap || (f.tahap === 'R' ? jenisJalur(t) === 'rutin' : t.stage === f.tahap))
      && (!f.sub || t.sub === f.sub)
      && (!f.fokus
        || (f.fokus === 'telat' && telat(t, hariIni) && !t.tertahan && menanggung(t, f.orang, f.setim))
        || (f.fokus === 'tertahan' && ditandaiTertahan(t))
        || (f.fokus === 'tinjau' && t.status === 'Ditinjau' && peninjau(t, perId) === f.me)));
  }

  /* Kolom Selesai hanya 7 hari terakhir; yang lebih lama adalah arsip (Laporan). */
  function kolomPapan(data, f, hariIni) {
    const perId = indeks(data);
    const semua = saring(data, f, hariIni, perId);
    const isi = f.utama === undefined ? semua : taskUtama(semua, perId, f.utama);
    const batas = tambahHari(hariIni, -6);
    return STATUS.map(status => {
      let daftar = isi.filter(t => t.status === status);
      if (status === 'Selesai') {
        daftar = daftar.filter(t => hariEfektif(t) >= batas).sort((a, b) => waktuEfektif(b) - waktuEfektif(a));
      } else {
        daftar = daftar.map(t => ({ t })).sort(urutTenggat).map(x => x.t);
      }
      return { status, isi: daftar };
    });
  }

  function bebanOrang(data, ids) {
    return ids.map(id => {
      const n = data.tasks.filter(t => penanggung(t) === id && aktif(t)).length;
      return { id, aktif: n, persen: Math.min(100, Math.round(n / KAPASITAS * 100)), penuh: n >= KAPASITAS };
    });
  }

  /* ---------- Dashboard ---------- */

  function seninDari(iso) {
    const d = keTanggal(iso);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return isoHari(d);
  }

  /* Angka Dashboard. ids = orang yang dihitung (null = seluruh divisi). */
  function laporan(data, hariIni, ids = null, setim = false) {
    const dalam = t => menanggung(t, ids, setim);
    const tasks = data.tasks.filter(dalam);
    const tiga0 = tambahHari(hariIni, -29);
    const dalam30 = t => selesai(t) && hariEfektif(t) >= tiga0;
    const aktifSemua = tasks.filter(aktif);
    const senin = seninDari(hariIni);
    const mingguan = [];
    for (let i = 7; i >= 0; i--) {
      const awal = tambahHari(senin, -7 * i);
      const akhir = tambahHari(awal, 6);
      mingguan.push({ awal, jumlah: tasks.filter(t => selesai(t) && hariEfektif(t) >= awal && hariEfektif(t) <= akhir).length });
    }
    const perPlatform = {};
    for (const t of aktifSemua) perPlatform[t.platform || '—'] = (perPlatform[t.platform || '—'] || 0) + 1;
    /* Bottleneck (PRD) = task lain yang ia tahan × 2 + gate yang menunggu reviewnya × 2 + task telatnya. */
    const perId = indeks(data);
    // Dihitung sekali: jumlah task yang menunggu (paling tidak satu) task milik orang itu.
    const ditahan = new Map();
    for (const t of data.tasks) {
      if (!aktif(t)) continue;
      for (const pic of new Set(depsBelum(t, perId).map(d => d.pic))) ditahan.set(pic, (ditahan.get(pic) || 0) + 1);
    }
    const ditahanOleh = id => ditahan.get(id) || 0;
    const tinjauanOleh = id => data.tasks.filter(t => t.status === 'Ditinjau' && peninjau(t, perId) === id).length;
    return {
      kpi: {
        aktif: aktifSemua.length,
        telat: aktifSemua.filter(t => telat(t, hariIni) && !t.tertahan).length,
        tertahan: aktifSemua.filter(ditandaiTertahan).length,
        ditinjau: aktifSemua.filter(t => t.status === 'Ditinjau').length,
        selesai30: tasks.filter(dalam30).length,
      },
      perStatus: STATUS.filter(s => s !== 'Selesai').map(status => ({ status, jumlah: aktifSemua.filter(t => t.status === status).length })),
      perJalur: { proyek: aktifSemua.filter(t => t.lane === 'proyek').length, rutin: aktifSemua.filter(t => t.lane !== 'proyek').length },
      perTahap: [...TAHAP, { id: 'R', nama: 'Rutin & lepas' }].map(x => ({
        ...x, jumlah: aktifSemua.filter(t => (x.id === 'R' ? t.lane !== 'proyek' : t.lane === 'proyek' && t.stage === x.id)).length,
      })),
      perTim: Object.values(TIM).map(x => ({ kode: x.kode, nama: x.nama, jumlah: aktifSemua.filter(t => timTask(t) === x.kode).length })),
      mingguan,
      perOrang: (ids ? ids.map(orang) : ORANG).map(o => {
        const nTelat = aktifSemua.filter(t => penanggung(t) === o.id && telat(t, hariIni) && !t.tertahan).length;
        const menahan = ditahanOleh(o.id);
        const tinjau = tinjauanOleh(o.id);
        return {
          id: o.id,
          aktif: aktifSemua.filter(t => penanggung(t) === o.id).length,
          telat: nTelat, menahan, tinjau, bottleneck: menahan * 2 + tinjau * 2 + nTelat,
          selesai30: tasks.filter(t => t.pic === o.id && dalam30(t)).length,
        };
      }),
      perPlatform: Object.entries(perPlatform).sort((a, b) => b[1] - a[1]).map(([platform, jumlah]) => ({ platform, jumlah })),
    };
  }

  /* ---------- Laporan berkala (Lead: timnya, Manager: divisi) ---------- */

  const PERIODE = [['minggu', 'Minggu ini'], ['lalu', 'Minggu lalu'], ['bulan', 'Bulan ini'], ['30', '30 hari terakhir']];

  function rentang(kunci, hariIni) {
    if (kunci === 'lalu') {
      const dari = tambahHari(seninDari(hariIni), -7);
      return { dari, sampai: tambahHari(dari, 6) };
    }
    if (kunci === 'bulan') return { dari: hariIni.slice(0, 8) + '01', sampai: hariIni };
    if (kunci === '30') return { dari: tambahHari(hariIni, -29), sampai: hariIni };
    return { dari: seninDari(hariIni), sampai: hariIni };
  }

  /* Selesai & baru dihitung DALAM periode; aktif, terlambat, dan tertahan adalah
     keadaan HARI INI. Tepat waktu = dikumpulkan (diajukan, sejak 2.30.0) pada atau sebelum
     tenggatnya, walau disetujuinya sesudah tenggat. */
  function laporanPeriode(data, ids, dari, sampai, hariIni) {
    const dalamHari = h => !!h && h >= dari && h <= sampai;
    const dalam = ms => dalamHari(isoHari(ms));
    const beresDalam = t => selesai(t) && dalamHari(hariEfektif(t));
    const baruDalam = t => dalamHari(hariEfektif(t, 'mulai'));
    const daftar = ids || ORANG.map(o => o.id);
    // Bantuan dari tim lain ikut laporan tim pemiliknya (2.56.0), sebagai baris tambahan PIC-nya.
    const bantuanTim = t => !!ids && bantuanLuarTim(t) && !menungguAmbil(t) && ids.includes(t.bantuan) && !ids.includes(t.pic);
    const pembantu = [...new Set(data.tasks.filter(t => bantuanTim(t) && (aktif(t) || beresDalam(t) || baruDalam(t))).map(t => t.pic))];
    const sumber = [...daftar.map(id => [id, t => penanggung(t) === id, false]), ...pembantu.map(id => [id, t => t.pic === id && bantuanTim(t), true])];
    const baris = sumber.map(([id, punya, bantuan]) => {
      const milik = data.tasks.filter(punya);
      const beres = milik.filter(beresDalam).sort((a, b) => waktuEfektif(b) - waktuEfektif(a));
      return {
        id,
        ...(bantuan ? { bantuan: true } : {}),
        aktif: milik.filter(aktif).length,
        selesai: beres,
        tepat: beres.filter(t => !lewatTenggat(t)).length,
        baru: milik.filter(baruDalam).length,
        telat: milik.filter(t => telat(t, hariIni) && !t.tertahan).sort((a, b) => a.due.localeCompare(b.due)),
        tertahan: milik.filter(ditandaiTertahan),
      };
    });
    const jumlah = k => baris.reduce((n, b) => n + (Array.isArray(b[k]) ? b[k].length : b[k]), 0);
    const proyek = data.projects.flatMap(p => (p.history || []).filter(x => dalam(x.at)).map(x => ({ p, ...x })))
      .sort((a, b) => b.at - a.at);
    return {
      baris,
      total: { aktif: jumlah('aktif'), selesai: jumlah('selesai'), tepat: jumlah('tepat'), baru: jumlah('baru'), telat: jumlah('telat'), tertahan: jumlah('tertahan') },
      proyek,
    };
  }

  /* ---------- Rekap kerja (2.62.0, permintaan user) ----------
     Laporan apa yang sudah dikerjakan dalam satu periode: dibaca sendiri, dikirim staff ke Lead dan
     Lead ke Manager, dan jadi bahan KPI. Semuanya otomatis dari data yang sudah ada (task selesai,
     hasil kerja, tautan bukti, setoran ke rancangan paket, pembaruan Pengembangan beserta angka kerja
     dan tanggapannya); tak ada isian baru. Sama dengan Laporan: yang selesai dihitung DALAM periode,
     sedangkan berjalan, terlambat, dan tertahan adalah keadaan HARI INI. Cakupannya satu orang, satu
     tim, seluruh divisi, atau satu inisiatif (semua PIC-nya, termasuk turunannya atau di situ saja). */
  const PERIODE_REKAP = [['minggu', 'Minggu ini'], ['lalu', 'Minggu lalu'], ['bulan', 'Bulan ini'], ['bulanLalu', 'Bulan lalu'], ['rentang', 'Pilih tanggal']];
  /* Inisiatif aktif yang tak diperbarui sekian hari diberi peringatan di rekap (keputusan user: 7 hari). */
  const BATAS_DIAM_INISIATIF = 7;
  // Lebih ketat dari isoSah: 2026-02-31 ditolak, bukan digulirkan ke Maret.
  const hariSah = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && isoHari(keTanggal(s)) === s;
  /* Rentang tanggal rekap. 'rentang' = pilihan sendiri; yang kosong atau tak sah jatuh ke minggu ini
     sampai hari ini, dan yang terbalik ditukar. */
  function rentangRekap(kunci, hariIni, dari = '', sampai = '') {
    if (kunci === 'bulanLalu') {
      const akhir = tambahHari(hariIni.slice(0, 8) + '01', -1);
      return { dari: akhir.slice(0, 8) + '01', sampai: akhir };
    }
    if (kunci === 'rentang') {
      let a = hariSah(dari) ? dari : seninDari(hariIni);
      let b = hariSah(sampai) ? sampai : hariIni;
      if (a > b) [a, b] = [b, a];
      return { dari: a, sampai: b };
    }
    return rentang(PERIODE_REKAP.some(([k]) => k === kunci) ? kunci : 'minggu', hariIni);
  }
  /* Rekap siapa yang boleh dibuka: dirinya; Lead juga anggota timnya; Manager siapa pun.
     Rekap inisiatif mengikuti akses Pengembangan (keputusan user). */
  const bolehRekapOrang = (me, id) => !!id && ORANG_PER_ID.has(me) && (me === id || orang(me).peran === 'manager'
    || (orang(me).peran === 'lead' && orang(id).lead === me));
  const bolehRekapInisiatif = me => bolehLihatInisiatif(me);

  /* Wadah task di rekap: proyeknya, inisiatifnya (pembaruan Pengembangan), proyek yang diperbaruinya
     (pembaruan proyek), atau rutin. */
  function wadahTask(data, t) {
    if (t.project) {
      const p = (data.projects || []).find(x => x.id === t.project);
      return { kunci: 'p:' + t.project, jenis: 'proyek', id: t.project, nama: p ? p.name : t.project };
    }
    if (t.inisiatif) {
      const x = (data.inisiatif || []).find(y => y.id === t.inisiatif);
      return { kunci: 'i:' + t.inisiatif, jenis: 'inisiatif', id: t.inisiatif, nama: x ? x.nama : t.inisiatif, jalur: x ? namaJalurInisiatif(data, x.id) : '' };
    }
    if (t.pembaruanProyek) {
      const p = (data.projects || []).find(x => x.id === t.pembaruanProyek);
      return { kunci: 'u:' + t.pembaruanProyek, jenis: 'pembaruan', id: t.pembaruanProyek, nama: p ? p.name : t.pembaruanProyek };
    }
    return { kunci: 'rutin', jenis: 'rutin', id: '', nama: 'Rutin' };
  }
  /* Tanggapan cepat di Pengembangan ditulis sebagai awalan tebal pesannya: "**Bagus** · …". */
  const TANGGAP_CEPAT = ['Bagus', 'Perlu dibahas', 'Pertanyaan'];
  const cepatTanggapan = isi => { const m = /^\*\*([^*]+)\*\*/.exec(String(isi || '')); return m && TANGGAP_CEPAT.includes(m[1]) ? m[1] : ''; };
  /* Sudah berapa hari sebuah inisiatif tak diperbarui (termasuk turunannya), seperti "terakhir
     diperbarui" di halamannya; peringatan hanya untuk yang masih aktif. */
  function diamInisiatif(data, x, hariIni, langsung = false) {
    const r = ringkasInisiatif(data, x, hariIni, langsung);
    const hari = r.terakhir ? Math.max(0, selisihHari(hariWib(r.terakhir), hariIni)) : null;
    return { hari, peringatan: x.status === 'aktif' && hari !== null && hari >= BATAS_DIAM_INISIATIF, ringkas: r };
  }

  /* f: { dari, sampai, hariIni, ids (null = seluruh divisi), setim (lingkup setingkat tim: bantuan
     luar tim ikut tim pembaginya, seperti Laporan), inisiatif (ID; menggantikan ids), langsung
     (inisiatif tanpa turunannya), perRuang (susunObrolan().perRuang, untuk tanggapan) }. */
  function rekapKerja(data, f) {
    const { dari, sampai, hariIni } = f;
    const dalam = t => { const h = hariEfektif(t); return !!h && h >= dari && h <= sampai; };
    const perId = indeks(data);
    const x = f.inisiatif ? (data.inisiatif || []).find(y => y.id === f.inisiatif) || null : null;
    let punya;
    if (f.inisiatif) {
      const wadah = new Set(x ? [x.id, ...(f.langsung ? [] : turunanInisiatif(data, x.id).map(y => y.id))] : []);
      punya = t => wadah.has(t.inisiatif);
    } else punya = t => menanggung(t, f.ids || null, !!f.setim);
    const milik = data.tasks.filter(punya);
    const pesanRuang = t => (f.perRuang && f.perRuang.get(ruangTask(t.id))) || [];
    const setoranPer = new Map();
    for (const s of data.setoran || []) {
      if (!setoranPer.has(s.task)) setoranPer.set(s.task, []);
      setoranPer.get(s.task).push(s);
    }
    const paketPer = new Map();
    const paketDari = id => {
      if (!paketPer.has(id)) { const p = (data.projects || []).find(y => y.id === id); paketPer.set(id, p ? paketUtamaProyek(data, p) : ''); }
      return paketPer.get(id);
    };
    const paketKu = new Map((data.packages || []).map(p => [p.id, p]));
    const isiSetoran = s => {
      const p = paketKu.get(s.paket);
      const it = p ? (p.items || []).find(y => y.id === s.item) : null;
      return { paket: s.paket, item: s.item, jumlah: Number(s.jumlah) || 0, tahap: tahapSetoran(s.tahap), namaPaket: p ? p.namaPaket || p.id : s.paket, namaItem: it ? it.nama || it.kategori : '', satuan: it ? it.satuan || 'Paket' : '' };
    };
    const butir = milik.filter(t => selesai(t) && dalam(t)).sort((a, b) => waktuEfektif(b) - waktuEfektif(a)).map(t => {
      const setoran = (setoranPer.get(t.id) || []).map(isiSetoran);
      const pembaruan = !t.project && !!(t.inisiatif || t.pembaruanProyek);
      const pesan = pembaruan ? pesanRuang(t) : [];
      const tanggapan = pembaruan ? tanggapanPembaruan(t, pesan).map(m => ({
        oleh: m.oleh, at: m.at || 0, cepat: cepatTanggapan(m.teks), tanya: (m.tanya || []).includes(t.pic) && tanyaTerbuka(m, pesan),
      })) : [];
      const proj = t.project || t.pembaruanProyek;
      return {
        t, hari: hariEfektif(t), diinput: hariInput(t),
        tepat: !lewatTenggat(t),
        wadah: wadahTask(data, t),
        paket: setoran.length ? setoran[0].paket : proj ? paketDari(proj) : '',
        setoran, pembaruan, tanggapan,
        angka: angkaKerja(t.output),
        tanpaHasil: !teks(t.output) && !(t.evidence || []).some(e => teks(e && e.url)),
        penugasan: penugasanManager(t) ? t.penugasan : '',
      };
    });
    const buka = milik.filter(aktif);
    const telatL = buka.filter(t => telat(t, hariIni) && !t.tertahan).sort((a, b) => a.due.localeCompare(b.due));
    const tertahanL = buka.filter(ditandaiTertahan);
    const lain = new Set([...telatL, ...tertahanL]);
    const berjalan = buka.filter(t => !lain.has(t)).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.id.localeCompare(b.id, 'id', { numeric: true }));
    const pembaruan = butir.filter(b => b.pembaruan);

    // Kontribusi ke rancangan paket: setoran task yang selesai dalam periode. Progres "sebelum" =
    // progres kini tanpa task-task itu, jadi selisihnya adalah sumbangan rekap ini.
    const perPaket = new Map();
    for (const b of butir) for (const s of b.setoran) {
      if (!paketKu.has(s.paket)) continue;
      if (!perPaket.has(s.paket)) perPaket.set(s.paket, []);
      perPaket.get(s.paket).push({ ...s, task: b.t.id });
    }
    const kontribusi = [...perPaket].map(([id, setoran]) => {
      const p = paketKu.get(id);
      const kini = setoranPaket(data, p, perId);
      const ikut = new Set(setoran.map(s => s.task));
      const tanpa = new Map([...kini].map(([it, isi]) => [it, isi.map(s => (ikut.has(s.task) ? { ...s, selesai: false } : s))]));
      return { paket: p, setoran, sebelum: ringkasPaket(p, tanpa).persen, sesudah: ringkasPaket(p, kini).persen };
    }).sort((a, b) => b.setoran.length - a.setoran.length || String(a.paket.namaPaket).localeCompare(String(b.paket.namaPaket), 'id'));

    // Per orang (tim, divisi, inisiatif): yang punya sesuatu di rekap ini, urut menurut daftar ids.
    const urutan = [...(f.ids || []), ...butir.map(b => b.t.pic), ...buka.map(penanggung)];
    const orangL = [...new Set(urutan)].map(id => {
      const s = butir.filter(b => b.t.pic === id);
      const kerja = t => penanggung(t) === id;
      return {
        id, selesai: s.length, tepat: s.filter(b => b.tepat).length, pembaruan: s.filter(b => b.pembaruan).length,
        berjalan: berjalan.filter(kerja).length, telat: telatL.filter(kerja).length, tertahan: tertahanL.filter(kerja).length,
      };
    }).filter(o => (f.ids && !f.inisiatif) || o.selesai || o.berjalan || o.telat || o.tertahan);

    // Inisiatif: yang dipegang orang-orang ini, atau inisiatif rekap dan turunannya.
    const daftarIni = x ? [x, ...turunanInisiatif(data, x.id)] : f.ids ? (data.inisiatif || []).filter(y => f.ids.includes(y.pic) && y.status !== 'selesai') : [];
    const inisiatif = daftarIni.map(y => {
      const d = diamInisiatif(data, y, hariIni, !!x);
      return { x: y, jalur: namaJalurInisiatif(data, y.id), pembaruan: d.ringkas.beres.filter(dalam).length, hari: d.hari, peringatan: d.peringatan };
    });

    const angka = jumlahAngka(butir.map(b => b.t));
    return {
      dari, sampai, butir, berjalan, telat: telatL, tertahan: tertahanL,
      tanpaHasil: butir.filter(b => b.tanpaHasil).map(b => b.t),
      penugasan: buka.filter(penugasanManager),
      kontribusi, orang: orangL, inisiatif,
      diam: x ? diamInisiatif(data, x, hariIni, !!f.langsung) : null,
      total: {
        selesai: butir.length, tepat: butir.filter(b => b.tepat).length,
        setoran: kontribusi.reduce((n, k) => n + k.setoran.length, 0), paket: kontribusi.length,
        pembaruan: pembaruan.length, angka,
        ditanggapi: pembaruan.filter(b => b.tanggapan.length).length,
        perluJawab: pembaruan.reduce((n, b) => n + b.tanggapan.filter(m => m.tanya).length, 0),
        berjalan: berjalan.length, telat: telatL.length, tertahan: tertahanL.length,
        orang: new Set(butir.map(b => b.t.pic)).size,
      },
    };
  }

  /* Pengelompokan "yang selesai" (pilihan pengguna): proyek & inisiatif (wadah), hari, paket, atau
     orang. Wadah dan paket: yang terbanyak dulu; Rutin dan "di luar rancangan paket" paling akhir.
     Hari: terbaru dulu. */
  const SUSUN_REKAP = ['proyek', 'hari', 'paket', 'orang'];
  function kelompokRekap(butir, susun) {
    const s = SUSUN_REKAP.includes(susun) ? susun : 'proyek';
    const kunci = { proyek: b => b.wadah.kunci, hari: b => b.hari, paket: b => b.paket || '', orang: b => b.t.pic }[s];
    const grup = new Map();
    for (const b of butir) {
      const k = kunci(b);
      if (!grup.has(k)) grup.set(k, []);
      grup.get(k).push(b);
    }
    const hasil = [...grup].map(([k, isi]) => ({ kunci: k, isi, wadah: isi[0].wadah, angka: jumlahAngka(isi.map(b => b.t)) }));
    const akhir = g => (s === 'proyek' && g.kunci === 'rutin') || (s === 'paket' && !g.kunci);
    const nama = g => (s === 'proyek' ? g.wadah.jalur || g.wadah.nama : String(g.kunci));
    return hasil.sort((a, b) => (s === 'hari' ? b.kunci.localeCompare(a.kunci)
      : akhir(a) - akhir(b) || b.isi.length - a.isi.length || nama(a).localeCompare(nama(b), 'id')));
  }

  /* ---------- Daftar task (Task List, Timeline, Kalender) ---------- */

  const URUT_STATUS = new Map(STATUS.map((s, i) => [s, i]));
  const urutSubDaftar = t => { const s = subTahap(t.sub); return !s ? 10 : s.tahap === 'R' ? 9 : URUT_TAHAP.indexOf(s.tahap); };
  const PEMBANDING = {
    due: (a, b) => (a.due || '9999').localeCompare(b.due || '9999'),
    id: (a, b) => a.id.localeCompare(b.id, 'id', { numeric: true }),
    // Kolom Task menampilkan sub-stage sebagai judul (2.43.0): urut menurut tahap ADDIE dan kode
    // sub-stage-nya, lalu judul task; yang tanpa sub-stage di belakang, menurut judulnya.
    title: (a, b) => urutSubDaftar(a) - urutSubDaftar(b) || (a.sub || '').localeCompare(b.sub || '', 'id', { numeric: true }) || a.title.localeCompare(b.title, 'id'),
    status: (a, b) => URUT_STATUS.get(a.status) - URUT_STATUS.get(b.status),
    pic: (a, b) => orang(a.pic).pendek.localeCompare(orang(b.pic).pendek, 'id'),
    start: (a, b) => (a.start || '9999').localeCompare(b.start || '9999'),
    selesai: (a, b) => (hariEfektif(a) || '9999').localeCompare(hariEfektif(b) || '9999'),
    platform: (a, b) => (a.platform || '').localeCompare(b.platform || '', 'id'),
  };

  /* f: saringan papan + status ('' | 'aktif' | salah satu STATUS), q, urut, arah (1 | -1). */
  function daftarTask(data, f, hariIni) {
    // f.utama (halaman Task): hanya task utama; isinya ID orang yang turunannya sendiri tetap tampil.
    const perId = indeks(data);
    const semua = saring(data, f, hariIni, perId);
    const isi = (f.utama === undefined ? semua : taskUtama(semua, perId, f.utama)).filter(t => !f.status || (f.status === 'aktif' ? aktif(t) : t.status === f.status));
    const banding = PEMBANDING[f.urut] || PEMBANDING.due;
    const arah = f.arah === -1 ? -1 : 1;
    return isi.sort((a, b) => arah * banding(a, b) || a.id.localeCompare(b.id, 'id', { numeric: true }));
  }

  /* Rentang jadwal task: mulai = tanggal kerja, tanggal mulai, atau tanggal dibuat; akhir = tenggat. */
  function rentangTask(t) {
    const mulai = (pakaiTanggalKerja(t, 'mulai') && hariEfektif(t, 'mulai')) || t.start || isoHari(t.createdAt) || t.due || '';
    const akhir = t.due || mulai;
    return mulai && akhir < mulai ? { mulai: akhir, akhir: mulai } : { mulai, akhir };
  }

  /* Kotak kalender satu bulan ('YYYY-MM'), mulai Senin, 5 atau 6 minggu. */
  function gridBulan(bulan) {
    const [y, m] = bulan.split('-').map(Number);
    const awal = isoHari(new Date(y, m - 1, 1));
    const akhir = isoHari(new Date(y, m, 0));
    const mulai = seninDari(awal);
    const minggu = Math.ceil((selisihHari(mulai, akhir) + 1) / 7);
    return Array.from({ length: minggu * 7 }, (_, i) => tambahHari(mulai, i));
  }
  function geserBulan(bulan, n) {
    const [y, m] = bulan.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  /* ---------- Komunikasi: ruang, pesan, sebutan, pertanyaan (0.10.0) ----------
     Pesan tersimpan BERSAMA di tab `obrolan` spreadsheet v2, sebagai peristiwa yang hanya
     bertambah — dua orang yang menulis bersamaan tak saling menimpa:
       pesan   teks baru di sebuah ruang; target = pesan yang dibalas, tanya = yang perlu menjawab
       ubah    pengirim mengganti teks pesannya       hapus  pengirim menghapus pesannya
       reaksi  memasang reaksi pada pesan             lepas  melepasnya lagi
       beres   pertanyaan dianggap terjawab (oleh yang ditanya, atau pengirimnya)
     Keadaan akhirnya disusun di sini (susunObrolan), sama di semua browser; peristiwa yang
     tak sah — mis. mengubah pesan orang lain — diabaikan. Ruang: task:PRD-… (utas per task),
     proyek:PRJ-…, tim:AK. Komentar lama di data contoh ikut tampil di ruang task-nya. */

  /* moderasi = pesan siapa pun disembunyikan mode Dev (0.13.0); server hanya menerimanya dari sesi Dev. */
  const JENIS_PERISTIWA = ['pesan', 'ubah', 'hapus', 'reaksi', 'lepas', 'beres', 'moderasi'];
  const REAKSI = [
    { kode: 'jempol', simbol: '👍', nama: 'Oke' },
    { kode: 'centang', simbol: '✅', nama: 'Sudah' },
    { kode: 'mata', simbol: '👀', nama: 'Sedang dilihat' },
    { kode: 'terima', simbol: '🙏', nama: 'Terima kasih' },
  ];
  const BATAS_PESAN = 4000;
  const POLA_RUANG = /^(task:PRD-\d+|proyek:PRJ-\d+|tim:(AK|LA|CO|SI))$/;
  const POLA_ID_PESAN = /^[A-Za-z0-9_-]{1,80}$/;

  const ruangTask = id => 'task:' + id;
  const ruangProyek = id => 'proyek:' + id;
  const ruangTim = kode => 'tim:' + kode;
  function bacaRuang(ruang) {
    const s = String(ruang || '');
    const i = s.indexOf(':');
    return i < 0 ? { jenis: '', id: s } : { jenis: s.slice(0, i), id: s.slice(i + 1) };
  }
  const anggotaTim = kode => (TIM[kode] ? [TIM[kode].lead, ...timDari(TIM[kode].lead)] : []);

  /* Ruang tim hanya untuk anggotanya dan Manager; ruang task dan proyek terbuka untuk semua,
     karena itulah konteks kerja bersama. */
  function bolehRuang(me, ruang) {
    const { jenis, id } = bacaRuang(ruang);
    if (jenis === 'task' || jenis === 'proyek') return true;
    if (jenis !== 'tim' || !TIM[id] || id === 'MG') return false;
    return orang(me).peran === 'manager' || anggotaTim(id).includes(me);
  }
  /* Ruang tim yang tampil: Manager semua tim, selain itu tim sendiri. */
  const ruangTimSaya = me => Object.keys(TIM).filter(kode => bolehRuang(me, ruangTim(kode)));

  /* Satu pintu peristiwa ke spreadsheet — dipakai server juga. Bentuknya dibersihkan, yang
     tak masuk akal ditolak. Pengirimnya tak bisa dibuktikan selama PIN dipakai bersama. */
  /* ---------- Foto profil (0.12.0) ----------
     Data URL JPEG/PNG/WebP kecil yang dipotong dan diperkecil di browser, atau '' (hapus).
     FOTO_MAKS karakter muat di satu sel spreadsheet (batasnya 50.000) dan cukup untuk 192 px.
     fotoSah juga dipakai browser sebelum memasang foto di CSS: hanya base64, tak ada tanda
     kutip atau kurung yang bisa keluar dari url("…"). */
  const FOTO_MAKS = 45000;
  const POLA_FOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const fotoSah = g => typeof g === 'string' && g.length <= FOTO_MAKS && POLA_FOTO.test(g);
  function periksaFoto(f) {
    const x = f && typeof f === 'object' ? f : {};
    const orang = String(x.orang || '');
    const gambar = x.gambar == null ? '' : String(x.gambar);
    // Foto orang yang dinonaktifkan masih boleh dihapus (moderasi mode Dev), tak boleh diganti.
    if (!ORANG_PER_ID.has(orang) && !(gambar === '' && NONAKTIF.has(orang))) throw new Error('Profil tidak dikenal.');
    if (gambar.length > FOTO_MAKS) throw new Error('Foto terlalu besar. Pilih foto lain atau perbesar potongannya.');
    if (gambar && !POLA_FOTO.test(gambar)) throw new Error('Format foto tidak dikenal. Pakai JPG, PNG, atau WebP.');
    return { orang, gambar };
  }

  /* ---------- Tampilan pribadi & status (2.21.0) ----------
     Keputusan user 2026-10-13: tiap profil mengatur tampilannya sendiri — warna aksen, latar
     (wallpaper), kepadatan, ukuran huruf, halaman awal, sampul profil — dan memasang status
     singkat ber-emoji yang terlihat semua orang. Disimpan PER PROFIL di tab `tampilan` (satu
     baris per orang, seperti foto), jadi ikut ke perangkat mana pun. Sampul = gambar di kolom
     sendiri; setelan hanya mencatat kapan sampul terakhir diganti (sampulAt, diisi server). */
  const AKSEN_BAWAAN = '#0068B4';
  const AKSEN = [['Biru', '#0068B4'], ['Teal', '#0E7C86'], ['Hijau', '#2E7D32'], ['Ungu', '#6E3FC1'],
    ['Magenta', '#B4237A'], ['Oranye', '#C2560A'], ['Indigo', '#3949AB'], ['Grafit', '#4A5563']];
  const LATAR = [['', 'Polos'], ['aksen', 'Gradasi aksen'], ['senja', 'Senja'], ['laut', 'Laut'], ['hutan', 'Hutan'],
    ['titik', 'Titik'], ['garis', 'Garis'], ['sampul', 'Sampul saya']];
  const KUAT_LATAR = [10, 60, 40];   // paling samar, paling jelas, bawaan (%)
  const PADAT = [['', 'Nyaman'], ['ringkas', 'Ringkas']];
  const HURUF = [['kecil', 'Kecil'], ['', 'Sedang'], ['besar', 'Besar']];
  const HALAMAN_AWAL = ['hari', 'dashboard', 'laporan', 'paket', 'proyek', 'task', 'komunikasi', 'agenda', 'link', 'catatan', 'riwayat', 'panduan'];
  /* Bahasa tampilan per profil (2.28.0): '' = Indonesia (bawaan), 'en' = English. */
  const BAHASA_TAMPILAN = [['', 'Indonesia'], ['en', 'English']];
  /* Status: emoji dari daftar ini (bukan teks bebas, supaya aman dipasang di CSS) + teks pendek. */
  const STATUS_SIAP = [['🎯', 'Fokus'], ['📅', 'Rapat'], ['🏠', 'WFH'], ['🏖️', 'Cuti'], ['🤒', 'Sakit'], ['🚗', 'Di jalan'],
    ['☕', 'Istirahat'], ['🕌', 'Ibadah']];
  const EMOJI_STATUS = [...STATUS_SIAP.map(([e]) => e), '💬', '🎧', '✈️', '📚', '🔥', '✅', '🙏', '🎉'];
  const STATUS_TEKS_MAKS = 60;
  const STATUS_BATAS = 31 * 864e5;
  const SAMPUL_MAKS = 45000;
  const sampulSah = g => typeof g === 'string' && g.length <= SAMPUL_MAKS && POLA_FOTO.test(g);
  const tampilanBawaan = () => ({ aksen: '', latar: '', kuatLatar: KUAT_LATAR[2], padat: '', huruf: '', awal: '', bahasa: '', status: null, sampulAt: 0 });

  /* ketat = isian dari browser (galat bila tak sah); longgar = baris tab (yang tak sah jadi
     bawaan, supaya satu sel rusak tak menghentikan aplikasi). Status yang sudah lewat waktunya
     dibuang saat disimpan; saat dibaca, statusAktif() yang menyaringnya. */
  function periksaTampilan(x, { ketat = false, sekarang = Date.now() } = {}) {
    const v = x && typeof x === 'object' ? x : {};
    const b = tampilanBawaan();
    const salah = pesan => { if (ketat) throw new Error(pesan); };
    const pilih = (nilai, daftar, pesan) => {
      const s = String(nilai == null ? '' : nilai);
      if (daftar.some(([k]) => k === s)) return s;
      salah(pesan);
      return '';
    };
    let aksen = String(v.aksen || '').trim().toUpperCase();
    if (aksen && !/^#[0-9A-F]{6}$/.test(aksen)) { salah('Warna aksen tidak sah.'); aksen = ''; }
    if (aksen === AKSEN_BAWAAN) aksen = '';
    let kuat = Math.round(Number(v.kuatLatar));
    if (!Number.isFinite(kuat)) kuat = b.kuatLatar;
    kuat = Math.min(KUAT_LATAR[1], Math.max(KUAT_LATAR[0], kuat));
    let awal = String(v.awal || '');
    if (awal && !HALAMAN_AWAL.includes(awal)) { salah('Halaman awal tidak dikenal.'); awal = ''; }
    let status = null;
    if (v.status && typeof v.status === 'object') {
      const teks = String(v.status.teks || '').replace(/\s+/g, ' ').trim();
      let emoji = String(v.status.emoji || '');
      const sampai = Math.max(0, Number(v.status.sampai) || 0);
      if (teks.length > STATUS_TEKS_MAKS) salah(`Teks status paling panjang ${STATUS_TEKS_MAKS} karakter.`);
      if (emoji && !EMOJI_STATUS.includes(emoji)) { salah('Emoji status tidak dikenal.'); emoji = ''; }
      if (sampai && sampai - sekarang > STATUS_BATAS) salah('Status paling lama 31 hari.');
      if ((emoji || teks) && !(ketat && sampai && sampai <= sekarang)) {
        status = { emoji: emoji || '💬', teks: teks.slice(0, STATUS_TEKS_MAKS), sampai: sampai ? Math.min(sampai, sekarang + STATUS_BATAS) : 0 };
      }
    }
    return {
      aksen, latar: pilih(v.latar, LATAR, 'Latar tidak dikenal.'), kuatLatar: kuat,
      padat: pilih(v.padat, PADAT, 'Kepadatan tidak dikenal.'), huruf: pilih(v.huruf, HURUF, 'Ukuran huruf tidak dikenal.'),
      awal, bahasa: pilih(v.bahasa, BAHASA_TAMPILAN, 'Bahasa tidak dikenal.'), status, sampulAt: Math.max(0, Number(v.sampulAt) || 0),
    };
  }
  const statusAktif = (setelan, sekarang = Date.now()) => {
    const s = setelan && setelan.status;
    return s && s.emoji && (!s.sampai || s.sampai > sekarang) ? s : null;
  };

  /* Warna aksen → token CSS untuk tema terang dan gelap, atau null untuk biru bawaan (lembar
     gaya yang berlaku). Kecerahannya digeser sampai teksnya terbaca (WCAG): aksen sebagai teks
     ≥ 4,6:1 di latar terang dan ≥ 6:1 di latar gelap; isi pekat bertulisan putih ≥ 4,6:1.
     Yang bermakna (status, capaian, sebutan) tetap memakai token --info-*, tak ikut aksen. */
  const hexKeRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function rgbKeHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const maks = Math.max(r, g, b), min = Math.min(r, g, b), l = (maks + min) / 2;
    if (maks === min) return [0, 0, l];
    const d = maks - min;
    const s = l > 0.5 ? d / (2 - maks - min) : d / (maks + min);
    const h = maks === r ? (g - b) / d + (g < b ? 6 : 0) : maks === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hslKeHex(h, s, l) {
    l = Math.min(1, Math.max(0, l));
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  const luminansi = hex => {
    const [r, g, b] = hexKeRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const kontras = (a, b) => { const x = luminansi(a), y = luminansi(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function tokenAksen(hex) {
    const asal = String(hex || '').toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(asal) || asal === AKSEN_BAWAAN) return null;
    const [h, s0, l0] = rgbKeHsl(hexKeRgb(asal));
    const s = s0;
    const w = l => hslKeHex(h, s, l);
    // Geser kecerahan selangkah demi selangkah sampai syaratnya terpenuhi.
    const geser = (l, arah, syarat) => {
      let x = l;
      for (let i = 0; i < 120 && !syarat(w(x)) && x >= 0 && x <= 1; i++) x += arah * 0.01;
      return Math.min(1, Math.max(0, x));
    };
    const lIsi = geser(Math.min(l0, 0.6), -1, c => kontras(c, '#FFFFFF') >= 4.6);
    const lTeks = geser(lIsi, -1, c => kontras(c, '#F6F7F9') >= 4.6);
    const lGelap = geser(Math.max(l0, 0.5), 1, c => kontras(c, '#171C23') >= 6.5);
    const sp = Math.min(s, 0.85);
    return {
      terang: {
        '--biru': w(lTeks), '--biru-tua': w(Math.max(0.1, lTeks - 0.1)), '--isi-biru': w(lIsi), '--isi-biru-tua': w(Math.max(0.08, lIsi - 0.08)),
        '--biru-muda': hslKeHex(h, sp, 0.955), '--biru-muda-2': hslKeHex(h, sp, 0.91), '--biru-garis': hslKeHex(h, sp, 0.8), '--langit': hslKeHex(h, sp, 0.62),
      },
      gelap: {
        '--biru': w(lGelap), '--biru-tua': w(Math.min(0.9, lGelap + 0.12)), '--isi-biru': w(lIsi), '--isi-biru-tua': w(Math.min(0.6, lIsi + 0.06)),
        '--biru-muda': hslKeHex(h, s * 0.55, 0.15), '--biru-muda-2': hslKeHex(h, s * 0.55, 0.21), '--biru-garis': hslKeHex(h, s * 0.6, 0.32), '--langit': hslKeHex(h, sp, 0.6),
      },
    };
  }

  function periksaPeristiwa(e) {
    const x = e && typeof e === 'object' ? e : {};
    const jenis = String(x.jenis || '');
    if (!JENIS_PERISTIWA.includes(jenis)) throw new Error('Jenis pesan tidak dikenal.');
    const ruang = String(x.ruang || '');
    if (!POLA_RUANG.test(ruang)) throw new Error('Ruang obrolan tidak dikenal.');
    const oleh = String(x.oleh || '');
    if (jenis === 'moderasi' ? oleh !== DEV : !ORANG_PER_ID.has(oleh)) {
      throw new Error(jenis === 'moderasi' ? 'Moderasi hanya dari mode Dev.' : 'Pengirim harus profil yang terdaftar.');
    }
    const isi = String(x.teks == null ? '' : x.teks).replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    if (isi.length > BATAS_PESAN) throw new Error(`Pesan terlalu panjang (maks. ${BATAS_PESAN} karakter).`);
    const target = String(x.target || '');
    if (target && !POLA_ID_PESAN.test(target)) throw new Error('Pesan yang dirujuk tidak dikenal.');
    const hasil = { jenis, ruang, oleh, teks: '', target: '', kode: '', tanya: [], judul: teks(x.judul).slice(0, 200) };
    if (jenis === 'pesan') {
      if (!isi.trim()) throw new Error('Pesan masih kosong.');
      const tanya = Array.isArray(x.tanya) ? x.tanya.map(String) : [];
      return { ...hasil, teks: isi, target, tanya: [...new Set(tanya)].filter(id => ORANG_PER_ID.has(id) && id !== oleh).slice(0, 12) };
    }
    if (!target) throw new Error('Pesan yang dirujuk wajib ada.');
    if (jenis === 'ubah') {
      if (!isi.trim()) throw new Error('Pesan masih kosong.');
      return { ...hasil, teks: isi, target };
    }
    if (jenis === 'reaksi' || jenis === 'lepas') {
      if (!REAKSI.some(r => r.kode === x.kode)) throw new Error('Reaksi tidak dikenal.');
      return { ...hasil, target, kode: x.kode };
    }
    return { ...hasil, target };
  }

  /* ---------- Agen AI (2.17.0) ----------
     Sesi agen (api/_sesi.js) terkunci pada satu profil dan hanya boleh memakai perubahan data
     dan jenis pesan di bawah ini; selebihnya (proyek, paket, Master, PIN, ...) tetap pekerjaan
     orangnya sendiri. Pesan dari agen ditandai server dengan kode KODE_AI (kolom kode hanya
     dipakai reaksi, jadi untuk pesan dan ubah selalu kosong), aktivitas dan tinjauannya dengan
     ai: true.
     Sejak 2.37.0 agen juga boleh membuat task (taskBaru) untuk mencatat pekerjaan harian dari
     rekap. Aturannya sama dengan form Tambah task atas nama profil agen (taskBaru memeriksa
     proyek, sub-stage, dan PIC); yang tampil sebagai AI adalah aktivitas "Dibuat untuk …". */
  const KODE_AI = 'ai';
  /* Kemampuan yang diumumkan server ke klien agen (muatContoh → fitur). Agen dan server dirilis
     terpisah: agen memakai tanggal kerja hanya kalau server menyebutnya di sini (2.63.0). */
  const FITUR = { tanggalKerja: true };
  const AKSI_AGEN = ['terapkanAksi', 'isiOutput', 'tambahBukti', 'tambahSubtask', 'ubahSubtask', 'centangSubtask', 'taskBaru'];
  const PESAN_AGEN = ['pesan', 'ubah', 'hapus', 'reaksi', 'lepas', 'beres'];

  /* Komentar data contoh + peristiwa bersama → pesan per ruang, terurut waktu.
     Pesan: { id, ruang, oleh, at, teks, balas, tanya, diubah, dihapus, reaksi {kode: [orang]},
     beres {oleh, at}, bersama, judul, tertunda, gagal }. */
  function susunObrolan(data, peristiwa = []) {
    const perId = new Map();
    const perRuang = new Map();
    const masuk = m => {
      perId.set(m.id, m);
      if (!perRuang.has(m.ruang)) perRuang.set(m.ruang, []);
      perRuang.get(m.ruang).push(m);
    };
    const kosong = { balas: '', diubah: 0, dihapus: false, dimoderasi: false, beres: null, judul: '', tertunda: false, gagal: false, ai: false };
    for (const t of data.tasks) {
      for (const k of t.comments || []) {
        masuk({ ...kosong, id: String(k.id), ruang: ruangTask(t.id), oleh: k.author, at: Number(k.at) || 0, teks: String(k.text || ''), tanya: [], reaksi: {}, bersama: false });
      }
    }
    const urut = (peristiwa || []).slice().sort((a, b) => (a.at - b.at) || String(a.id).localeCompare(String(b.id)));
    for (const e of urut) {
      if (e.jenis === 'pesan') {
        if (!perId.has(e.id)) {
          masuk({ ...kosong, id: e.id, ruang: e.ruang, oleh: e.oleh, at: e.at, teks: e.teks, balas: e.target || '', tanya: e.tanya || [],
            reaksi: {}, bersama: true, judul: e.judul || '', tertunda: !!e.tertunda, gagal: !!e.gagal, ai: e.kode === KODE_AI });
        }
        continue;
      }
      const m = perId.get(e.target);
      if (!m || m.ruang !== e.ruang) continue;
      if (e.jenis === 'ubah' && m.oleh === e.oleh && !m.dihapus) Object.assign(m, { teks: e.teks, diubah: e.at }, e.kode === KODE_AI ? { ai: true } : {});
      else if (e.jenis === 'hapus' && m.oleh === e.oleh) Object.assign(m, { teks: '', dihapus: true, reaksi: {} });
      else if (e.jenis === 'moderasi' && e.oleh === DEV) Object.assign(m, { teks: '', dihapus: true, dimoderasi: true, reaksi: {} });
      else if ((e.jenis === 'reaksi' || e.jenis === 'lepas') && !m.dihapus) {
        const siapa = new Set(m.reaksi[e.kode] || []);
        if (e.jenis === 'reaksi') siapa.add(e.oleh); else siapa.delete(e.oleh);
        if (siapa.size) m.reaksi[e.kode] = [...siapa]; else delete m.reaksi[e.kode];
      } else if (e.jenis === 'beres' && m.tanya.length && !m.beres && (m.tanya.includes(e.oleh) || m.oleh === e.oleh)) {
        m.beres = { oleh: e.oleh, at: e.at };
      }
    }
    for (const daftar of perRuang.values()) daftar.sort((a, b) => a.at - b.at);
    return { perId, perRuang };
  }

  /* @sebutan: nama pendek (@Kiki) atau peran (@manager, @lead, @staff, @semua atau @all). */
  // @all sama dengan @semua: semua orang yang boleh membuka ruangnya (2.38.0, permintaan user).
  const PERAN_SEBUT = { manager: 'manager', lead: 'lead', leader: 'lead', staff: 'staff', semua: '*', all: '*' };
  function sebutan(isi) {
    const siapa = new Set(), peran = new Set();
    for (const m of String(isi || '').matchAll(/(^|[^A-Za-z0-9_])@([A-Za-z]+)/g)) {
      const kata = m[2].toLowerCase();
      const o = ORANG.find(x => x.pendek.toLowerCase() === kata);
      if (o) siapa.add(o.id);
      else if (PERAN_SEBUT[kata]) peran.add(PERAN_SEBUT[kata]);
    }
    return { orang: [...siapa], peran: [...peran] };
  }
  function menyebut(isi, me) {
    if (!String(isi || '').includes('@')) return false;
    const s = sebutan(isi);
    return s.orang.includes(me) || s.peran.includes('*') || s.peran.includes(orang(me).peran);
  }

  /* Pertanyaan masih terbuka bila belum ditandai beres, pesannya tak dihapus, dan belum ada
     balasan dari salah satu yang ditanya sesudahnya di ruang yang sama. */
  function tanyaTerbuka(m, pesanRuang) {
    if (!m.tanya.length || m.beres || m.dihapus) return false;
    return !pesanRuang.some(x => x.at > m.at && !x.dihapus && m.tanya.includes(x.oleh));
  }

  /* Orang yang terlibat di sebuah task: PIC, pendukung, pemberi, peninjau, yang ikut berdiskusi,
     dan yang disebut atau ditanya di utasnya. pesan = pesan ruang task itu (bila sudah disusun). */
  function terlibat(t, me, pesan, perId) {
    if (t.pic === me || (t.support || []).includes(me) || t.assignedBy === me || t.bantuan === me || peninjau(t, perId) === me) return true;
    const daftar = pesan || (t.comments || []).map(k => ({ oleh: k.author, teks: String(k.text || ''), tanya: [] }));
    return daftar.some(m => m.oleh === me || m.tanya.includes(me) || menyebut(m.teks, me));
  }

  /* Jejak task yang ikut tampil di percakapannya: dibuat, diubah/diserahkan, mulai, tertahan,
     pengajuan dan hasil tinjauan (beserta catatannya), dibuka kembali. */
  function aktivitasTask(data, t) {
    const out = (t.tinjauan || []).map(r => ({ id: 'tj-' + r.id, at: Number(r.at) || 0, oleh: r.by, jenis: 'tinjau', aksi: r.action, teks: r.note || '', ...(r.ai ? { ai: true } : {}) }));
    for (const l of data.log) {
      if (l.type === 'comment' || l.type === 'tinjau' || String(l.task).split(' ')[0] !== t.id) continue;
      out.push({ id: 'lg-' + l.id, at: Number(l.at) || 0, oleh: l.by, jenis: l.type, aksi: '', teks: String(l.detail || ''), ...(l.ai ? { ai: true } : {}) });
    }
    return out.filter(x => x.at).sort((a, b) => a.at - b.at);
  }

  /* Lingkup Komunikasi mengikuti peran: "terlibat" untuk semua, "tim" Lead & Manager, "semua" Manager. */
  const lingkupKom = (me, lingkup) => { const l = lingkupSah(me, lingkup); return l === 'saya' ? 'terlibat' : l; };

  /* Daftar utas Komunikasi, satu per ruang.
       saring  'semua' | 'baru' (belum dibaca) | 'sebut' (menyebut saya) | 'tanya' (perlu jawaban saya)
       lingkup utas task: 'terlibat' | 'tim' | 'semua', mengikuti peran
       q       cari judul, ID, proyek, PIC, atau isi pesan; task tanpa pesan ikut bila cocok
       sejak   (ruang, pesan) → batas baca: pesan orang lain sesudahnya terhitung baru
     Ruang tim & proyek ikut bila sudah ada pesannya. Yang belum dibaca di atas, lalu yang
     paling baru. */
  function daftarUtas(data, me, susunan, { saring = 'semua', lingkup = 'terlibat', q = '', sejak = () => 0 } = {}) {
    const kata = String(q || '').trim().toLowerCase();
    const perIdTask = indeks(data);
    const proyekPer = new Map(data.projects.map(p => [p.id, p]));
    const l = lingkup === 'terlibat' ? 'terlibat' : lingkupKom(me, lingkup);
    const ids = l === 'tim' ? lingkupOrang(me, 'tim') : null;
    const masukLingkup = (t, pesan) => l === 'semua' || terlibat(t, me, pesan, perIdTask) || (l === 'tim' && ids.includes(t.pic));
    const cocok = (teksCari, pesan) => !kata || teksCari.toLowerCase().includes(kata)
      || pesan.some(m => !m.dihapus && m.teks.toLowerCase().includes(kata));
    const hasil = [];
    const sudah = new Set();
    for (const [ruang, pesan] of susunan.perRuang) {
      if (!pesan.length || !bolehRuang(me, ruang)) continue;
      const { jenis, id } = bacaRuang(ruang);
      const t = jenis === 'task' ? perIdTask.get(id) || null : null;
      const p = jenis === 'proyek' ? proyekPer.get(id) || null : t && t.project ? proyekPer.get(t.project) || null : null;
      if (t && !masukLingkup(t, pesan)) continue;
      // Task yang tak ada di data browser ini (dibuat di browser lain): tampil bagi yang terlibat.
      if (jenis === 'task' && !t && l !== 'semua' && !pesan.some(m => m.oleh === me || m.tanya.includes(me) || menyebut(m.teks, me))) continue;
      const cadangan = (pesan.find(m => m.judul) || {}).judul || id;
      const judul = jenis === 'task' ? (t ? t.title : cadangan) : jenis === 'proyek' ? (p ? p.name : cadangan) : 'Tim ' + labelTim(id);
      if (!cocok([judul, id, p ? p.name : '', t ? orang(t.pic).nama : ''].join(' '), pesan)) continue;
      const lain = pesan.filter(m => m.oleh !== me && !m.dihapus);
      const baru = lain.filter(m => m.at > sejak(ruang, m));
      const sebut = lain.filter(m => menyebut(m.teks, me));
      const tanya = pesan.filter(m => m.tanya.includes(me) && tanyaTerbuka(m, pesan)).length;
      if ((saring === 'baru' && !baru.length) || (saring === 'sebut' && !sebut.length) || (saring === 'tanya' && !tanya)) continue;
      sudah.add(ruang);
      hasil.push({
        ruang, jenis, id, judul, t, p, terakhir: pesan[pesan.length - 1], baru: baru.length,
        sebut: sebut.length, sebutBaru: sebut.filter(m => baru.includes(m)).length, sebutTerakhir: sebut.length ? sebut[sebut.length - 1].at : 0, tanya,
      });
    }
    // Pencarian juga menemukan task yang belum punya pesan, untuk memulai diskusi.
    if (kata && saring === 'semua') {
      for (const t of data.tasks) {
        const ruang = ruangTask(t.id);
        if (sudah.has(ruang) || !masukLingkup(t, [])) continue;
        const p = t.project ? proyekPer.get(t.project) || null : null;
        if (![t.id, t.title, orang(t.pic).nama, p ? p.name : ''].join(' ').toLowerCase().includes(kata)) continue;
        hasil.push({ ruang, jenis: 'task', id: t.id, judul: t.title, t, p, terakhir: null, baru: 0, sebut: 0, sebutBaru: 0, sebutTerakhir: 0, tanya: 0 });
        if (hasil.length >= 300) break;
      }
    }
    const kunci = x => (saring === 'sebut' ? x.sebutTerakhir : x.terakhir ? x.terakhir.at : 0);
    return hasil.sort((a, b) => (b.baru > 0) - (a.baru > 0) || kunci(b) - kunci(a));
  }

  /* ---------- Notifikasi ----------
     Yang menyangkut `me`, dibaca dari jejak yang sudah ada di data (log, tinjauan, komentar,
     status task); tak ada tabel notifikasi tersendiri.
       baru      task dibuat orang lain untuk saya          siap     task yang ditunggu sudah selesai
       serah     task diserahkan ke saya (delegasi)         tinjau   task diajukan, menunggu tinjauan saya
       kembali   task saya dikembalikan peninjau            setuju   task saya disetujui
       komentar  pesan baru di task yang melibatkan saya    siklus   (Manager) siklus proyek ditutup E12
       tambah    (Lead) staff saya menambah task untuk dirinya sendiri
       sebut     pesan yang menyebut saya (@Kiki, @staff, @semua), di ruang mana pun yang boleh saya buka
       tanya     pesan yang menunggu jawaban saya
     Terbaru di atas. Penanda dibaca/belum disimpan di app.js, per profil.
     susunan = hasil susunObrolan (komentar data contoh + pesan bersama); tanpanya, komentar data saja. */
  /* Kapan tiap task terakhir ditandai tertahan, dibaca dari Riwayat Aktivitas (terbaru dulu). */
  function waktuTertahan(data) {
    const peta = new Map();
    for (const l of data.log || []) {
      if (!String(l.detail || '').startsWith(DESKRIPSI.tahan)) continue;
      const id = String(l.task || '').split(' · ')[0];
      if (id && !peta.has(id)) peta.set(id, l.at || 0);
    }
    return peta;
  }
  /* Satu kabar terakhir per pembaruan: saat dibuat atau selesai, bukan tiap edit/komentar.
     Lokasi mengikuti task saat ini, termasuk setelah dipindah. Penanda baca dipisah di browser. */
  function notifikasiPengembangan(data, me) {
    if (me === DEV || orang(me).peran !== 'manager') return [];
    const wadah = new Set((data.inisiatif || []).map(x => x.id));
    const logSelesai = new Map();
    for (const l of data.log || []) {
      if (!String(l.detail || '').startsWith(DESKRIPSI.selesai) && !String(l.detail || '').startsWith(DESKRIPSI.setujui)) continue;
      const id = String(l.task || '').split(' · ')[0];
      if (!logSelesai.has(id)) logSelesai.set(id, l);
    }
    return data.tasks.flatMap(t => {
      if (!wadah.has(t.inisiatif)) return [];
      const beres = selesai(t) && t.selesaiAt > 0;
      const at = beres ? t.selesaiAt : t.createdAt;
      const l = logSelesai.get(t.id);
      const r = (t.tinjauan || []).find(r => r.action === 'Disetujui' && r.at === at);
      const oleh = beres ? (r && r.by) || (l && l.at === at && l.by) || t.pic : t.assignedBy || t.pic;
      if (!at || oleh === me) return [];
      return [{ id: `pengembangan-${t.id}-${at}`, jenis: 'pengembangan', task: t.id, inisiatif: t.inisiatif,
        at, oleh, selesai: !!beres, teks: t.title }];
    }).sort((a, b) => b.at - a.at);
  }
  const pembaruanBelumDibaca = (daftar, dibaca = {}, sejak = 0) => daftar.filter(n => n.at >= sejak && n.at > (Number(dibaca[n.task]) || 0));

  function notifikasi(data, me, batas = 60, susunan = null) {
    const perId = indeks(data);
    const pendek = orang(me).pendek.toLowerCase();
    const out = notifikasiPengembangan(data, me);
    let tahan = null;
    const sejakTertahan = x => (x.tertahan ? (tahan || (tahan = waktuTertahan(data))).get(x.id) || 0 : 0);
    const tambah = (jenis, t, at, oleh, isi = '', ai = false) => { if (at) out.push({ id: `${jenis}-${t.id}-${at}`, jenis, task: t.id, at, oleh, teks: isi, ...(ai ? { ai: true } : {}) }); };
    for (const t of data.tasks) {
      if (t.pic === me && t.status === 'Antre' && tungguTahap(t)) {
        // Yang ditunggunya baru tuntas (atau, sejak 2.30.0, diajukan; sejak 2.34.2, ditandai
        // tertahan): task ini siap dimulai (kecuali sudah siap sejak dibuat).
        // Hanya yang menahan: pengingat fase (2.43.0) tak membuat task "baru siap".
        // Di alur, giliran juga dikabarkan: langkah sebelumnya sudah beres (2.69.0).
        const sebelum = ditunggu(t, perId).filter(x => !x.saran || x.jenis === 'alur').map(x => ({ t: x.t, jenis: x.jenis }));
        const at = Math.max(0, ...sebelum.map(x => x.t.selesaiAt || waktuDiajukan(x.t) || sejakTertahan(x.t)));
        if (sebelum.length && !sebelum.some(masihMenahan) && at > (t.createdAt || 0)) tambah('siap', t, at, '');
      } else if (t.pic === me && t.status === 'Antre' && (t.deps || []).length) {
        const dep = t.deps.map(id => perId.get(id)).filter(Boolean);
        if (dep.length && dep.every(selesai)) tambah('siap', t, Math.max(...dep.map(d => d.selesaiAt || 0)), '');
      }
      // Satu pengajuan = satu notifikasi tinjau (2.46.0): hanya pengajuan terakhir yang sedang ditinjau.
      // Pengajuan lama yang sudah dikembalikan atau ditarik bukan lagi sesuatu yang perlu ditinjau.
      const aju = t.status === 'Ditinjau' ? (t.tinjauan || []).reduce((a, r) => (r.action === 'Diajukan' && (!a || r.at >= a.at) ? r : a), null) : null;
      for (const r of t.tinjauan || []) {
        if (r.by === me) continue;
        if (r === aju && peninjau(t, perId) === me) tambah('tinjau', t, r.at, r.by, '', r.ai);
        if (t.pic === me && r.action === 'Dikembalikan') tambah('kembali', t, r.at, r.by, r.note, r.ai);
        if (t.pic === me && r.action === 'Disetujui') tambah('setuju', t, r.at, r.by, '', r.ai);
      }
    }
    // Pesan: pertanyaan untuk saya > sebutan > pesan di task yang melibatkan saya. Ruang tim dan
    // proyek hanya memberi tahu lewat sebutan dan pertanyaan, supaya lonceng tak riuh.
    for (const [ruang, pesan] of (susunan || susunObrolan(data, [])).perRuang) {
      if (!bolehRuang(me, ruang)) continue;
      const { jenis, id } = bacaRuang(ruang);
      const t = jenis === 'task' ? perId.get(id) : null;
      const ikut = !!t && terlibat(t, me, pesan, perId);
      for (const m of pesan) {
        if (m.oleh === me || m.dihapus || !m.at || m.tertunda || m.gagal) continue;
        const j = m.tanya.includes(me) ? 'tanya' : menyebut(m.teks, me) ? 'sebut' : ikut ? 'komentar' : '';
        if (j) out.push({ id: `${j}-${m.id}`, jenis: j, ruang, pesan: m.id, task: t ? t.id : '', proyek: jenis === 'proyek' ? id : '', at: m.at, oleh: m.oleh, teks: m.teks, ...(m.ai ? { ai: true } : {}) });
      }
    }
    // Task baru dan delegasi hanya tercatat di log: "Dibuat untuk Kiki · E4", "Diubah: diserahkan ke Kiki".
    for (const l of data.log) {
      if (l.by === me) continue;
      const t = perId.get(String(l.task).split(' ')[0]);
      if (!t) continue;
      // Lead diberi tahu saat staff-nya menambah task untuk dirinya sendiri.
      if (l.type === 'create' && t.pic === l.by && orang(l.by).peran === 'staff' && orang(l.by).lead === me) { tambah('tambah', t, l.at, l.by, '', l.ai); continue; }
      const d = String(l.detail || '');
      const dibuat = /^Dibuat untuk (.+?)(?: · |$)/.exec(d);
      const serah = /(?:diserahkan|didelegasikan) ke ([^,.;]+)/i.exec(d);
      // Bantuan luar tim (2.56.0): jawabannya untuk Lead pembagi; permintaannya juga untuk Lead PIC.
      const jawab = /^Bantuan (diambil|ditolak)(?:: ([\s\S]*))?/.exec(d);
      if (jawab) {
        if (t.bantuan === me || t.assignedBy === me) tambah(jawab[1] === 'diambil' ? 'bantuanAmbil' : 'bantuanTolak', t, l.at, l.by, jawab[2] || '', l.ai);
        continue;
      }
      if (t.pic !== me) {
        const namaPic = orang(t.pic).pendek.toLowerCase();
        const kePic = (l.type === 'create' && dibuat && dibuat[1].trim().toLowerCase() === namaPic) || (serah && serah[1].trim().toLowerCase() === namaPic);
        if (kePic && bantuanLuarTim(t) && leadDari(t.pic) === me) tambah('bantuanTim', t, l.at, l.by, t.detail, l.ai);
        continue;
      }
      if (l.type === 'create' && dibuat && dibuat[1].trim().toLowerCase() === pendek) tambah(bantuanLuarTim(t) ? 'bantuan' : 'baru', t, l.at, l.by, bantuanLuarTim(t) ? t.detail : '', l.ai);
      else if (serah && serah[1].trim().toLowerCase() === pendek) tambah(menungguAmbil(t) ? 'bantuan' : 'serah', t, l.at, l.by, menungguAmbil(t) ? t.detail : '', l.ai);
    }
    // Permintaan lanjutan (2.36.0): untuk saya (dan, bagi Lead, untuk staff saya), jawabannya
    // untuk peminta, dan pengalihannya untuk penerima lama dan peminta.
    for (const m of data.permintaan || []) {
      const dasar = { teks: m.judul, minta: m.judul, permintaan: m.id };
      if (m.ke === me && m.dari !== me) {
        const at = m.dialihkanAt || m.createdAt;
        out.push({ id: `minta-${m.id}-${at}`, jenis: 'minta', task: m.sumber, at, oleh: m.dari, ...dasar, ...(m.dialihkan ? { alih: leadDari(m.ke) } : {}) });
      }
      if (!m.dialihkan && m.ke !== me && m.dari !== me && leadDari(m.ke) === me) {
        out.push({ id: `mintaTim-${m.id}`, jenis: 'mintaTim', task: m.sumber, at: m.createdAt, oleh: m.dari, ke: m.ke, ...dasar });
      }
      if (m.dari === me && (m.status === 'diterima' || m.status === 'ditolak') && m.oleh !== me && m.jawabAt) {
        const terima = m.status === 'diterima';
        out.push({ id: `${m.status}-${m.id}`, jenis: terima ? 'mintaTerima' : 'mintaTolak', task: terima ? m.task : m.sumber, at: m.jawabAt, oleh: m.oleh, ...dasar, teks: terima ? '' : m.alasan });
      }
      if (m.dialihkan && m.dialihkanAt && (m.dialihkan === me || m.dari === me) && leadDari(m.ke) !== me) {
        out.push({ id: `mintaAlih-${m.id}-${m.dialihkanAt}`, jenis: 'mintaAlih', task: m.sumber, at: m.dialihkanAt, oleh: leadDari(m.ke), ke: m.ke, ...dasar });
      }
    }
    // Perpanjangan tenggat (2.41.0): pengajuan untuk saya, dan jawabannya untuk pengaju.
    for (const x of data.perpanjangan || []) {
      const dasar = { task: x.task, dueLama: x.dueLama, dueBaru: x.dueBaru, panjang: x.id };
      if (x.ke === me && x.dari !== me) out.push({ id: `panjang-${x.id}`, jenis: 'panjang', at: x.createdAt, oleh: x.dari, teks: x.alasan, ...dasar });
      if (x.dari === me && x.oleh && x.oleh !== me && (x.status === 'disetujui' || x.status === 'ditolak')) {
        out.push({ id: `${x.status}-${x.id}`, jenis: x.status === 'disetujui' ? 'panjangSetuju' : 'panjangTolak', at: x.jawabAt, oleh: x.oleh, teks: x.catatan, ...dasar, dueBaru: x.dueJadi || x.dueBaru });
      }
    }
    // Permintaan ke tim DAE (2.46.0). Siap ditinjau, revisi, dan "disetujui" untuk PIC memakai tinjau/kembali/setuju
    // di atas (peninjaunya pengirim permintaan); di sini yang lain: baru (untuk pengelola DAE), ditanya, dibalas,
    // komentar, ditolak, diterima, selesai, dan berubah (task dihapus, dipulihkan, atau dibuka kembali; untuk pengirim).
    // Dev tak diberi tahu soal permintaan.
    for (const m of data.permintaanDae || []) {
      const kelolaDae = me !== DEV && bolehKelolaMintaDae(me, m);
      const dasar = { minta: m.judul, mintaDae: m.id, proyek: m.proyek, ...(mintaKeDae(m) ? {} : { tujuan: m.tujuan }) };
      // Dicatat atas nama orang lain (2.65.0): pengirimnya diberi tahu, pencatatnya tidak.
      if (m.dicatat && m.dari === me) out.push({ id: `daeCatat-${m.id}`, jenis: 'daeCatat', task: '', at: m.createdAt, oleh: m.dicatat, teks: '', ...dasar });
      if (kelolaDae && m.dari !== me && m.dicatat !== me) out.push({ id: `daeBaru-${m.id}`, jenis: 'daeBaru', task: '', at: m.createdAt, oleh: m.dari, teks: '', ...dasar });
      for (const u of m.utas || []) {
        if (u.oleh === me || !u.at) continue;
        const kunci = { id: `dae${u.jenis}-${u.id}`, task: '', at: u.at, oleh: u.oleh, teks: u.teks, ...dasar };
        if (u.jenis === 'tanya' && m.dari === me) out.push({ ...kunci, jenis: 'daeTanya' });
        else if (u.jenis === 'balas' && kelolaDae) out.push({ ...kunci, jenis: 'daeBalas' });
        else if (u.jenis === 'komentar' && (m.dari === me || kelolaDae)) out.push({ ...kunci, jenis: 'daeKomentar' });
        // Catatan sistem dari orang lain: task-nya dihapus (permintaan kembali Menunggu), dipulihkan, atau
        // dibuka kembali sesudah disetujui. Pengirim berhak tahu keadaan permintaannya berubah.
        else if (u.jenis === 'catatan' && m.dari === me) out.push({ ...kunci, jenis: 'daeUbah' });
      }
      if (m.dari === me && m.status === 'ditolak' && m.oleh && m.oleh !== me && m.jawabAt) {
        out.push({ id: `daeTolak-${m.id}`, jenis: 'daeTolak', task: '', at: m.jawabAt, oleh: m.oleh, ...dasar, teks: m.alasan });
      }
      if (m.dari === me && m.task && ['diterima', 'selesai'].includes(m.status) && m.oleh && m.oleh !== me && m.jawabAt) {
        out.push({ id: `daeTerima-${m.id}`, jenis: 'daeTerima', task: m.task, at: m.jawabAt, oleh: m.oleh, teks: '', ...dasar });
      }
      // Selesai: pengelola yang menerimanya dan pengirim, kecuali penyetujunya sendiri dan PIC (yang memakai "setuju").
      if (m.status === 'selesai' && m.selesaiAt && (m.oleh === me || m.dari === me) && m.pic !== me) {
        const t = m.task ? perId.get(m.task) : null;
        const setuju = t ? (t.tinjauan || []).filter(r => r.action === 'Disetujui').sort((a, b) => b.at - a.at)[0] : null;
        if (setuju && setuju.by !== me) out.push({ id: `daeSelesai-${m.id}`, jenis: 'daeSelesai', task: m.task, at: m.selesaiAt, oleh: setuju.by, teks: '', ...dasar });
      }
    }
    // Penutupan Proyek umum (2.52.0): Manager diberi tahu pengajuannya; pengaju dan Lead proyek diberi tahu jawabannya.
    for (const p of data.projects) {
      const pen = proyekUmum(p) ? p.penutupan : null;
      if (!pen) continue;
      if (pen.status === 'diajukan' && !p.arsip && peninjauTutup(me) && pen.oleh !== me) out.push({ id: `tutupAju-${p.id}-${pen.at}`, jenis: 'tutupAju', proyek: p.id, task: '', at: pen.at, oleh: pen.oleh, teks: pen.catatan || '' });
      if ((pen.status === 'disetujui' || pen.status === 'dikembalikan') && pen.jawabAt && pen.peninjau !== me && (pen.oleh === me || p.lead === me)) {
        out.push({ id: `tutup${pen.status === 'disetujui' ? 'Setuju' : 'Kembali'}-${p.id}-${pen.jawabAt}`, jenis: pen.status === 'disetujui' ? 'tutupSetuju' : 'tutupKembali', proyek: p.id, task: '', at: pen.jawabAt, oleh: pen.peninjau, teks: pen.alasan || '' });
      }
    }
    if (orang(me).peran === 'manager') {
      for (const p of data.projects) {
        if (p.arsip || p.decision === 'Hold' || !siklusTutup(data, p)) continue;
        const e12 = tugasSiklus(data, p).filter(penutupSiklus).sort((a, b) => b.selesaiAt - a.selesaiAt)[0];
        if (e12.selesaiAt) out.push({ id: `siklus-${p.id}-${e12.selesaiAt}`, jenis: 'siklus', proyek: p.id, task: e12.id, at: e12.selesaiAt, oleh: '', teks: '' });
      }
    }
    return out.sort((a, b) => b.at - a.at).slice(0, batas);
  }

  /* ---------- Riwayat aktivitas ---------- */

  const JENIS_LOG = { create: 'Dibuat', update: 'Diubah', tinjau: 'Tinjauan', gate: 'Proyek', comment: 'Komentar', delete: 'Dihapus', system: 'Sistem' };
  function saringLog(log, f) {
    const kata = String(f.q || '').trim().toLowerCase();
    return log.filter(l => (!f.jenis || l.type === f.jenis) && (!f.orang || l.by === f.orang)
      && (!kata || [l.task, l.detail, orang(l.by).nama].join(' ').toLowerCase().includes(kata)));
  }

  /* ---------- Rancangan Paket (sama dengan v1) ----------
     Yang tampil hanya sisi produk, seperti v1: area marketing (tagline, benefit, tujuan)
     tetap tersimpan supaya data tak hilang, tapi tidak disunting dari sini. */

  const PAKET_IDENTITAS = [['program', 'Program'], ['namaPaket', 'Nama paket']];
  /* Kategori target, dan kolom teks bebasnya di paket (catatan/bonus untuk kategori itu). */
  const KATEGORI_PAKET = [['Dibimbing', 'dibimbing'], ['Latsol', 'latsol'], ['Materi', 'materi'], ['Tryout', 'tryout'],
    ['Drilling', 'drilling'], ['Live Class', 'liveClass']];
  const PAKET_PRODUK = [...KATEGORI_PAKET.map(([label, kunci]) => [kunci, label]), ['catatan', 'Catatan produk']];
  const SATUAN_PAKET = ['Paket', 'BAB', 'Sesi', 'Video', 'Ebook', 'Video + Ebook'];
  /* Semua kategori, termasuk yang dinonaktifkan di Master: item paket lama tetap punya rumahnya.
     KATEGORI_PAKET = yang aktif (ditawarkan untuk item baru). */
  const KATEGORI_SEMUA = KATEGORI_PAKET.slice();
  const PLATFORM = ['ASN', 'Sekdin', 'TPA', 'PPPK', 'PPG', 'BUMN', 'OJK', 'PCPM', 'Psikotes Kerja', 'Cerebrum', 'Polisi', 'Prajurit', 'TOEFL', 'Beasiswa', 'All Platform'];
  /* [nilai, label]. Nilainya tetap (dipakai mengurutkan); labelnya bisa diubah di Master. */
  const PRIORITAS = [['Normal', 'Normal'], ['High', 'Penting'], ['Urgent', 'Mendesak'], ['Low', 'Rendah']];

  /* Capaian sebuah batch di alur langkahnya (PRD v3; bobotnya usulan PRD yang masih menunggu
     keputusan Manager — cukup ubah tabel ini): konten siap 40%, ter-input 60%, lolos QC
     output 85%, tayang 100%. Setoran tanpa tahap (cara lama, satu task) dihitung "tayang". */
  const CAPAIAN = [
    { kode: 'konten', nama: 'Konten siap', bobot: 0.4 },
    { kode: 'input', nama: 'Ter-input', bobot: 0.6 },
    { kode: 'qc', nama: 'Lolos QC output', bobot: 0.85 },
    { kode: 'tayang', nama: 'Tayang', bobot: 1 },
  ];
  const BOBOT = Object.fromEntries(CAPAIAN.map(c => [c.kode, c.bobot]));
  const tahapSetoran = s => (BOBOT[s] ? s : 'tayang');
  const namaCapaian = kode => (CAPAIAN.find(c => c.kode === kode) || { nama: kode }).nama;

  /* Setoran = "task X membawa target Y sebanyak N sampai capaian C". Inilah yang membuat
     progres paket bergerak sendiri: setoran terhitung begitu task-nya Selesai — untuk task
     proyek artinya sudah lolos gate. Tak ada yang ditulis saat task selesai; progres selalu
     dihitung ulang dari status task, jadi task yang dibuka kembali otomatis menurunkannya. */
  function setoranPaket(data, p, perId = indeks(data)) {
    const per = new Map((p.items || []).map(it => [it.id, []]));
    for (const s of data.setoran || []) {
      if (s.paket !== p.id || !per.has(s.item)) continue;
      const t = perId.get(s.task) || null;
      // Setoran manual tanpa batch pada langkah hasil elaborasi (sebelum 2.59.1) dihitung bersama
      // batch aslinya, bukan sebagai batch tersendiri yang membuat jumlahnya terhitung dua kali.
      const batch = s.batch || (t ? batchLangkah(t, perId) : '');
      per.get(s.item).push({ ...s, ...(batch ? { batch } : {}), tahap: tahapSetoran(s.tahap), t, selesai: !!t && selesai(t), hilang: !t });
    }
    return per;
  }

  /* Status target dihitung, tak pernah diketik:
       terpenuhi = sudah ada (awal) + batch yang sudah TAYANG
       kemajuan  = terpenuhi + batch yang baru sampai sebagian jalan, dikali bobot capaiannya
       digarap   = batch yang belum tayang
     "Lebih" sengaja tidak dibulatkan jadi penuh: kelebihan biasanya berarti salah hitung
     atau setoran dobel, dan itu perlu terlihat. Setoran yang task-nya hilang tak dihitung. */
  /* Satu batch = satu rangkaian langkah (kolom `batch`); setoran lama tanpa batch adalah
     batch-nya sendiri. Batch dinilai dari capaian tertinggi yang langkahnya sudah lolos;
     `berikut` = setoran pertama yang belum lolos, yakni capaian yang sedang dikejar. */
  function batchSetoran(kontrib = []) {
    const per = new Map();
    for (const k of kontrib) {
      if (k.hilang) continue;
      const kunci = k.batch || k.id || 'tanpa-id-' + per.size;
      if (!per.has(kunci)) per.set(kunci, { kunci, jumlah: 0, capai: '', tertunda: false, setoran: [] });
      const b = per.get(kunci);
      b.setoran.push(k);
      b.jumlah = Math.max(b.jumlah, Number(k.jumlah) || 0);
      if (!k.selesai) b.tertunda = true;
    }
    return [...per.values()].map(b => {
      // Capaian bersama (2.26.0): satu capaian boleh dipasang di beberapa langkah alur (mis. QC
      // E4–E7), dan baru tercapai setelah semua langkah bertanda itu selesai. Batch dinilai dari
      // capaian tertinggi yang semua langkahnya sudah selesai.
      const beres = new Map();
      for (const k of b.setoran) {
        const tahap = tahapSetoran(k.tahap);
        beres.set(tahap, beres.get(tahap) !== false && !!k.selesai);
      }
      for (const [tahap, ok] of beres) if (ok && (!b.capai || BOBOT[tahap] > BOBOT[b.capai])) b.capai = tahap;
      b.setoran.sort((x, y) => BOBOT[tahapSetoran(x.tahap)] - BOBOT[tahapSetoran(y.tahap)]);
      b.berikut = b.setoran.find(k => !k.selesai) || null;
      return b;
    });
  }

  function hitungTarget(it, kontrib = []) {
    const target = Number(it.target) || 0;
    const awal = Number(it.awal) || 0;
    const capaian = { konten: 0, input: 0, qc: 0, tayang: 0 };
    let tayang = 0, kredit = 0, digarap = 0;
    for (const b of batchSetoran(kontrib)) {
      for (const c of CAPAIAN) if (b.capai && BOBOT[b.capai] >= c.bobot) capaian[c.kode] += b.jumlah;
      if (b.capai === 'tayang') { tayang += b.jumlah; continue; }
      if (b.capai) kredit += b.jumlah * BOBOT[b.capai];
      if (b.tertunda) digarap += b.jumlah;
    }
    const terpenuhi = awal + tayang;
    const kemajuan = terpenuhi + kredit;
    let status = 'belum';
    if (target > 0 && terpenuhi > target) status = 'lebih';
    else if (target > 0 && terpenuhi >= target) status = 'penuh';
    else if (digarap > 0) status = 'digarap';
    else if (terpenuhi > 0) status = 'sebagian';
    return {
      target, awal, masuk: tayang, terpenuhi, digarap, capaian, kemajuan,
      persen: target ? Math.min(100, Math.round(kemajuan / target * 100)) : 0,
      sisa: Math.max(0, target - terpenuhi), lebih: Math.max(0, terpenuhi - target), status,
    };
  }

  /* Yang belum ditangani siapa pun: belum tayang dan belum ada batch yang mengerjakannya. */
  function sisaTerbuka(it, kontrib = []) {
    const h = hitungTarget(it, kontrib);
    return Math.max(0, h.target - h.terpenuhi - h.digarap);
  }

  function ringkasPaket(p, kontribPer = new Map()) {
    const r = { target: 0, terpenuhi: 0, kemajuan: 0, digarap: 0, sisa: 0, jumlah: (p.items || []).length, penuh: 0, lebih: 0, kurang: 0, sedang: 0, terbuka: 0 };
    let kredit = 0;
    for (const it of p.items || []) {
      const k = kontribPer.get(it.id) || [];
      const h = hitungTarget(it, k);
      const batas = x => Math.min(x, h.target || x);
      r.target += h.target;
      r.terpenuhi += batas(h.terpenuhi);
      r.kemajuan += batas(h.kemajuan);
      kredit += batas(h.kemajuan) - batas(h.terpenuhi);
      r.digarap += Math.min(h.digarap, h.sisa);
      r.sisa += h.sisa;
      if (h.status === 'penuh') r.penuh++;
      else if (h.status === 'lebih') r.lebih++;
      else r.kurang++;
      if (h.status === 'digarap') r.sedang++;
      if (sisaTerbuka(it, k) > 0) r.terbuka++;
    }
    // persen = progres berbobot (PRD); persenDigarap = bagian batch berjalan yang belum terhitung.
    r.persen = r.target ? Math.round(r.kemajuan / r.target * 100) : 0;
    r.persenTayang = r.target ? Math.round(r.terpenuhi / r.target * 100) : 0;
    r.persenDigarap = r.target ? Math.max(0, Math.round((r.digarap - kredit) / r.target * 100)) : 0;
    r.isiProduk = PAKET_PRODUK.filter(([k]) => String(p[k] || '').trim()).length;
    return r;
  }

  /* Manager & Lead menyusun paket; PIC Produk boleh menyunting paketnya sendiri. */
  function bolehUbahPaket(p, me) {
    const r = orang(me).peran;
    return r === 'manager' || r === 'lead' || (!!p && p.produkPic === me);
  }

  function paketBaru(data, f, me, waktu) {
    wajibIzin(me, 'paket.buat');
    if (!String(f.namaPaket || '').trim()) throw new Error('Nama paket wajib diisi.');
    const p = {
      id: 'PKG-' + String(nomorBerikut(data.packages, 'PKG', data)).padStart(3, '0'),
      platform: rapikanPlatform(f.platform), marselPic: '', program: String(f.program || '').trim(), namaPaket: String(f.namaPaket).trim(),
      tagline: '', benefit: '', tanggal: '', tujuan: '', produkPic: f.produkPic || '', ...aturJadwalDaftar(f, {}),
      dibimbing: '', latsol: '', materi: '', tryout: '', drilling: '', liveClass: '', catatan: '',
      updatedBy: me, updatedAt: waktu, mirror: false, items: [], links: [],
    };
    data.packages.unshift(p);
    catatLog(data, 'create', `${p.id} · ${p.namaPaket}`, 'Rancangan paket dibuat', me, waktu);
    return p;
  }

  const angkaPositif = v => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
  const teks = v => String(v == null ? '' : v).trim();

  /* ---------- Kalender Saya (2.28.0, permintaan user) ----------
     Agenda pribadi tiap profil: aktivitas harian dengan jam (atau sepanjang hari), bisa berulang,
     dengan pengingat di aplikasi. Disimpan di server per profil (tab agenda), hanya dikirim ke
     profil pemiliknya. Email pribadi opsional disimpan untuk pengingat email nanti (tahap 2). */
  const ULANG_AGENDA = ['', 'harian', 'kerja', 'mingguan', 'bulanan'];
  const PENGINGAT_AGENDA = ['', '0', '5', '10', '15', '30', '60', '1440'];
  const POLA_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const POLA_TGL = /^\d{4}-\d{2}-\d{2}$/;
  const tglSah = s => POLA_TGL.test(s) && isoHari(keTanggal(s)) === s;
  const AGENDA_JUDUL_MAKS = 200;
  const AGENDA_CATATAN_MAKS = 2000;
  /* Acara bersama (2.33.0, permintaan user): agenda yang punya peserta, dari tim mana pun, atau
     yang Terbuka. Pembuatnya (pemilik = kolom orang di tab agenda) mengatur isi, waktu, dan
     pesertanya; peserta menjawab Hadir/Mungkin/Tidak dan memilih pengingatnya sendiri; pembuat
     dan peserta menulis notulen beserta tindak lanjutnya, yang bisa dijadikan task. Bawaannya
     hanya terlihat oleh pembuat dan peserta; yang Terbuka terlihat semua orang (Kalender di
     halaman Task) dan siapa pun boleh ikut. Tetap satu baris di tab agenda; server hanya
     mengirim baris yang boleh dilihat profil itu. */
  const JAWABAN_ACARA = ['ya', 'mungkin', 'tidak'];
  const KAIT_ACARA = ['proyek', 'task', 'paket', 'inisiatif'];
  const POLA_KAIT = /^[A-Z]{2,5}-\d{1,7}$/;
  const POLA_TINDAK = /^tl[a-z0-9]{3,24}$/;
  const PESERTA_MAKS = 40;
  const KAIT_MAKS = 6;
  const TINDAK_MAKS = 30;
  const NOTULEN_MAKS = 5000;
  const LOKASI_MAKS = 200;
  const waktuSah = x => { const n = Number(x); return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined; };
  /* { orang: nilai }: hanya kunci ID orang yang sah dan nilai yang lolos sah(). */
  function petaOrang(v, sah) {
    const hasil = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (!POLA_ID_ORANG.test(k)) continue;
        const y = sah(x);
        if (y !== undefined) hasil[k] = y;
      }
    }
    return hasil;
  }
  /* Tindak lanjut di notulen: teks, PIC, tenggat, dan task yang dibuat darinya. Butir kosong dibuang. */
  function periksaTindak(daftar) {
    const hasil = [];
    for (const x of Array.isArray(daftar) ? daftar : []) {
      const v = x && typeof x === 'object' ? x : {};
      const isi = String(v.teks == null ? '' : v.teks).replace(/\s+/g, ' ').trim();
      if (!isi) continue;
      if (isi.length > 300) throw new Error('Butir tindak lanjut paling panjang 300 karakter.');
      const id = String(v.id || '').trim();
      if (!POLA_TINDAK.test(id) || hasil.some(y => y.id === id)) throw new Error('ID butir tindak lanjut tidak sah.');
      const pic = String(v.pic || '').trim(), due = String(v.due || '').trim(), task = String(v.task || '').trim();
      hasil.push({ id, teks: isi, pic: POLA_ID_ORANG.test(pic) ? pic : '', due: tglSah(due) ? due : '', task: POLA_KAIT.test(task) ? task : '' });
    }
    if (hasil.length > TINDAK_MAKS) throw new Error(`Tindak lanjut paling banyak ${TINDAK_MAKS} butir.`);
    return hasil;
  }
  function periksaAgenda(x) {
    const v = x && typeof x === 'object' ? x : {};
    const t = s => String(s == null ? '' : s).trim();
    const judul = t(v.judul).replace(/\s+/g, ' ');
    if (!judul) throw new Error('Judul agenda wajib diisi.');
    if (judul.length > AGENDA_JUDUL_MAKS) throw new Error(`Judul agenda paling panjang ${AGENDA_JUDUL_MAKS} karakter.`);
    const tanggal = t(v.tanggal);
    if (!tglSah(tanggal)) throw new Error('Tanggal agenda tidak sah.');
    const mulai = t(v.mulai), selesai = t(v.selesai);
    if (mulai && !POLA_JAM.test(mulai)) throw new Error('Jam mulai tidak sah (JJ:MM).');
    if (selesai && !POLA_JAM.test(selesai)) throw new Error('Jam selesai tidak sah (JJ:MM).');
    if (selesai && !mulai) throw new Error('Isi jam mulai dulu, atau kosongkan keduanya untuk agenda sepanjang hari.');
    if (mulai && selesai && selesai <= mulai) throw new Error('Jam selesai harus sesudah jam mulai.');
    const ulang = t(v.ulang);
    if (!ULANG_AGENDA.includes(ulang)) throw new Error('Pilihan pengulangan tidak dikenal.');
    const sampai = ulang ? t(v.sampai) : '';
    if (sampai && (!tglSah(sampai) || sampai < tanggal)) throw new Error('Tanggal akhir pengulangan harus sesudah tanggal mulai.');
    const pengingat = t(v.pengingat);
    if (!PENGINGAT_AGENDA.includes(pengingat)) throw new Error('Pilihan pengingat tidak dikenal.');
    const catatan = t(v.catatan);
    if (catatan.length > AGENDA_CATATAN_MAKS) throw new Error(`Catatan agenda paling panjang ${AGENDA_CATATAN_MAKS} karakter.`);
    // Tanggal yang sudah dicentang selesai (agenda berulang: per tanggal); yang terbaru 400 saja.
    const beres = [...new Set((Array.isArray(v.beres) ? v.beres : []).map(t).filter(tglSah))].sort().slice(-400);
    const id = t(v.id);
    if (id && !/^ag[a-z0-9-]{4,40}$/.test(id)) throw new Error('ID agenda tidak sah.');
    // Acara bersama (2.33.0): tempat, tautan rapat, peserta, terbuka, dan kaitan ke pekerjaan.
    const lokasi = t(v.lokasi).replace(/\s+/g, ' ');
    if (lokasi.length > LOKASI_MAKS) throw new Error(`Lokasi paling panjang ${LOKASI_MAKS} karakter.`);
    const tautanIsi = t(v.tautan);
    const tautan = tautanIsi ? tautanRapi(tautanIsi) : '';
    if (tautanIsi && (!tautan || tautan.length > 500)) throw new Error('Tautan rapat tidak sah. Tempel alamat lengkapnya, mis. https://meet.google.com/…');
    const peserta = [...new Set((Array.isArray(v.peserta) ? v.peserta : []).map(t).filter(x => POLA_ID_ORANG.test(x)))];
    if (peserta.length > PESERTA_MAKS) throw new Error(`Peserta paling banyak ${PESERTA_MAKS} orang.`);
    const kait = [];
    for (const k of Array.isArray(v.kait) ? v.kait : []) {
      const jenis = t(k && k.jenis), kid = t(k && k.id);
      if (KAIT_ACARA.includes(jenis) && POLA_KAIT.test(kid) && !kait.some(x => x.jenis === jenis && x.id === kid)) kait.push({ jenis, id: kid });
    }
    if (kait.length > KAIT_MAKS) throw new Error(`Tautan ke proyek, task, paket, atau inisiatif paling banyak ${KAIT_MAKS}.`);
    const notulen = String(v.notulen == null ? '' : v.notulen).replace(/\r\n?/g, '\n').trim();
    if (notulen.length > NOTULEN_MAKS) throw new Error(`Notulen paling panjang ${NOTULEN_MAKS} karakter.`);
    const notulenOleh = t(v.notulenOleh);
    return {
      id, judul, tanggal, mulai, selesai: mulai ? selesai : '', ulang, sampai, pengingat, catatan, beres,
      lokasi, tautan, peserta, terbuka: v.terbuka === true || v.terbuka === 'ya', kait, notulen, tindak: periksaTindak(v.tindak),
      // Diisi server: jawaban & pengingat pilihan tiap peserta, kapan diundang (atau ikut sendiri),
      // kapan jadwal terakhir diubah, siapa yang terakhir menulis notulen.
      jawaban: petaOrang(v.jawaban, x => (x && JAWABAN_ACARA.includes(x.nilai) ? { nilai: x.nilai, at: waktuSah(x.at) || 0 } : undefined)),
      ingat: petaOrang(v.ingat, x => (PENGINGAT_AGENDA.includes(String(x)) ? String(x) : undefined)),
      diundang: petaOrang(v.diundang, waktuSah), ikut: petaOrang(v.ikut, waktuSah),
      jadwalAt: waktuSah(v.jadwalAt) || 0, notulenAt: waktuSah(v.notulenAt) || 0, notulenOleh: POLA_ID_ORANG.test(notulenOleh) ? notulenOleh : '',
      contoh: v.contoh === true,
    };
  }
  /* Apakah agenda a terjadi pada tanggal tgl. */
  function adaPadaTanggal(a, tgl) {
    if (!a || !tglSah(tgl) || tgl < a.tanggal || (a.sampai && tgl > a.sampai)) return false;
    if (!a.ulang) return tgl === a.tanggal;
    if (a.ulang === 'harian') return true;
    const hari = keTanggal(tgl).getDay();
    if (a.ulang === 'kerja') return hari >= 1 && hari <= 5;
    if (a.ulang === 'mingguan') return hari === keTanggal(a.tanggal).getDay();
    // Bulanan: tanggal yang sama; bulan tanpa tanggal itu (mis. 31) dilewati.
    if (a.ulang === 'bulanan') return tgl.slice(8) === a.tanggal.slice(8);
    return false;
  }
  /* Kejadian agenda di antara dari..sampai (termasuk), urut menurut tanggal lalu jam. */
  function kejadianAgenda(daftar, dari, sampai) {
    const hasil = [];
    for (let d = dari, n = 0; d <= sampai && n < 400; d = tambahHari(d, 1), n++) {
      for (const a of daftar || []) if (adaPadaTanggal(a, d)) hasil.push({ a, tanggal: d, beres: (a.beres || []).includes(d) });
    }
    return hasil.sort((x, y) => x.tanggal.localeCompare(y.tanggal) || (x.a.mulai || '').localeCompare(y.a.mulai || '') || x.a.judul.localeCompare(y.a.judul));
  }
  /* Kapan pengingat kejadian ini berbunyi (milidetik, zona lokal), 0 = tanpa pengingat. Agenda
     sepanjang hari diingatkan pukul 07.00 di harinya (atau sehari sebelumnya untuk "1 hari"). */
  function waktuPengingat(a, tgl) {
    if (!a || a.pengingat === '') return 0;
    const [j, m] = (a.mulai || '07:00').split(':').map(Number);
    const d = keTanggal(tgl);
    d.setHours(j, m, 0, 0);
    const menit = Number(a.pengingat) || 0;
    return d.getTime() - (a.mulai ? menit : menit >= 1440 ? 1440 : 0) * 60000;
  }
  /* Email pribadi (opsional): '' boleh; selain itu harus berbentuk alamat email. */
  function periksaEmail(s) {
    const e = String(s == null ? '' : s).trim().toLowerCase();
    if (!e) return '';
    if (e.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error('Alamat email tidak sah.');
    return e;
  }

  /* ----- Acara bersama (2.33.0) ----- */
  const acaraBersama = a => !!a && ((a.peserta || []).length > 0 || !!a.terbuka);
  const pemilikAgenda = a => (a && (a.pemilik || a.orang)) || '';
  /* Pembuat atau peserta (yang diundang, atau ikut sendiri ke acara Terbuka). */
  const ikutAcara = (a, me) => !!a && !!me && (pemilikAgenda(a) === me || (a.peserta || []).includes(me));
  const bolehLihatAgenda = (a, me) => ikutAcara(a, me) || (!!a && !!a.terbuka);
  /* Jawaban orang itu: pembuatnya selalu hadir; '' = belum menjawab. */
  function jawabanAcara(a, me) {
    if (pemilikAgenda(a) === me) return 'ya';
    const j = (a.jawaban || {})[me];
    return j ? j.nilai : '';
  }
  /* Rekap kehadiran; pembuatnya dihitung hadir. */
  function rekapJawaban(a) {
    const r = { ya: 1, mungkin: 0, tidak: 0, belum: 0 };
    for (const p of a.peserta || []) r[jawabanAcara(a, p) || 'belum']++;
    return r;
  }
  /* Pengingat untuk profil ini: peserta boleh memilih sendiri; bawaannya pilihan pembuat. */
  function pengingatUntuk(a, me) {
    if (pemilikAgenda(a) !== me && Object.prototype.hasOwnProperty.call(a.ingat || {}, me)) return a.ingat[me];
    return a.pengingat;
  }
  /* Tanggal kejadian pertama mulai dari tanggal itu (agenda berulang), '' = sudah lewat semua. */
  function kejadianBerikut(a, dari) {
    if (!a.ulang) return a.tanggal >= dari ? a.tanggal : '';
    for (let d = a.tanggal > dari ? a.tanggal : dari, n = 0; n < 400; d = tambahHari(d, 1), n++) {
      if (a.sampai && d > a.sampai) return '';
      if (adaPadaTanggal(a, d)) return d;
    }
    return '';
  }
  const keMenit = j => { const [h, m] = String(j).split(':').map(Number); return h * 60 + m; };
  /* Rentang menit sehari: sepanjang hari = 0–1440; tanpa jam selesai dianggap satu jam. */
  function rentangMenit(mulai, selesai) {
    if (!mulai) return [0, 1440];
    const a = keMenit(mulai);
    return [a, selesai ? keMenit(selesai) : Math.min(a + 60, 1440)];
  }
  /* Acara bersama orang itu yang bertabrakan dengan tanggal & jam ini. Yang ia tolak tak dihitung;
     agenda pribadi tak pernah dihitung (tetap rahasia pemiliknya). */
  function bentrokAcara(daftar, siapa, tanggal, mulai, selesai, kecuali = '') {
    const [a, b] = rentangMenit(mulai, selesai);
    return (daftar || []).filter(x => x.id !== kecuali && acaraBersama(x) && ikutAcara(x, siapa) && jawabanAcara(x, siapa) !== 'tidak' && adaPadaTanggal(x, tanggal))
      .filter(x => { const [c, d] = rentangMenit(x.mulai, x.selesai); return c < b && a < d; })
      .sort((x, y) => (x.mulai || '').localeCompare(y.mulai || ''));
  }
  /* Peserta yang disimpan pembuatnya: pembuatnya sendiri dibuang; yang baru ditambahkan harus
     orang aktif di organogram (yang lama tetap, meski kini nonaktif). */
  function periksaPeserta(peserta, pemilik, lama = []) {
    const hasil = (peserta || []).filter(p => p !== pemilik && p !== DEV);
    for (const p of hasil) {
      if (lama.includes(p)) continue;
      const o = ORANG_PER_ID.get(p);
      if (!o || o.aktif === false) throw new Error(`Peserta ${orang(p).pendek} tidak dikenal atau sudah nonaktif.`);
    }
    return hasil;
  }
  /* Simpanan pembuat acara. Jawaban, pengingat pilihan, dan waktu undangan peserta yang tetap
     dipertahankan; peserta baru dicatat waktu undangannya (untuk notifikasinya); perubahan
     tanggal atau jam dicatat supaya peserta diberi tahu. Notulen hanya berubah lewat ubahNotulen. */
  function gabungAcara(lama, baru, waktu) {
    const tetap = peta => Object.fromEntries(Object.entries(peta || {}).filter(([k]) => baru.peserta.includes(k)));
    const diundang = tetap(lama && lama.diundang);
    for (const p of baru.peserta) if (!diundang[p]) diundang[p] = waktu;
    const jadwalBerubah = !!lama && ['tanggal', 'mulai', 'selesai', 'ulang', 'sampai'].some(k => (lama[k] || '') !== (baru[k] || ''));
    return {
      ...baru, jawaban: tetap(lama && lama.jawaban), ingat: tetap(lama && lama.ingat), diundang, ikut: tetap(lama && lama.ikut),
      jadwalAt: jadwalBerubah && acaraBersama(baru) ? waktu : (lama && lama.jadwalAt) || 0,
      notulen: lama ? lama.notulen : '', tindak: lama ? lama.tindak : [], notulenAt: (lama && lama.notulenAt) || 0, notulenOleh: (lama && lama.notulenOleh) || '',
      contoh: !!(lama && lama.contoh),
    };
  }
  /* Jawaban dan pengingat peserta. Acara Terbuka: siapa pun boleh ikut (Hadir atau Mungkin). */
  function jawabAcara(a, me, isian, waktu) {
    if (pemilikAgenda(a) === me) throw new Error('Anda pembuat acara ini; jawaban hanya untuk peserta.');
    const x = isian && typeof isian === 'object' ? isian : {};
    const hasil = { ...a, peserta: [...(a.peserta || [])], jawaban: { ...a.jawaban }, ingat: { ...a.ingat }, diundang: { ...a.diundang }, ikut: { ...a.ikut } };
    if (!hasil.peserta.includes(me)) {
      if (!a.terbuka) throw new Error('Hanya peserta acara ini yang menjawab undangannya.');
      if (!['ya', 'mungkin'].includes(x.jawaban)) throw new Error('Pilih Hadir atau Mungkin untuk ikut acara terbuka ini.');
      if (hasil.peserta.length >= PESERTA_MAKS) throw new Error(`Peserta paling banyak ${PESERTA_MAKS} orang.`);
      hasil.peserta.push(me);
      hasil.diundang[me] = waktu;
      hasil.ikut[me] = waktu;
    }
    if (x.jawaban !== undefined) {
      if (!JAWABAN_ACARA.includes(x.jawaban)) throw new Error('Pilih Hadir, Mungkin, atau Tidak.');
      hasil.jawaban[me] = { nilai: x.jawaban, at: waktu };
    }
    if (x.pengingat !== undefined) {
      if (x.pengingat === 'bawaan') delete hasil.ingat[me];
      else if (PENGINGAT_AGENDA.includes(String(x.pengingat))) hasil.ingat[me] = String(x.pengingat);
      else throw new Error('Pilihan pengingat tidak dikenal.');
    }
    return hasil;
  }
  /* Notulen & tindak lanjut: pembuat atau peserta. versi = notulenAt yang dilihat penulisnya;
     kalau orang lain sudah menyimpan sesudahnya, ditolak supaya tulisannya tak tertimpa. Task yang
     sudah dibuat dari butir yang sama tetap tertaut. */
  function ubahNotulen(a, me, isian, waktu) {
    if (!ikutAcara(a, me)) throw new Error('Hanya pembuat dan peserta acara ini yang menulis notulennya.');
    const x = isian && typeof isian === 'object' ? isian : {};
    if ((Number(x.versi) || 0) !== (a.notulenAt || 0)) {
      throw new Error(`Notulen baru saja diubah ${orang(a.notulenOleh || pemilikAgenda(a)).pendek}. Tutup lalu buka lagi acaranya untuk melihat versi terbarunya.`);
    }
    const bersih = periksaAgenda({ ...a, notulen: x.notulen, tindak: x.tindak });
    const lama = new Map((a.tindak || []).map(b => [b.id, b]));
    for (const b of bersih.tindak) wajibHariKerja(b.due, (lama.get(b.id) || {}).due);
    const tindak = bersih.tindak.map(b => ({ ...b, task: b.task || (lama.get(b.id) || {}).task || '' }));
    return { ...a, notulen: bersih.notulen, tindak, notulenAt: waktu, notulenOleh: me };
  }
  /* Task yang dibuat dari satu butir tindak lanjut ("Jadikan task"). */
  function tandaiTindak(a, me, idTindak, idTask) {
    if (!ikutAcara(a, me)) throw new Error('Hanya pembuat dan peserta acara ini yang menulis notulennya.');
    if (!POLA_KAIT.test(String(idTask || ''))) throw new Error('ID task tidak sah.');
    if (!(a.tindak || []).some(b => b.id === idTindak)) throw new Error('Butir tindak lanjut tidak ditemukan. Mungkin baru saja dihapus dari notulen.');
    return { ...a, tindak: a.tindak.map(b => (b.id === idTindak ? { ...b, task: String(idTask) } : b)) };
  }
  /* Notifikasi acara untuk profil ini, dihitung dari acaranya sendiri: diundang, jadwal diubah,
     jawaban peserta (untuk pembuatnya), notulen ditulis orang lain, dan acara dibatalkan.
     tanggal = kejadian berikutnya mulai hari itu (agenda berulang), supaya lonceng membuka
     tanggal yang relevan. */
  function notifAcara(daftar, batal, me, hari, sejak = 0) {
    const hasil = [];
    const dasar = a => ({ agenda: a.id, tanggal: kejadianBerikut(a, hari) || a.tanggal, judul: a.judul, mulai: a.mulai || '' });
    for (const a of daftar || []) {
      if (!acaraBersama(a) || !ikutAcara(a, me)) continue;
      const pemilik = pemilikAgenda(a);
      if (pemilik !== me) {
        const undang = (a.diundang || {})[me] || 0;
        if (undang && !(a.ikut || {})[me]) hasil.push({ jenis: 'undang', at: undang, oleh: pemilik, ...dasar(a) });
        if (a.jadwalAt && a.jadwalAt > undang) hasil.push({ jenis: 'jadwal', at: a.jadwalAt, oleh: pemilik, ...dasar(a) });
      } else {
        for (const [p, j] of Object.entries(a.jawaban || {})) {
          if (j.at && (a.peserta || []).includes(p)) hasil.push({ jenis: (a.ikut || {})[p] ? 'ikut' : 'jawab', at: j.at, oleh: p, nilai: j.nilai, ...dasar(a) });
        }
      }
      if (a.notulenAt && a.notulenOleh && a.notulenOleh !== me) hasil.push({ jenis: 'notulen', at: a.notulenAt, oleh: a.notulenOleh, ...dasar(a) });
    }
    for (const b of batal || []) {
      if ((b.peserta || []).includes(me) && b.pemilik !== me) hasil.push({ jenis: 'batal', at: b.at, oleh: b.pemilik, agenda: '', tanggal: b.tanggal, judul: b.judul, mulai: b.mulai || '' });
    }
    return hasil.filter(n => n.at > sejak).sort((x, y) => y.at - x.at);
  }

  /* Ke kalender lain (Google Calendar, kalender ponsel lewat .ics): jam dalam UTC dari zona
     browser, sepanjang hari sebagai tanggal (akhir eksklusif), pengulangan sebagai RRULE. */
  const fmtUtc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const tglPolos = iso => String(iso).replace(/-/g, '');
  function waktuLokal(tgl, jam) {
    const d = keTanggal(tgl);
    const [h, m] = jam.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }
  function rentangKalender(a) {
    if (!a.mulai) return { hari: true, awal: tglPolos(a.tanggal), akhir: tglPolos(tambahHari(a.tanggal, 1)) };
    const awal = waktuLokal(a.tanggal, a.mulai);
    const akhir = a.selesai ? waktuLokal(a.tanggal, a.selesai) : new Date(awal.getTime() + 3600e3);
    return { hari: false, awal: fmtUtc(awal), akhir: fmtUtc(akhir) };
  }
  function aturanUlang(a) {
    const frek = { harian: 'FREQ=DAILY', kerja: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', mingguan: 'FREQ=WEEKLY', bulanan: 'FREQ=MONTHLY' }[a.ulang];
    if (!frek) return '';
    if (!a.sampai) return frek;
    return `${frek};UNTIL=${a.mulai ? fmtUtc(waktuLokal(a.sampai, '23:59')) : tglPolos(a.sampai)}`;
  }
  const LABEL_KALENDER = { tautan: 'Tautan rapat', dibuat: 'Dibuat oleh', peserta: 'Peserta', dari: 'Dari ProductTrack' };
  function teksKalender(a, label = LABEL_KALENDER) {
    const L = { ...LABEL_KALENDER, ...label };
    const bagian = [];
    if (a.catatan) bagian.push(a.catatan);
    if (a.tautan) bagian.push(`${L.tautan}: ${a.tautan}`);
    if (acaraBersama(a)) {
      bagian.push(`${L.dibuat}: ${orang(pemilikAgenda(a)).nama}` + ((a.peserta || []).length ? `\n${L.peserta}: ${a.peserta.map(p => orang(p).nama).join(', ')}` : ''));
    }
    bagian.push(L.dari);
    return bagian.join('\n\n');
  }
  function tautanGoogle(a, label) {
    const r = rentangKalender(a);
    const q = new URLSearchParams({ action: 'TEMPLATE', text: a.judul, dates: `${r.awal}/${r.akhir}`, details: teksKalender(a, label) });
    if (a.lokasi || a.tautan) q.set('location', a.lokasi || a.tautan);
    const ulang = aturanUlang(a);
    if (ulang) q.set('recur', 'RRULE:' + ulang);
    return 'https://calendar.google.com/calendar/render?' + q.toString();
  }
  const escIcs = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  /* RFC 5545: baris lebih dari 75 oktet dilipat; sambungannya diawali satu spasi. */
  function lipatIcs(baris) {
    const keping = [];
    let kini = '', oktet = 0;
    for (const c of baris) {
      const n = c.codePointAt(0);
      const b = n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4;
      if (oktet + b > (keping.length ? 74 : 75)) { keping.push(kini); kini = ''; oktet = 0; }
      kini += c;
      oktet += b;
    }
    keping.push(kini);
    return keping.join('\r\n ');
  }
  function icsAgenda(daftar, opsi = {}) {
    const stempel = fmtUtc(new Date(opsi.waktu || Date.now()));
    const b = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cerebrum//ProductTrack v2//ID', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const a of daftar || []) {
      const r = rentangKalender(a);
      b.push('BEGIN:VEVENT', `UID:${a.id}@producttrack`, `DTSTAMP:${stempel}`,
        r.hari ? `DTSTART;VALUE=DATE:${r.awal}` : `DTSTART:${r.awal}`, r.hari ? `DTEND;VALUE=DATE:${r.akhir}` : `DTEND:${r.akhir}`,
        `SUMMARY:${escIcs(a.judul)}`);
      const ulang = aturanUlang(a);
      if (ulang) b.push(`RRULE:${ulang}`);
      if (a.lokasi || a.tautan) b.push(`LOCATION:${escIcs(a.lokasi || a.tautan)}`);
      if (a.tautan) b.push(`URL:${a.tautan}`);
      b.push(`DESCRIPTION:${escIcs(teksKalender(a, opsi.label))}`, 'END:VEVENT');
    }
    b.push('END:VCALENDAR');
    return b.map(lipatIcs).join('\r\n') + '\r\n';
  }

  /* ---------- Platform dan jadwal pendaftaran paket (2.18.0) ----------
     Satu paket boleh beberapa platform. Tetap satu isian teks dipisah koma ("ASN, BUMN"), supaya
     data lama, tab packages, sheet Marsel, dan pencarian tak berubah; urutannya mengikuti
     daftar Platform di Master. */
  const platformPaket = p => [...new Set(String((p && p.platform) || '').split(',').map(x => x.trim()).filter(Boolean))];
  function rapikanPlatform(nilai) {
    const daftar = [...new Set((Array.isArray(nilai) ? nilai : String(nilai == null ? '' : nilai).split(',')).map(x => String(x).trim()).filter(Boolean))];
    const urut = x => { const i = PLATFORM.indexOf(x); return i < 0 ? PLATFORM.length : i; };
    return daftar.sort((a, b) => urut(a) - urut(b)).join(', ');
  }
  /* Jadwal pendaftaran: daftarBuka dan daftarTutup, 'YYYY-MM-DD' atau kosong. Kalau hanya salah
     satu yang diisi, jadwalnya satu hari itu. */
  function tanggalSah(v, label) {
    const s = teks(v);
    if (!s) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    const d = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!d || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) throw new Error(`${label} bukan tanggal yang benar.`);
    return s;
  }
  function aturJadwalDaftar(f, lama) {
    const buka = f.daftarBuka === undefined ? lama.daftarBuka || '' : tanggalSah(f.daftarBuka, 'Tanggal pendaftaran dibuka');
    const tutup = f.daftarTutup === undefined ? lama.daftarTutup || '' : tanggalSah(f.daftarTutup, 'Tanggal pendaftaran ditutup');
    if (buka && tutup && tutup < buka) throw new Error('Pendaftaran tidak bisa ditutup sebelum dibuka.');
    return { daftarBuka: buka, daftarTutup: tutup };
  }
  function jadwalDaftar(p) {
    const buka = (p && p.daftarBuka) || '';
    const tutup = (p && p.daftarTutup) || '';
    return buka || tutup ? { buka: buka || tutup, tutup: tutup || buka } : null;
  }
  /* Masa pendaftaran paket bersinggungan dengan rentang dari–sampai (salah satunya boleh
     kosong). Paket tanpa jadwal tak pernah masuk. */
  function daftarBeririsan(p, dari, sampai) {
    const j = jadwalDaftar(p);
    return !!j && (!sampai || j.buka <= sampai) && (!dari || j.tutup >= dari);
  }
  /* Nama paket saja: klik dua kali di judulnya (2.18.0). */
  function ubahNamaPaket(data, p, nama, me, waktu) {
    if (!bolehUbahPaket(p, me)) throw new Error('Anda tidak bisa menyunting paket ini.');
    const baru = teks(nama).slice(0, 200);
    if (!baru) throw new Error('Nama paket wajib diisi.');
    if (baru === p.namaPaket) return p;
    const lama = p.namaPaket;
    Object.assign(p, { namaPaket: baru, updatedBy: me, updatedAt: waktu });
    catatLog(data, 'update', `${p.id} · ${baru}`, `Nama paket diubah dari "${lama}"`, me, waktu);
    return p;
  }

  /* Simpan suntingan rancangan paket: identitas, teks per kategori, target, tautan.
     Membagikan (mirror) hanya boleh Lead/Manager, seperti di v1. */
  function simpanPaket(data, p, f, me, waktu) {
    if (!bolehUbahPaket(p, me)) throw new Error('Anda tidak bisa menyunting paket ini.');
    const namaPaket = teks(f.namaPaket);
    if (!namaPaket) throw new Error('Nama paket wajib diisi.');
    const mirror = f.mirror === undefined ? !!p.mirror : !!f.mirror;
    if (mirror !== !!p.mirror) wajibIzin(me, 'paket.bagikan');
    const items = bersihItemPaket(f.items, waktu);
    const links = (f.links || []).filter(l => teks(l.url) || teks(l.label)).map((l, i) => {
      const url = tautanRapi(l.url);
      if (!url) throw new Error(`Tautan "${teks(l.label) || teks(l.url)}" bukan alamat web (http/https).`);
      return { id: teks(l.id) || `pl${waktu}-${i}`, urutan: i + 1, label: teks(l.label) || judulTautan(url), url };
    });
    const jadwal = aturJadwalDaftar(f, p);
    // Hasil elaborasi ikut target yang diubah (2.59.1): direncanakan dari target lama, sebelum diganti.
    const perId = indeks(data);
    const sinkron = rencanaSinkronPaket(data, p, items, perId);
    Object.assign(p, {
      platform: f.platform === undefined ? p.platform : rapikanPlatform(f.platform), ...jadwal,
      namaPaket, items, links, mirror, updatedBy: me, updatedAt: waktu,
      // Program dan PIC produk tak lagi diisi (0.14.0); nilai lama hasil impor v1 dibiarkan.
      ...(f.program === undefined ? {} : { program: teks(f.program) }), ...(f.produkPic === undefined ? {} : { produkPic: teks(f.produkPic) }),
    });
    // Kategori yang tak tampil di form (nonaktif dan belum dipakai paket ini) tak ikut terhapus.
    for (const [kunci] of PAKET_PRODUK) if (f[kunci] !== undefined) p[kunci] = String(f[kunci] == null ? '' : f[kunci]).replace(/\s+$/, '');
    for (const r of sinkron) {
      for (const t of r.tasks) {
        const judul = r.labelLama !== r.labelBaru && t.title.includes(r.labelLama) ? t.title.replace(r.labelLama, r.labelBaru) : t.title;
        const ket = String(t.detail || '');
        const detail = r.barisLama !== r.barisBaru && ket.includes(r.barisLama) ? ket.replace(r.barisLama, r.barisBaru) : ket;
        if (judul !== t.title || detail !== ket) Object.assign(t, { title: judul, detail, updatedAt: waktu });
        if (t.alur && t.alur.nama === r.labelLama) t.alur = { ...t.alur, nama: r.labelBaru };
      }
      if (r.jumlahBaru !== r.jumlahLama) {
        for (const s of data.setoran || []) {
          if (s.paket === p.id && s.item === r.item && (s.batch || batchLangkah(perId.get(s.task), perId)) === r.batch) Object.assign(s, { jumlah: r.jumlahBaru, batch: r.batch });
        }
      }
    }
    // Target yang dihapus membawa setorannya: setoran tanpa target tak bisa ditampilkan di mana pun.
    const adaItem = new Set(items.map(it => it.id));
    if (data.setoran) data.setoran = data.setoran.filter(s => s.paket !== p.id || adaItem.has(s.item));
    catatLog(data, 'update', `${p.id} · ${p.namaPaket}`, sinkron.length ? `Rancangan paket diubah; ${sinkron.length} batch hasil elaborasi ikut diperbarui` : 'Rancangan paket diubah', me, waktu);
    return p;
  }

  function hapusPaket(data, p, me, waktu) {
    wajibIzin(me, 'paket.hapus');
    const i = data.packages.indexOf(p);
    if (i < 0) throw new Error('Paket tidak ditemukan.');
    catatNomor(data, data.packages, 'PKG');
    data.packages.splice(i, 1);
    if (data.setoran) data.setoran = data.setoran.filter(s => s.paket !== p.id);
    for (const proj of data.projects) {
      const lain = (proj.paketLain || []).filter(x => x !== p.id);
      if (proj.paket === p.id) proj.paket = lain.shift() || '';
      if (Array.isArray(proj.paketLain)) proj.paketLain = lain;
    }
    catatLog(data, 'delete', `${p.id} · ${p.namaPaket}`, 'Rancangan paket dihapus', me, waktu);
  }

  /* ---------- Inisiatif (2.31.0, permintaan user) ----------
     Pekerjaan berkelanjutan di luar rancangan paket dan siklus ADDIE (mis. ProductTrack v2,
     Product Knowledge): dideklarasikan sekali, lalu setiap pembaruannya menjadi task biasa di
     jalur rutin yang menempel ke inisiatif itu (t.inisiatif). Task-nya tanpa tinjauan (seperti
     rutin) dan tetap terhitung di Hari Ini, beban, Dashboard, Laporan, dan telat; tak terkena
     fase atau gerbang ADDIE. Sementara ini khusus tim DAE (TIM_INISIATIF) dan Manager. */
  const TIM_INISIATIF = ['SI'];
  const STATUS_INISIATIF = [['aktif', 'Aktif'], ['ditunda', 'Ditunda'], ['selesai', 'Selesai']];
  const timInisiatif = me => { const t = timOrang(me); return t && TIM_INISIATIF.includes(t.kode) ? t.kode : ''; };
  const bolehLihatInisiatif = me => me === DEV || orang(me).peran === 'manager' || !!timInisiatif(me);
  function bolehKelolaInisiatif(me, x) {
    if (!izin(me, 'inisiatif.kelola')) return false;
    if (me === DEV || orang(me).peran === 'manager') return true;
    const tim = timInisiatif(me);
    return !!tim && (!x || x.tim === tim);
  }
  function tolakInisiatif(me) {
    if (!izin(me, 'inisiatif.kelola')) return tolakIzin('inisiatif.kelola');
    return new Error(`Inisiatif sementara khusus tim ${TIM_INISIATIF.map(singkatTim).join(', ')} dan Manager.`);
  }
  const cariInisiatif = (data, id) => (data.inisiatif || []).find(x => x.id === id) || null;
  /* Pengembangan (2.47.0): satu induk per inisiatif. Pembacaan tetap berhingga bila data impor
     berisi rujukan putus/siklus; semua perubahan hubungan divalidasi di browser dan server. */
  const anakInisiatif = (data, id) => (data.inisiatif || []).filter(x => (x.induk || '') === (id || ''));
  function jejakInisiatif(data, id) {
    const per = new Map((data.inisiatif || []).map(x => [x.id, x]));
    const jejak = [], dilihat = new Set();
    for (let x = per.get(id); x && !dilihat.has(x.id); x = per.get(x.induk)) {
      dilihat.add(x.id); jejak.push(x);
    }
    return jejak.reverse();
  }
  const namaJalurInisiatif = (data, id) => jejakInisiatif(data, id).map(x => x.nama).join(' › ');
  function turunanInisiatif(data, id) {
    const per = new Map();
    for (const x of data.inisiatif || []) {
      if (!per.has(x.induk)) per.set(x.induk, []);
      per.get(x.induk).push(x);
    }
    const hasil = [], dilihat = new Set([id]), antre = [id];
    for (let i = 0; i < antre.length; i++) for (const x of per.get(antre[i]) || []) {
      if (dilihat.has(x.id)) continue;
      dilihat.add(x.id); hasil.push(x); antre.push(x.id);
    }
    return hasil;
  }
  function urutInisiatif(data) {
    const daftar = [...(data.inisiatif || [])].sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }));
    const ids = new Set(daftar.map(x => x.id)), dilihat = new Set(), hasil = [], per = new Map();
    for (const x of daftar) {
      const k = ids.has(x.induk) ? x.induk : '';
      if (!per.has(k)) per.set(k, []);
      per.get(k).push(x);
    }
    // Sisanya juga ditampilkan, termasuk cabang impor dengan siklus/induk yang hilang.
    for (const awal of [...(per.get('') || []), ...daftar]) {
      const tumpuk = [{ x: awal, tingkat: 0 }];
      while (tumpuk.length) {
        const baris = tumpuk.pop();
        if (dilihat.has(baris.x.id)) continue;
        dilihat.add(baris.x.id); hasil.push(baris);
        tumpuk.push(...(per.get(baris.x.id) || []).slice().reverse().map(x => ({ x, tingkat: baris.tingkat + 1 })));
      }
    }
    return hasil;
  }
  function periksaIndukInisiatif(data, id, x, tim, me) {
    if (!id) return null;
    const induk = cariInisiatif(data, id);
    if (!induk) throw new Error('Inisiatif induk tidak ditemukan.');
    if (induk.tim !== tim) throw new Error('Inisiatif induk harus berada di tim yang sama.');
    if (!bolehKelolaInisiatif(me, induk)) throw tolakInisiatif(me);
    const dilihat = new Set(x ? [x.id] : []);
    for (let p = induk; p; p = cariInisiatif(data, p.induk)) {
      if (dilihat.has(p.id)) throw new Error('Inisiatif tidak boleh menjadi induk dirinya sendiri atau turunannya.');
      dilihat.add(p.id);
    }
    return induk;
  }
  const anggotaTimKode = kode => { const lead = (TIM[kode] || {}).lead; return lead ? [lead, ...timDari(lead)] : []; };
  function tautanInisiatif(daftar, waktu) {
    return (Array.isArray(daftar) ? daftar : []).filter(l => l && (teks(l.url) || teks(l.label))).slice(0, 20).map((l, i) => {
      const url = tautanRapi(l.url);
      if (!url) throw new Error(`Tautan "${teks(l.label) || teks(l.url)}" bukan alamat web (http/https).`);
      return { id: teks(l.id) || `il${waktu}-${i}`, urutan: i + 1, label: teks(l.label).slice(0, 200) || judulTautan(url), url };
    });
  }
  function isiInisiatif(f, lama) {
    const nama = teks(f.nama === undefined ? lama.nama : f.nama);
    if (nama.length < 2 || nama.length > 120) throw new Error('Nama inisiatif wajib diisi (2–120 karakter).');
    const tujuan = teks(f.tujuan === undefined ? lama.tujuan : f.tujuan);
    if (tujuan.length > 2000) throw new Error('Tujuan inisiatif paling panjang 2000 karakter.');
    const status = f.status === undefined ? lama.status || 'aktif' : teks(f.status);
    if (!STATUS_INISIATIF.some(([k]) => k === status)) throw new Error('Status inisiatif tidak dikenal.');
    return { nama, tujuan, status };
  }
  function inisiatifBaru(data, f, me, waktu) {
    if (!bolehKelolaInisiatif(me)) throw tolakInisiatif(me);
    const induk = teks(f.induk);
    const calon = cariInisiatif(data, induk);
    const tim = timInisiatif(me) || (calon && calon.tim) || (TIM_INISIATIF.includes(teks(f.tim)) ? teks(f.tim) : TIM_INISIATIF[0]);
    const parent = periksaIndukInisiatif(data, induk, null, tim, me);
    const pic = teks(f.pic) || (parent && parent.pic) || (TIM[tim] || {}).lead || me;
    if (!anggotaTimKode(tim).includes(pic)) throw new Error(`PIC inisiatif adalah anggota tim ${singkatTim(tim)}.`);
    const daftar = data.inisiatif || (data.inisiatif = []);
    const x = {
      id: 'INI-' + String(nomorBerikut(daftar, 'INI', data)).padStart(3, '0'), ...isiInisiatif(f, {}), tim, pic, induk,
      links: tautanInisiatif(f.links, waktu), menerima: [], createdBy: me, createdAt: waktu, updatedBy: me, updatedAt: waktu,
    };
    daftar.unshift(x);
    catatLog(data, 'create', `${x.id} · ${x.nama}`, 'Inisiatif dideklarasikan', me, waktu);
    return x;
  }
  function ubahInisiatif(data, x, f, me, waktu) {
    if (!bolehKelolaInisiatif(me, x)) throw tolakInisiatif(me);
    const isi = isiInisiatif(f, x);
    const induk = f.induk === undefined ? x.induk || '' : teks(f.induk);
    periksaIndukInisiatif(data, induk, x, x.tim, me);
    const links = f.links === undefined ? x.links : tautanInisiatif(f.links, waktu);
    const pic = f.pic === undefined ? x.pic : teks(f.pic);
    if (!anggotaTimKode(x.tim).includes(pic)) throw new Error(`PIC inisiatif adalah anggota tim ${singkatTim(x.tim)}.`);
    const ubah = [];
    if (isi.nama !== x.nama) ubah.push(`nama ${x.nama} → ${isi.nama}`);
    if (isi.status !== x.status) ubah.push(`status ${x.status} → ${isi.status}`);
    if (pic !== x.pic) ubah.push('PIC ' + orang(pic).pendek);
    if (induk !== (x.induk || '')) ubah.push('induk ' + (induk ? namaJalurInisiatif(data, induk) : 'Pengembangan'));
    // Nama inisiatif juga tampil sebagai kategori task-nya (jalur rutin tanpa kode).
    if (isi.nama !== x.nama) for (const t of data.tasks) if (t.inisiatif === x.id && !t.sub) t.kategori = isi.nama;
    Object.assign(x, isi, { pic, induk, links, updatedBy: me, updatedAt: waktu });
    catatLog(data, 'update', `${x.id} · ${x.nama}`, ubah.length ? 'Inisiatif diubah: ' + ubah.join(', ') : 'Inisiatif diubah', me, waktu);
    return x;
  }
  /* Yang sudah punya task tak dihapus (riwayat pembaruannya hilang): tandai Selesai saja. */
  function hapusInisiatif(data, x, me, waktu) {
    if (!bolehKelolaInisiatif(me, x)) throw tolakInisiatif(me);
    if (anakInisiatif(data, x.id).length) throw new Error('Inisiatif ini masih memiliki subinisiatif. Pindahkan atau hapus subinisiatifnya terlebih dahulu.');
    const n = data.tasks.filter(t => t.inisiatif === x.id).length;
    if (n) throw new Error(`Inisiatif ini punya ${n} task. Tandai Selesai saja supaya riwayat pembaruannya tetap.`);
    catatNomor(data, data.inisiatif, 'INI');
    data.inisiatif.splice(data.inisiatif.indexOf(x), 1);
    catatLog(data, 'delete', `${x.id} · ${x.nama}`, 'Inisiatif dihapus', me, waktu);
  }
  /* Inisiatif untuk task baru/ditempel: hanya task di luar proyek, inisiatif yang belum selesai. */
  function inisiatifUntukTask(data, id, proyek, me) {
    if (!teks(id)) return null;
    const x = cariInisiatif(data, teks(id));
    if (!x) throw new Error('Inisiatif tidak ditemukan.');
    if (proyek) throw new Error('Task proyek tak ditempel ke inisiatif: pembaruan inisiatif berada di luar proyek.');
    if (!bolehLihatInisiatif(me)) throw tolakInisiatif(me);
    if (x.status === 'selesai') throw new Error(`Inisiatif ${x.nama} sudah selesai. Aktifkan lagi dulu untuk menambah pembaruan.`);
    return x;
  }
  function periksaTempelInisiatif(data, t, id, me) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang menempelkan task ke inisiatif.');
    if (t.permintaanDae && mintaKeDae(cariMintaDae(data, t.permintaanDae)) && !teks(id)) throw new Error('Task dari permintaan ke tim DAE tetap berada di sebuah inisiatif. Pindahkan ke inisiatif lain saja.');
    return inisiatifUntukTask(data, id, t.project, me);
  }
  /* Menempel task lama (di luar proyek) ke inisiatif, atau melepasnya (id kosong). */
  function tempelInisiatif(data, t, id, me, waktu) {
    const x = periksaTempelInisiatif(data, t, id, me);
    const lama = cariInisiatif(data, t.inisiatif);
    t.inisiatif = x ? x.id : '';
    if (x) t.pembaruanProyek = '';   // satu tempat saja: inisiatif atau proyek (2.45.0)
    if (x && !t.sub) t.kategori = x.nama;
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, x ? `Ditempel ke inisiatif ${x.id} · ${x.nama}` : `Dilepas dari inisiatif ${lama ? lama.nama : ''}`.trim(), me, waktu);
    ikutiTaskMintaDae(data, t, waktu);
    return t;
  }
  /* Pindah pilihan (2.48.0): periksa seluruh batch sebelum menyentuh task atau permintaannya.
     asal adalah snapshot lokasi saat dipilih, agar perpindahan dari tab lain tidak tertimpa. */
  const MAKS_PINDAH_PEMBARUAN = 200;
  function pindahPembaruan(data, ids, tujuan, asal, me, waktu) {
    tujuan = teks(tujuan);
    const daftar = [...new Set((Array.isArray(ids) ? ids : []).map(teks).filter(Boolean))];
    if (!daftar.length) throw new Error('Pilih pembaruan yang akan dipindahkan.');
    if (daftar.length > MAKS_PINDAH_PEMBARUAN) throw new Error('Pilih maksimal 200 pembaruan dalam satu pemindahan.');
    if (!tujuan) throw new Error('Pilih inisiatif tujuan terlebih dahulu.');
    const per = indeks(data), pindah = [];
    for (const id of daftar) {
      const t = per.get(id);
      if (!t) throw new Error('Ada task yang sudah tidak tersedia. Tutup jendela ini dan pilih ulang pembaruannya.');
      if (!t.inisiatif) throw new Error('Pilih task yang sudah berada di sebuah inisiatif.');
      periksaTempelInisiatif(data, t, tujuan, me);
      if (t.inisiatif === tujuan) continue;
      if (!asal || !Object.prototype.hasOwnProperty.call(asal, id) || asal[id] !== t.inisiatif) {
        throw new Error('Lokasi pembaruan sudah berubah. Tutup jendela ini dan pilih ulang pembaruannya.');
      }
      pindah.push(t);
    }
    for (const t of pindah) tempelInisiatif(data, t, tujuan, me, waktu);
    return { dipindah: pindah.length, tetap: daftar.length - pindah.length, inisiatif: tujuan };
  }
  /* Ringkasan satu inisiatif: task terbuka, riwayat pembaruan yang selesai (terbaru di atas). */
  function ringkasInisiatif(data, x, hariIni, langsung = false) {
    const wadah = [x, ...(langsung ? [] : turunanInisiatif(data, x.id))];
    const ids = new Set(wadah.map(y => y.id));
    return ringkasPembaruan(data.tasks.filter(t => ids.has(t.inisiatif)), hariIni, Math.max(...wadah.map(y => y.updatedAt || 0)));
  }
  /* Sejak 2.45.0 dipakai juga untuk pembaruan proyek. awal = waktu terakhir wadahnya diubah. */
  function ringkasPembaruan(tasks, hariIni, awal = 0) {
    const buka = tasks.filter(aktif);
    const beres = tasks.filter(selesai).sort((a, b) => waktuEfektif(b) - waktuEfektif(a));
    const batas = tambahHari(hariIni, -29);
    const batas7 = tambahHari(hariIni, -6);
    return {
      tasks, buka, beres, telat: buka.filter(t => telat(t, hariIni)).length,
      selesai30: beres.filter(t => hariEfektif(t) >= batas).length,
      // Angka kerja 7 hari terakhir (2.39.0), dan apakah pembaruannya memang mencatat angka itu.
      angka7: jumlahAngka(beres.filter(t => hariEfektif(t) >= batas7)),
      adaAngka: beres.some(t => { const a = angkaKerja(t.output); return !!(a.commit || a.file || a.sesi); }),
      terakhir: Math.max(awal || 0, ...tasks.map(terakhirEfektif)),
    };
  }

  /* ---------- Pembaruan proyek (2.45.0, permintaan user) ----------
     "Tim DAE sering membuat task rutin yang sebenarnya pembaruan inisiatif atau proyek yang
     berjalan terus." Task rutin (di luar proyek) bisa disambungkan ke sebuah proyek sebagai
     pembaruan (t.pembaruanProyek). Task-nya tetap rutin: tanpa sub-stage proyek, tanpa tinjauan,
     tak terkena fase, progres, maupun E12, karena t.project-nya tetap kosong. Hasil kerja, ceklis,
     dan diskusinya seperti task lain. Di halaman proyek tampil di tab Pembaruan sebagai linimasa
     seperti Inisiatif, tempat Manager menanggapi. Satu task disambungkan ke satu tempat:
     inisiatif atau proyek. Keputusan user: sementara khusus tim DAE dan Manager, sama dengan
     Inisiatif (TIM_INISIATIF). */
  const bolehPembaruanProyek = me => bolehLihatInisiatif(me);
  const tolakPembaruanProyek = () => new Error(`Pembaruan proyek sementara khusus tim ${TIM_INISIATIF.map(singkatTim).join(', ')} dan Manager.`);
  /* Proyek tujuan pembaruan untuk task baru atau yang disambungkan; null kalau id kosong.
     proyek = proyek task itu sendiri (task proyek tak disambungkan sebagai pembaruan). */
  function proyekUntukPembaruan(data, id, proyek, me) {
    if (!teks(id)) return null;
    const p = (data.projects || []).find(x => x.id === teks(id));
    if (!p) throw new Error('Proyek tidak ditemukan.');
    if (proyek) throw new Error('Task proyek sudah berada di proyeknya. Yang disambungkan sebagai pembaruan adalah task rutin.');
    if (!bolehPembaruanProyek(me)) throw tolakPembaruanProyek();
    if (p.arsip) throw new Error(`Proyek ${p.name} sudah diarsipkan. Aktifkan lagi dulu untuk menambah pembaruan.`);
    return p;
  }
  /* Menyambungkan task rutin ke proyek sebagai pembaruan, atau melepasnya (id kosong). */
  function sambungProyek(data, t, id, me, waktu) {
    if (!bolehUbah(t, me)) throw new Error('Hanya PIC, Lead-nya, atau Manager yang menyambungkan task sebagai pembaruan proyek.');
    if (t.permintaanDae && mintaKeDae(cariMintaDae(data, t.permintaanDae)) && teks(id)) throw new Error('Task dari permintaan ke tim DAE tetap berada di inisiatifnya, tak disambungkan sebagai pembaruan proyek.');
    const p = proyekUntukPembaruan(data, id, t.project, me);
    if ((p ? p.id : '') === (t.pembaruanProyek || '')) return t;
    if (!p && !bolehPembaruanProyek(me)) throw tolakPembaruanProyek();
    const lama = (data.projects || []).find(x => x.id === t.pembaruanProyek);
    t.pembaruanProyek = p ? p.id : '';
    if (p) t.inisiatif = '';
    if (p && !t.sub) t.kategori = p.name;
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, p ? `Disambungkan sebagai pembaruan proyek ${p.id} · ${p.name}` : `Dilepas dari pembaruan proyek ${lama ? lama.name : ''}`.trim(), me, waktu);
    return t;
  }
  const pembaruanProyek = (data, p) => data.tasks.filter(t => t.pembaruanProyek === p.id);
  const ringkasPembaruanProyek = (data, p, hariIni) => ringkasPembaruan(pembaruanProyek(data, p), hariIni);

  /* ---------- Linimasa pembaruan inisiatif (2.39.0, permintaan user) ----------
     Halaman inisiatif menampilkan pembaruan per hari, dengan angka kerjanya dan tanggapan
     (Manager khususnya). Tanggapan = pesan di ruang diskusi task pembaruannya, jadi tak ada
     jenis data baru; yang dihitung pesan orang selain PIC-nya. */
  /* Angka kerja dari kolom output yang diisi agen: "7 commit, 1 sesi Claude Code", "2 file disentuh". */
  function angkaKerja(teks) {
    const s = String(teks || '');
    const ambil = pola => { const m = pola.exec(s); return m ? Number(m[1]) : 0; };
    return { commit: ambil(/(\d+)\s*commit/i), file: ambil(/(\d+)\s*file/i), sesi: ambil(/(\d+)\s*sesi/i) };
  }
  const jumlahAngka = tasks => tasks.reduce((n, t) => {
    const a = angkaKerja(t.output);
    return { commit: n.commit + a.commit, file: n.file + a.file, sesi: n.sesi + a.sesi };
  }, { commit: 0, file: 0, sesi: 0 });
  /* Judul tanpa awalan nama inisiatifnya: "Agent AI: perbaikan audit" di inisiatif
     "Agent AI (Staff Tim DAE)" → "Perbaikan audit". Awalan lain dibiarkan. */
  function judulPembaruan(t, x) {
    const judul = String((t && t.title) || '');
    const m = /^([^:]{2,40}):\s+(\S[\s\S]*)$/.exec(judul);
    if (!m || !x || !String(x.nama || '').toLowerCase().startsWith(m[1].trim().toLowerCase())) return judul;
    return m[2].charAt(0).toUpperCase() + m[2].slice(1);
  }
  /* Pembaruan selesai per hari, terbaru dulu, dengan jumlah angka kerja harinya. */
  function linimasaInisiatif(tasks) {
    const grup = new Map();
    for (const t of tasks) {
      const hari = hariEfektif(t);
      if (!grup.has(hari)) grup.set(hari, []);
      grup.get(hari).push(t);
    }
    return [...grup.entries()].sort((a, b) => b[0].localeCompare(a[0]))
      .map(([hari, isi]) => ({ hari, tasks: isi.sort((a, b) => waktuEfektif(b) - waktuEfektif(a)), angka: jumlahAngka(isi) }));
  }
  /* Tanggapan atas satu pembaruan: pesan di ruangnya dari orang selain PIC (yang belum dihapus). */
  const tanggapanPembaruan = (t, pesan) => (pesan || []).filter(m => !m.dihapus && m.oleh && m.oleh !== t.pic);
  /* Pembaruan yang belum ditanggapi `me` (untuk Manager di daftar inisiatif). perRuang = susunObrolan().perRuang. */
  const belumDitanggapi = (tasks, perRuang, me) => tasks.filter(t => t.pic !== me
    && !((perRuang && perRuang.get(ruangTask(t.id))) || []).some(m => !m.dihapus && m.oleh === me));

  /* ---------- Permintaan lanjutan (2.36.0, permintaan user) ----------
     Dari task yang sudah diajukan atau selesai, PIC-nya (juga Lead-nya atau Manager) meminta
     orang lain, tim mana pun, mengerjakan lanjutannya (contoh user: Andika selesai membuat
     rancangan, lalu meminta Ali membuat prototype). Penerima menerima dulu: Terima = jadi task
     di Antre, di proyek task asal dan tertaut ke sana; Tolak = alasan wajib; atau bertanya lewat
     obrolan task asal. Kalau yang diminta staff, Lead-nya ikut diberi tahu dan boleh menjawab
     atau mengalihkannya ke anggota timnya. Permintaan tak pernah dihapus; statusnya
     menunggu → diterima | ditolak | batal. Keputusan user 2026-10-16 (kanvas sebelum–sesudah). */
  const STATUS_MINTA = ['menunggu', 'diterima', 'ditolak', 'batal'];
  /* Lead tim seseorang: Lead-nya bagi staff, dirinya sendiri bagi Lead dan Manager. */
  const leadDari = id => { const tim = timOrang(id); return tim ? tim.lead : ''; };
  const anggotaTimLead = lead => (lead ? [lead, ...timDari(lead)] : []);
  const daftarMinta = data => data.permintaan || (data.permintaan = []);
  const bolehMinta = (t, me) => !!t && ORANG_PER_ID.has(me) && (selesai(t) || t.status === 'Ditinjau')
    && (t.pic === me || leadDari(t.pic) === me || orang(me).peran === 'manager');
  const bolehJawabMinta = (m, me) => !!m && m.status === 'menunggu' && ORANG_PER_ID.has(me) && (m.ke === me || leadDari(m.ke) === me);
  const bolehAlihkanMinta = (m, me) => !!m && m.status === 'menunggu' && ORANG_PER_ID.has(me) && leadDari(m.ke) === me;
  const bolehBatalMinta = (m, me) => !!m && m.status === 'menunggu' && m.dari === me;
  const tolakMinta = () => new Error('Permintaan ini sudah dijawab, atau bukan untuk Anda.');

  function mintaLanjutan(data, t, f, me, waktu, hariIni) {
    if (!bolehMinta(t, me)) throw new Error('Lanjutan diminta dari task yang sudah diajukan atau selesai, oleh PIC-nya, Lead-nya, atau Manager.');
    const ke = teks(f.ke);
    if (!ORANG_PER_ID.has(ke)) throw new Error('Pilih orang yang diminta.');
    if (ke === me) throw new Error('Permintaan untuk orang lain. Untuk diri sendiri, tambahkan task biasa.');
    const judul = teks(f.judul).replace(/\s+/g, ' ');
    if (!judul) throw new Error('Tulis yang dibutuhkan.');
    if (judul.length > 200) throw new Error('Yang dibutuhkan paling panjang 200 huruf.');
    const rincian = teks(f.rincian);
    if (rincian.length > 2000) throw new Error('Rincian paling panjang 2.000 huruf.');
    const s = teks(f.sub) ? subTahap(teks(f.sub)) : null;
    if (teks(f.sub) && (!s || s.dihapus)) throw new Error(`Jenis pekerjaan ${teks(f.sub)} tidak ada di Master.`);
    if (s && !!t.project === (s.tahap === 'R')) throw new Error(t.project ? 'Lanjutan task proyek memakai jenis pekerjaan proyek.' : 'Lanjutan task di luar proyek memakai jenis pekerjaan rutin (kode R).');
    const due = teks(f.due);
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error('Tanggal tenggat tidak valid.');
    if (due && hariIni && due < hariIni) throw new Error('Tenggat harapan sudah lewat.');
    wajibHariKerja(due);
    const daftar = daftarMinta(data);
    const m = {
      id: 'MNT-' + String(nomorBerikut(daftar, 'MNT', data)).padStart(3, '0'), sumber: t.id, dari: me, ke, judul, rincian,
      sub: s ? s.kode : '', due, status: 'menunggu', alasan: '', task: '', oleh: '', dialihkan: '', dialihkanAt: 0,
      createdAt: waktu, jawabAt: 0, updatedAt: waktu,
    };
    daftar.unshift(m);
    // Jenis 'update', bukan 'create': log 'create' dibaca notifikasi sebagai task baru.
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Meminta lanjutan ke ${orang(ke).pendek}: ${judul}`, me, waktu);
    return m;
  }
  /* Menerima = membuat task-nya dengan aturan taskBaru (PIC dan sub-stage diperiksa seperti biasa:
     staff hanya untuk dirinya, Lead untuk timnya). Task asal yang belum selesai ditunggu. */
  function terimaPermintaan(data, m, f, me, waktu, hariIni) {
    if (!bolehJawabMinta(m, me)) throw tolakMinta();
    const asal = data.tasks.find(x => x.id === m.sumber) || null;
    const p = asal && asal.project ? data.projects.find(x => x.id === asal.project) : null;
    const tunggu = asal && p && !selesai(asal) && (asal.cycle || 1) === (p.cycle || 1) ? [asal.id] : [];
    // Lanjutan di Proyek umum (2.51.0): tanpa sub-stage, di tahap task asalnya.
    const t = taskBaru(data, {
      title: m.judul, project: p ? p.id : '', sub: proyekUmum(p) ? '' : teks(f.sub) || m.sub, pic: teks(f.pic) || me,
      tahapProyek: proyekUmum(p) && asal ? asal.tahapProyek || '' : '',
      due: f.due === undefined ? m.due : teks(f.due), detail: m.rincian, platform: asal ? asal.platform : '', deps: tunggu,
    }, me, waktu, hariIni);
    delete t.tinjauLead;   // diminta orang lain, bukan task buatan sendiri (2.66.0)
    // Ditinjau tim peminta saat diajukan (peninjauMinta, 2.38.0).
    t.diminta = m.dari;
    Object.assign(m, { status: 'diterima', task: t.id, oleh: me, jawabAt: waktu, updatedAt: waktu });
    if (asal) catatLog(data, 'update', `${asal.id} · ${asal.title}`, `Permintaan lanjutan diterima ${orang(me).pendek}: jadi ${t.id}`, me, waktu);
    return t;
  }
  function tolakPermintaan(data, m, alasan, me, waktu) {
    if (!bolehJawabMinta(m, me)) throw tolakMinta();
    const isi = teks(alasan);
    if (isi.length < 3) throw new Error('Tulis alasannya, supaya peminta tahu langkah berikutnya.');
    if (isi.length > 1000) throw new Error('Alasan paling panjang 1.000 huruf.');
    Object.assign(m, { status: 'ditolak', alasan: isi, oleh: me, jawabAt: waktu, updatedAt: waktu });
    const asal = data.tasks.find(x => x.id === m.sumber);
    if (asal) catatLog(data, 'update', `${asal.id} · ${asal.title}`, `Permintaan lanjutan ditolak ${orang(me).pendek}: ${isi}`, me, waktu);
    return m;
  }
  function batalkanPermintaan(data, m, me, waktu) {
    if (!bolehBatalMinta(m, me)) throw new Error('Hanya peminta yang membatalkan, selama belum dijawab.');
    Object.assign(m, { status: 'batal', updatedAt: waktu });
    const asal = data.tasks.find(x => x.id === m.sumber);
    if (asal) catatLog(data, 'update', `${asal.id} · ${asal.title}`, `Permintaan lanjutan ke ${orang(m.ke).pendek} dibatalkan`, me, waktu);
    return m;
  }
  /* Lead tim penerima mengalihkan ke anggota timnya (dirinya atau staff-nya). */
  function alihkanPermintaan(data, m, ke, me, waktu) {
    if (!bolehAlihkanMinta(m, me)) throw new Error('Hanya Lead tim penerima yang mengalihkan, selama belum dijawab.');
    const baru = teks(ke);
    if (!anggotaTimLead(me).includes(baru)) throw new Error('Alihkan ke anggota tim Anda.');
    if (baru === m.ke) throw new Error(`Permintaan ini sudah untuk ${orang(baru).pendek}.`);
    if (baru === m.dari) throw new Error('Tak bisa dialihkan ke pemintanya sendiri.');
    const lama = m.ke;
    Object.assign(m, { ke: baru, dialihkan: lama, dialihkanAt: waktu, updatedAt: waktu });
    const asal = data.tasks.find(x => x.id === m.sumber);
    if (asal) catatLog(data, 'update', `${asal.id} · ${asal.title}`, `Permintaan lanjutan dialihkan dari ${orang(lama).pendek} ke ${orang(baru).pendek}`, me, waktu);
    return m;
  }
  const permintaanDari = (data, id) => (data.permintaan || []).filter(m => m.sumber === id);
  /* Task yang lahir dari permintaan: permintaan asalnya, atau null. */
  const asalPermintaan = (data, id) => (id && (data.permintaan || []).find(m => m.task === id)) || null;
  /* Yang menunggu jawaban `me`: yang untuknya, dan (bagi Lead) yang untuk staff-nya (tim: true). */
  const permintaanMasuk = (data, me) => (data.permintaan || [])
    .filter(m => m.status === 'menunggu' && m.dari !== me && (m.ke === me || leadDari(m.ke) === me))
    .map(m => ({ m, tim: m.ke !== me }));
  /* Umur permintaan dihitung dengan hariKerja (lihat Hari kerja di atas). Belum dijawab 2 hari kerja: masuk Perlu perhatian Lead tim penerima. */
  const BATAS_MINTA = 2;
  const umurMinta = (m, hariIni) => hariKerja(isoHari(m.dialihkanAt || m.createdAt), hariIni);
  const mintaLama = (m, hariIni) => m.status === 'menunggu' && umurMinta(m, hariIni) >= BATAS_MINTA;

  /* ---------- Permintaan ke tim DAE (2.46.0, permintaan user) ----------
     Anggota RAD, LNA, dan CLO meminta tim DAE membangun sesuatu (generator soal, dashboard,
     otomasi, dan seterusnya), dari detail proyek atau, sejak 2.64.0, tanpa proyek (m.proyek = '').
     Lead DAE menerima dulu: Terima = jadi task DAE di
     sebuah inisiatif (jalur rutin, seperti "Tambah pembaruan"), Tanya dulu = pertanyaan ke
     pengirim yang bisa membalas atau menyunting permintaannya, Tolak = alasan wajib.
     Task yang lahir dari permintaan WAJIB ditinjau pengirimnya (peninjauDae): PIC DAE mengajukan,
     pengirim menyetujui (permintaan selesai, output tampil di proyek asal) atau mengembalikan
     untuk revisi (catatan wajib, putaran dihitung). Sejak 2.64.0 pengirim juga menilai hasilnya (lihat "Kuota,
     penilaian, dan KPI Layanan DAE" di bawah). Manager hanya mengawasi: melihat semua dan
     berkomentar, tanpa izin terima dan tanpa tinjauan. Koleksi baru data.permintaanDae
     (id MDA-nnn); permintaan tak pernah dihapus. Status tersimpan: menunggu → (ditanya ↔ menunggu)
     → diterima → selesai, atau ditolak. Langkah yang tampil (Dikirim, Diterima, Dikerjakan,
     Ditinjau, Selesai, ditambah Revisi) dihitung dari task-nya (langkahMintaDae). */
  const TIM_DAE = 'SI';
  /* Kunci lama (generator, scraper, dashboard, lainnya) tetap, hanya labelnya yang diperbarui di 2.64.0:
     permintaan lama dan peta jenis → inisiatif yang tersimpan tetap terbaca. */
  const JENIS_MINTA_DAE = [['generator', 'Generator soal'], ['materi', 'Generator materi & HTML'], ['dashboard', 'Sistem/Dashboard'],
    ['scraper', 'Scraping & analisis data'], ['otomasi', 'Otomasi'], ['lainnya', 'Lainnya']];
  const STATUS_MINTA_DAE = ['menunggu', 'ditanya', 'diterima', 'ditolak', 'selesai'];
  const LANGKAH_MINTA_DAE = [['dikirim', 'Dikirim'], ['diterima', 'Diterima'], ['dikerjakan', 'Dikerjakan'], ['ditinjau', 'Ditinjau'], ['selesai', 'Selesai']];
  const labelJenisMinta = k => (JENIS_MINTA_DAE.find(([x]) => x === k) || [k, k])[1];
  const jenisMintaSah = k => JENIS_MINTA_DAE.some(([x]) => x === k);
  const daftarMintaDae = data => data.permintaanDae || (data.permintaanDae = []);
  const cariMintaDae = (data, id) => (data.permintaanDae || []).find(x => x.id === id) || null;
  const anggotaDae = () => anggotaTimKode(TIM_DAE);
  /* ---- Permintaan antartim (2.67.0, permintaan user) ----
     Lead tim mana pun meminta tim RAD, LNA, atau CLO mengerjakan sesuatu, tanpa task dasar dan tanpa
     harus ada proyek. Disimpan di koleksi yang sama (data.permintaanDae, id MTM-nnn) dengan
     m.tujuan = kode tim tujuan; tanpa m.tujuan = permintaan ke DAE. Jalurnya sama: Lead tujuan
     menerima, bertanya, atau menolak; task-nya (t.permintaanDae) wajib ditinjau pengirim. Bedanya:
     yang mengirim hanya Lead, tenggat wajib, dan tak ada jenis, inisiatif, kuota, atau penilaian. */
  const mintaKeDae = m => !!m && !m.tujuan;
  const tujuanMinta = m => (m && m.tujuan) || TIM_DAE;
  const timKu = me => (ORANG_PER_ID.has(me) && orang(me).peran !== 'manager' ? (timOrang(me) || {}).kode || '' : '');
  const bolehMintaTim = me => ORANG_PER_ID.has(me) && orang(me).peran === 'lead' && !!timKu(me);
  /* Tim yang bisa dituju Lead ini: selain timnya sendiri, DAE (punya jalurnya sendiri), dan Manager. */
  const tujuanMintaTim = me => (bolehMintaTim(me) ? Object.keys(TIM).filter(k => k !== 'MG' && k !== TIM_DAE && k !== timKu(me) && ORANG_PER_ID.has(TIM[k].lead)) : []);
  const jawabMintaTim = (me, m) => ORANG_PER_ID.has(me) && (TIM[m.tujuan] || {}).lead === me;
  const timDae = me => ORANG_PER_ID.has(me) && orang(me).peran !== 'manager' && (timOrang(me) || {}).kode === TIM_DAE;
  /* Tim pengirim: RAD, LNA, CLO (semua tim selain DAE dan Manager). '' = tak mengirim lewat fitur ini. */
  const timPengirimDae = me => {
    const tim = ORANG_PER_ID.has(me) && orang(me).peran !== 'manager' ? timOrang(me) : null;
    return tim && tim.kode !== TIM_DAE && tim.kode !== 'MG' ? tim.kode : '';
  };
  /* Melihat semua permintaan: anggota DAE, Manager (mengawasi), dan Dev. Tim pengirim hanya melihat
     permintaan timnya (2.64.0). Pembatasan lihat ini hanya di tampilan, bukan pengaman data: data
     real dikirim utuh ke setiap browser yang masuk. Yang diperiksa di server adalah semua PERUBAHAN. */
  const lihatSemuaMintaDae = me => me === DEV || orang(me).peran === 'manager' || timDae(me);
  const bolehLihatMintaDae = me => lihatSemuaMintaDae(me) || !!timPengirimDae(me);
  const awasiMinta = me => me === DEV || orang(me).peran === 'manager';
  const lihatMintaDae = (m, me) => !!m && (awasiMinta(me) || m.dari === me || (!!timKu(me) && [m.timPeminta, tujuanMinta(m)].includes(timKu(me))));
  const mintaDaeTerlihat = (data, me) => (data.permintaanDae || []).filter(m => lihatMintaDae(m, me));
  /* Terima, tanya, dan tolak: izin permintaan.terima (bawaan Lead) bagi anggota DAE. Manager tidak pernah
     (2.46.0): izinnya tanpaManager, dan Manager bukan anggota DAE; Manager hanya melihat dan berkomentar. */
  const pengelolaDae = me => me === DEV || timDae(me);
  const bolehKelolaMintaDae = (me, m = null) => (m && !mintaKeDae(m) ? jawabMintaTim(me, m) : izin(me, 'permintaan.terima') && pengelolaDae(me));
  const bolehAturPetaMintaDae = me => izin(me, 'permintaan.peta') && pengelolaDae(me);
  const tolakKelolaMintaDae = (me, m) => (!mintaKeDae(m) ? new Error(`Permintaan ini dijawab Lead ${singkatTim(m.tujuan)}.`) : izin(me, 'permintaan.terima') ? new Error('Permintaan ke tim DAE diterima anggota tim DAE.') : tolakIzin('permintaan.terima'));
  const bukaMintaDae = m => !!m && (m.status === 'menunggu' || m.status === 'ditanya');
  const bolehKomentarMintaDae = (m, me) => !!m && (m.dari === me || awasiMinta(me) || timKu(me) === tujuanMinta(m));
  /* Atas nama tim lain (2.65.0): penerima permintaan (bawaannya Lead DAE) mencatat permintaan yang masuk
     lewat chat atau rapat. Pengirimnya (m.dari) tetap orang tim peminta: dia yang diberi tahu, membalas,
     meninjau, dan menilai. Pencatatnya hanya tersimpan di m.dicatat. Dev tidak mencatat. */
  const bolehCatatMintaDae = me => me !== DEV && bolehKelolaMintaDae(me);
  /* Yang bisa dipilih sebagai pengirimnya, per tim: [[kode, [id, …]], …]. */
  const calonPemintaDae = () => Object.keys(TIM).map(kode => [kode, anggotaTimKode(kode).filter(id => timPengirimDae(id) === kode)]).filter(([, ids]) => ids.length);
  /* Menyunting: pengirimnya, atau pencatatnya selama masih berhak mencatat. */
  const bolehUbahMintaDae = (m, me) => bukaMintaDae(m) && (m.dari === me || (m.dicatat === me && bolehCatatMintaDae(me)));
  /* Tim yang punya task di proyek (semua siklus dan status), tanpa persetujuan Manager. */
  function timPemilikProyek(data, p) {
    const perId = indeks(data);
    return [...new Set(data.tasks.filter(t => t.project === p.id).map(t => timJalur(t, perId)).filter(k => k && k !== 'MG'))];
  }
  /* Kenapa `me` tak bisa meminta DAE, dari proyek p atau tanpa proyek (p kosong, 2.64.0). '' = bisa. */
  function alasanTakBisaMintaDae(data, p, me) {
    if (!ORANG_PER_ID.has(me) || orang(me).peran === 'manager') return 'Permintaan ke tim DAE dikirim anggota tim RAD, LNA, atau CLO. Manager hanya mengawasi.';
    const tim = timOrang(me);
    if (!tim) return 'Permintaan ke tim DAE dikirim anggota sebuah tim.';
    if (tim.kode === TIM_DAE) return 'Anggota tim DAE membuat task biasa, bukan permintaan ke timnya sendiri.';
    if (!p) return '';
    if (p.arsip) return `Proyek ${p.name} sudah diarsipkan. Aktifkan lagi dulu untuk mengirim permintaan.`;
    if (!timPemilikProyek(data, p).includes(tim.kode)) return `Permintaan ke tim DAE dikirim dari proyek yang punya task tim ${singkatTim(tim.kode)}.`;
    return '';
  }
  const bolehMintaDae = (data, p, me) => !alasanTakBisaMintaDae(data, p, me);
  /* Proyek yang bisa dipilih pengirim di form: belum diarsipkan dan timnya punya task di sana. */
  const proyekMintaDae = (data, me) => (data.projects || []).filter(p => bolehMintaDae(data, p, me));
  /* Proyek yang boleh ditautkan Lead ke permintaan antartim: belum diarsipkan dan timnya ikut di sana. */
  function alasanTakBisaMintaTim(data, p, me) {
    if (!bolehMintaTim(me)) return 'Permintaan ke tim lain dikirim Lead. Staff memakai permintaan lanjutan dari task-nya, atau meminta lewat Lead.';
    if (!p) return '';
    if (p.arsip) return `Proyek ${p.name} sudah diarsipkan. Aktifkan lagi dulu untuk mengirim permintaan.`;
    if (!timPemilikProyek(data, p).includes(timKu(me)) && !(p.timProyek || []).includes(timKu(me))) return `Pilih proyek yang punya task tim ${singkatTim(timKu(me))}.`;
    return '';
  }
  const proyekMintaTim = (data, me) => (data.projects || []).filter(p => !alasanTakBisaMintaTim(data, p, me));
  /* Isian permintaan: yang tak diisi (undefined) memakai nilai `lama`. */
  function isiMintaDae(f, lama, hariIni, waktu) {
    const ambil = (k, bawaan) => (f[k] === undefined ? bawaan : f[k]);
    const judul = teks(ambil('judul', lama.judul)).replace(/\s+/g, ' ');
    if (!judul) throw new Error('Tulis yang diminta.');
    if (judul.length > 200) throw new Error('Yang diminta paling panjang 200 huruf.');
    const jenis = teks(ambil('jenis', lama.jenis));
    if (mintaKeDae(lama) && !jenisMintaSah(jenis)) throw new Error('Pilih jenis permintaan.');
    const kebutuhan = teks(ambil('kebutuhan', lama.kebutuhan));
    if (kebutuhan.length > 2000) throw new Error('Kebutuhan paling panjang 2.000 huruf.');
    const hasil = teks(ambil('hasil', lama.hasil));
    if (hasil.length > 2000) throw new Error('Hasil yang diharapkan paling panjang 2.000 huruf.');
    const due = teks(ambil('due', lama.due));
    if (!mintaKeDae(lama) && !due) throw new Error('Isi tenggat yang diharapkan.');
    if (due && !isoSah(due)) throw new Error('Tanggal tenggat tidak valid.');
    if (due && hariIni && due < hariIni && due !== lama.due) throw new Error('Tenggat yang diharapkan sudah lewat.');
    wajibHariKerja(due, lama.due);
    return { judul, jenis: mintaKeDae(lama) ? jenis : '', kebutuhan, hasil, due, bahan: f.bahan === undefined ? lama.bahan : tautanInisiatif(f.bahan, waktu) };
  }
  /* Usulan PIC (2.68.0): anggota tim tujuan yang diharapkan pengirim; Lead tujuan tetap yang memutuskan.
     Usulan lama yang orangnya sudah tak aktif dilepas diam-diam saat permintaannya disunting. */
  function usulanMinta(f, tujuan, lama = '') {
    const usulan = f.usulan === undefined ? lama : teks(f.usulan);
    if (!usulan || anggotaTimKode(tujuan).includes(usulan)) return usulan;
    if (usulan === lama) return '';
    throw new Error(`Usulan PIC adalah anggota tim ${singkatTim(tujuan)}.`);
  }
  const nomoriBahan = (id, daftar) => daftar.map((l, i) => ({ ...l, id: `${id}-b${i + 1}`, urutan: i + 1 }));
  /* Satu butir di utas permintaan: tanya (Lead DAE), balas (pengirim), komentar (siapa pun yang melihat), catatan (sistem). */
  function catatUtas(m, jenis, isi, me, waktu) {
    m.utas = m.utas || [];
    const u = { id: `${m.id}-u${m.utas.length + 1}`, oleh: me, at: waktu, jenis, teks: isi };
    m.utas.push(u);
    m.updatedAt = waktu;
    return u;
  }
  function pesanUtas(isi) {
    const s = teks(isi);
    if (s.length < 2) throw new Error('Tulis pesannya dulu.');
    if (s.length > 2000) throw new Error('Pesan paling panjang 2.000 huruf.');
    return s;
  }

  function kirimMintaDae(data, p, f, me, waktu, hariIni) {
    const dari = teks(f.atasNama) || me;
    if (dari !== me) {
      if (!bolehCatatMintaDae(me)) throw new Error('Permintaan atas nama orang lain hanya dicatat Lead DAE.');
      if (!timPengirimDae(dari)) throw new Error('Permintaan dicatat atas nama anggota aktif tim RAD, LNA, atau CLO.');
    }
    const alasan = alasanTakBisaMintaDae(data, p, dari);
    if (alasan) throw new Error(alasan);
    const isi = isiMintaDae(f, { judul: '', jenis: '', kebutuhan: '', hasil: '', due: '', bahan: [] }, hariIni, waktu);
    const daftar = daftarMintaDae(data);
    const id = 'MDA-' + String(nomorBerikut(daftar, 'MDA', data)).padStart(3, '0');
    const m = {
      id, proyek: p ? p.id : '', timPeminta: timOrang(dari).kode, dari, ...(dari !== me ? { dicatat: me } : {}), ...isi, bahan: nomoriBahan(id, isi.bahan), utas: [],
      status: 'menunggu', alasan: '', task: '', inisiatif: '', pic: '', dueTerima: '', oleh: '', revisi: 0,
      createdAt: waktu, jawabAt: 0, selesaiAt: 0, updatedAt: waktu,
    };
    if (!m.hasil) delete m.hasil;   // opsional: hanya disimpan bila diisi
    daftar.unshift(m);
    catatLog(data, 'update', `${m.id} · ${m.judul}`, (p ? `Permintaan ke tim DAE dari ${p.name}` : 'Permintaan ke tim DAE, tidak terkait proyek')
      + (m.dicatat ? `, dicatat ${orang(me).pendek} atas nama ${orang(dari).pendek}` : ''), me, waktu);
    return m;
  }
  /* Permintaan antartim (2.67.0). f = { tujuan, judul, kebutuhan, due, bahan }; p = proyek terkait atau null. */
  function kirimMintaTim(data, p, f, me, waktu, hariIni) {
    const alasan = alasanTakBisaMintaTim(data, p, me);
    if (alasan) throw new Error(alasan);
    const tujuan = teks(f.tujuan);
    if (!tujuan) throw new Error('Pilih tim yang diminta.');
    if (!tujuanMintaTim(me).includes(tujuan)) throw new Error('Tim itu tidak bisa dipilih. Pilih tim lain yang punya Lead aktif.');
    const isi = isiMintaDae(f, { tujuan, judul: '', jenis: '', kebutuhan: '', hasil: '', due: '', bahan: [] }, hariIni, waktu);
    const usulan = usulanMinta(f, tujuan);
    const daftar = daftarMintaDae(data);
    const id = 'MTM-' + String(nomorBerikut(daftar, 'MTM', data)).padStart(3, '0');
    const m = {
      id, tujuan, proyek: p ? p.id : '', timPeminta: timKu(me), dari: me, ...isi, bahan: nomoriBahan(id, isi.bahan), utas: [],
      status: 'menunggu', alasan: '', task: '', inisiatif: '', pic: '', dueTerima: '', oleh: '', revisi: 0,
      createdAt: waktu, jawabAt: 0, selesaiAt: 0, updatedAt: waktu,
    };
    if (!m.hasil) delete m.hasil;
    if (usulan) m.usulan = usulan;
    daftar.unshift(m);
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Permintaan ke tim ${singkatTim(tujuan)}` + (p ? ` dari ${p.name}` : ', tidak terkait proyek'), me, waktu);
    return m;
  }
  /* Pengirim (atau pencatatnya) menyunting selagi permintaan belum dijawab (juga selagi ditanya). */
  function ubahMintaDae(data, m, f, me, waktu, hariIni) {
    if (!bolehUbahMintaDae(m, me)) throw new Error('Hanya pengirim yang menyunting, selama permintaan belum diterima atau ditolak.');
    const isi = isiMintaDae(f, m, hariIni, waktu);
    // Proyeknya boleh diganti atau dilepas (2.64.0); yang tak diubah tak diperiksa lagi (proyeknya bisa saja sudah diarsipkan).
    const proyek = f.proyek === undefined ? m.proyek : teks(f.proyek);
    if (proyek && proyek !== m.proyek) {
      const p = (data.projects || []).find(x => x.id === proyek);
      if (!p) throw new Error(`Proyek ${proyek} tidak ditemukan.`);
      const alasan = mintaKeDae(m) ? alasanTakBisaMintaDae(data, p, m.dari) : alasanTakBisaMintaTim(data, p, m.dari);   // aturan tim pengirimnya, juga saat pencatat yang menyunting
      if (alasan) throw new Error(alasan);
    }
    const usulan = mintaKeDae(m) ? '' : usulanMinta(f, m.tujuan, m.usulan || '');
    Object.assign(m, isi, { proyek, bahan: nomoriBahan(m.id, isi.bahan) });
    if (!m.hasil) delete m.hasil;
    if (usulan) m.usulan = usulan; else delete m.usulan;
    const siapa = m.dari === me ? 'Pengirim' : 'Pencatat';
    catatUtas(m, 'catatan', `${siapa} menyunting permintaan.`, me, waktu);
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Permintaan ke tim ${singkatTim(tujuanMinta(m))} disunting ${siapa.toLowerCase()}nya`, me, waktu);
    return m;
  }
  /* Keterangan task: kebutuhan lalu bahan risetnya (tautan jadi bisa diklik di detail task). */
  function keteranganMintaDae(m) {
    const bahan = (m.bahan || []).map(l => `- ${l.label}: ${l.url}`);
    return [m.kebutuhan, m.hasil ? 'Hasil yang diharapkan:\n' + m.hasil : '', bahan.length ? 'Bahan riset:\n' + bahan.join('\n') : ''].filter(Boolean).join('\n\n');
  }
  /* Inisiatif yang bisa dituju saat menerima (2.65.1): milik DAE dan Aktif, urut jalurnya supaya
     subinisiatif berkumpul di bawah induknya. cari = tiap kata harus ada di jalur atau ID-nya. */
  function tujuanMintaDae(data, cari = '') {
    const kata = teks(cari).toLowerCase().split(/[\s›]+/).filter(Boolean);
    return (data.inisiatif || []).filter(x => x.tim === TIM_DAE && x.status === 'aktif').map(x => ({ id: x.id, jalur: namaJalurInisiatif(data, x.id) }))
      .filter(x => { const isi = `${x.jalur} ${x.id}`.toLowerCase(); return kata.every(k => isi.includes(k)); })
      .sort((a, b) => a.jalur.localeCompare(b.jalur, 'id', { numeric: true }) || a.id.localeCompare(b.id, 'id', { numeric: true }));
  }
  /* Menerima = membuat task DAE di inisiatif (jalur rutin) dengan PIC dan tenggat yang dipilih.
     f = { inisiatif, pic, due, luarKuota }; inisiatif wajib dan harus Aktif, PIC anggota DAE. Kuota bulan
     ini sudah penuh: hanya diterima dengan konfirmasi luarKuota, lalu ditandai m.luarKuota (2.64.0). */
  function terimaMintaDae(data, m, f, me, waktu, hariIni) {
    if (!mintaKeDae(m)) throw new Error('Permintaan ini bukan untuk tim DAE.');
    if (!bolehKelolaMintaDae(me, m)) throw tolakKelolaMintaDae(me, m);
    if (!bukaMintaDae(m)) throw new Error('Permintaan ini sudah dijawab.');
    const ini = cariInisiatif(data, teks(f.inisiatif));
    if (!ini) throw new Error('Pilih inisiatif tujuannya.');
    if (ini.status !== 'aktif') throw new Error(`Inisiatif ${ini.nama} tidak aktif. Pilih inisiatif yang aktif.`);
    const pic = teks(f.pic) || (anggotaDae().includes(me) ? me : (TIM[TIM_DAE] || {}).lead);
    if (!anggotaDae().includes(pic)) throw new Error(`PIC adalah anggota tim ${singkatTim(TIM_DAE)}.`);
    const due = f.due === undefined ? m.due : teks(f.due);
    if (due && !isoSah(due)) throw new Error('Tanggal tenggat tidak valid.');
    wajibHariKerja(due);   // tenggat awal task-nya, walau harapan peminta jatuh di akhir pekan
    // Peninjau dihitung ulang tiap kali dibaca; di sini hanya mencegah task yang sejak lahir tak punya peninjau.
    if (!peninjauDae({ permintaanDae: m.id, peminta: m.dari, pic }, indeks(data))) {
      throw new Error('Tak ada orang di tim peminta yang bisa meninjau hasilnya selain PIC ini. Pilih PIC lain.');
    }
    const kuota = kuotaDae(data, waktu);
    if (kuota.penuh && f.luarKuota !== true) throw new Error(`Kuota DAE bulan ini sudah penuh (${kuota.dalam} dari ${kuota.kuota}). Konfirmasi dulu untuk menerimanya di luar kuota.`);
    const p = (data.projects || []).find(x => x.id === m.proyek) || null;
    const t = taskBaru(data, { title: m.judul, pic, due, detail: keteranganMintaDae(m), inisiatif: ini.id, platform: p ? p.platform : '' }, me, waktu, hariIni);
    t.permintaanDae = m.id;
    t.peminta = m.dari;
    Object.assign(m, { status: 'diterima', task: t.id, inisiatif: ini.id, pic, dueTerima: due, oleh: me, alasan: '', jawabAt: waktu, updatedAt: waktu });
    if (kuota.penuh) m.luarKuota = true; else delete m.luarKuota;
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Permintaan diterima ${orang(me).pendek}: jadi ${t.id} di inisiatif ${ini.nama}${kuota.penuh ? ' · di luar kuota' : ''}`, me, waktu);
    return t;
  }
  /* Tempat task permintaan antartim: proyeknya bila masih ada dan aktif, selain itu di luar proyek. */
  const proyekTerimaMinta = (data, m) => (m.proyek ? (data.projects || []).find(x => x.id === m.proyek && !x.arsip) || null : null);
  /* Sub-stage yang bisa dipakai: milik tim tujuan, tanpa yang direview Manager (hasilnya ditinjau pengirim). */
  const subTerimaMinta = m => SUB_TAHAP.filter(s => s.tahap !== 'R' && !s.dihapus && s.aktif !== false && s.tim === m.tujuan && !s.reviewManager);
  const jenisTerimaMinta = () => SUB_TAHAP.filter(s => s.tahap === 'R' && !s.dihapus && s.aktif !== false);
  /* Menerima = membuat task untuk tim tujuan. f = { pic, due, sub, tahapProyek }. PIC-nya selalu yang dipilih Lead tujuan; m.usulan hanya mengisi formnya. */
  function terimaMintaTim(data, m, f, me, waktu, hariIni) {
    if (mintaKeDae(m)) throw new Error('Permintaan ke tim DAE diterima lewat inisiatifnya.');
    if (!bolehKelolaMintaDae(me, m)) throw tolakKelolaMintaDae(me, m);
    if (!bukaMintaDae(m)) throw new Error('Permintaan ini sudah dijawab.');
    const pic = teks(f.pic) || me;
    if (!anggotaTimKode(m.tujuan).includes(pic)) throw new Error(`PIC adalah anggota tim ${singkatTim(m.tujuan)}.`);
    const due = f.due === undefined ? m.due : teks(f.due);
    if (!due) throw new Error('Isi tenggatnya.');
    if (!isoSah(due)) throw new Error('Tanggal tenggat tidak valid.');
    if (!peninjauDae({ permintaanDae: m.id, peminta: m.dari, pic }, indeks(data))) throw new Error('Tak ada orang di tim peminta yang bisa meninjau hasilnya selain PIC ini. Pilih PIC lain.');
    const p = proyekTerimaMinta(data, m), umum = proyekUmum(p), sub = umum ? '' : teks(f.sub);
    if (p && !umum && !subTerimaMinta(m).some(s => s.kode === sub)) throw new Error(`Pilih jenis pekerjaan milik tim ${singkatTim(m.tujuan)}.`);
    const t = taskBaru(data, { title: m.judul, project: p ? p.id : '', sub, pic, due, detail: keteranganMintaDae(m), platform: p ? p.platform : '',
      tahapProyek: umum ? teks(f.tahapProyek) : '' }, me, waktu, hariIni);
    delete t.tinjauLead;
    t.permintaanDae = m.id;
    t.peminta = m.dari;
    Object.assign(m, { status: 'diterima', task: t.id, pic, dueTerima: due, oleh: me, alasan: '', jawabAt: waktu, updatedAt: waktu });
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Permintaan diterima ${orang(me).pendek}: jadi ${t.id}${p ? ' di ' + p.name : ''}`, me, waktu);
    return t;
  }
  function tolakMintaDae(data, m, alasan, me, waktu) {
    if (!bolehKelolaMintaDae(me, m)) throw tolakKelolaMintaDae(me, m);
    if (!bukaMintaDae(m)) throw new Error('Permintaan ini sudah dijawab.');
    const isi = teks(alasan);
    if (isi.length < 3) throw new Error('Tulis alasannya, supaya pengirim tahu langkah berikutnya.');
    if (isi.length > 1000) throw new Error('Alasan paling panjang 1.000 huruf.');
    Object.assign(m, { status: 'ditolak', alasan: isi, oleh: me, jawabAt: waktu, updatedAt: waktu });
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Permintaan ditolak ${orang(me).pendek}: ${isi}`, me, waktu);
    return m;
  }
  function tanyaMintaDae(data, m, isi, me, waktu) {
    if (!bolehKelolaMintaDae(me, m)) throw tolakKelolaMintaDae(me, m);
    if (!bukaMintaDae(m)) throw new Error('Permintaan ini sudah dijawab.');
    const s = pesanUtas(isi);
    catatUtas(m, 'tanya', s, me, waktu);
    m.status = 'ditanya';
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `${orang(me).pendek} bertanya ke ${orang(m.dari).pendek}: ${potong(s, 100)}`, me, waktu);
    return m;
  }
  function balasMintaDae(data, m, isi, me, waktu) {
    if (!m || m.dari !== me) throw new Error('Hanya pengirim permintaan yang membalas pertanyaan.');
    if (m.status !== 'ditanya') throw new Error('Tak ada pertanyaan yang menunggu balasan.');
    const s = pesanUtas(isi);
    catatUtas(m, 'balas', s, me, waktu);
    m.status = 'menunggu';
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `${orang(me).pendek} membalas pertanyaan: ${potong(s, 100)}`, me, waktu);
    return m;
  }
  /* Komentar tanpa mengubah status: Manager (pengawas), anggota DAE, dan pengirimnya. */
  function komentariMintaDae(data, m, isi, me, waktu) {
    if (!bolehKomentarMintaDae(m, me)) throw new Error(`Komentar di permintaan ke tim ${singkatTim(tujuanMinta(m))} ditulis pengirimnya, anggota tim ${singkatTim(tujuanMinta(m))}, atau Manager.`);
    const s = pesanUtas(isi);
    catatUtas(m, 'komentar', s, me, waktu);
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `${orang(me).pendek} berkomentar: ${potong(s, 100)}`, me, waktu);
    return m;
  }
  /* Permintaan yang kini berpasangan dengan task ini (m.task === t.id), atau null. Task yang tertaut
     tapi bukan pasangan terkininya (mis. permintaannya sudah diterima lagi dengan task lain) tak
     mengubah permintaan itu. */
  function mintaDaeAktif(data, t) {
    const m = t && t.permintaanDae ? cariMintaDae(data, t.permintaanDae) : null;
    return m && m.task === t.id ? m : null;
  }
  /* PIC dan inisiatif permintaan mengikuti task-nya (2.46.0): task diserahkan ke orang lain atau dipindah
     inisiatif, dan blok proyek asal serta hitungan "permintaan terbuka" ikut benar. */
  function ikutiTaskMintaDae(data, t, waktu) {
    const m = mintaDaeAktif(data, t);
    if (m && (m.pic !== t.pic || m.inisiatif !== t.inisiatif)) Object.assign(m, { pic: t.pic, inisiatif: t.inisiatif, updatedAt: waktu });
  }
  /* Tinjauan task mengikuti ke permintaannya: disetujui = selesai, dikembalikan = satu putaran
     revisi lagi, dibuka kembali = diterima lagi (pengirim diberi tahu). Dipanggil dari semua jalur yang
     mengubah status task: terapkanAksi di sini; hapusTask lewat kembalikanMintaDae; pulihkanTask lewat
     tautkanUlangMintaDae. */
  function selaraskanMintaDae(data, t, kunci, me, waktu) {
    const m = mintaDaeAktif(data, t);
    if (!m) return;
    m.updatedAt = waktu;
    if (kunci === 'setujui') {
      Object.assign(m, { status: 'selesai', selesaiAt: waktu });
      if (mintaKeDae(m)) mulaiNilaiDae(m, t, me, waktu);
    } else if (kunci === 'kembalikan') m.revisi = (m.revisi || 0) + 1;
    else if (kunci === 'buka' && m.status === 'selesai') {
      batalkanNilaiDae(m, waktu);
      Object.assign(m, { status: 'diterima', selesaiAt: 0 });
      catatUtas(m, 'catatan', `Task ${t.id} dibuka kembali ${orang(me).pendek}; permintaan kembali Diterima sampai disetujui lagi.`, me, waktu);
    }
  }
  /* Task-nya terhapus selagi dikerjakan: permintaan kembali menunggu dan bisa diterima lagi (pengirim diberi tahu). */
  function kembalikanMintaDae(data, t, me, waktu) {
    const m = mintaDaeAktif(data, t);
    if (!m || m.status !== 'diterima') return;
    Object.assign(m, { status: 'menunggu', task: '', inisiatif: '', pic: '', dueTerima: '', oleh: '', jawabAt: 0 });
    delete m.luarKuota;   // tempatnya di kuota bulan itu kosong lagi
    catatUtas(m, 'catatan', `Task ${t.id} dihapus ${orang(me).pendek}; permintaan kembali menunggu untuk diterima lagi.`, me, waktu);
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Task ${t.id} dihapus; permintaan kembali menunggu`, me, waktu);
  }
  /* Pulihkan task hasil permintaan (2.46.0): kenapa TIDAK boleh ('' = boleh). Task pulih tetap tertaut ke
     permintaannya dan tetap wajib ditinjau pengirim. Boleh bila permintaannya masih menunggu task
     (dihapus, belum diterima lagi) atau memang masih berpasangan dengan task ini (sudah selesai, task-nya
     dihapus). Ditolak bila permintaannya sudah punya task lain: satu permintaan tak boleh punya dua task. */
  function alasanTakBisaPulihMintaDae(m, id) {
    if (!m) return `${id} berasal dari permintaan ke tim DAE yang tidak ditemukan, jadi tidak dipulihkan.`;
    if (m.task === id || (!m.task && bukaMintaDae(m))) return '';
    if (m.status === 'ditolak') return `Permintaan ${m.id} sudah ditolak, jadi ${id} tidak dipulihkan. Kirim permintaan baru bila masih perlu.`;
    return `Permintaan ${m.id} sudah punya task lain (${m.task || '—'}), jadi ${id} tidak dipulihkan supaya satu permintaan tidak punya dua task.`;
  }
  /* Task yang baru dipulihkan (t) berpasangan lagi dengan permintaannya. kembaliTerima = permintaannya tadi
     menunggu (task-nya terhapus), jadi kembali Diterima dan pengirim diberi tahu. */
  function tautkanUlangMintaDae(data, m, t, kembaliTerima, me, waktu) {
    if (!selesai(t)) batalkanNilaiDae(m, waktu);
    Object.assign(m, { status: selesai(t) ? 'selesai' : 'diterima', task: t.id, inisiatif: t.inisiatif, pic: t.pic, updatedAt: waktu });
    if (selesai(t)) m.selesaiAt = t.selesaiAt || waktu;
    else m.selesaiAt = 0;
    if (!kembaliTerima) return;
    Object.assign(m, { dueTerima: t.due, oleh: teks(t.assignedBy) || me, jawabAt: Number(t.createdAt) || waktu, alasan: '' });
    // Kembali ke bulan diterimanya semula; kalau tempatnya sudah terisi permintaan lain, ia yang di luar kuota.
    if (mintaKeDae(m) && kuotaDae(data, m.jawabAt, m.id).penuh) m.luarKuota = true; else delete m.luarKuota;
    catatUtas(m, 'catatan', `Task ${t.id} dipulihkan ${orang(me).pendek}; permintaan kembali Diterima.`, me, waktu);
    catatLog(data, 'update', `${m.id} · ${m.judul}`, `Task ${t.id} dipulihkan; permintaan kembali Diterima`, me, waktu);
  }

  /* Peta jenis → inisiatif disimpan di inisiatifnya (inisiatif.menerima: daftar jenis), jadi ikut
     data contoh/real dan tampil di halaman inisiatif. Satu jenis paling banyak satu inisiatif. */
  function petaMintaDae(data) {
    const peta = {};
    for (const x of data.inisiatif || []) {
      if (x.status !== 'aktif' || x.tim !== TIM_DAE) continue;
      for (const k of x.menerima || []) if (jenisMintaSah(k) && !peta[k]) peta[k] = x.id;
    }
    return peta;
  }
  function aturPetaMintaDae(data, peta, me, waktu) {
    if (!bolehAturPetaMintaDae(me)) throw (izin(me, 'permintaan.peta') ? new Error('Peta jenis permintaan diatur anggota tim DAE.') : tolakIzin('permintaan.peta'));
    const pilih = {};
    for (const [k] of JENIS_MINTA_DAE) {
      const id = teks((peta || {})[k]);
      if (!id) continue;
      const x = cariInisiatif(data, id);
      if (!x) throw new Error(`Inisiatif ${id} tidak ditemukan.`);
      if (x.status === 'selesai') throw new Error(`Inisiatif ${x.nama} sudah selesai. Pilih inisiatif yang aktif.`);
      // Inisiatif yang Ditunda tak jadi bawaan form Terima (petaMintaDae hanya yang Aktif), jadi petanya
      // ditolak saat disimpan, bukan diterima lalu diam-diam tak berlaku (2.46.0).
      if (x.status !== 'aktif') throw new Error(`Inisiatif ${x.nama} sedang ditunda, jadi tidak menerima permintaan. Pilih inisiatif yang aktif, atau aktifkan dulu.`);
      pilih[k] = x.id;
    }
    const ubah = [];
    for (const x of data.inisiatif || []) {
      const lama = JENIS_MINTA_DAE.map(([k]) => k).filter(k => (x.menerima || []).includes(k));
      const baru = JENIS_MINTA_DAE.map(([k]) => k).filter(k => pilih[k] === x.id);
      if (lama.join() === baru.join()) continue;
      x.menerima = baru;
      ubah.push(`${x.nama}: ${baru.length ? baru.map(labelJenisMinta).join(', ') : 'tanpa jenis'}`);
    }
    if (ubah.length) catatLog(data, 'update', 'Permintaan ke tim DAE', 'Peta jenis → inisiatif diubah: ' + ubah.join('; '), me, waktu);
    return pilih;
  }

  const mintaDaeProyek = (data, id) => (id ? (data.permintaanDae || []).filter(m => m.proyek === id) : []);
  const asalMintaDae = (data, t) => (t && t.permintaanDae ? cariMintaDae(data, t.permintaanDae) : null);
  const taskMintaDae = (data, m) => (m && m.task ? data.tasks.find(t => t.id === m.task) || null : null);
  const mintaDaeMenunggu = data => (data.permintaanDae || []).filter(m => mintaKeDae(m) && m.status === 'menunggu');
  /* Permintaan antartim yang menunggu jawaban Lead ini. */
  const mintaTimMenunggu = (data, me) => (data.permintaanDae || []).filter(m => !mintaKeDae(m) && m.status === 'menunggu' && jawabMintaTim(me, m));
  const revisiTerakhir = t => {
    const akhir = (t.tinjauan || []).reduce((a, r) => (!a || r.at >= a.at ? r : a), null);
    return !!akhir && akhir.action === 'Dikembalikan' ? akhir : null;
  };
  /* Langkah permintaan di blok proyek asal: no 1–5 dari Dikirim sampai Selesai, ditolak = 0.
     tambahan: ditanya (menunggu balasan pengirim) atau revisi (dikembalikan, dikerjakan lagi). */
  function langkahMintaDae(data, m) {
    if (m.status === 'ditolak') return { kunci: 'ditolak', no: 0, tambahan: '' };
    if (m.status === 'menunggu') return { kunci: 'dikirim', no: 1, tambahan: '' };
    if (m.status === 'ditanya') return { kunci: 'dikirim', no: 1, tambahan: 'ditanya' };
    const t = taskMintaDae(data, m);
    if (m.status === 'selesai' || (t && selesai(t))) return { kunci: 'selesai', no: 5, tambahan: '' };
    if (!t || t.status === 'Antre') return { kunci: 'diterima', no: 2, tambahan: '' };
    if (t.status === 'Ditinjau') return { kunci: 'ditinjau', no: 4, tambahan: '' };
    return { kunci: 'dikerjakan', no: 3, tambahan: revisiTerakhir(t) ? 'revisi' : '' };
  }
  /* Permintaan terbuka sebuah inisiatif: yang belum dijawab dan jenisnya dipetakan ke sini, ditambah
     yang sudah diterima ke sini dan belum selesai. */
  function mintaDaeTerbuka(data, x) {
    const peta = petaMintaDae(data);
    const ids = new Set([x.id, ...turunanInisiatif(data, x.id).map(y => y.id)]);
    return (data.permintaanDae || []).filter(m => (bukaMintaDae(m) && ids.has(peta[m.jenis])) || (m.status === 'diterima' && ids.has(m.inisiatif))).length;
  }
  /* Task hasil permintaan ke DAE yang menunggu tinjauan tapi belum punya peninjau aktif (2.46.0). Tak ada yang
     bisa menyetujuinya; Lead DAE dan Manager melihatnya sebagai bahan pengawasan (Hari Ini, halaman Permintaan). */
  function mintaDaeTanpaPeninjau(data, perId = indeks(data)) {
    return data.tasks.filter(t => t.permintaanDae && t.status === 'Ditinjau' && !peninjauDae(t, perId));
  }
  const pengawasDae = (me, m = null) => me !== DEV && ORANG_PER_ID.has(me) && (orang(me).peran === 'manager' || (TIM[tujuanMinta(m)] || {}).lead === me);

  /* ---------- Kuota, penilaian, dan KPI Layanan DAE (2.64.0, permintaan user) ----------
     Semua hari dan bulan di bagian ini waktu Asia/Jakarta (hariWib), juga di server yang berjalan
     di UTC. Datanya menumpang di permintaannya: m.luarKuota dan m.penilaian[], di jurnal data real
     dan _payload MySQL, tanpa kolom baru. */
  const KUOTA_DAE = 4;                        // permintaan diterima per bulan
  const TARGET_LAYANAN_DAE = 8;               // nilai yang dihitung 100%
  /* SATU-SATUNYA tempat tanggal mulai KPI Layanan: permintaan yang DISETUJUI sejak hari ini dihitung.
     Kuartal sebelumnya (kuartal 4 2026) tetap direkap, diberi label uji coba. */
  const MULAI_KPI_LAYANAN = '2027-01-01';
  const KRITERIA_NILAI = [['waktu', 'Ketepatan waktu'], ['hasil', 'Kesesuaian hasil'], ['komunikasi', 'Komunikasi']];
  const PANDUAN_NILAI = [[1, 4, 'Kurang'], [5, 7, 'Cukup'], [8, 8, 'Sesuai harapan'], [9, 10, 'Melebihi harapan']];
  const artiNilai = n => (PANDUAN_NILAI.find(([a, b]) => n >= a && n <= b) || [0, 0, ''])[2];
  const HARI_UBAH_NILAI = 7;
  const NILAI_WAJIB_KOMENTAR = 5;             // nilai segini ke bawah wajib dijelaskan
  const bulanWib = ms => hariWib(ms).slice(0, 7);

  /* Kuota bulan tempat `waktu` berada, dihitung dari tanggal diterima. dalam = yang memakai kuota,
     luar = yang diterima sesudah penuh. kecuali = permintaan yang tak ikut dihitung. */
  const sudahDiterimaDae = m => (m.status === 'diterima' || m.status === 'selesai') && Number(m.jawabAt) > 0;
  function kuotaBulanDae(data, bulan, kecuali = '') {
    const isi = (data.permintaanDae || []).filter(m => mintaKeDae(m) && m.id !== kecuali && sudahDiterimaDae(m) && bulanWib(m.jawabAt) === bulan);
    const luar = isi.filter(m => m.luarKuota).length, dalam = isi.length - luar;
    return { bulan, kuota: KUOTA_DAE, dalam, luar, semua: isi.length, penuh: dalam >= KUOTA_DAE };
  }
  const kuotaDae = (data, waktu, kecuali = '') => kuotaBulanDae(data, bulanWib(waktu), kecuali);

  /* Satu catatan penilaian per persetujuan, dibuat saat disetujui (belum bernilai: nilaiAt 0) dan diisi
     penyetujunya sekaligus atau belakangan. Dibuka kembali = catatannya batal: tetap di riwayat, tak
     dihitung, dan persetujuan berikutnya meminta nilai baru. Permintaan yang selesai sebelum fitur
     ini tak punya catatan, jadi tak pernah diminta dinilai. due dan kumpulAt disalin dari task-nya
     supaya hitungan tepat waktu tak berubah walau task-nya kelak dihapus. */
  function mulaiNilaiDae(m, t, me, waktu) {
    m.penilaian = m.penilaian || [];
    m.penilaian.push({
      id: `${m.id}-n${m.penilaian.length + 1}`, setujuAt: waktu, oleh: me, due: t.due || '', kumpulAt: waktuKumpul(t),
      waktu: 0, hasil: 0, komunikasi: 0, komentar: '', nilaiAt: 0, ubahAt: 0, batalAt: 0, riwayat: [],
    });
  }
  function batalkanNilaiDae(m, waktu) {
    for (const r of m.penilaian || []) if (!r.batalAt) r.batalAt = waktu;
  }
  /* Catatan penilaian yang berlaku (null = belum disetujui, atau selesai sebelum fitur ini). */
  const penilaianDae = m => (m && m.status === 'selesai' ? (m.penilaian || []).filter(r => !r.batalAt).pop() || null : null);
  const sudahDinilaiDae = m => { const r = penilaianDae(m); return !!r && !!r.nilaiAt; };
  const belumDinilaiDae = m => { const r = penilaianDae(m); return !!r && !r.nilaiAt; };
  const rataNilaiDae = r => (r && r.nilaiAt ? KRITERIA_NILAI.reduce((n, [k]) => n + r[k], 0) / KRITERIA_NILAI.length : 0);
  const batasUbahNilaiDae = r => (r && r.nilaiAt ? tambahHari(hariWib(r.nilaiAt), HARI_UBAH_NILAI) : '');
  /* Kenapa `me` tak bisa mengisi atau mengubah nilai permintaan ini ('' = bisa). Yang menilai hanya
     penyetujunya; PIC, anggota DAE, Manager, dan Dev tak pernah, walau kebetulan ia penyetujunya
     dulu (mis. sesudah pindah tim). */
  const calonPenilaiDae = (m, me) => mintaKeDae(m) && me !== DEV && ORANG_PER_ID.has(me) && orang(me).peran !== 'manager' && !timDae(me) && m.pic !== me;
  function alasanTakBisaNilaiDae(m, me, waktu) {
    const r = penilaianDae(m);
    if (!r) return m && m.status === 'selesai' ? 'Permintaan ini selesai sebelum ada penilaian, jadi tidak perlu dinilai.' : 'Permintaan dinilai setelah hasilnya disetujui.';
    if (!calonPenilaiDae(m, me)) return 'Nilai hanya diisi pengirim yang menyetujui hasilnya. PIC, anggota DAE, Manager, dan Dev tidak bisa mengisi atau mengubahnya.';
    if (r.oleh !== me) return `Nilai hanya diisi ${orang(r.oleh).pendek}, yang menyetujui hasilnya.`;
    if (r.nilaiAt && hariWib(waktu) > batasUbahNilaiDae(r)) return `Nilai hanya bisa diubah selama ${HARI_UBAH_NILAI} hari sejak diisi.`;
    return '';
  }
  const bolehNilaiDae = (m, me, waktu) => !alasanTakBisaNilaiDae(m, me, waktu);
  /* Isian penilaian: tiga angka bulat 1–10; komentar wajib bila ada nilai 5 ke bawah. */
  function periksaNilaiDae(f) {
    const isi = {};
    for (const [k, label] of KRITERIA_NILAI) {
      const n = Number(f[k]);
      if (!Number.isInteger(n) || n < 1 || n > 10) throw new Error(`Pilih nilai 1–10 untuk ${label}.`);
      isi[k] = n;
    }
    isi.komentar = teks(f.komentar);
    if (isi.komentar.length > 1000) throw new Error('Komentar paling panjang 1.000 huruf.');
    if (KRITERIA_NILAI.some(([k]) => isi[k] <= NILAI_WAJIB_KOMENTAR) && isi.komentar.length < 3) throw new Error('Tulis komentarnya, karena ada nilai 5 ke bawah.');
    return isi;
  }
  function nilaiMintaDae(data, m, f, me, waktu) {
    const alasan = alasanTakBisaNilaiDae(m, me, waktu);
    if (alasan) throw new Error(alasan);
    const isi = periksaNilaiDae(f);
    const r = penilaianDae(m);
    const judul = `${m.id} · ${m.judul}`;
    if (!r.nilaiAt) {
      Object.assign(r, isi, { nilaiAt: waktu, ubahAt: waktu });
      catatLog(data, 'tinjau', judul, `Hasil dinilai: ${KRITERIA_NILAI.map(([k, label]) => `${label} ${isi[k]}`).join(', ')}`, me, waktu);
    } else {
      const ubah = KRITERIA_NILAI.filter(([k]) => r[k] !== isi[k]).map(([k, label]) => `${label} ${r[k]} → ${isi[k]}`);
      if (r.komentar !== isi.komentar) ubah.push('komentar');
      if (!ubah.length) return m;
      // Yang lama disimpan beserta waktu berlakunya; batas 7 hari tetap dihitung dari pengisian pertama.
      r.riwayat = [...(r.riwayat || []), { waktu: r.waktu, hasil: r.hasil, komunikasi: r.komunikasi, komentar: r.komentar, at: r.ubahAt || r.nilaiAt }];
      Object.assign(r, isi, { ubahAt: waktu });
      catatLog(data, 'tinjau', judul, `Nilai hasil diubah: ${ubah.join(', ')}`, me, waktu);
    }
    m.updatedAt = waktu;
    return m;
  }
  /* Yang menunggu tindakan `me` sebagai pengirim: pertanyaan yang belum dijawab dan hasil yang sudah
     ia setujui tapi belum dinilai (Hari Ini dan lencana menu Permintaan). */
  const mintaDaeDitanya = (data, me) => (data.permintaanDae || []).filter(m => m.status === 'ditanya' && m.dari === me);
  const mintaDaeBelumDinilai = (data, me) => (data.permintaanDae || []).filter(m => belumDinilaiDae(m) && bolehNilaiDae(m, me, 0));

  /* ---- Rekap KPI Layanan per kuartal ---- */
  const kuartalDari = hari => `${String(hari).slice(0, 4)}-Q${Math.ceil(Number(String(hari).slice(5, 7)) / 3)}`;
  function rentangKuartal(kunci) {
    const x = /^(\d{4})-Q([1-4])$/.exec(String(kunci || ''));
    if (!x) return null;
    const tahun = Number(x[1]), no = Number(x[2]);
    const bulan = [1, 2, 3].map(i => `${x[1]}-${String((no - 1) * 3 + i).padStart(2, '0')}`);
    const sesudah = no === 4 ? `${tahun + 1}-01-01` : `${tahun}-${String(no * 3 + 1).padStart(2, '0')}-01`;
    return { kunci: x[0], tahun, no, bulan, dari: `${bulan[0]}-01`, sampai: tambahHari(sesudah, -1), berikut: kuartalDari(sesudah), ujiCoba: `${bulan[0]}-01` < MULAI_KPI_LAYANAN };
  }
  /* Kuartal yang bisa dibuka: dari permintaan paling awal sampai kuartal hari ini. */
  function daftarKuartalDae(data, hariIni) {
    const kini = kuartalDari(hariIni);
    const awal = (data.permintaanDae || []).filter(mintaKeDae).flatMap(m => [m.createdAt, m.jawabAt, m.selesaiAt]).filter(x => Number(x) > 0).map(x => kuartalDari(hariWib(x))).filter(k => k < kini).sort()[0] || kini;
    const daftar = [];
    for (let k = awal; daftar.length < 40; k = rentangKuartal(k).berikut) { daftar.push(k); if (k >= kini) break; }
    return daftar;
  }
  const disetujuiDae = m => { const r = penilaianDae(m); return (r && r.setujuAt) || Number(m.selesaiAt) || 0; };
  const rata = daftar => (daftar.length ? daftar.reduce((a, b) => a + b, 0) / daftar.length : null);
  /* Dikumpulkan pada atau sebelum tenggat task-nya? null = tanpa tenggat, atau tak diketahui lagi. */
  function tepatMintaDae(data, m) {
    const r = penilaianDae(m), t = r ? null : taskMintaDae(data, m);
    const due = r ? r.due : t ? t.due : '', kumpul = r ? r.kumpulAt : t ? waktuKumpul(t) : 0;
    return due && kumpul ? hariWib(kumpul) <= due : null;
  }
  /* Diterima dihitung menurut tanggal diterima; selesai, nilai, tepat waktu, dan revisi menurut tanggal
     disetujui, jadi yang diterima Desember dan disetujui Januari ikut kuartal 1. Nilai permintaan =
     rata-rata tiga kriteria; nilai tim = rata-rata permintaannya; nilai DAE = rata-rata tim yang sudah
     menilai; pencapaian = nilai DAE / target. Yang belum dinilai tak dihitung nol: null = belum ada. */
  function rekapLayananDae(data, kunci) {
    const k = rentangKuartal(kunci);
    if (!k) throw new Error('Kuartal tidak dikenal.');
    const dalam = ms => { const h = hariWib(ms); return !!h && h >= k.dari && h <= k.sampai; };
    const semua = (data.permintaanDae || []).filter(mintaKeDae);
    const terima = semua.filter(m => sudahDiterimaDae(m) && dalam(m.jawabAt));
    const beres = semua.filter(m => m.status === 'selesai' && dalam(disetujuiDae(m)));
    const ringkas = kode => {
      const t = terima.filter(m => !kode || m.timPeminta === kode), b = beres.filter(m => !kode || m.timPeminta === kode);
      const nilai = b.filter(sudahDinilaiDae).map(penilaianDae);
      return { diterima: t.length, selesai: b.length, dinilai: nilai.length, belum: b.filter(belumDinilaiDae).length, isi: nilai };
    };
    const kodeTim = [...new Set([...Object.keys(TIM).filter(x => x !== TIM_DAE && x !== 'MG'), ...terima.map(m => m.timPeminta), ...beres.map(m => m.timPeminta)])];
    const tim = kodeTim.map(kode => {
      const { isi, ...x } = ringkas(kode);
      return { kode, ...x, kriteria: Object.fromEntries(KRITERIA_NILAI.map(([c]) => [c, rata(isi.map(r => r[c]))])), nilai: rata(isi.map(rataNilaiDae)) };
    });
    const menilai = tim.filter(x => x.nilai !== null);
    const nilai = rata(menilai.map(x => x.nilai));
    const tepat = beres.map(m => tepatMintaDae(data, m)).filter(x => x !== null);
    const { isi, ...total } = ringkas('');
    return {
      ...k, ...total, tim, target: TARGET_LAYANAN_DAE, nilai,
      kriteria: Object.fromEntries(KRITERIA_NILAI.map(([c]) => [c, rata(menilai.map(x => x.kriteria[c]))])),
      pencapaian: nilai === null ? null : nilai / TARGET_LAYANAN_DAE * 100,
      tepat: tepat.filter(Boolean).length, bertenggat: tepat.length,
      sebelumFitur: beres.filter(m => !penilaianDae(m)).length,
      revisi: rata(beres.map(m => Number(m.revisi) || 0)),
      luarKuota: terima.filter(m => m.luarKuota).length,
      kuota: k.bulan.map(b => kuotaBulanDae(data, b)),
      improvement: terima.filter(m => m.luarKuota && m.status === 'selesai' && bulanWib(disetujuiDae(m)) === bulanWib(m.jawabAt)),
    };
  }

  /* ---------- Banding perpanjangan tenggat (2.41.0, permintaan user) ----------
     PIC mengajukan tenggat baru beserta alasannya, langsung ke pemberi task (yang membuat atau
     menyerahkannya). Task yang dibuat PIC sendiri diajukan ke Lead-nya; Lead yang membuat task
     sendiri ke Manager. Pemberi menyetujui (boleh dengan tanggal lain) atau menolak dengan alasan;
     baru setelah disetujui tenggat task berubah. Satu pengajuan menunggu per task; riwayatnya tetap
     tersimpan (status menunggu → disetujui | ditolak | batal).
     Task hasil permintaan ke tim DAE (2.46.0): pemberinya pengirim permintaan (peminta), dengan rantai
     cadangan yang sama dengan peninjau (peninjauDae); tak pernah Manager, yang hanya mengawasi, dan
     Manager juga tak bisa menjawabnya (pengajuannya menyimpan permintaanDae). */
  const STATUS_PANJANG = ['menunggu', 'disetujui', 'ditolak', 'batal'];
  function pemberiTask(t, perId) {
    if (!t) return '';
    if (t.permintaanDae) return peninjauDae(t, perId);
    if (penugasanManager(t)) return t.penugasan;   // perpanjangan penugasan ke Manager penugasnya (2.54.0)
    if (bantuanLuarTim(t) && ORANG_PER_ID.has(t.bantuan)) return t.bantuan;   // bantuan luar tim ke Lead pembaginya (2.56.0)
    if (t.assignedBy && t.assignedBy !== t.pic && ORANG_PER_ID.has(t.assignedBy)) return t.assignedBy;
    const lead = leadDari(t.pic);
    if (lead && lead !== t.pic && ORANG_PER_ID.has(lead)) return lead;
    return t.pic === MANAGER ? '' : MANAGER;
  }
  const daftarPanjang = data => data.perpanjangan || (data.perpanjangan = []);
  const panjangMenunggu = (data, id) => (data.perpanjangan || []).find(x => x.task === id && x.status === 'menunggu') || null;
  const panjangTask = (data, id) => (data.perpanjangan || []).filter(x => x.task === id);
  const bolehAjukanPanjang = (data, t, me) => !!t && aktif(t) && !menungguAmbil(t) && t.pic === me && !!t.due && !!pemberiTask(t, indeks(data)) && !panjangMenunggu(data, t.id);
  /* Yang menjawab: pemberi yang dituju, atau Manager. Pengajuan untuk task hasil permintaan ke DAE hanya
     dijawab pemberi yang dituju (pengirim permintaan): Manager hanya mengawasi. */
  const bolehJawabPanjang = (x, me) => !!x && x.status === 'menunggu' && ORANG_PER_ID.has(me) && (x.ke === me || (orang(me).peran === 'manager' && !x.permintaanDae)) && x.dari !== me;
  const isoSah = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(keTanggal(s).getTime());
  function ajukanPerpanjangan(data, t, f, me, waktu, hariIni) {
    if (!t || t.pic !== me) throw new Error('Perpanjangan tenggat diajukan PIC task-nya.');
    if (!aktif(t)) throw new Error('Task ini sudah selesai.');
    if (!t.due) throw new Error('Task ini belum punya tenggat.');
    if (panjangMenunggu(data, t.id)) throw new Error('Masih ada pengajuan perpanjangan yang menunggu jawaban.');
    const ke = pemberiTask(t, indeks(data));
    if (!ke) throw new Error(t.permintaanDae ? 'Belum ada pengirim permintaan atau anggota aktif tim peminta yang bisa memutuskan perpanjangan ini.' : 'Task ini tak punya pemberi untuk dimintai perpanjangan.');
    const due = teks(f.due);
    if (!isoSah(due)) throw new Error('Pilih tanggal tenggat baru.');
    if (due <= t.due) throw new Error('Tenggat baru harus sesudah tenggat sekarang.');
    wajibHariKerja(due);
    if (hariIni && due < hariIni) throw new Error('Tenggat baru sudah lewat.');
    const alasan = teks(f.alasan);
    if (alasan.length < 3) throw new Error('Tulis alasannya, supaya pemberi task bisa memutuskan.');
    if (alasan.length > 1000) throw new Error('Alasan paling panjang 1.000 huruf.');
    const daftar = daftarPanjang(data);
    const x = {
      id: 'PJG-' + String(nomorBerikut(daftar, 'PJG', data)).padStart(3, '0'), task: t.id, dari: me, ke, dueLama: t.due, dueBaru: due,
      alasan, status: 'menunggu', catatan: '', oleh: '', dueJadi: '', permintaanDae: t.permintaanDae || '', createdAt: waktu, jawabAt: 0, updatedAt: waktu,
    };
    daftar.unshift(x);
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Mengajukan perpanjangan tenggat ${t.due} → ${due} ke ${orang(ke).pendek}: ${alasan}`, me, waktu);
    return x;
  }
  /* f = { setuju, due (tanggal yang disetujui; bawaannya yang diminta), catatan (wajib bila ditolak) }.
     Sejak 2.60.1 (laporan user) tanggalnya dibandingkan dengan tenggat lama di pengajuan, bukan
     tenggat task sekarang, yang bisa sudah diubah selama pengajuan menunggu. Tanggal hari ini boleh;
     yang sudah lewat tidak. */
  function jawabPerpanjangan(data, x, f, me, waktu, hariIni) {
    if (!bolehJawabPanjang(x, me)) throw new Error('Pengajuan ini sudah dijawab, atau bukan untuk Anda.');
    const t = data.tasks.find(y => y.id === x.task);
    if (!t) throw new Error(`Task ${x.task} tidak ditemukan.`);
    const catatan = teks(f.catatan);
    if (catatan.length > 1000) throw new Error('Catatan paling panjang 1.000 huruf.');
    if (!f.setuju) {
      if (catatan.length < 3) throw new Error('Tulis alasan penolakannya, supaya PIC tahu langkah berikutnya.');
      Object.assign(x, { status: 'ditolak', catatan, oleh: me, jawabAt: waktu, updatedAt: waktu });
      catatLog(data, 'update', `${t.id} · ${t.title}`, `Perpanjangan tenggat ke ${x.dueBaru} ditolak ${orang(me).pendek}: ${catatan}`, me, waktu);
      return x;
    }
    const due = teks(f.due) || x.dueBaru;
    if (!isoSah(due)) throw new Error('Pilih tanggal tenggat yang disetujui.');
    const lama = x.dueLama || t.due;
    if (lama && due <= lama) throw new Error('Tenggat yang disetujui harus sesudah tenggat lama.');
    if (hariIni && due < hariIni) throw new Error('Tenggat yang disetujui sudah lewat. Pilih hari ini atau sesudahnya.');
    wajibHariKerja(due);
    Object.assign(x, { status: 'disetujui', catatan, oleh: me, dueJadi: due, jawabAt: waktu, updatedAt: waktu });
    t.due = due;
    t.updatedAt = waktu;
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Tenggat diperpanjang ${x.dueLama} → ${due}, disetujui ${orang(me).pendek}`, me, waktu);
    return x;
  }
  function batalkanPerpanjangan(data, x, me, waktu) {
    if (!x || x.status !== 'menunggu' || x.dari !== me) throw new Error('Hanya pengaju yang membatalkan, selama belum dijawab.');
    Object.assign(x, { status: 'batal', updatedAt: waktu });
    const t = data.tasks.find(y => y.id === x.task);
    if (t) catatLog(data, 'update', `${t.id} · ${t.title}`, 'Pengajuan perpanjangan tenggat dibatalkan', me, waktu);
    return x;
  }
  /* Pengajuan yang menunggu jawaban `me` (pemberi task; Manager melihat yang ditujukan kepadanya). */
  const panjangMasuk = (data, me) => (data.perpanjangan || []).filter(x => x.status === 'menunggu' && x.ke === me && x.dari !== me);

  /* ---------- Pulihkan task yang terhapus (2.44.0, permintaan user) ----------
     Task yang terhapus, sendiri atau bersama proyeknya, dikembalikan dengan ID yang sama, supaya
     percakapannya di Komunikasi tersambung lagi. f.asal = isi terakhirnya sebelum dihapus; di data
     real server mengisinya sendiri dari riwayat (api/_real.js taskTerhapus), apa pun yang dikirim
     browser. Dipulihkan sebagai task rutin di luar proyek (proyeknya bisa sudah tak ada), boleh
     langsung ditempel ke inisiatif supaya pembaruannya tampil di sana. Ceklis, output, bukti,
     komentar, dan riwayat tinjauannya ikut; yang sedang ditinjau kembali Dikerjakan, karena task
     rutin tak ditinjau. f = { task, asal, inisiatif, due }.
     Pengecualian (2.46.0): task hasil permintaan ke tim DAE tetap tertaut ke permintaannya, tetap
     di sebuah inisiatif (bawaannya yang lama), tetap wajib ditinjau pengirim (yang sedang ditinjau
     tetap Ditinjau), dan permintaannya disejajarkan kembali (Diterima lagi bila tadi menunggu).
     Ditolak bila permintaannya sudah punya task lain atau sudah ditolak (alasanTakBisaPulihMintaDae). */
  function pulihkanTask(data, f, me, waktu) {
    wajibIzin(me, 'task.pulihkan');
    const id = teks(f.task);
    if (!/^PRD-\d+$/.test(id)) throw new Error('ID task tidak valid.');
    const a = f.asal;
    if (!a || typeof a !== 'object' || a.id !== id) throw new Error(`Isi ${id} tidak ditemukan di riwayat task yang terhapus.`);
    if (data.tasks.some(t => t.id === id)) throw new Error(`${id} masih ada, jadi tak perlu dipulihkan.`);
    const idMinta = teks(a.permintaanDae);
    const m = idMinta ? cariMintaDae(data, idMinta) : null;
    if (idMinta) {
      const alasan = alasanTakBisaPulihMintaDae(m, id);
      if (alasan) throw new Error(alasan);
    }
    const kembaliTerima = !!m && bukaMintaDae(m);
    let ini;
    if (mintaKeDae(m)) {
      ini = cariInisiatif(data, teks(f.inisiatif) || teks(a.inisiatif));
      if (!ini) throw new Error('Task dari permintaan ke tim DAE harus kembali ke sebuah inisiatif. Pilih inisiatif tujuannya.');
      if (ini.status === 'selesai') throw new Error(`Inisiatif ${ini.nama} sudah selesai. Pilih inisiatif yang aktif.`);
    } else ini = inisiatifUntukTask(data, f.inisiatif, null, me);
    const due = teks(f.due) || teks(a.due);
    if (due && !isoSah(due)) throw new Error('Tanggal tenggat tidak valid.');
    wajibHariKerja(due, a.due);
    const daftar = x => (Array.isArray(x) ? x : []);
    const ada = new Set(data.tasks.map(t => t.id));
    // Task hasil permintaan tetap Ditinjau bila tadi ditinjau; yang Selesai tak mungkin bila permintaannya masih terbuka.
    let status = ['Selesai', 'Antre', ...(m ? ['Ditinjau'] : [])].includes(a.status) ? a.status : 'Dikerjakan';
    if (kembaliTerima && status === 'Selesai') status = 'Dikerjakan';
    const asalProyek = teks(a.project);
    const t = {
      ...a,
      project: '', lane: 'rutin', stage: '', sub: '', cycle: 1, induk: '', tunggu: [], lepasFase: false, diminta: '',
      // Tautan ke permintaan ke tim DAE dipertahankan (2.46.0), dibaca dari permintaannya, bukan dari isi lama.
      permintaanDae: m ? m.id : '', peminta: m ? m.dari : '',
      kategori: ini ? ini.nama : teks(a.kategori) || 'Umum', inisiatif: ini ? ini.id : '',
      title: teks(a.title) || id, pic: teks(a.pic) || me, assignedBy: teks(a.assignedBy) || me,
      support: daftar(a.support).filter(x => x !== a.pic), deps: daftar(a.deps).filter(x => ada.has(x)),
      due, status, tertahan: status !== 'Selesai' && !!a.tertahan, alasanTertahan: status !== 'Selesai' && a.tertahan ? teks(a.alasanTertahan) : '',
      selesaiAt: status === 'Selesai' ? Number(a.selesaiAt) || waktu : 0, createdAt: Number(a.createdAt) || waktu, updatedAt: waktu,
      subtasks: daftar(a.subtasks), comments: daftar(a.comments), tinjauan: daftar(a.tinjauan), evidence: daftar(a.evidence),
    };
    if (status !== 'Selesai') delete t.selesaiKerja;
    data.tasks.unshift(t);
    catatLog(data, 'create', `${t.id} · ${t.title}`,
      `Dipulihkan sebagai task rutin${asalProyek ? ` (sebelumnya di proyek ${asalProyek})` : ''}${ini ? ` · inisiatif ${ini.nama}` : ''}${m ? ` · tetap tertaut ke permintaan ${m.id}` : ''}`, me, waktu);
    if (m) tautkanUlangMintaDae(data, m, t, kembaliTerima, me, waktu);
    return t;
  }

  /* ---------- Duplikat rancangan paket dan proyek (2.30.0, permintaan user) ----------
     Untuk pekerjaan yang berulang. Paket: isi produk, target, catatan per kategori, dan
     tautannya disalin dengan ID baru; jadwal pendaftaran dikosongkan, tak dibagikan ke Lintas
     Divisi, dan angka "sudah ada" kembali 0 kecuali dipilih ikut. Setoran dan proyek yang
     tertaut tak ikut. */
  function duplikatPaket(data, p, f, me, waktu) {
    wajibIzin(me, 'paket.buat');
    const namaPaket = teks(f.namaPaket) || `${p.namaPaket || p.id} (salinan)`;
    const salin = JSON.parse(JSON.stringify(p));
    const baru = {
      ...salin,
      id: 'PKG-' + String(nomorBerikut(data.packages, 'PKG', data)).padStart(3, '0'),
      namaPaket, mirror: false, daftarBuka: '', daftarTutup: '', updatedBy: me, updatedAt: waktu,
      items: (salin.items || []).map((it, i) => ({ ...it, id: `i${waktu}-${i}`, urutan: i + 1, awal: f.bawaAwal ? angkaPositif(it.awal) : 0 })),
      links: (salin.links || []).map((l, i) => ({ ...l, id: `pl${waktu}-${i}`, urutan: i + 1 })),
    };
    if ('arsip' in baru) baru.arsip = false;
    data.packages.unshift(baru);
    catatLog(data, 'create', `${baru.id} · ${baru.namaPaket}`, `Rancangan paket diduplikat dari ${p.id}`, me, waktu);
    return baru;
  }
  /* Proyek: nama, platform, dan tujuan, ditambah (bila dipilih) task siklus aktifnya sebagai
     rencana baru di siklus 1 — judul, sub-stage, PIC, prioritas, keterangan, ceklis (belum
     dicentang), task turunan, dan urutan tunggu ikut; status, output, bukti, tinjauan, komentar,
     dan setoran tidak. Tenggat digeser ke hari ini dengan jarak yang sama dari awal proyek
     asalnya, atau dikosongkan. PIC yang sudah nonaktif diganti Lead tim pemilik sub-stage-nya.
     Proyek baru tak tertaut ke paket. */
  function duplikatProyek(data, p, f, me, waktu, hariIni) {
    const umumKah = proyekUmum(p);
    wajibIzin(me, umumKah ? 'proyek.buatUmum' : 'proyek.buat');
    // Proyek umum (2.51.0): tim, Lead, dan tahapnya ikut (ID tahap sama, jadi task tetap di tahapnya).
    const baru = umumKah
      ? proyekUmumBaru(data, { name: teks(f.name) || `${p.name} (salinan)`, platform: p.platform, goal: p.goal, tim: p.timProyek, timPemilik: timPemilikUmum(p), lead: p.lead, tahap: p.tahapUmum, tenggat: '' }, me, waktu)
      : proyekBaru(data, { name: teks(f.name) || `${p.name} (salinan)`, platform: p.platform, goal: p.goal }, me, waktu);
    if (p.ketat) baru.ketat = true;   // urutan ADDIE ketat ikut tersalin (2.43.0)
    const tasks = [];
    if (f.tasks !== false) {
      const asal = umumKah ? data.tasks.filter(t => t.project === p.id) : tugasSiklus(data, p);
      const dasar = asal.map(t => t.start || isoHari(t.createdAt)).filter(Boolean).sort()[0] || hariIni;
      const peta = new Map();
      // Yang paling lama lebih dulu, lalu ditaruh di depan: urutannya sama dengan proyek asalnya.
      for (const t of asal.slice().reverse()) {
        const pic = ORANG_PER_ID.has(t.pic) ? t.pic : leadSub(t.sub) || (umumKah && (TIM[timPemilikUmum(p)] || {}).lead) || MANAGER;
        const x = {
          id: 'PRD-' + String(nomorBerikut(data.tasks, 'PRD', data)).padStart(3, '0'),
          project: baru.id, lane: 'proyek', kategori: '', title: t.title, platform: t.platform || baru.platform,
          stage: t.stage, sub: t.sub, detail: t.detail || '', pic, support: [], priority: t.priority || 'Normal',
          // Jaraknya dalam hari kerja, dan hasilnya selalu hari kerja (2.59.0).
          start: hariIni, due: t.due && f.tenggat !== 'kosong' ? tambahHariKerja(hariIni, jarakHariKerja(dasar, t.due)) : '',
          status: 'Antre', tertahan: false, alasanTertahan: '', output: '', deps: [], tunggu: [], lepasFase: !!t.lepasFase,
          notes: '', assignedBy: me, cycle: 1, induk: '', createdAt: waktu, updatedAt: waktu, selesaiAt: 0,
          subtasks: (t.subtasks || []).map((s, i) => ({ id: `s${waktu}-${tasks.length}-${i}`, title: s.title, pic, due: '', done: false, link: s.link || '' })),
          comments: [], tinjauan: [], evidence: [],
        };
        if (umumKah) x.tahapProyek = t.tahapProyek || '';
        if (t.alur) x.alur = { ...t.alur, id: `${t.alur.id}-${baru.id}` };
        data.tasks.unshift(x);
        peta.set(t.id, x);
        tasks.push(x);
      }
      for (const t of asal) {
        const x = peta.get(t.id);
        if (t.induk && peta.has(t.induk)) x.induk = peta.get(t.induk).id;
        x.tunggu = (t.tunggu || []).filter(id => peta.has(id)).map(id => peta.get(id).id);
      }
      // Induk yang sudah punya turunan dan tak menunggu apa pun berjalan, seperti saat dibagi.
      const perId = indeks(data);
      for (const x of tasks) if (!x.induk && anakTask(perId, x.id).length && !depsBelum(x, perId).length) x.status = 'Dikerjakan';
    }
    catatLog(data, 'update', `${baru.id} · ${baru.name}`, `Diduplikat dari ${p.id} · ${p.name}${tasks.length ? ` (${tasks.length} task)` : ''}`, me, waktu);
    return { project: baru, tasks };
  }

  /* Hapus proyek (2.22.0, permintaan user). Hanya Manager, yang juga membuat proyek. Ikut
     terhapus: semua task proyek itu di semua siklus (termasuk turunan, ceklis, komentar,
     tinjauan, dan bukti yang tersimpan di dalam task) dan setoran task-task itu, jadi progres
     paket dari proyek ini hilang dan targetnya terbuka lagi untuk dielaborasi. Riwayat Aktivitas
     tetap, dan pesan Komunikasi tetap tersimpan (tab obrolan hanya bertambah). Arsip tetap jalan
     yang aman untuk proyek yang sudah selesai. */
  function ringkasHapusProyek(data, p) {
    const tasks = data.tasks.filter(t => t.project === p.id);
    const ids = new Set(tasks.map(t => t.id));
    const setoran = (data.setoran || []).filter(s => ids.has(s.task));
    return {
      task: tasks.length, turunan: tasks.filter(t => t.induk).length, terbuka: tasks.filter(aktif).length,
      setoran: setoran.length, paket: [...new Set(setoran.map(s => s.paket))],
      // Pembaruan rutin yang disambungkan (2.45.0) tak ikut terhapus; sambungannya dilepas.
      pembaruan: data.tasks.filter(t => t.pembaruanProyek === p.id).length,
    };
  }
  function hapusProyek(data, p, me, waktu) {
    wajibIzin(me, 'proyek.hapus');
    if (!p || data.projects.indexOf(p) < 0) throw new Error('Proyek tidak ditemukan.');
    const r = ringkasHapusProyek(data, p);
    const diminta = data.tasks.filter(t => t.project === p.id && t.permintaanDae);
    const ids = new Set(data.tasks.filter(t => t.project === p.id).map(t => t.id));
    catatNomor(data, data.projects, 'PRJ');
    catatNomor(data, data.tasks, 'PRD');
    data.projects.splice(data.projects.indexOf(p), 1);
    for (let i = data.tasks.length - 1; i >= 0; i--) if (ids.has(data.tasks[i].id)) data.tasks.splice(i, 1);
    if (data.setoran) for (let i = data.setoran.length - 1; i >= 0; i--) if (ids.has(data.setoran[i].task)) data.setoran.splice(i, 1);
    for (const t of data.tasks) if (t.pembaruanProyek === p.id) { t.pembaruanProyek = ''; t.updatedAt = waktu; }
    catatLog(data, 'delete', `${p.id} · ${p.name}`, `Proyek dihapus beserta ${r.task} task${r.setoran ? ` dan ${r.setoran} setoran paket` : ''}${r.pembaruan ? `; ${r.pembaruan} pembaruan rutin dilepas` : ''}`, me, waktu);
    // Permintaan antartim yang task-nya ikut terhapus kembali menunggu (2.67.0).
    for (const t of diminta) kembalikanMintaDae(data, t, me, waktu);
    return { proyek: p.id, ...r };
  }

  /* Hapus task (2.23.0, permintaan user): satu atau banyak sekaligus, mis. dipilih di tab tim
     proyek. Yang boleh: Manager; Lead untuk task yang boleh ia ubah dan semua task di tab timnya;
     staff hanya task yang ia buat untuk dirinya sendiri. Task turunan ikut terhapus bersama
     induknya, setorannya ikut hilang (progres paket turun), dan rujukan di task lain (deps,
     tunggu) dibersihkan. Riwayat Aktivitas mencatat tiap task yang dipilih. */
  const MAKS_HAPUS_TASK = 500;
  function bolehHapusTask(t, me, perId) {
    if (!t) return false;
    const r = orang(me).peran;
    if (izin(me, 'task.hapusSemua') || bolehUbahTask(t, me)) return true;
    if (r !== 'lead' || !t.project) return false;
    const tim = TIM[timJalur(t, perId)];
    return !!tim && tim.lead === me;
  }
  /* Yang akan hilang bila task-task ini dihapus (untuk jendela konfirmasi). */
  function ringkasHapusTask(data, ids) {
    const perId = indeks(data);
    const pilih = [...new Set(ids || [])].map(id => perId.get(id)).filter(Boolean);
    const dipilih = new Set(pilih.map(t => t.id));
    const turunan = data.tasks.filter(t => t.induk && dipilih.has(t.induk) && !dipilih.has(t.id));
    const semua = [...pilih, ...turunan];
    const idSemua = new Set(semua.map(t => t.id));
    return {
      tasks: semua, dipilih: pilih.length, turunan: turunan.length, selesai: semua.filter(selesai).length,
      setoran: (data.setoran || []).filter(s => idSemua.has(s.task)).length,
    };
  }
  function hapusTask(data, ids, me, waktu) {
    const daftar = [...new Set((Array.isArray(ids) ? ids : [ids]).map(teks).filter(Boolean))];
    if (!daftar.length) throw new Error('Pilih dulu task yang dihapus.');
    if (daftar.length > MAKS_HAPUS_TASK) throw new Error(`Paling banyak ${MAKS_HAPUS_TASK} task sekali hapus.`);
    const perId = indeks(data);
    // Yang sudah dihapus orang lain lebih dulu dilewati; sisanya harus boleh semua.
    const ada = daftar.filter(id => perId.has(id));
    if (!ada.length) throw new Error('Task yang dipilih sudah tidak ada.');
    const tolak = ada.map(id => perId.get(id)).filter(t => !bolehHapusTask(t, me, perId));
    if (tolak.length) {
      throw new Error(`Anda tak boleh menghapus ${tolak.map(t => t.id).join(', ')}: hanya Manager, Lead tim pemiliknya, atau staff yang membuatnya untuk dirinya sendiri.`);
    }
    const r = ringkasHapusTask(data, ada);
    const idSemua = new Set(r.tasks.map(t => t.id));
    catatNomor(data, data.tasks, 'PRD');
    for (let i = data.tasks.length - 1; i >= 0; i--) if (idSemua.has(data.tasks[i].id)) data.tasks.splice(i, 1);
    if (data.setoran) for (let i = data.setoran.length - 1; i >= 0; i--) if (idSemua.has(data.setoran[i].task)) data.setoran.splice(i, 1);
    for (const t of data.tasks) {
      if ((t.deps || []).some(id => idSemua.has(id))) t.deps = t.deps.filter(id => !idSemua.has(id));
      if ((t.tunggu || []).some(id => idSemua.has(id))) t.tunggu = t.tunggu.filter(id => !idSemua.has(id));
    }
    for (const t of r.tasks.filter(x => !x.induk || !idSemua.has(x.induk))) {
      const anak = r.tasks.filter(x => x.induk === t.id).length;
      catatLog(data, 'delete', `${t.id} · ${t.title}`, `Task dihapus${anak ? ` beserta ${anak} task turunan` : ''}`, me, waktu);
    }
    // Permintaan ke tim DAE yang task-nya terhapus kembali menunggu, supaya bisa diterima lagi (2.46.0).
    for (const t of r.tasks) if (t.permintaanDae) kembalikanMintaDae(data, t, me, waktu);
    return { task: r.tasks.length, dipilih: r.dipilih, turunan: r.turunan, setoran: r.setoran };
  }

  /* ---------- Rancangan paket → proyek ---------- */

  const fmtJumlah = n => (Number.isInteger(n) ? String(n) : String(n).replace('.', ','));

  /* Alur langkah per jenis target (PRD v3, "Alur langkah per jenis item paket"). Tanda
     ":capaian" = langkah yang menaikkan progres batch. Alur Dibimbing dan Live Class tak
     tercantum di PRD; yang di sini usulan dan bisa diubah. */
  const ALUR_PAKET = {
    Tryout: ['DV1', 'E1:konten', 'DV8:input', 'I1', 'E4', 'E5', 'E6', 'E7:qc', 'I4:tayang'],
    Latsol: ['DV1', 'E1:konten', 'DV8:input', 'I1', 'E4', 'E5', 'E6:qc', 'I4:tayang'],
    Drilling: ['DV1', 'E1:konten', 'DV8:input', 'I1', 'E4', 'E5', 'E6:qc', 'I4:tayang'],
    Materi: ['DV3', 'E2:konten', 'DV8:input', 'I2', 'E5:qc', 'I4:tayang'],
    Dibimbing: ['D5:konten', 'I3:input', 'E5:qc', 'I4:tayang'],
    'Live Class': ['I6:konten', 'I7:tayang'],
  };
  const langkahAlur = kategori => (ALUR_PAKET[kategori] || ALUR_PAKET.Latsol).map(x => {
    const [kode, capaian = ''] = x.split(':');
    return { kode, capaian };
  });

  /* ---------- Hasil elaborasi mengikuti rancangan paket (2.59.1, keluhan user) ----------
     Sampai 2.59.0, mengubah nama atau jumlah target sesudah dielaborasi tak menyentuh hasilnya:
     judul task tetap nama lama ("Latsol Tingkat A — 5 Paket" padahal targetnya sudah "Tingkat B"),
     dan jumlah batch tetap angka lama. Orang lalu menghapus dan menyetor ulang setorannya satu per
     satu; setoran manual itu tanpa batch, sehingga satu batch terhitung dua kali (mis. 5 + 6 dari
     target 5). Kini label batch dan baris targetnya satu rumus (labelBatch, barisTargetBatch), batch
     sebuah langkah bisa ditelusuri dari urutan langkahnya (batchLangkah), dan simpanPaket ikut
     memperbarui batch yang targetnya diubah (rencanaSinkronPaket). */
  const labelBatch = (it, jumlah) => `${it.kategori} ${it.nama || 'Tanpa nama'} — ${fmtJumlah(jumlah)} ${it.satuan || 'Paket'}`;
  const barisTargetBatch = (p, it, jumlah) => `Target paket ${p.id} · ${it.kategori}${it.grup ? ' / ' + it.grup : ''} · ${it.nama}: ${fmtJumlah(jumlah)} ${it.satuan || 'Paket'}.`;
  /* Keterangan langkah hasil elaborasi diawali "Langkah i dari n: …". */
  const POLA_LANGKAH = /^Langkah (\d+) dari (\d+): /;
  /* Batch hasil elaborasi sebuah task: 'B-' + ID langkah pertamanya (sama dengan yang dipasang
     elaborasiPaket). Ditelusuri mundur lewat langkah sebelumnya (deps[0], proyek yang sama) sampai
     langkah pertama, yang keterangannya masih "Langkah 1 dari n". Keterangan langkah lain boleh
     sudah disunting orang. '' bila bukan langkah elaborasi. */
  function batchLangkah(t, perId) {
    let x = t;
    const lewat = new Set();
    while (x && !lewat.has(x.id) && lewat.size < 40) {
      lewat.add(x.id);
      const dulu = perId.get((x.deps || [])[0]);
      if (!dulu || dulu.project !== x.project) break;
      x = dulu;
    }
    const m = x ? POLA_LANGKAH.exec(String(x.detail || '')) : null;
    return m && m[1] === '1' ? 'B-' + x.id : '';
  }
  /* Task sebuah batch: langkah-langkahnya, beserta task turunannya (bertingkat). */
  function taskBatch(data, batch, perId) {
    const pertama = perId.get(String(batch).replace(/^B-/, ''));
    if (!pertama) return [];
    const langkah = data.tasks.filter(t => t.project === pertama.project && batchLangkah(t, perId) === batch);
    const ada = new Set(langkah.map(t => t.id));
    const hasil = langkah.slice();
    for (let i = 0; i < hasil.length; i++) {
      for (const t of data.tasks) if (t.induk === hasil[i].id && !ada.has(t.id)) { ada.add(t.id); hasil.push(t); }
    }
    return hasil;
  }
  /* Item paket yang sudah dibersihkan, seperti di simpanPaket (dipakai juga untuk pratinjau). */
  function bersihItemPaket(daftar, waktu) {
    const kategori = new Set(KATEGORI_SEMUA.map(([l]) => l));
    return (daftar || []).map((it, i) => ({
      id: teks(it.id) || `i${waktu}-${i}`, urutan: i + 1,
      kategori: kategori.has(it.kategori) ? it.kategori : KATEGORI_PAKET[0][0], grup: teks(it.grup), nama: teks(it.nama),
      target: angkaPositif(it.target), satuan: teks(it.satuan) || 'Paket', awal: angkaPositif(it.awal), catatan: teks(it.catatan),
    })).filter(it => it.nama || it.target || it.awal);
  }
  /* Batch hasil elaborasi yang ikut berubah bila target paket p diganti itemsBaru (sebelum
     diterapkan). Per target yang tetap ada (ID sama) dan punya batch elaborasi:
     - label (kategori, nama, satuan) dan baris target (juga grup) mengikuti isian baru;
     - jumlahnya mengikuti target baru hanya bila target itu satu batch saja, batch itu dulu
       mencakup seluruh target, dan belum tayang. Selain itu jumlahnya tetap; kekurangan atau
       kelebihannya terlihat di progres paket, seperti biasa.
     Hasil: [{ item, batch, jumlahLama, jumlahBaru, labelLama, labelBaru, barisLama, barisBaru, tasks }]. */
  function rencanaSinkronPaket(data, p, itemsBaru, perId = indeks(data)) {
    const lama = new Map((p.items || []).map(it => [it.id, it]));
    const kontrib = setoranPaket(data, p, perId);
    const rencana = [];
    for (const baru of itemsBaru || []) {
      const it = lama.get(baru.id);
      if (!it) continue;
      const semua = batchSetoran(kontrib.get(it.id) || []);
      const elab = semua.filter(b => String(b.kunci).startsWith('B-'));
      if (!elab.length) continue;
      const bukaLama = (Number(it.target) || 0) - (Number(it.awal) || 0);
      const bukaBaru = (Number(baru.target) || 0) - (Number(baru.awal) || 0);
      const ikutTarget = semua.length === 1 && elab[0].capai !== 'tayang' && elab[0].jumlah === bukaLama && bukaBaru > 0;
      for (const b of elab) {
        const jumlahBaru = ikutTarget ? bukaBaru : b.jumlah;
        const x = {
          item: it.id, batch: b.kunci, jumlahLama: b.jumlah, jumlahBaru,
          labelLama: labelBatch(it, b.jumlah), labelBaru: labelBatch(baru, jumlahBaru),
          barisLama: barisTargetBatch(p, it, b.jumlah), barisBaru: barisTargetBatch(p, baru, jumlahBaru),
        };
        if (x.labelLama === x.labelBaru && x.barisLama === x.barisBaru && x.jumlahLama === x.jumlahBaru) continue;
        rencana.push({ ...x, tasks: taskBatch(data, b.kunci, perId) });
      }
    }
    return rencana;
  }

  /* Proyek yang mengerjakan sebuah paket: ditautkan langsung, atau punya task yang menyetor ke sana. */
  function proyekPengisi(data, paketId) {
    const lewatSetoran = new Set((data.setoran || []).filter(s => s.paket === paketId)
      .map(s => (data.tasks.find(t => t.id === s.task) || {}).project).filter(Boolean));
    return data.projects.filter(p => paketTertaut(p).includes(paketId) || lewatSetoran.has(p.id));
  }
  /* Proyek boleh mengisi beberapa paket (2.61.0, permintaan user). paket = paket utamanya (folder
     proyek itu di halaman Proyek), paketLain = paket lain yang ikut diisinya. Hasil kerja yang disetor
     ke beberapa paket dihitung penuh di setiap paket (keputusan user). */
  const paketTertaut = proj => (proj ? [...new Set([proj.paket, ...(Array.isArray(proj.paketLain) ? proj.paketLain : [])].filter(Boolean))] : []);
  /* Paket yang dikerjakan sebuah proyek: yang tertaut, lalu yang hanya lewat setoran task-nya;
     paket utamanya lebih dulu. */
  function paketProyek(data, proj) {
    const milik = new Set(data.tasks.filter(t => t.project === proj.id).map(t => t.id));
    const id = new Set([...paketTertaut(proj), ...(data.setoran || []).filter(s => milik.has(s.task)).map(s => s.paket)]);
    return data.packages.filter(p => id.has(p.id)).sort((a, b) => (b.id === proj.paket) - (a.id === proj.paket));
  }
  /* Folder proyek di halaman Proyek: paket utamanya, atau paket pertama yang diisinya ('' = tanpa paket). */
  const paketUtamaProyek = (data, proj) => proj.paket || (paketProyek(data, proj)[0] || {}).id || '';

  /* Rancangan paket → proyek (PRD "Buat / hubungkan Project"). Setiap target terpilih yang
     masih terbuka menjadi satu BATCH: rangkaian task sesuai alur jenisnya, berurutan
     dalam satu alur dan diserahkan ke Lead tim pemilik sub-stage-nya. Langkah
     bertanda capaian membawa setoran, sehingga progres paket naik per tahap begitu
     langkahnya lolos gate.
       f.proyek   kosong = proyek baru (f.name), atau ID proyek yang sudah ada
       f.mode     'alur' (bawaan) atau 'satu' = satu task produksi per target
       f.langkah  { kategori: [kode, …] } — langkah yang dicoret tidak dibuat
       f.jumlah   { idTarget: n } — mis. target 10 tapi proyek ini cukup 5; sisanya tetap
                  terbuka untuk elaborasi berikutnya */
  function elaborasiPaket(data, p, f, me, waktu, hariIni) {
    wajibIzin(me, 'paket.elaborasi');
    wajibHariKerja(f.due);   // sebelum proyeknya dibuat
    mulaiRencana(f, hariIni);
    let proj = null;
    if (teks(f.proyek)) {
      proj = data.projects.find(x => x.id === f.proyek);
      if (!proj || proj.arsip) throw new Error('Proyek tujuan tidak ditemukan atau sudah diarsipkan.');
    }
    const pilih = new Set(f.items || []);
    if (!pilih.size) throw new Error('Centang dulu target yang dikerjakan proyek ini.');
    const kontrib = setoranPaket(data, p);
    const minta = f.jumlah || {};
    const terbuka = (p.items || []).filter(it => pilih.has(it.id)).map(it => {
      const sisa = sisaTerbuka(it, kontrib.get(it.id) || []);
      const isian = minta[it.id];
      const jumlah = isian === undefined || isian === null || String(isian).trim() === '' ? sisa : angkaPositif(isian);
      if (jumlah > sisa) {
        throw new Error(`${it.kategori} · ${it.nama}: ${fmtJumlah(jumlah)} melebihi sisa yang belum ditangani (${fmtJumlah(sisa)} ${it.satuan || 'Paket'}).`);
      }
      return { it, jumlah };
    }).filter(x => x.jumlah > 0);
    if (!terbuka.length) throw new Error('Tidak ada target terbuka yang dipilih. Target terpilih sudah terpenuhi atau sedang digarap.');

    const mode = f.mode === 'satu' ? 'satu' : 'alur';
    const pilihLangkah = f.langkah || {};
    const rencana = terbuka.map(({ it, jumlah }) => {
      let langkah = langkahAlur(it.kategori);
      if (mode === 'satu') langkah = [{ kode: langkah[0].kode, capaian: 'tayang' }];
      else if (pilihLangkah[it.kategori]) {
        const boleh = new Set(pilihLangkah[it.kategori]);
        langkah = langkah.filter(l => boleh.has(l.kode));
        if (!langkah.length) throw new Error(`Pilih minimal satu langkah untuk ${it.kategori}.`);
      }
      // Langkah terakhir yang tersisa selalu menandai "tayang", supaya batch bisa terpenuhi penuh.
      if (!langkah.some(l => l.capaian === 'tayang')) langkah[langkah.length - 1] = { ...langkah[langkah.length - 1], capaian: 'tayang' };
      return { it, jumlah, langkah };
    });

    // Paket boleh beberapa platform (2.18.0); proyek dan task tetap satu: yang dipilih di form, atau yang pertama.
    const platformP = platformPaket(p);
    const platform = platformP.includes(teks(f.platform)) ? teks(f.platform) : platformP[0] || '';
    if (!proj) {
      const judul = p.namaPaket || p.program || p.id;
      proj = {
        id: 'PRJ-' + nomorBerikut(data.projects, 'PRJ', data), name: teks(f.name) || `Produksi ${judul}`, platform: platform || 'All Platform',
        stage: 'A', cycle: 1, decision: 'Build', goal: teks(f.goal) || `Memenuhi target rancangan paket ${p.id} · ${judul}.`,
        lead: '', arsip: false, paket: p.id, history: [],
      };
      data.projects.unshift(proj);
      catatLog(data, 'create', `${proj.id} · ${proj.name}`, `Proyek dari rancangan paket ${p.id}`, me, waktu);
    }
    // Elaborasi paket lain ke proyek yang sudah ada: proyek itu kini juga mengisi paket ini (2.61.0).
    if (!proj.paket) proj.paket = p.id;
    else if (proj.paket !== p.id && !(proj.paketLain || []).includes(p.id)) proj.paketLain = [...(proj.paketLain || []), p.id];

    data.setoran = data.setoran || [];
    const tasks = [];
    for (const { it, jumlah, langkah } of rencana) {
      const batch = labelBatch(it, jumlah);
      let idBatch = '';   // = 'B-' + ID task langkah pertamanya, jadi pasti unik
      const batchIni = [];
      let sebelumnya = '';
      langkah.forEach((l, i) => {
        const sub = subTahap(l.kode);
        const t = taskBaru(data, {
          title: `${l.kode} · ${batch}`, project: proj.id, sub: l.kode, pic: leadSub(l.kode) || me, start: teks(f.start), due: teks(f.due),
          priority: 'Normal', platform: platform || proj.platform, deps: sebelumnya ? [sebelumnya] : [],
          detail: [`Langkah ${i + 1} dari ${langkah.length}: ${sub.kode} · ${sub.nama}.`,
            barisTargetBatch(p, it, jumlah),
            !l.capaian ? '' : langkah.filter(x => x.capaian === l.capaian).length > 1
              ? `Batch ini menjadi "${namaCapaian(l.capaian)}" di progres paket setelah semua langkah bertanda itu disetujui: ${langkah.filter(x => x.capaian === l.capaian).map(x => x.kode).join(', ')}.`
              : `Saat langkah ini disetujui, batch ini menjadi "${namaCapaian(l.capaian)}" di progres paket.`,
            it.catatan].filter(Boolean).join('\n'),
        }, me, waktu, hariIni);
        if (!idBatch) idBatch = 'B-' + t.id;
        if (l.capaian) data.setoran.push({ id: `st-${t.id}-${it.id}`, paket: p.id, item: it.id, task: t.id, jumlah, tahap: l.capaian, batch: idBatch, catatan: '' });
        sebelumnya = t.id;
        tasks.push(t);
        batchIni.push(t);
      });
      /* Tiap batch jadi satu alur (2.69.0, permintaan Manager): urutannya penunjuk giliran seperti
         Task Collaboration v1; hanya input ke SIADU yang terkunci sampai QC kontennya disetujui. */
      const idAlur = `A-${batchIni[0].id}-${waktu.toString(36)}`;
      batchIni.forEach((t, i) => { t.alur = { id: idAlur, nama: batch, urut: i + 1 }; });
    }
    segarkanTahap(data);
    return { project: proj, tasks };
  }

  /* ---------- Alur kerja (bentuk Task Collaboration v1) ----------
     Satu alur = satu kartu berisi langkah berurutan dan task di luar urutan. Penandanya t.alur =
     { id, nama, urut, buka }: urut 0 = di luar urutan, urut sama = berjalan bersamaan. Urutan hanya
     penunjuk giliran: langkah berikutnya boleh mendahului, dengan tanda. Yang mengunci cuma input
     (DV8) menunggu QC kontennya (kunciInput), dan buka = kunci itu dilepas untuk alur ini.
     Tersimpan di jurnal data real dan _payload MySQL, tanpa kolom baru (seperti penugasan).
     Task lama tanpa penanda tetap dirangkai dari deps dan tunggu-nya. lepas = task tanpa alur. */
  const TERBUKA_ALUR = ['giliran', 'jalan', 'tinjau', 'tahan'];
  function alurKerja(tasks, perId, hariIni) {
    const ada = new Map(tasks.filter(t => !t.induk).map(t => [t.id, t]));
    const sambung = t => [...new Set([...(t.deps || []), ...(t.tunggu || [])])].map(id => ada.get(id)).filter(x => x && !x.alur && x.project === t.project);
    const wakil = new Map([...ada.keys()].map(id => [id, id]));
    const akar = id => { while (wakil.get(id) !== id) id = wakil.get(id); return id; };
    for (const t of ada.values()) if (!t.alur) for (const x of sambung(t)) wakil.set(akar(t.id), akar(x.id));
    const grup = new Map();
    for (const t of ada.values()) { const k = t.alur ? 'alur:' + t.alur.id : akar(t.id); if (!grup.has(k)) grup.set(k, []); grup.get(k).push(t); }
    const dalam = new Map();
    const tingkat = (t, jalan = new Set()) => {
      if (t.alur) return t.alur.urut;
      if (dalam.has(t.id)) return dalam.get(t.id);
      if (jalan.has(t.id)) return 1;
      jalan.add(t.id);
      const n = Math.max(0, ...sambung(t).map(x => tingkat(x, jalan))) + 1;
      dalam.set(t.id, n);
      return n;
    };
    const alur = [], lepas = [];
    for (const isi of grup.values()) {
      const tanda = isi[0].alur;
      if (!tanda && isi.length < 2) { lepas.push(isi[0]); continue; }
      isi.sort((x, y) => tingkat(x) - tingkat(y) || x.createdAt - y.createdAt || x.id.localeCompare(y.id, 'id', { numeric: true }));
      const semua = isi.map(t => {
        const urut = tingkat(t);
        const belum = urut ? isi.filter(x => tingkat(x) > 0 && tingkat(x) < urut && masihMenahan({ t: x })) : [];
        const kunci = depsBelum(t, perId).length > 0;
        const keadaan = selesai(t) ? 'selesai' : t.tertahan ? 'tahan' : t.status === 'Ditinjau' ? 'tinjau' : t.status === 'Dikerjakan' ? 'jalan'
          : kunci ? 'kunci' : !urut ? 'bebas' : belum.length ? 'tunggu' : 'giliran';
        return { t, urut, keadaan, dulu: aktif(t) && t.status !== 'Antre' && belum.length > 0, anak: anakTask(perId, t.id) };
      });
      const batch = String(isi[0].title).split(' · ').slice(1).join(' · ');
      alur.push({
        id: tanda ? tanda.id : isi[0].id, tersusun: !!tanda, buka: !!(tanda && tanda.buka), project: isi[0].project,
        judul: tanda ? tanda.nama : batch && isi.every(t => String(t.title).endsWith(batch)) ? batch : isi[0].title,
        langkah: semua.filter(x => x.urut), bebas: semua.filter(x => !x.urut),
        selesai: semua.filter(x => x.keadaan === 'selesai').length, total: semua.length,
        kini: semua.filter(x => TERBUKA_ALUR.includes(x.keadaan)),
        telat: [...isi, ...semua.flatMap(x => x.anak)].filter(t => telat(t, hariIni)).length,
      });
    }
    return { alur: alur.sort((x, y) => (x.selesai === x.total) - (y.selesai === y.total) || y.telat - x.telat || x.judul.localeCompare(y.judul, 'id', { numeric: true })), lepas };
  }

  /* Jenis pekerjaan (sub-stage) dari nama langkah yang diketik bebas; '' = tak yakin, dipilih orang.
     Nama sub-stage sendiri selalu menang, baru kata kuncinya. */
  const KATA_SUB = [
    [/\b(qc|cek|periksa|review)\b/, n => (/\b(siadu|markaz)\b/.test(n) ? 'E4' : /\bandroid\b/.test(n) ? 'E6' : /\bios\b/.test(n) ? 'E7' : /\bweb\b/.test(n) ? 'E5' : /\bvideo\b/.test(n) ? 'E3' : /\b(materi|modul)\b/.test(n) ? 'E2' : 'E1')],
    [/\b(input|siadu|markaz)\b/, 'DV8'], [/\b(mapping|kisi|kurikulum)\b/, 'A4'], [/\briset\b/, 'A2'], [/\bblueprint\b/, 'D2'],
    [/\b(tayang|publikasi|publish|rilis)\b/, 'I4'], [/\b(live ?class)\b/, 'I7'], [/\b(cover|desain|editing|edit|thumbnail)\b/, 'DV5'], [/\b(syuting|rekam|video)\b/, 'DV4'],
    [/\b(materi|modul)\b/, 'DV3'], [/\bgenerator\b/, 'DV2'], [/\bsoal\b/, 'DV1'],
  ];
  function tebakSub(nama) {
    const n = teks(nama).toLowerCase();
    if (!n) return '';
    const hidup = k => { const s = subTahap(k); return s && s.aktif !== false && !s.dihapus ? k : ''; };
    const sama = SUB_TAHAP.find(s => s.tahap !== 'R' && s.nama.toLowerCase() === n);
    if (sama) return hidup(sama.kode);
    const k = KATA_SUB.find(([pola]) => pola.test(n));
    return k ? hidup(typeof k[1] === 'function' ? k[1](n) : k[1]) : '';
  }

  /* Menyusun alur dalam satu form: baru, mengubah yang ada, atau merapikan rangkaian lama. Lead dan
     Manager. f = { id, nama, buka, langkah: [{ task, nama, sub, pic, start, due, posisi }] }, posisi =
     'urut' | 'bareng' (bersamaan dengan langkah di atasnya) | 'bebas'. Langkah yang dikeluarkan tetap
     ada sebagai task biasa. Gagal di satu langkah = tak ada yang berubah. */
  const MAKS_LANGKAH_ALUR = 40;
  const bolehSusunAlur = me => ['manager', 'lead'].includes(orang(me).peran) && ORANG_PER_ID.has(me);
  function simpanAlur(data, p, f, me, waktu, hariIni) {
    if (!bolehSusunAlur(me)) throw new Error('Alur disusun Lead atau Manager.');
    if (!p || p.arsip) throw new Error('Proyek tujuan tidak ditemukan atau sudah diarsipkan.');
    if (proyekUmum(p)) throw new Error('Alur belum tersedia untuk Proyek umum.');
    const nama = teks(f.nama);
    if (!nama) throw new Error('Nama alur wajib diisi.');
    const baris = (Array.isArray(f.langkah) ? f.langkah : []).filter(x => x && (teks(x.task) || teks(x.nama) || teks(x.sub)));
    if (!baris.length) throw new Error('Isi minimal satu langkah.');
    if (baris.length > MAKS_LANGKAH_ALUR) throw new Error(`Paling banyak ${MAKS_LANGKAH_ALUR} langkah dalam satu alur.`);
    const siklus = p.cycle || 1;
    const perId = indeks(data);
    const idLama = teks(f.id);
    const lama = idLama ? data.tasks.filter(t => t.alur && t.alur.id === idLama && t.project === p.id) : [];
    if (idLama && !lama.length) throw new Error('Alur ini sudah tidak ada. Muat ulang halaman.');
    const pakai = baris.map(x => {
      if (!teks(x.task)) return null;
      const t = perId.get(teks(x.task));
      if (!t || t.project !== p.id || (t.cycle || 1) !== siklus || t.induk || (t.alur && t.alur.id !== idLama)) throw new Error(`${teks(x.task)} tidak bisa dimasukkan ke alur ini.`);
      return t;
    });
    if (new Set(pakai.filter(Boolean)).size !== pakai.filter(Boolean).length) throw new Error('Satu task hanya boleh sekali di alur ini.');
    // Semua yang bisa berubah disalin dulu, supaya kegagalan di tengah tak meninggalkan alur setengah jadi.
    const tersentuh = [...new Set([...lama, ...pakai.filter(Boolean)])].map(t => [t, structuredClone(t)]);
    const logLama = data.log.slice();
    const dibuat = [];
    let n = 0;
    try {
      const isi = baris.map((x, i) => {
        n = i + 1;
        const sub = teks(x.sub);
        if (!pakai[i]) {
          if (!subTahap(sub)) throw new Error('pilih jenis pekerjaannya.');
          const t = taskBaru(data, { title: teks(x.nama) || subTahap(sub).nama, project: p.id, sub, pic: teks(x.pic) || leadSub(sub) || me, start: x.start, due: x.due, priority: 'Normal', detail: teks(x.detail) }, me, waktu, hariIni);
          dibuat.push(t);
          return t;
        }
        const t = pakai[i];
        const ubah = {};
        for (const [k, dari] of [['title', 'nama'], ['sub', 'sub'], ['pic', 'pic'], ['start', 'start'], ['due', 'due']]) if (x[dari] !== undefined && teks(x[dari]) !== (t[k] || '')) ubah[k] = x[dari];
        if (Object.keys(ubah).length) ubahTask(data, t, ubah, me, waktu);
        return t;
      });
      n = 0;
      const id = idLama || `A-${isi[0].id}-${waktu.toString(36)}`;
      let urut = 0;
      isi.forEach((t, i) => {
        const posisi = baris[i].posisi;
        if (posisi !== 'bebas' && !(posisi === 'bareng' && urut)) urut++;
        const tanda = { id, nama, urut: posisi === 'bebas' ? 0 : urut, ...(f.buka ? { buka: true } : {}) };
        if (JSON.stringify(tanda) !== JSON.stringify(t.alur)) Object.assign(t, { alur: tanda, updatedAt: waktu });
        // Urutan tunggu lama di dalam alur ini diganti urutan yang tak mengunci.
        const dalam = (t.tunggu || []).filter(x => !isi.some(y => y.id === x));
        if (dalam.length !== (t.tunggu || []).length) t.tunggu = dalam;
      });
      for (const t of lama) if (!isi.includes(t)) { delete t.alur; t.updatedAt = waktu; }
      const peta = indeks(data);
      isi.forEach((t, i) => {
        n = i + 1;
        // Lead boleh memegang QC-nya karena ia membaginya; staff mengerjakan sendiri.
        const salah = aktif(t) && orang(t.pic).peran === 'staff' && !anakTask(peta, t.id).length ? salahQc(t, t.pic, peta) : '';
        if (salah) throw new Error(salah);
      });
      n = 0;
      catatLog(data, idLama ? 'update' : 'create', `${p.id} · ${p.name}`, `Alur "${nama}" ${idLama ? 'diubah' : 'disusun'}: ${isi.length} langkah${dibuat.length ? `, ${dibuat.length} task baru` : ''}${f.buka ? ', input boleh mendahului QC' : ''}`, me, waktu);
      return { id, project: p, tasks: isi };
    } catch (e) {
      for (const t of dibuat) data.tasks.splice(data.tasks.indexOf(t), 1);
      for (const [t, asli] of tersentuh) { for (const k of Object.keys(t)) if (!(k in asli)) delete t[k]; Object.assign(t, asli); }
      data.log.splice(0, data.log.length, ...logLama);
      throw n ? new Error(`Langkah ${n}: ${e.message}`) : e;
    }
  }

  /* Daftar yang hanya memuat task utama: turunan diwakili induknya, kecuali turunan yang dipegang
     `milik` sendiri (lingkup Saya), supaya daftar staff tak kosong. */
  function taskUtama(daftar, perId, milik = '') {
    const out = new Map();
    for (const t of daftar) {
      const x = t.induk && t.pic !== milik ? perId.get(t.induk) || t : t;
      if (!out.has(x.id)) out.set(x.id, x);
    }
    return [...out.values()];
  }

  /* ---------- Libur 2027 ----------
     SKB 3 Menteri No. 1205/3/2 Tahun 2026 (setneg.go.id, 15 September 2026). Idulfitri dan Iduladha
     masih menunggu ketetapan Menteri Agama. Baru ditampilkan; belum mengubah hitungan hari kerja. */
  const LIBUR = new Map([
    ['2027-01-01', 'Tahun Baru 2027'], ['2027-01-05', 'Isra Mikraj'], ['2027-02-06', 'Tahun Baru Imlek'], ['2027-03-08', 'Nyepi'],
    ['2027-03-10', 'Idulfitri'], ['2027-03-11', 'Idulfitri'], ['2027-03-26', 'Wafat Yesus Kristus'], ['2027-03-28', 'Paskah'],
    ['2027-05-01', 'Hari Buruh'], ['2027-05-06', 'Kenaikan Yesus Kristus'], ['2027-05-17', 'Iduladha'], ['2027-05-20', 'Waisak'],
    ['2027-06-01', 'Hari Lahir Pancasila'], ['2027-06-06', 'Tahun Baru Islam'], ['2027-08-15', 'Maulid Nabi'], ['2027-08-17', 'Hari Kemerdekaan'],
    ['2027-12-25', 'Natal'], ['2027-12-26', 'Isra Mikraj'],
  ].map(([d, nama]) => [d, { nama, cuti: false }]).concat([
    ['2027-02-05', 'Imlek'], ['2027-03-09', 'Idulfitri'], ['2027-03-12', 'Idulfitri'], ['2027-03-15', 'Idulfitri'], ['2027-03-25', 'Wafat Yesus Kristus'],
    ['2027-05-18', 'Iduladha'], ['2027-05-19', 'Waisak'], ['2027-12-24', 'Natal'],
  ].map(([d, nama]) => [d, { nama: 'Cuti bersama ' + nama, cuti: true }])));
  const liburPada = iso => LIBUR.get(iso) || null;

  /* ---------- KPI per orang (contoh, menunggu rumus resmi) ----------
     Tiap indikator memakai satu rumus dari RUMUS_KPI atas task yang selesai di periode itu; target
     dan bobotnya bisa diatur. pembilang/penyebut = daftar task-nya, jadi angkanya bisa ditelusuri.
     Capaian dibatasi 120%. Indikator tanpa data tak ikut dihitung. */
  const dikembalikan = t => (t.tinjauan || []).filter(r => r.action === 'Dikembalikan').length;
  const RUMUS_KPI = {
    jumlah: { nama: 'Task selesai', rumus: 'jumlah task yang selesai', satuan: 'task', hitung: b => ({ ada: b, dari: null }) },
    tepat: { nama: 'Tepat waktu', rumus: 'selesai tepat waktu ÷ task bertenggat × 100', satuan: '%', hitung: b => { const d = b.filter(x => x.t.due); return { ada: d.filter(x => x.tepat), dari: d }; } },
    mutu: { nama: 'Lolos tanpa revisi', rumus: 'disetujui tanpa dikembalikan ÷ task yang ditinjau × 100', satuan: '%', hitung: b => { const d = b.filter(x => (x.t.tinjauan || []).length); return { ada: d.filter(x => !dikembalikan(x.t)), dari: d }; } },
    hasil: { nama: 'Hasil kerja tercatat', rumus: 'task dengan output atau tautan ÷ task selesai × 100', satuan: '%', hitung: b => ({ ada: b.filter(x => !x.tanpaHasil), dari: b }) },
  };
  const ATURAN_KPI = [{ id: 'jumlah', target: 10, bobot: 30 }, { id: 'tepat', target: 90, bobot: 30 }, { id: 'mutu', target: 80, bobot: 25 }, { id: 'hasil', target: 100, bobot: 15 }];
  function hitungKpi(butir, aturan = ATURAN_KPI) {
    const baris = aturan.filter(a => RUMUS_KPI[a.id]).map(a => {
      const r = RUMUS_KPI[a.id];
      const { ada, dari } = r.hitung(butir);
      const kosong = dari ? !dari.length : !butir.length;
      const nilai = kosong ? null : dari ? ada.length / dari.length * 100 : ada.length;
      const target = Number(a.target) || 0, bobot = Math.max(0, Number(a.bobot) || 0);
      const capaian = nilai === null || !target ? null : Math.min(120, nilai / target * 100);
      return { id: a.id, nama: r.nama, rumus: r.rumus, satuan: r.satuan, target, bobot, nilai, capaian, ada: ada.map(x => x.t), dari: dari ? dari.map(x => x.t) : null };
    });
    const pakai = baris.filter(b => b.capaian !== null && b.bobot);
    const jumlah = pakai.reduce((n, b) => n + b.bobot, 0);
    return { baris, skor: jumlah ? pakai.reduce((n, b) => n + b.capaian * b.bobot, 0) / jumlah : null, totalBobot: baris.reduce((n, b) => n + b.bobot, 0) };
  }

  /* ---------- Tab tim di halaman proyek (2.19.0) ---------- */

  /* Ringkasan tiap tim di siklus aktif proyek, urut tab. fase = fase task terbuka paling awal
     tim itu; 'selesai' kalau semuanya selesai; '' kalau tim itu belum punya task. */
  function faseTim(data, p, perId = indeks(data), hariIni = '') {
    const kini = tugasSiklus(data, p);
    return TIM_PROYEK.map(kode => {
      const milik = kini.filter(t => timJalur(t, perId) === kode);
      const buka = milik.filter(aktif);
      return {
        kode, fase: buka.length ? URUT_TAHAP.find(s => buka.some(t => t.stage === s)) : milik.length ? 'selesai' : '',
        total: milik.length, selesai: milik.length - buka.length, buka: buka.length,
        menunggu: buka.filter(t => !t.tertahan && depsBelum(t, perId).length).length,
        tertahan: buka.filter(ditandaiTertahan).length,
        telat: hariIni ? buka.filter(t => telat(t, hariIni) && !t.tertahan).length : 0,
      };
    });
  }
  /* Gerbang proyek: task Manager di siklus aktif (A1, A6 di awal; I8; E12 menutup siklus). */
  const gerbangProyek = (data, p, perId = indeks(data)) => tugasSiklus(data, p).filter(t => timJalur(t, perId) === 'MG');

  /* Putaran saling menunggu di siklus aktif proyek, untuk peringatan di halaman proyek:
     [[id, …], …]. Biasanya karena urutan yang diatur, lalu sub-stage atau status berubah. */
  function putaranProyek(data, p, perId = indeks(data)) {
    const simpul = tugasSiklus(data, p).filter(t => aktif(t) && !t.induk);
    const tepi = new Map(simpul.map(t => [t.id, [...new Set(depsBelum(t, perId).map(x => akarTask(x, perId).id))]]));
    let urut = 0;
    const idx = new Map();
    const rendah = new Map();
    const tumpuk = [];
    const diTumpuk = new Set();
    const hasil = [];
    const kunjungi = v => {
      idx.set(v, urut);
      rendah.set(v, urut++);
      tumpuk.push(v);
      diTumpuk.add(v);
      for (const w of tepi.get(v) || []) {
        if (!tepi.has(w)) continue;
        if (!idx.has(w)) { kunjungi(w); rendah.set(v, Math.min(rendah.get(v), rendah.get(w))); }
        else if (diTumpuk.has(w)) rendah.set(v, Math.min(rendah.get(v), idx.get(w)));
      }
      if (rendah.get(v) !== idx.get(v)) return;
      const komponen = [];
      let w;
      do { w = tumpuk.pop(); diTumpuk.delete(w); komponen.push(w); } while (w !== v);
      if (komponen.length > 1) hasil.push(komponen.reverse());
    };
    for (const t of simpul) if (!idx.has(t.id)) kunjungi(t.id);
    return hasil;
  }

  /* Lead tim pemilik task (atau Manager) mengatur siapa yang ditunggu task itu di tab timnya:
     ikut urutan fase tim (bawaan) atau tidak, dan task lain yang harus selesai dulu — boleh dari
     tim lain di proyek dan siklus yang sama. Task turunan mengikuti induknya; E12 tetap menunggu
     semua task lain. */
  function bolehAturTunggu(t, me, perId) {
    if (!t || !tungguTahap(t) || t.induk || t.sub === 'E12') return false;
    const r = orang(me).peran;
    if (izin(me, 'task.urutanSemua')) return true;
    const tim = TIM[timJalur(t, perId)];
    return r === 'lead' && !!tim && tim.lead === me;
  }
  function aturTunggu(data, t, f, me, waktu) {
    const perId = indeks(data);
    if (!bolehAturTunggu(t, me, perId)) {
      throw new Error(t && t.induk ? 'Task turunan mengikuti urutan induknya.' : t && t.sub === 'E12' ? 'Penutupan proyek selalu menunggu semua task lain.'
        : 'Urutan tunggu diatur Lead tim pemilik task ini, atau Manager.');
    }
    const siklus = sesiklus(t, perId);
    const pilih = [...new Set((Array.isArray(f.tunggu) ? f.tunggu : []).map(teks).filter(Boolean))];
    for (const id of pilih) {
      const x = perId.get(id);
      if (!x || x === t || !siklus.includes(x)) throw new Error(`${id} bukan task lain di proyek dan siklus yang sama.`);
      if (x.induk) throw new Error(`${id} adalah task turunan: pilih induknya, ${x.induk}.`);
      if (x.sub === 'E12') throw new Error('Penutupan proyek dikerjakan paling akhir, jadi tak bisa ditunggu.');
    }
    const lama = { tunggu: t.tunggu, lepasFase: t.lepasFase };
    Object.assign(t, { tunggu: pilih, lepasFase: !!f.lepasFase });
    const putar = putaranTunggu(t, perId);
    if (putar) {
      Object.assign(t, lama);
      throw new Error(`Urutan ini membuat task saling menunggu: ${putar.join(' → ')}. Ubah salah satunya.`);
    }
    t.updatedAt = waktu;
    const tim = singkatTim(timJalur(t, perId));
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Urutan tunggu diatur: ${t.lepasFase ? `lepas dari urutan ${tim}` : `ikut urutan ${tim}`}${pilih.length ? `, menunggu ${pilih.join(', ')}` : ''}`, me, waktu);
    return t;
  }

  const bolehSetor = (t, me) => izin(me, 'paket.setoran') && bolehUbah(t, me);

  /* Penanda setoran (2.61.0, permintaan user): task proyek yang mengisi rancangan paket ditandai perlu
     atau tidak perlu menyetor saat dibuat (t.setor = 'perlu' | 'tidak'). Sarannya dari sub-stage:
     langkah alur yang membawa capaian (mis. E1 konten, DV8 input, QC terakhir, I4 tayang). Langkah
     hasil elaborasi menyetor lewat batch-nya, jadi tak perlu ditandai. Task lama tanpa penanda dinilai
     dari sarannya selama belum selesai, dan task turunan hanya bila ditandai sendiri. */
  /* Capaian sub-stage itu di paket-paket proyeknya, hanya bila ia membawa capaian di SEMUA kategori
     yang alurnya memuatnya: E5 adalah QC di Materi tetapi langkah biasa di Latsol, jadi tak disarankan. */
  function capaianSub(data, t) {
    const proj = t && t.project ? data.projects.find(p => p.id === t.project) : null;
    const ids = paketTertaut(proj);
    if (!ids.length || !t.sub) return '';
    const kategori = new Set();
    for (const pk of data.packages) if (ids.includes(pk.id)) for (const it of pk.items || []) kategori.add(it.kategori);
    let hasil = '';
    for (const k of kategori) {
      const l = langkahAlur(k).find(x => x.kode === t.sub);
      if (!l) continue;
      if (!l.capaian) return '';
      hasil = hasil || l.capaian;
    }
    return hasil;
  }
  const saranSetor = (data, t) => (capaianSub(data, t) ? 'perlu' : 'tidak');
  function perluSetoran(data, t, perId = indeks(data)) {
    if (!t || !t.project || t.setor === 'tidak') return false;
    if (batchLangkah(t, perId)) return false;
    if (t.setor === 'perlu') return true;
    return !t.induk && aktif(t) && saranSetor(data, t) === 'perlu';
  }
  const belumDisetor = (data, t, perId) => perluSetoran(data, t, perId) && !(data.setoran || []).some(s => s.task === t.id);

  /* Setoran manual dari detail task, untuk task yang dibuat di luar elaborasi.
     Satu task + satu target = satu setoran; menyetor lagi mengganti jumlah dan capaiannya.
     Sejak 2.59.1 langkah hasil elaborasi tetap di batch-nya, dan satu batch satu jumlah: menyetor
     satu langkah dengan jumlah lain mengubah jumlah semua langkah batch itu untuk target yang sama. */
  function setorkan(data, t, f, me, waktu) {
    if (!bolehSetor(t, me)) throw new Error('Hanya Lead atau Manager task ini yang mengatur setoran.');
    const p = data.packages.find(x => x.id === f.paket);
    if (!p) throw new Error('Paket tidak ditemukan.');
    const it = (p.items || []).find(x => x.id === f.item);
    if (!it) throw new Error('Pilih target paketnya.');
    const jumlah = angkaPositif(f.jumlah);
    if (!jumlah) throw new Error('Jumlah setoran harus lebih dari 0.');
    const tahap = tahapSetoran(f.tahap);
    data.setoran = data.setoran || [];
    const ada = data.setoran.find(s => s.task === t.id && s.paket === p.id && s.item === it.id);
    const perId = indeks(data);
    const batch = (ada && ada.batch) || batchLangkah(t, perId);
    if (ada) Object.assign(ada, { jumlah, tahap, ...(batch ? { batch } : {}) });
    else data.setoran.push({ id: `st-${t.id}-${it.id}`, paket: p.id, item: it.id, task: t.id, jumlah, tahap, ...(batch ? { batch } : {}), catatan: teks(f.catatan) });
    let ikut = 0;
    if (batch) {
      for (const s of data.setoran) {
        if (s.task === t.id || s.paket !== p.id || s.item !== it.id) continue;
        if ((s.batch || batchLangkah(perId.get(s.task), perId)) !== batch || (s.jumlah === jumlah && s.batch === batch)) continue;
        Object.assign(s, { jumlah, batch });
        ikut++;
      }
    }
    catatLog(data, 'update', `${t.id} · ${t.title}`, `Setoran ke ${p.id}: ${it.kategori} · ${it.nama} ${fmtJumlah(jumlah)} ${it.satuan || 'Paket'} (${namaCapaian(tahap)})${ikut ? `; ${ikut} langkah lain di batch ini ikut ${fmtJumlah(jumlah)}` : ''}`, me, waktu);
  }

  function hapusSetoran(data, id, me, waktu) {
    const daftar = data.setoran || [];
    const i = daftar.findIndex(s => s.id === id);
    if (i < 0) throw new Error('Setoran tidak ditemukan.');
    const t = indeks(data).get(daftar[i].task);
    wajibIzin(me, 'paket.setoran');
    if (t && !bolehUbah(t, me)) throw new Error('Hanya Lead atau Manager task ini yang mengatur setoran.');
    const [s] = daftar.splice(i, 1);
    catatLog(data, 'update', t ? `${t.id} · ${t.title}` : s.task, `Setoran ke ${s.paket} dihapus`, me, waktu);
  }

  /* Menautkan proyek yang sudah ada (mis. kolaborasi v1) ke rancangan paket sebagai paket utamanya.
     Paket yang sudah ikut diisi lalu dijadikan utama bertukar tempat dengan paket utama lama; paket
     lain yang baru menggantikan paket utama; melepas paket utama menaikkan paket lain yang pertama. */
  function tautkanPaket(data, proj, paketId, me, waktu) {
    wajibIzin(me, 'proyek.paket');
    if (paketId && !data.packages.some(p => p.id === paketId)) throw new Error('Paket tidak ditemukan.');
    const tukar = !!paketId && !!proj.paket && proj.paket !== paketId && (proj.paketLain || []).includes(paketId);
    const lain = (proj.paketLain || []).filter(x => x !== paketId);
    if (tukar) lain.unshift(proj.paket);
    proj.paket = paketId || lain.shift() || '';
    if (Array.isArray(proj.paketLain)) proj.paketLain = lain;
    catatLog(data, 'update', `${proj.id} · ${proj.name}`, paketId ? `Ditautkan ke rancangan paket ${paketId}` : 'Tautan rancangan paket dilepas', me, waktu);
  }
  /* Ikut mengisi paket lain (2.61.0), atau berhenti. Paket pertama sebuah proyek jadi paket utamanya.
     Setoran yang sudah ada tetap terhitung di paketnya walau proyeknya berhenti ikut mengisi. */
  function ikutPaket(data, proj, paketId, ikut, me, waktu) {
    wajibIzin(me, 'proyek.paket');
    if (!data.packages.some(p => p.id === paketId)) throw new Error('Paket tidak ditemukan.');
    const lain = (proj.paketLain || []).filter(x => x !== paketId);
    if (ikut && !proj.paket) proj.paket = paketId;
    else if (ikut && proj.paket !== paketId) lain.push(paketId);
    else if (!ikut && proj.paket === paketId) proj.paket = lain.shift() || '';
    proj.paketLain = lain;
    catatLog(data, 'update', `${proj.id} · ${proj.name}`, ikut ? `Ikut mengisi rancangan paket ${paketId}` : `Tak lagi mengisi rancangan paket ${paketId}`, me, waktu);
    return proj;
  }

  /* ---------- Link Saya, Catatan Saya, Tautan tim ---------- */

  const FOLDER_UMUM = 'Umum';
  const namaFolder = f => teks(f) || FOLDER_UMUM;
  // "General" = nama tampilan Umum dalam bahasa Inggris (2.29.0), jadi juga berarti folder bawaan.
  const folderSimpan = f => ([FOLDER_UMUM.toLowerCase(), 'general'].includes(teks(f).toLowerCase()) ? '' : teks(f));

  /* Alamat tanpa skema ("docs.google.com/…") diberi https://. Selain http/https —
     javascript:, data:, file: — ditolak supaya tak jadi tautan berbahaya di layar orang. */
  function tautanRapi(u) {
    let s = teks(u);
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
    try {
      const url = new URL(s);
      return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? s : '';
    } catch (e) { return ''; }
  }
  function judulTautan(u) {
    if (/docs\.google\.com\/spreadsheets/i.test(u)) return 'Google Sheets';
    if (/docs\.google\.com\/document/i.test(u)) return 'Google Docs';
    if (/docs\.google\.com\/presentation/i.test(u)) return 'Google Slides';
    if (/drive\.google\.com/i.test(u)) return 'Google Drive';
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'Tautan'; }
  }
  /* Kartu tautan di pesan Komunikasi (2.35.0): berkas Google dikenali dari alamatnya. Judul
     berkasnya tak bisa diambil (berkas orang lain, tanpa akses), jadi kartunya menulis jenisnya
     dan alamat ringkasnya. null untuk tautan lain, yang tetap tampil sebagai tautan biasa. */
  function kartuTautan(u) {
    let url;
    try { url = new URL(u); } catch (e) { return null; }
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    const jalur = url.pathname;
    const jenis = host === 'docs.google.com'
      ? (/^\/spreadsheets\//.test(jalur) ? ['sheets', 'Google Sheets'] : /^\/document\//.test(jalur) ? ['docs', 'Google Docs']
        : /^\/presentation\//.test(jalur) ? ['slides', 'Google Slides'] : /^\/forms\//.test(jalur) ? ['forms', 'Google Forms'] : null)
      : host === 'drive.google.com' ? ['drive', 'Google Drive'] : null;
    if (!jenis) return null;
    const bagian = jalur.split('/').filter(Boolean)[0] || '';
    return { jenis: jenis[0], judul: jenis[1], ket: bagian ? `${host} › ${bagian}` : host };
  }

  /* Balasan cepat di kotak tulis Komunikasi (2.35.0): menurut peran `me` di task itu (PIC,
     peninjau, atau orang lain) dan keadaannya. Hanya menyisipkan teks, tak pernah terkirim
     sendiri. t = null untuk ruang proyek dan ruang tim. keadaan = label yang ditulis di depannya. */
  const BALASAN_UMUM = ['Sudah saya cek ✅', 'Mohon dicek ya 🙏', 'Sedang saya kerjakan', 'Terima kasih 🙏'];
  function pesanCepatUntuk(t, me, perId) {
    if (!t) return { keadaan: '', isi: BALASAN_UMUM };
    const pic = t.pic === me;
    if (selesai(t)) return { keadaan: 'Selesai', isi: ['Terima kasih 🙏', 'Mantap, sudah beres ✅'] };
    if (t.status === 'Ditinjau' && peninjau(t, perId) === me) return { keadaan: 'Ditinjau', isi: ['Sudah saya cek, saya setujui ✅', 'Ada revisi kecil', 'Saya cek besok pagi'] };
    if (pic && t.status === 'Ditinjau') return { keadaan: 'Ditinjau', isi: ['Sudah saya ajukan', 'Mohon dicek ya 🙏', 'Ada yang perlu saya ubah?'] };
    if (pic && t.tertahan) return { keadaan: 'Tertahan', isi: ['Masih tertahan, nanti saya kabari', 'Butuh bantuan untuk ini'] };
    if (pic) {
      const label = labelKeadaan(t, perId);
      if (label === 'Revisi') return { keadaan: 'Revisi', isi: ['Siap, saya perbaiki', 'Boleh dijelaskan bagian mana?', 'Sudah saya perbaiki'] };
      if (label === 'Menunggu') return { keadaan: 'Menunggu', isi: ['Saya tunggu task sebelumnya ya', 'Butuh bantuan untuk ini'] };
      if (t.status === 'Antre') return { keadaan: 'Antre', isi: ['Siap, segera saya mulai', 'Butuh bantuan untuk ini'] };
      return { keadaan: 'Dikerjakan', isi: ['Sedang saya kerjakan', 'Target selesai hari ini', 'Butuh bantuan untuk ini'] };
    }
    return { keadaan: '', isi: ['Sudah saya cek ✅', 'Bagaimana progresnya?', 'Butuh bantuan?'] };
  }

  /* Dikelompokkan per folder, "Umum" (folder kosong) paling akhir. */
  function kelompokFolder(daftar) {
    const m = new Map();
    for (const x of daftar) {
      const f = namaFolder(x.folder);
      if (!m.has(f)) m.set(f, []);
      m.get(f).push(x);
    }
    return [...m.entries()]
      .sort(([a], [b]) => (a === FOLDER_UMUM) - (b === FOLDER_UMUM) || a.localeCompare(b, 'id'))
      .map(([folder, isi]) => ({ folder, isi }));
  }

  function milikSaya(daftar, id, me) {
    const x = daftar.find(y => y.id === id);
    if (!x || x.user !== me) throw new Error('Tidak ditemukan, atau bukan milik Anda.');
    return x;
  }

  function simpanLink(data, me, f, id, waktu) {
    const url = tautanRapi(f.url);
    if (!url) throw new Error('Alamat link tidak valid. Contoh: https://docs.google.com/…');
    const isi = { title: teks(f.title) || judulTautan(url), url, folder: folderSimpan(f.folder), updatedAt: waktu };
    if (id) return Object.assign(milikSaya(data.links, id, me), isi);
    const l = { id: `u${waktu}-${data.links.length}`, user: me, ...isi };
    data.links.push(l);
    return l;
  }

  /* ---------- Catatan & Link pribadi di beberapa tab (2.46.1) ----------
     Catatan Saya dan Link Saya hanya tersimpan di browser. Dulu setiap tab menulis ulang salinan
     miliknya tiap kali ada perubahan data real, jadi tab lama menimpa catatan yang baru ditulis di
     tab lain (keluhan user: catatan yang sudah dimasukkan hilang). Kini sebelum menulis, isi tab
     ini digabung tiga arah: asal = yang terakhir dibaca atau ditulis tab ini, saya = isi tab ini,
     kini = yang tersimpan sekarang (mungkin dari tab lain). Per ID: yang hanya diubah satu pihak
     ikut pihak itu; diubah keduanya, yang updatedAt-nya terbaru; dihapus satu pihak dan tak
     diubah pihak lain, ikut terhapus. Yang baru dari tab lain di depan, seperti butir baru. */
  function gabungDaftarPribadi(asal, saya, kini) {
    const peta = xs => new Map((Array.isArray(xs) ? xs : []).filter(x => x && x.id).map(x => [x.id, x]));
    const A = peta(asal), M = peta(saya), K = peta(kini);
    const sama = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const baruLain = [...K.keys()].filter(id => !M.has(id) && !A.has(id));
    const lain = [...K.keys()].filter(id => !M.has(id) && A.has(id));
    const out = [];
    for (const id of [...baruLain, ...M.keys(), ...lain]) {
      const a = A.get(id), m = M.get(id), k = K.get(id);
      if (m && k) {
        const ubahM = !a || !sama(m, a), ubahK = !a || !sama(k, a);
        out.push(ubahM && ubahK ? ((Number(k.updatedAt) || 0) > (Number(m.updatedAt) || 0) ? k : m) : ubahK ? k : m);
      } else if (m) {
        if (!a || !sama(m, a)) out.push(m);   // baru di tab ini, atau diubah di sini walau dihapus di tab lain
      } else if (k) {
        if (!a || !sama(k, a)) out.push(k);   // baru di tab lain, atau diubah di sana walau dihapus di sini
      }
    }
    return out;
  }
  const gabungPribadi = (asal, saya, kini) => ({
    links: gabungDaftarPribadi(asal && asal.links, saya && saya.links, kini && kini.links),
    notes: gabungDaftarPribadi(asal && asal.notes, saya && saya.notes, kini && kini.notes),
  });

  /* ---------- Catatan & Link Saya di server (2.57.0, permintaan user) ----------
     Dulu hanya di browser, jadi terlihat hilang saat dibuka dari alamat atau perangkat lain, dan
     benar-benar hilang saat data situs terhapus. Kini tersimpan di Spreadsheet per profil, dan
     browser tetap memegang salinannya supaya bisa dipakai saat koneksi putus.

     gabungMilik menggabungkan salinan browser dengan server, per butir. basis[jenis][id] = { h:
     sidik butir saat terakhir sama dengan server, r: versinya }. Yang hanya diubah satu pihak ikut
     pihak itu; diubah keduanya, yang updatedAt-nya terbaru, dan yang kalah disimpan sebagai riwayat
     versi catatan. Yang tak ada di server selalu dikirim.

     Penghapusan tak pernah disimpulkan: butir yang tak ada di browser diambil lagi dari server,
     kecuali ID-nya tercatat di dihapus (dicatat saat pengguna menekan hapus). Jadi salinan browser
     yang kosong atau rusak hanya memulihkan, tak pernah menghapus isi server. */
  const JENIS_MILIK = ['notes', 'links'];
  const MILIK_BUTIR_MAKS = 190000;   // muat di empat sel Google Sheets
  const MILIK_KIRIM_MAKS = 40;
  function sidikMilik(x) {
    const polos = JSON.stringify(Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => [k, x[k]]));
    let h = 0x811c9dc5;
    for (let i = 0; i < polos.length; i++) h = Math.imul(h ^ polos.charCodeAt(i), 0x01000193);
    return `${(h >>> 0).toString(36)}.${polos.length}`;
  }
  const waktuMilik = x => Number(x && (x.updatedAt || x.createdAt)) || 0;
  /* Yang boleh disimpan di server: tak terlalu panjang, dan link hanya alamat web. */
  const milikSah = (jenis, x) => JSON.stringify(x).length <= MILIK_BUTIR_MAKS && (jenis !== 'links' || /^https?:\/\//i.test(String(x.url || '')));
  function periksaMilik(ubah, me) {
    if (!Array.isArray(ubah) || !ubah.length || ubah.length > MILIK_KIRIM_MAKS) throw new Error(`Kirim 1–${MILIK_KIRIM_MAKS} butir sekaligus.`);
    return ubah.map(u => {
      const jenis = String(u && u.jenis);
      const id = teks(u && u.id);
      if (!JENIS_MILIK.includes(jenis)) throw new Error('Jenis butir tidak dikenal.');
      if (!id || id.length > 120) throw new Error('ID butir tidak sah.');
      const rev = Number(u.rev) || 0;
      if (u.hapus) return { jenis, id, rev, hapus: true };
      if (!u.data || typeof u.data !== 'object' || Array.isArray(u.data)) throw new Error('Isi butir tidak sah.');
      const data = { ...u.data, id, user: me };
      if (!milikSah(jenis, data)) throw new Error(jenis === 'links' ? 'Alamat link harus alamat web (http/https).' : 'Catatan ini terlalu panjang untuk disimpan di server.');
      return { jenis, id, rev, data };
    });
  }
  const ringkasMilik = butir => ({ rev: Math.max(0, ...butir.map(x => Number(x.rev) || 0)), n: butir.length });
  function gabungDaftarMilik(jenis, { lokal, basis, server, dihapus, tahan }) {
    const L = new Map(lokal.map(x => [x.id, x]));
    const Sv = new Map(server.map(x => [x.id, x]));
    const hapus = new Set(dihapus);
    const out = { baru: [], basis: {}, kirim: [], kalah: [], hapusLokal: [], diambil: 0, takTerkirim: [] };
    const kirim = (l, rev) => {
      if (milikSah(jenis, l)) out.kirim.push({ jenis, id: l.id, rev, data: l });
      else out.takTerkirim.push(l.id);
    };
    const buang = new Set();
    const ganti = new Map();
    const ambil = s => {
      // Salinan sendiri: catatan disunting di tempat, jadi daftar server yang disimpan browser tak
      // boleh ikut berubah. Kalau ikut, suntingan terbaca "sudah sama" dan tak pernah terkirim.
      ganti.set(s.id, JSON.parse(JSON.stringify(s.data)));
      out.basis[s.id] = { h: sidikMilik(s.data), r: s.rev };
      out.diambil++;
    };
    for (const s of Sv.values()) {
      const l = L.get(s.id), b = basis[s.id];
      if (s.rusak) {
        if (l) kirim(l, s.rev);   // baris server tak terbaca: diperbaiki dari salinan browser
        continue;
      }
      const hL = l ? sidikMilik(l) : '';
      if (s.dihapus) {
        hapus.delete(s.id);
        if (!l) continue;
        if (b && b.h === hL) { buang.add(s.id); out.hapusLokal.push(s.id); }
        else if (waktuMilik(l) > s.rev) { kirim(l, s.rev); if (b) out.basis[s.id] = b; }   // diubah sesudah dihapus: yang diubah menang
        else { buang.add(s.id); out.kalah.push(l); }
        continue;
      }
      const hS = sidikMilik(s.data);
      if (!l) {
        // Dihapus di sini, kecuali server berubah sesudah terakhir sama (yang diubah menang).
        if (hapus.has(s.id) && (!b || b.h === hS)) { out.kirim.push({ jenis, id: s.id, rev: s.rev, hapus: true }); if (b) out.basis[s.id] = b; }
        else { hapus.delete(s.id); ambil(s); }
        continue;
      }
      hapus.delete(s.id);
      if (hL === hS) { out.basis[s.id] = { h: hS, r: s.rev }; continue; }
      const ubahL = !b || b.h !== hL, ubahS = !b || b.h !== hS;
      if (!ubahS) { kirim(l, s.rev); out.basis[s.id] = b; continue; }
      // Yang sedang dibuka di editor tak diganti dari bawah kursor; digabung sesudah ditinggalkan.
      if (tahan.includes(s.id)) { if (ubahL) kirim(l, s.rev); if (b) out.basis[s.id] = b; if (ubahL) out.kalah.push(s.data); continue; }
      if (!ubahL) { ambil(s); continue; }
      if (waktuMilik(s.data) > waktuMilik(l)) { out.kalah.push(l); ambil(s); }
      else { out.kalah.push(s.data); kirim(l, s.rev); if (b) out.basis[s.id] = b; }
    }
    for (const l of lokal) {
      if (Sv.has(l.id)) continue;
      hapus.delete(l.id);
      kirim(l, 0);
      if (basis[l.id]) out.basis[l.id] = basis[l.id];
    }
    for (const id of [...hapus]) if (!Sv.has(id)) hapus.delete(id);   // tak pernah sampai ke server
    out.baru = [...lokal.filter(x => !buang.has(x.id)).map(x => ganti.get(x.id) || x),
      ...[...ganti.values()].filter(x => !L.has(x.id))];
    out.dihapus = [...hapus];
    return out;
  }
  /* Satu profil (me); butir profil lain di browser yang sama tak disentuh. Hasilnya bisa dipakai
     berulang: sesudah server menjawab, panggil lagi dengan daftar barunya sampai kirim kosong. */
  function gabungMilik({ me, lokal, basis, dihapus, server, tahan = [] }) {
    const hasil = { pribadi: {}, basis: {}, dihapus: {}, kirim: [], kalah: [], hapusLokal: [], diambil: 0, takTerkirim: [] };
    for (const jenis of JENIS_MILIK) {
      const semua = Array.isArray(lokal && lokal[jenis]) ? lokal[jenis] : [];
      const r = gabungDaftarMilik(jenis, {
        lokal: semua.filter(x => x && x.id && x.user === me),
        basis: (basis && basis[jenis]) || {},
        dihapus: (dihapus && dihapus[jenis]) || [],
        server: (server || []).filter(x => x && x.jenis === jenis && x.id),
        tahan,
      });
      hasil.pribadi[jenis] = [...semua.filter(x => !x || x.user !== me), ...r.baru];
      hasil.basis[jenis] = r.basis;
      hasil.dihapus[jenis] = r.dihapus;
      hasil.kirim.push(...r.kirim);
      hasil.diambil += r.diambil;
      hasil.takTerkirim.push(...r.takTerkirim);
      if (jenis === 'notes') hasil.kalah.push(...r.kalah);
      if (jenis === 'notes') hasil.hapusLokal.push(...r.hapusLokal);
    }
    return hasil;
  }

  function simpanCatatan(data, me, f, id, waktu) {
    const title = teks(f.title);
    const body = String(f.body == null ? '' : f.body).replace(/\s+$/, '');
    if (!title && !body.trim()) throw new Error('Catatan tidak boleh kosong.');
    const isi = { title, body, folder: folderSimpan(f.folder), updatedAt: waktu };
    if (id) return Object.assign(milikSaya(data.notes, id, me), isi);
    const n = { id: `n${waktu}-${data.notes.length}`, user: me, createdAt: waktu, pin: false, ...isi };
    data.notes.unshift(n);
    return n;
  }

  /* Link favorit tampil di kartu ★ Favorit; catatan yang disematkan selalu di atas daftar. */
  function tandaiLink(data, me, id, favorit) {
    const l = milikSaya(data.links, id, me);
    l.favorit = !!favorit;
    return l;
  }
  function sematkanCatatan(data, me, id, pin) {
    const n = milikSaya(data.notes, id, me);
    n.pin = !!pin;
    return n;
  }

  /* Warna catatan (seperti Google Keep); kosong = tanpa warna. */
  const WARNA_CATATAN = ['biru', 'hijau', 'kuning', 'merah', 'ungu'];
  function warnaiCatatan(data, me, id, warna) {
    const n = milikSaya(data.notes, id, me);
    n.warna = WARNA_CATATAN.includes(warna) ? warna : '';
    return n;
  }

  /* Pilih banyak catatan (2.34.0). Pindah folder sekaligus: sematan dan waktu ubahnya tetap. */
  function pindahFolderCatatan(data, me, ids, folder) {
    const tujuan = folderSimpan(folder);
    const daftar = [...new Set(ids || [])].map(id => milikSaya(data.notes, id, me));
    for (const n of daftar) n.folder = tujuan;
    return daftar.length;
  }
  /* Hapus beberapa catatan sekaligus (semuanya, atau tak satu pun bila ada yang bukan milik Anda).
     Hasilnya jejak untuk Urungkan: [{ catatan, i }] urut posisi semula. */
  function hapusCatatan(data, me, ids) {
    const jejak = [...new Set(ids || [])].map(id => {
      const catatan = milikSaya(data.notes, id, me);
      return { catatan, i: data.notes.indexOf(catatan) };
    }).sort((x, y) => x.i - y.i);
    for (let k = jejak.length - 1; k >= 0; k--) data.notes.splice(jejak[k].i, 1);
    return jejak;
  }
  /* Urungkan hapus: tiap catatan kembali ke posisinya; yang sudah ada lagi dilewati. */
  function pulihkanCatatan(data, me, jejak) {
    let n = 0;
    for (const { catatan, i } of (jejak || []).slice().sort((x, y) => x.i - y.i)) {
      if (!catatan || catatan.user !== me || data.notes.some(x => x.id === catatan.id)) continue;
      data.notes.splice(Math.min(i, data.notes.length), 0, catatan);
      n++;
    }
    return n;
  }

  /* Checklist di isi catatan: baris "[ ] …" atau "[x] …", boleh diawali "- ". Isinya tetap
     teks biasa, jadi catatan lama dan unduhan .txt tetap terbaca. */
  const POLA_CENTANG = /^(\s*(?:[-*]\s+)?)\[( |x|X)\]( ?)/;
  function hitungChecklist(isi) {
    let selesai = 0, total = 0;
    for (const b of String(isi || '').split('\n')) {
      const m = POLA_CENTANG.exec(b);
      if (m) { total++; if (m[2] !== ' ') selesai++; }
    }
    return { selesai, total };
  }
  function centangBaris(isi, n) {
    const baris = String(isi || '').split('\n');
    const m = POLA_CENTANG.exec(baris[n] || '');
    if (!m) return String(isi || '');
    baris[n] = baris[n].replace(POLA_CENTANG, `${m[1]}[${m[2] === ' ' ? 'x' : ' '}]${m[3]}`);
    return baris.join('\n');
  }
  /* Satu baris catatan sebagai judul task: tanpa penanda checklist, daftar, judul, kutipan,
     format, dan tanpa "→ PRD-…" yang ditempel saat baris itu sudah pernah dijadikan task.
     Baris tabel menjadi isi selnya; garis pemisah dan baris pemisah tabel menjadi kosong. */
  function teksBarisCatatan(isi, n) {
    let b = String(String(isi || '').split('\n')[n] || '');
    if (/^\s*-{3,}\s*$/.test(b)) return '';
    if (POLA_BARIS_TABEL.test(b)) {
      const sel = selTabel(b);
      if (garisTabel(sel)) return '';
      b = sel.filter(Boolean).join(' · ');
    }
    return b
      .replace(POLA_CENTANG, '')
      .replace(/^\s*(?:#{1,3}\s+|[-*]\s+|\d+[.)]\s+|>\s?)/, '')
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
      .replace(/\*\*|~~|`/g, '')
      .replace(/\s*→\s*PRD-\d+\s*$/, '')
      .trim();
  }
  /* ---------- Blok catatan (0.14.0) ----------
     Isi catatan tetap teks biasa — sel spreadsheet, unduhan .txt, pencarian, dan riwayat versi
     tetap terbaca — tapi editornya bekerja per blok seperti Notion. Satu baris = satu blok,
     kecuali tabel (baris-baris "| a | b |", baris kedua "| --- | --- |" menandai kepala tabel).
     Jenis blok: p (teks), h1–h3 (# ## ###), li (- daftar), ol (1. bernomor), todo ([ ] / [x]),
     kutip (> ), hr (---), tabel. tingkat = indentasi daftar, dua spasi per tingkat (maks. 3).
     Teks → blok → teks tak mengubah teks yang ditulis editor ini; teks lama yang ditulis tangan
     dirapikan sedikit (mis. spasi sel tabel) begitu catatannya diubah. */
  const POLA_BARIS_TABEL = /^\s*\|.*\|\s*$/;
  function selTabel(baris) {
    let s = String(baris).trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const sel = [];
    let kini = '';
    // Tanpa lookbehind: Safari lama gagal mengurai pola itu dan seluruh aplikasi tak jalan.
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') { kini += '|'; i++; } else if (s[i] === '|') { sel.push(kini.trim()); kini = ''; } else kini += s[i];
    }
    sel.push(kini.trim());
    return sel;
  }
  const garisTabel = sel => sel.length > 0 && sel.every(x => /^:?-{3,}:?$/.test(x));
  const tingkatDari = spasi => Math.min(3, Math.floor(String(spasi || '').replace(/\t/g, '  ').length / 2));
  const JENIS_BLOK = ['p', 'h1', 'h2', 'h3', 'li', 'ol', 'todo', 'kutip', 'hr', 'tabel'];

  function blokCatatan(isi) {
    const baris = String(isi == null ? '' : isi).replace(/\r\n?/g, '\n').split('\n');
    const blok = [];
    for (let i = 0; i < baris.length; i++) {
      const b = baris[i];
      let m;
      if (POLA_BARIS_TABEL.test(b)) {
        let j = i;
        while (j + 1 < baris.length && POLA_BARIS_TABEL.test(baris[j + 1])) j++;
        const isiTabel = baris.slice(i, j + 1).map(selTabel);
        const kepala = isiTabel.length > 1 && garisTabel(isiTabel[1]);
        if (kepala) isiTabel.splice(1, 1);
        const kolom = Math.max(...isiTabel.map(r => r.length));
        blok.push({ jenis: 'tabel', kepala, sel: isiTabel.map(r => r.concat(Array(kolom - r.length).fill(''))) });
        i = j;
      } else if (/^\s*-{3,}\s*$/.test(b)) blok.push({ jenis: 'hr' });
      else if ((m = /^(#{1,3})\s+(.*)$/.exec(b))) blok.push({ jenis: 'h' + m[1].length, teks: m[2] });
      else if ((m = /^(\s*)([-*]\s+)?\[( |x|X)\]\s?(.*)$/.exec(b))) blok.push({ jenis: 'todo', tingkat: tingkatDari(m[1]), titik: !!m[2], cek: m[3] !== ' ', teks: m[4] });
      else if ((m = /^(\s*)([-*])(?:\s+(.*))?$/.exec(b))) blok.push({ jenis: 'li', tingkat: tingkatDari(m[1]), tanda: m[2], teks: m[3] || '' });
      else if ((m = /^(\s*)(\d{1,9})[.)]\s+(.*)$/.exec(b))) blok.push({ jenis: 'ol', tingkat: tingkatDari(m[1]), nomor: Number(m[2]), teks: m[3] });
      else if ((m = /^>\s?(.*)$/.exec(b))) blok.push({ jenis: 'kutip', teks: m[1] });
      else blok.push({ jenis: 'p', teks: b });
    }
    return blok;
  }

  /* Nomor tiap blok bernomor: urutan ol yang bersambung di tingkat yang sama, mulai dari nomor
     yang tertulis di butir pertamanya. Blok bukan daftar memutus urutan; daftar yang lebih
     dangkal memutus urutan yang lebih dalam. Blok lain bernilai 0. */
  function nomorDaftar(blok) {
    const lalu = [];
    return (blok || []).map(b => {
      const t = b.tingkat || 0;
      if (!['li', 'ol', 'todo'].includes(b.jenis)) { lalu.length = 0; return 0; }
      lalu.length = Math.min(lalu.length, t + 1);
      if (b.jenis !== 'ol') { lalu[t] = 0; return 0; }
      const n = lalu[t] ? lalu[t] + 1 : (Number(b.nomor) > 0 ? Number(b.nomor) : 1);
      lalu[t] = n;
      return n;
    });
  }

  const satuBaris = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ');
  const selKeTeks = s => satuBaris(s).trim().replace(/\|/g, '\\|');
  /* Blok → teks catatan, beserta baris awal tiap blok (untuk "Jadikan task" dari sebuah blok). */
  function teksBlokDanBaris(blok) {
    const nomor = nomorDaftar(blok);
    const keluar = [];
    const baris = [];
    (blok || []).forEach((b, i) => {
      baris.push(keluar.length);
      const indent = '  '.repeat(Math.min(3, Math.max(0, b.tingkat || 0)));
      const teks = satuBaris(b.teks);
      switch (b.jenis) {
        case 'h1': case 'h2': case 'h3': keluar.push(`${'#'.repeat(Number(b.jenis[1]))} ${teks}`); break;
        case 'li': keluar.push(`${indent}${b.tanda === '*' ? '*' : '-'} ${teks}`); break;
        case 'ol': keluar.push(`${indent}${nomor[i]}. ${teks}`); break;
        case 'todo': keluar.push(`${indent}${b.titik ? '- ' : ''}[${b.cek ? 'x' : ' '}] ${teks}`); break;
        case 'kutip': keluar.push(`> ${teks}`); break;
        case 'hr': keluar.push('---'); break;
        case 'tabel': {
          const sel = Array.isArray(b.sel) && b.sel.length ? b.sel : [['']];
          const kolom = Math.max(1, ...sel.map(r => r.length));
          const baris1 = r => `| ${r.concat(Array(kolom - r.length).fill('')).map(selKeTeks).join(' | ')} |`;
          sel.forEach((r, k) => {
            keluar.push(baris1(r));
            if (k === 0 && b.kepala) keluar.push(`| ${Array(kolom).fill('---').join(' | ')} |`);
          });
          break;
        }
        default: keluar.push(teks);
      }
    });
    return { teks: keluar.join('\n'), baris };
  }
  const teksBlok = blok => teksBlokDanBaris(blok).teks;

  /* Memindah dan menggandakan baris editor catatan (2.34.0). sisip = indeks tempat baris a..b
     ditaruh di larik semula (0..panjang); hasilnya indeks awal baris itu sesudah dipindah. */
  function pindahBlokKe(blok, a, b, sisip) {
    if (!Array.isArray(blok) || a < 0 || b >= blok.length || a > b) return a;
    const s = Math.max(0, Math.min(blok.length, sisip));
    if (s >= a && s <= b + 1) return a;
    const potong = blok.splice(a, b - a + 1);
    const ke = s > b ? s - potong.length : s;
    blok.splice(ke, 0, ...potong);
    return ke;
  }
  /* Naik (arah -1) atau turun (1) satu baris; -1 bila sudah di ujung. */
  function geserBlok(blok, a, b, arah) {
    if (arah < 0) return a > 0 ? pindahBlokKe(blok, a, b, a - 1) : -1;
    return b < blok.length - 1 ? pindahBlokKe(blok, a, b, b + 2) : -1;
  }
  /* Salinan baris a..b (isi tabel ikut tersalin, bukan berbagi) tepat di bawahnya; hasilnya
     indeks salinan pertama. */
  function duplikatBlok(blok, a, b) {
    const salinan = JSON.parse(JSON.stringify(blok.slice(a, b + 1)));
    blok.splice(b + 1, 0, ...salinan);
    return b + 1;
  }

  function tandaiBarisTask(isi, n, idTask) {
    const baris = String(isi || '').split('\n');
    if (baris[n] === undefined || baris[n].includes(idTask)) return String(isi || '');
    baris[n] = baris[n].replace(/\s+$/, '') + ' → ' + idTask;
    return baris.join('\n');
  }
  /* Nama berkas unduhan catatan (.txt, dan PDF sejak 2.58.0): dari judulnya, tanpa karakter yang
     ditolak Windows, macOS, atau Android, tanpa titik/spasi di ujung (Windows membuangnya, macOS
     menyembunyikan berkas berawalan titik), paling banyak 80 karakter. Kosong = cadangan. */
  function namaBerkas(judul, cadangan = 'catatan') {
    const bersih = String(judul == null ? '' : judul)
      .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s.]+|[\s.]+$/g, '');
    // Per karakter, bukan per unit UTF-16: emoji di karakter ke-80 tak terbelah.
    const nama = Array.from(bersih).slice(0, 80).join('').replace(/[\s.]+$/, '');
    return nama || String(cadangan);
  }

  function hapusMilik(daftar, id, me) {
    const x = milikSaya(daftar, id, me);
    daftar.splice(daftar.indexOf(x), 1);
    return x;
  }

  function gantiNamaFolder(daftar, me, lama, baru) {
    if (namaFolder(lama) === FOLDER_UMUM) throw new Error('Folder "Umum" tidak bisa diganti namanya.');
    const b = teks(baru);
    if (!b) throw new Error('Nama folder wajib diisi.');
    if (!folderSimpan(b)) throw new Error('Untuk memindah isinya ke Umum, hapus foldernya.');
    let n = 0;
    for (const x of daftar) if (x.user === me && namaFolder(x.folder) === lama) { x.folder = b; n++; }
    return n;
  }

  /* Menghapus folder TIDAK menghapus isinya: semuanya pindah ke Umum. */
  function hapusFolder(daftar, me, nama) {
    if (namaFolder(nama) === FOLDER_UMUM) throw new Error('Folder "Umum" tidak bisa dihapus.');
    let n = 0;
    for (const x of daftar) if (x.user === me && namaFolder(x.folder) === nama) { x.folder = ''; n++; }
    return n;
  }

  /* Tautan tim (dulu menu Dashboard Lain). Ikonnya memakai nama ikon v1 (Material), digambar ulang di app.js. */
  const IKON_DASHBOARD = ['dashboard', 'bar_chart', 'timeline', 'table_chart', 'description', 'assignment', 'school', 'event'];

  function simpanDashboard(data, me, f, id, waktu) {
    wajibIzin(me, 'tautanTim.kelola');
    const title = teks(f.title);
    if (!title) throw new Error('Judul tautan tim wajib diisi.');
    const url = tautanRapi(f.url);
    if (!url) throw new Error('Alamat tautan tim tidak valid.');
    const isi = { title, url, deskripsi: teks(f.deskripsi), icon: IKON_DASHBOARD.includes(f.icon) ? f.icon : 'dashboard' };
    if (id) {
      const d = data.dashboards.find(x => x.id === id);
      if (!d) throw new Error('Tautan tim tidak ditemukan.');
      return Object.assign(d, isi);
    }
    const d = { id: `d${waktu}-${data.dashboards.length}`, ...isi };
    data.dashboards.push(d);
    catatLog(data, 'create', 'Tautan tim', `"${title}" ditambahkan`, me, waktu);
    return d;
  }

  function hapusDashboard(data, me, id, waktu) {
    wajibIzin(me, 'tautanTim.kelola');
    const i = data.dashboards.findIndex(x => x.id === id);
    if (i < 0) throw new Error('Tautan tim tidak ditemukan.');
    const [d] = data.dashboards.splice(i, 1);
    catatLog(data, 'delete', 'Tautan tim', `"${d.title}" dihapus`, me, waktu);
  }

  function cari(data, q, batas = 50) {
    const kata = String(q || '').trim().toLowerCase();
    if (!kata) return [];
    const namaProyek = new Map(data.projects.map(p => [p.id, p.name]));
    return data.tasks.filter(t => [t.id, t.title, orang(t.pic).nama, t.platform, t.kategori, t.sub, namaProyek.get(t.project) || '']
      .join(' ').toLowerCase().includes(kata)).slice(0, batas);
  }

  /* ---------- Master (0.14.0) ----------
     Daftar pilihan yang diatur Manager dan Dev di halaman Master, seperti Dropdown Master v1:
     sub-stage, platform, kategori item paket (dengan alur langkahnya), satuan item, label
     prioritas, nama dan bobot capaian, serta nama tim. Isi bawaannya di kode ini (PRD v3);
     perubahannya disimpan di tab `master` spreadsheet v2, satu baris per isian
     { jenis, kunci, aktif, urutan, ...data }, dan diterapkan lewat aturMaster (di browser dan
     di server). Daftar hidup diubah di tempat, jadi semua rujukan ikut berubah.

     Kunci yang sudah dipakai data (kode sub-stage, nama platform, kategori, satuan) tak bisa
     diganti atau dihapus, hanya dinonaktifkan: tak ditawarkan lagi, tapi data lamanya tetap
     terbaca. Status, tahap ADDIE, dan peran mengikuti alur kerja, jadi bukan bagian Master. */
  const JENIS_MASTER = ['tim', 'substage', 'platform', 'satuan', 'prioritas', 'capaian', 'kategori', 'izin'];
  const BAWAAN = {
    tim: Object.values(TIM).map(t => ({ kunci: t.kode, nama: t.nama, singkat: t.singkat, aktif: true })),
    substage: SUB_TAHAP.map(s => ({ kunci: s.kode, nama: s.nama, tim: s.tim, reviewManager: s.reviewManager, aktif: true })),
    platform: PLATFORM.map((p, i) => ({ kunci: p, aktif: true, urutan: i + 1 })),
    satuan: SATUAN_PAKET.map((p, i) => ({ kunci: p, aktif: true, urutan: i + 1 })),
    prioritas: PRIORITAS.map(([kunci, label]) => ({ kunci, label, aktif: true })),
    capaian: CAPAIAN.map(c => ({ kunci: c.kode, nama: c.nama, bobot: Math.round(c.bobot * 100), aktif: true })),
    kategori: KATEGORI_PAKET.map(([label, kunci], i) => ({ kunci, label, alur: ALUR_PAKET[label].slice(), aktif: true, urutan: i + 1 })),
    izin: IZIN.filter(x => !x.tetap).map(x => ({ kunci: x.kunci, peran: x.peran.slice(), aktif: true })),
  };
  /* Daftar lengkap (termasuk yang nonaktif) yang sedang berlaku, untuk halaman Master. */
  const MASTER_KINI = {};
  const POLA_KODE_SUB = /^(A|D|DV|I|E|R)([1-9][0-9]?)$/;
  const KODE_TIM = Object.keys(TIM);
  const KODE_CAPAIAN = CAPAIAN.map(c => c.kode);
  const ya2 = v => (v === undefined || v === null || v === '' ? true : v === true || /^(ya|true|1|aktif)$/i.test(String(v).trim()));
  const angkaUrut = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 999);
  const urutKodeSub = (a, b) => {
    const t = x => ['A', 'D', 'V', 'I', 'E', 'R'].indexOf(tahapDariKode(x.kunci));
    const n = x => Number(POLA_KODE_SUB.exec(x.kunci)[2]);
    return t(a) - t(b) || n(a) - n(b);
  };
  /* Kunci kategori juga nama kolom catatannya di paket (p.latsol, …), jadi tak boleh sama dengan
     isian paket lain. */
  const KUNCI_PAKET = new Set(['id', 'name', 'program', 'namapaket', 'platform', 'marselpic', 'tagline', 'benefit', 'tanggal', 'tujuan',
    'produkpic', 'catatan', 'updatedby', 'updatedat', 'createdby', 'createdat', 'mirror', 'items', 'links', 'rumpun', 'arsip', 'daftarbuka', 'daftartutup',
    'constructor', 'prototype', 'tostring', 'valueof', 'hasownproperty']);
  /* Kunci kategori baru dari labelnya: huruf kecil dan angka saja. */
  function kunciKategori(label, dipakai) {
    const dasar = String(label || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'kategori';
    let k = /^[a-z]/.test(dasar) ? dasar : 'k' + dasar;
    for (let n = 2; dipakai.has(k) || KUNCI_PAKET.has(k); n++) k = dasar + n;
    return k;
  }

  /* Satu isian → bentuk bersih. ketat = isian dari halaman Master (galat bila tak sah);
     longgar = baris dari tab (yang tak sah dilewati supaya aplikasi tetap jalan). */
  function bersihMaster(jenis, b, ketat) {
    const x = b && typeof b === 'object' ? b : {};
    const salah = pesan => { if (ketat) throw new Error(pesan); return null; };
    const teksM = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    const aktif = ya2(x.aktif);
    const urutan = angkaUrut(x.urutan);
    const kunci = teksM(x.kunci);
    switch (jenis) {
      case 'substage': {
        const kode = kunci.toUpperCase();
        if (!POLA_KODE_SUB.test(kode)) return salah('Kode jenis pekerjaan diawali A, D, DV, I, E, atau R lalu angka, mis. DV10 atau R5.');
        const nama = teksM(x.nama);
        if (nama.length < 2 || nama.length > 80) return salah('Nama jenis pekerjaan wajib diisi (2–80 karakter).');
        const tim = String(x.tim || '').toUpperCase();
        if (tim && !KODE_TIM.includes(tim)) return salah('Tim pemilik tidak dikenal.');
        const review = x.reviewManager === true || /^(ya|true|1)$/i.test(String(x.reviewManager == null ? '' : x.reviewManager).trim());
        // Yang dihapus (2.24.0) tetap tersimpan sebagai penanda: kodenya tak dipakai ulang.
        const dihapus = x.dihapus === true || /^(ya|true|1)$/i.test(String(x.dihapus == null ? '' : x.dihapus).trim());
        // Pekerjaan rutin tak ditinjau.
        return { kunci: kode, nama, tim, reviewManager: tahapDariKode(kode) !== 'R' && review, aktif: aktif && !dihapus, ...(dihapus ? { dihapus: true } : {}) };
      }
      case 'platform':
      case 'satuan': {
        const maks = jenis === 'platform' ? 40 : 20;
        if (!kunci || kunci.length > maks) return salah(`Nama ${jenis} wajib diisi (paling panjang ${maks} karakter).`);
        return { kunci, aktif, urutan };
      }
      case 'prioritas': {
        if (!PRIORITAS.some(([k]) => k === kunci)) return salah('Tingkat prioritas tidak dikenal.');
        const label = teksM(x.label);
        if (!label || label.length > 20) return salah('Label prioritas wajib diisi (paling panjang 20 karakter).');
        return { kunci, label, aktif: true };
      }
      case 'capaian': {
        if (!KODE_CAPAIAN.includes(kunci)) return salah('Capaian tidak dikenal.');
        const nama = teksM(x.nama);
        if (nama.length < 2 || nama.length > 30) return salah('Nama capaian wajib diisi (2–30 karakter).');
        const bobot = Math.round(Number(x.bobot));
        if (!Number.isFinite(bobot) || bobot < 1 || bobot > 100) return salah('Bobot capaian 1–100 (%).');
        return { kunci, nama, bobot, aktif: true };
      }
      case 'tim': {
        if (!KODE_TIM.includes(kunci)) return salah('Tim tidak dikenal.');
        const nama = teksM(x.nama);
        if (nama.length < 2 || nama.length > 40) return salah('Nama tim wajib diisi (2–40 karakter).');
        const singkat = teksM(x.singkat).toUpperCase() || SINGKAT_TIM[kunci];
        if (!/^[A-Z0-9]{2,6}$/.test(singkat)) return salah('Singkatan tim 2–6 huruf atau angka, mis. DAE.');
        return { kunci, nama, singkat, aktif: true };
      }
      case 'kategori': {
        const label = teksM(x.label);
        if (label.length < 2 || label.length > 40) return salah('Nama kategori wajib diisi (2–40 karakter).');
        if (!/^[a-z][a-z0-9]{1,30}$/i.test(kunci) || KUNCI_PAKET.has(kunci.toLowerCase())) return salah('Kunci kategori tidak sah.');
        const alur = (Array.isArray(x.alur) ? x.alur : String(x.alur || '').split(/[\s,]+/)).map(teksM).filter(Boolean);
        if (!alur.length || alur.length > 14) return salah('Alur kategori berisi 1–14 langkah.');
        const langkah = [];
        for (const l of alur) {
          const [kode, cap = ''] = l.split(':');
          const k = String(kode).toUpperCase();
          if (!POLA_KODE_SUB.test(k) || tahapDariKode(k) === 'R') return salah(`Langkah "${l}" bukan jenis pekerjaan proyek.`);
          if (cap && !KODE_CAPAIAN.includes(cap)) return salah(`Capaian "${cap}" tidak dikenal.`);
          langkah.push(cap ? `${k}:${cap}` : k);
        }
        return { kunci, label, alur: langkah, aktif, urutan };
      }
      case 'izin': {
        // Izin per peran (2.29.0): hanya yang bisa diatur; urutan peran tetap.
        const iz = IZIN_PER.get(kunci);
        if (!iz || iz.tetap) return salah('Izin tidak dikenal atau tak bisa diatur.');
        const daftar = Array.isArray(x.peran) ? x.peran : String(x.peran || '').split(',');
        // Manager hanya mengawasi permintaan ke DAE (2.46.0): centangnya dibuang, juga dari baris lama di tab.
        return { kunci, peran: PERAN_IZIN.filter(p => daftar.map(teksM).includes(p) && !(iz.tanpaManager && p === 'manager')), aktif: true };
      }
      default:
        return salah('Jenis master tidak dikenal.');
    }
  }

  /* Bawaan + baris tab (yang sama kuncinya menimpa) → daftar lengkap jenis itu, sudah terurut. */
  function susunMaster(jenis, baris) {
    const per = new Map(BAWAAN[jenis].map(x => [String(x.kunci).toLowerCase(), { ...x }]));
    for (const b of baris || []) {
      if (!b || b.jenis !== undefined && b.jenis !== jenis) continue;
      const x = bersihMaster(jenis, b, false);
      if (x) per.set(String(x.kunci).toLowerCase(), x);
    }
    const daftar = [...per.values()];
    if (jenis === 'substage') return daftar.sort(urutKodeSub);
    if (['platform', 'satuan', 'kategori'].includes(jenis)) return daftar.sort((a, b) => (a.urutan || 999) - (b.urutan || 999));
    return daftar;
  }

  /* '' kalau daftar itu utuh; kalau tidak, kalimat yang menjelaskan apa yang harus dibetulkan.
     subAktif = kode sub-stage yang aktif (untuk alur kategori); alurAktif = kode yang dipakai
     alur kategori aktif (untuk menonaktifkan sub-stage). */
  function salahMaster(jenis, daftar, { subAktif = null, subAda = null, alurAktif = null } = {}) {
    const unik = (nama, ambil) => {
      const lihat = new Map();
      for (const x of daftar) {
        const k = String(ambil(x)).toLowerCase();
        if (lihat.has(k)) return `${nama} "${ambil(x)}" ganda.`;
        lihat.set(k, true);
      }
      return '';
    };
    if (jenis === 'platform' || jenis === 'satuan') {
      if (!daftar.some(x => x.aktif)) return `Sisakan paling sedikit satu ${jenis} yang aktif.`;
      return unik(jenis === 'platform' ? 'Platform' : 'Satuan', x => x.kunci);
    }
    if (jenis === 'kategori') {
      if (!daftar.some(x => x.aktif)) return 'Sisakan paling sedikit satu kategori yang aktif.';
      const ganda = unik('Kategori', x => x.label);
      if (ganda) return ganda;
      for (const k of daftar) {
        const bertanda = k.alur.filter(l => l.split(':')[1]);
        const tanda = bertanda.map(l => l.split(':')[1]);
        const urut = tanda.map(t => KODE_CAPAIAN.indexOf(t));
        // Sejak 2.26.0 satu capaian boleh di beberapa langkah (tercapai setelah semuanya selesai);
        // yang tak boleh: mundur, mis. Konten siap sesudah Ter-input.
        const mundur = urut.findIndex((u, i) => i && u < urut[i - 1]);
        if (mundur > 0) {
          return `Alur ${k.label}: capaian tak boleh mundur (${CAPAIAN.map(c => c.nama).join(' → ')}): ${namaCapaian(tanda[mundur])} di ${bertanda[mundur].split(":")[0]} dipasang sesudah ${namaCapaian(tanda[mundur - 1])} di ${bertanda[mundur - 1].split(":")[0]}.`;
        }
        if (!tanda.includes('tayang')) return `Alur ${k.label}: tandai langkah terakhirnya "tayang" (100%).`;
        for (const l of k.alur) {
          const kode = l.split(':')[0];
          if (subAda && !subAda.has(kode)) return `Alur ${k.label}: jenis pekerjaan ${kode} tidak ada.`;
          if (subAktif && k.aktif && !subAktif.has(kode)) return `Alur ${k.label}: jenis pekerjaan ${kode} nonaktif. Aktifkan dulu atau ganti langkahnya.`;
        }
      }
      return '';
    }
    if (jenis === 'substage') {
      if (alurAktif) {
        const dipakai = daftar.find(s => !s.aktif && alurAktif.has(s.kunci));
        if (dipakai) return `${dipakai.kunci} dipakai alur kategori paket. Ganti langkah alurnya dulu di bagian Kategori.`;
      }
      if (!daftar.some(s => s.aktif && tahapDariKode(s.kunci) === 'R')) return 'Sisakan paling sedikit satu jenis rutin (R) yang aktif.';
      return '';
    }
    // Singkatan dipakai di tab proyek, chip, dan saringan, jadi tak boleh kembar (2.19.0).
    if (jenis === 'tim') return unik('Singkatan tim', x => x.singkat || SINGKAT_TIM[x.kunci]);
    if (jenis === 'capaian') {
      const bobot = KODE_CAPAIAN.map(k => (daftar.find(x => x.kunci === k) || {}).bobot);
      if (bobot.some((b, i) => i && b <= bobot[i - 1])) return `Bobot capaian harus naik berurutan: ${KODE_CAPAIAN.join(' < ')}.`;
      if (bobot[bobot.length - 1] !== 100) return 'Bobot "tayang" harus 100%: paket baru selesai saat tayang.';
      return '';
    }
    return '';
  }

  /* Terapkan satu jenis ke daftar hidup (di tempat). */
  function pakaiMaster(jenis, daftar) {
    MASTER_KINI[jenis] = daftar;
    if (jenis === 'izin') {
      IZIN_KINI.clear();
      for (const x of daftar) IZIN_KINI.set(x.kunci, x.peran.slice());
    }
    if (jenis === 'tim') for (const t of daftar) Object.assign(TIM[t.kunci], { nama: t.nama, singkat: t.singkat || SINGKAT_TIM[t.kunci] });
    if (jenis === 'substage') {
      SUB_TAHAP.length = 0;
      SUB_PER_KODE.clear();
      for (const s of daftar) {
        const o = { kode: s.kunci, nama: s.nama, tim: s.tim, reviewManager: !!s.reviewManager, tahap: tahapDariKode(s.kunci), aktif: s.aktif, ...(s.dihapus ? { dihapus: true } : {}) };
        // Yang dihapus tak ditawarkan di mana pun, tapi namanya tetap terbaca untuk data lama
        // (mis. data contoh di browser lain atau impor ulang).
        if (!s.dihapus) SUB_TAHAP.push(o);
        SUB_PER_KODE.set(o.kode, o);
      }
    }
    if (jenis === 'platform') { PLATFORM.length = 0; PLATFORM.push(...daftar.filter(x => x.aktif).map(x => x.kunci)); }
    if (jenis === 'satuan') { SATUAN_PAKET.length = 0; SATUAN_PAKET.push(...daftar.filter(x => x.aktif).map(x => x.kunci)); }
    if (jenis === 'prioritas') for (const p of PRIORITAS) p[1] = (daftar.find(x => x.kunci === p[0]) || { label: p[1] }).label;
    if (jenis === 'capaian') {
      for (const c of CAPAIAN) {
        const x = daftar.find(d => d.kunci === c.kode);
        if (x) Object.assign(c, { nama: x.nama, bobot: x.bobot / 100 });
        BOBOT[c.kode] = c.bobot;
      }
    }
    if (jenis === 'kategori') {
      KATEGORI_SEMUA.length = 0;
      KATEGORI_PAKET.length = 0;
      for (const k of Object.keys(ALUR_PAKET)) delete ALUR_PAKET[k];
      for (const k of daftar) {
        KATEGORI_SEMUA.push([k.label, k.kunci]);
        if (k.aktif) KATEGORI_PAKET.push([k.label, k.kunci]);
        ALUR_PAKET[k.label] = k.alur.slice();
      }
      PAKET_PRODUK.length = 0;
      PAKET_PRODUK.push(...KATEGORI_SEMUA.map(([label, kunci]) => [kunci, label]), ['catatan', 'Catatan produk']);
    }
  }

  /* Baris tab master → semua daftar hidup. Jenis yang isiannya merusak (mis. tab diubah manual)
     tak diterapkan: kembali ke bawaan, dan alasannya dikembalikan per jenis. */
  function aturMaster(baris) {
    const salah = {};
    for (const jenis of JENIS_MASTER) {
      const daftar = susunMaster(jenis, (baris || []).filter(b => b && b.jenis === jenis));
      const konteks = jenis === 'kategori' ? { subAda: new Set(SUB_TAHAP.map(s => s.kode)) } : {};
      const s = salahMaster(jenis, daftar, konteks);
      if (s) salah[jenis] = s;
      pakaiMaster(jenis, s ? susunMaster(jenis, []) : daftar);
    }
    return salah;
  }

  /* Isian halaman Master → baris bersih; galat kalau isian itu atau daftar hasilnya tak sah. */
  function periksaMaster(jenis, b, barisLain = []) {
    if (!JENIS_MASTER.includes(jenis)) throw new Error('Jenis master tidak dikenal.');
    const lain = (barisLain || []).filter(r => r && r.jenis === jenis);
    const baru = !!(b && b.baru);
    const daftarKini = MASTER_KINI[jenis] || susunMaster(jenis, lain);
    // Kategori baru: kuncinya dibuat dari label, tak boleh menabrak yang sudah ada.
    const kunci = jenis === 'kategori' && baru ? kunciKategori(b.label, new Set(daftarKini.map(d => String(d.kunci).toLowerCase()))) : b && b.kunci;
    const sama = d => String(d.kunci).toLowerCase() === String(kunci == null ? '' : kunci).replace(/\s+/g, ' ').trim().toLowerCase();
    // Mengubah yang sudah ada: isian yang tak dikirim tetap seperti sebelumnya (mis. hanya menonaktifkan).
    const asal = baru ? null : daftarKini.find(sama);
    const isian = Object.fromEntries(Object.entries(b || {}).filter(([, v]) => v !== undefined));
    const x = bersihMaster(jenis, { ...(asal || {}), ...isian, kunci }, true);
    const lama = daftarKini.find(d => String(d.kunci).toLowerCase() === String(x.kunci).toLowerCase());
    if (jenis === 'substage') periksaHapusSub(x, lama, baru);
    // Item paket merujuk kategorinya lewat nama, jadi nama kategori tetap.
    if (jenis === 'kategori' && !baru && lama && x.label !== lama.label) throw new Error(`Nama kategori "${lama.label}" tak bisa diganti: item paket lama merujuk ke nama itu. Buat kategori baru, lalu nonaktifkan yang lama.`);
    if (jenis === 'kategori' && baru) {
      // kunci sudah unik
    } else if (baru && lama) {
      throw new Error(`"${x.kunci}" sudah ada. Ubah yang sudah ada, atau aktifkan lagi kalau nonaktif.`);
    } else if (!baru && !lama) {
      throw new Error(`"${x.kunci}" tidak ditemukan.`);
    }
    const daftar = susunMaster(jenis, [...lain.filter(r => String(r.kunci).toLowerCase() !== String(x.kunci).toLowerCase()), x]);
    const kategoriAktif = (MASTER_KINI.kategori || susunMaster('kategori', [])).filter(k => k.aktif);
    const konteks = jenis === 'kategori'
      ? { subAda: new Set(SUB_TAHAP.map(s => s.kode)), subAktif: new Set(SUB_TAHAP.filter(s => s.aktif !== false).map(s => s.kode)) }
      : jenis === 'substage' ? { alurAktif: new Set(kategoriAktif.flatMap(k => k.alur.map(l => l.split(':')[0]))) } : {};
    const salah = salahMaster(jenis, daftar, konteks);
    if (salah) throw new Error(salah);
    return { jenis, ...x };
  }
  const daftarMaster = jenis => (MASTER_KINI[jenis] || susunMaster(jenis, [])).map(x => ({ ...x }));

  /* ---------- Hapus sub-stage (2.24.0, permintaan user) ----------
     Kode sub-stage adalah identitas: disimpan di task, tertulis di judul task hasil elaborasi,
     Riwayat Aktivitas, komentar, dan pesan. Karena itu:
     - hanya sub-stage yang belum dipakai task mana pun (data contoh dan data real) dan tak ada
       di alur kategori paket yang bisa dihapus; yang sudah dipakai cukup dinonaktifkan;
     - yang dihapus tetap tercatat (penanda dihapus) dan kodenya tak dipakai ulang; kode baru
       melanjutkan dari nomor terbesar yang pernah ada di tahap itu;
     - nomor yang tersisa tak digeser;
     - E12 menutup siklus dan dirujuk langsung oleh aturan, jadi tak bisa dihapus atau
       dinonaktifkan.
     Yang terhapus bisa dipulihkan dengan kode yang sama. */
  const SUB_TERKUNCI = ['E12'];
  const awalanTahap = tahap => (tahap === 'V' ? 'DV' : tahap);
  function kodeSubBerikut(tahap) {
    const awal = awalanTahap(tahap);
    const nomor = daftarMaster('substage').map(s => POLA_KODE_SUB.exec(s.kunci)).filter(m => m && m[1] === awal).map(m => Number(m[2]));
    const n = Math.max(0, ...nomor) + 1;
    return n < 100 ? awal + n : '';
  }
  /* sumber = [{ label, tasks }]: '' kalau kode itu belum dipakai task mana pun. */
  function salahHapusSub(kode, sumber) {
    const pakai = (sumber || []).map(x => [x.label, (x.tasks || []).filter(t => t.sub === kode).length]).filter(([, n]) => n);
    if (!pakai.length) return '';
    return `${kode} dipakai ${pakai.map(([l, n]) => `${n} task${l ? ' di ' + l : ''}`).join(' dan ')}, jadi tak bisa dihapus. Nonaktifkan saja: tak ditawarkan lagi untuk task baru, task lamanya tetap terbaca.`;
  }
  function periksaHapusSub(x, lama, baru) {
    if (lama && lama.dihapus) {
      if (baru) throw new Error(`${x.kunci} pernah ada lalu dihapus. Kode yang dihapus tak dipakai ulang supaya task dan riwayat lama tak berubah arti; pakai ${kodeSubBerikut(tahapDariKode(x.kunci))}.`);
      if (x.dihapus) throw new Error(`${x.kunci} sudah dihapus. Pulihkan dulu kalau ingin mengubahnya.`);
    }
    if (SUB_TERKUNCI.includes(x.kunci) && (x.dihapus || !x.aktif)) {
      throw new Error(`${x.kunci} · Final approval menutup siklus dan dirujuk langsung oleh aturan, jadi tak bisa dihapus atau dinonaktifkan.`);
    }
    if (x.dihapus) {
      const alur = (MASTER_KINI.kategori || []).filter(k => k.alur.some(l => l.split(':')[0] === x.kunci)).map(k => k.label);
      if (alur.length) throw new Error(`${x.kunci} dipakai alur kategori paket ${alur.join(', ')}. Ganti langkah alurnya dulu di bagian Kategori.`);
    }
  }

  /* Pindahkan sub-stage ke kode lain (2.25.0, permintaan user): pengganti "hapus lalu tambah"
     kalau hanya kegiatannya yang ingin dipindah ke kode lain. Nama, tim pemilik, dan review
     Manager pindah ke kode baru (kode yang belum pernah ada); alur kategori paket yang memakai
     kode lama ikut diganti. Kode lama dihapus kalau belum dipakai task (dipakai = jumlah task di
     data yang sedang dipakai), selain itu dinonaktifkan: task lamanya tetap memakai kode lama.
     Mengembalikan baris Master yang harus ditulis, berurutan (kode baru, alur, kode lama), dan
     daftar hidup sudah memakai hasilnya; gagal = daftar hidup dikembalikan ke baris semula. */
  function pindahSub(dari, ke, baris, dipakai) {
    const asal = daftarMaster('substage').find(s => s.kunci === dari && !s.dihapus);
    if (!asal) throw new Error(`Jenis pekerjaan ${dari || '(kosong)'} tidak ditemukan.`);
    if (SUB_TERKUNCI.includes(dari)) throw new Error(`${dari} · Final approval menutup siklus dan dirujuk langsung oleh aturan, jadi tak bisa dipindah.`);
    const kode = String(ke == null ? '' : ke).trim().toUpperCase();
    if (!kode) throw new Error('Isi kode tujuan.');
    if (kode === dari) throw new Error(`Pilih kode selain ${dari}.`);
    const ada = daftarMaster('substage').find(s => s.kunci === kode && !s.dihapus);
    if (ada) throw new Error(`${kode} sudah dipakai jenis pekerjaan "${ada.nama}". Pilih kode yang belum ada, mis. ${kodeSubBerikut(tahapDariKode(kode))}.`);
    const alurAsal = daftarMaster('kategori').filter(x => x.alur.some(l => l.split(':')[0] === dari)).map(x => x.label);
    if (alurAsal.length && tahapDariKode(kode) === 'R') throw new Error(`${dari} dipakai alur kategori paket ${alurAsal.join(', ')}, jadi kode tujuannya harus jenis pekerjaan proyek, bukan rutin (R).`);
    const awal = (baris || []).slice();
    let kini = awal;
    const tulis = [];
    const pakai = x => {
      kini = [...kini.filter(r => !(r.jenis === x.jenis && String(r.kunci).toLowerCase() === String(x.kunci).toLowerCase())), x];
      tulis.push(x);
      aturMaster(kini);
    };
    try {
      pakai(periksaMaster('substage', { baru: true, kunci: kode, nama: asal.nama, tim: asal.tim, reviewManager: asal.reviewManager }, kini));
      for (const k of daftarMaster('kategori').filter(x => x.alur.some(l => l.split(':')[0] === dari))) {
        const alur = k.alur.map(l => { const [c, cap] = l.split(':'); return c === dari ? (cap ? `${kode}:${cap}` : kode) : l; });
        pakai(periksaMaster('kategori', { kunci: k.kunci, alur }, kini));
      }
      pakai(periksaMaster('substage', dipakai > 0 ? { kunci: dari, aktif: false } : { kunci: dari, dihapus: true }, kini));
    } catch (err) {
      aturMaster(awal);
      throw err;
    }
    return tulis;
  }
  const labelPrioritas = kunci => (PRIORITAS.find(([k]) => k === kunci) || [kunci, kunci])[1];
  for (const jenis of JENIS_MASTER) MASTER_KINI[jenis] = susunMaster(jenis, []);

  /* ---------- Data real: perintah dan perubahan (2.16.0) ----------
     Data contoh hidup di browser masing-masing. Data real dipakai bersama: setiap perubahan
     dikirim ke server sebagai PERINTAH { id, aksi, isi, oleh, at, hari } — isi hanya berisi ID dan
     isian form. Server menjalankannya dengan aturan yang sama (jalankanPerintah) di atas data real
     terkini, lalu menyimpan PERUBAHANNYA (bedaData: baris yang berubah per koleksi) di spreadsheet.
     Semua browser menerapkan perubahan itu apa adanya (terapkanUbah), tanpa menjalankan aturan
     lagi: perubahan organogram, Master, atau aturan di versi berikutnya tak bisa menggugurkan
     riwayat. Bentuk ini juga yang nanti dipindah ke MySQL (satu baris = satu baris tabel). */
  const dataKosong = () => ({ projects: [], tasks: [], packages: [], inisiatif: [], permintaan: [], permintaanDae: [], perpanjangan: [], dashboards: [], links: [], notes: [], setoran: [], nomor: [], log: [] });
  const cariDi = (daftar, id, nama) => {
    const x = (daftar || []).find(y => y.id === id);
    if (!x) throw new Error(`${nama} ${id || '(kosong)'} tidak ditemukan.`);
    return x;
  };
  const tugas = (d, x) => cariDi(d.tasks, x.task, 'Task');
  const proyekX = (d, x) => cariDi(d.projects, x.proyek, 'Proyek');
  const paketX = (d, x) => cariDi(d.packages, x.paket, 'Paket');
  const mintaDaeX = (d, x) => cariDi(d.permintaanDae, x.permintaan, /^MTM-/.test(x.permintaan) ? 'Permintaan' : 'Permintaan ke tim DAE');
  /* aksi → (data, isi, me, waktu, hari). Nama aksinya = nama fungsi aturannya. */
  const AKSI_DATA = {
    taskBaru: (d, x, me, w, h) => taskBaru(d, x.f || {}, me, w, h),
    taskAnak: (d, x, me, w, h) => taskAnak(d, cariDi(d.tasks, x.induk, 'Task induk'), x.f || {}, me, w, h),
    ambilBantuan: (d, x, me, w) => ambilBantuan(d, tugas(d, x), me, w),
    tolakBantuan: (d, x, me, w) => tolakBantuan(d, tugas(d, x), x.alasan, me, w),
    ubahTask: (d, x, me, w) => ubahTask(d, tugas(d, x), x.f || {}, me, w),
    terapkanAksi: (d, x, me, w) => terapkanAksi(d, tugas(d, x), x.kunci, me, w, x.catatan, { selesaiKerja: x.selesaiKerja, nilai: x.nilai || null }),
    // Tanggal kerja untuk input susulan (2.63.0): koreksi oleh PIC-nya.
    ubahTanggalKerja: (d, x, me, w) => ubahTanggalKerja(d, tugas(d, x), x.f || {}, me, w),
    setujuiBanyak: (d, x, me, w) => setujuiBanyak(d, x.tasks, x.versi, me, w),
    isiOutput: (d, x, me, w) => isiOutput(d, tugas(d, x), x.isi, me, w),
    tambahBukti: (d, x, me, w) => tambahBukti(d, tugas(d, x), x.f || {}, me, w),
    hapusBukti: (d, x, me, w) => hapusBukti(d, tugas(d, x), x.bukti, me, w),
    tambahSubtask: (d, x, me, w) => tambahSubtask(d, tugas(d, x), x.f || {}, me, w),
    ubahSubtask: (d, x, me, w) => ubahSubtask(d, tugas(d, x), x.sub, x.f || {}, me, w),
    hapusSubtask: (d, x, me, w) => hapusSubtask(d, tugas(d, x), x.sub, me, w),
    centangSubtask: (d, x, me, w) => centangSubtask(d, tugas(d, x), x.sub, x.done, me, w),
    setorkan: (d, x, me, w) => setorkan(d, tugas(d, x), x.f || {}, me, w),
    hapusSetoran: (d, x, me, w) => hapusSetoran(d, x.setoran, me, w),
    proyekBaru: (d, x, me, w) => proyekBaru(d, x.f || {}, me, w),
    setKeputusan: (d, x, me, w) => setKeputusan(d, proyekX(d, x), x.keputusan, me, w),
    mulaiSiklus: (d, x, me, w) => mulaiSiklus(d, proyekX(d, x), me, w),
    setArsip: (d, x, me, w) => setArsip(d, proyekX(d, x), !!x.arsip, me, w),
    tautkanPaket: (d, x, me, w) => tautkanPaket(d, proyekX(d, x), x.paket || '', me, w),
    ikutPaket: (d, x, me, w) => ikutPaket(d, proyekX(d, x), x.paket || '', !!x.ikut, me, w),
    paketBaru: (d, x, me, w) => paketBaru(d, x.f || {}, me, w),
    duplikatPaket: (d, x, me, w) => duplikatPaket(d, paketX(d, x), x.f || {}, me, w),
    inisiatifBaru: (d, x, me, w) => inisiatifBaru(d, x.f || {}, me, w),
    ubahInisiatif: (d, x, me, w) => ubahInisiatif(d, cariDi(d.inisiatif, x.inisiatif, 'Inisiatif'), x.f || {}, me, w),
    hapusInisiatif: (d, x, me, w) => hapusInisiatif(d, cariDi(d.inisiatif, x.inisiatif, 'Inisiatif'), me, w),
    tempelInisiatif: (d, x, me, w) => tempelInisiatif(d, tugas(d, x), x.inisiatif || '', me, w),
    pindahPembaruan: (d, x, me, w) => pindahPembaruan(d, x.tasks, x.inisiatif, x.asal, me, w),
    // Pembaruan proyek (2.45.0).
    sambungProyek: (d, x, me, w) => sambungProyek(d, tugas(d, x), x.proyek || '', me, w),
    duplikatProyek: (d, x, me, w, h) => duplikatProyek(d, proyekX(d, x), x.f || {}, me, w, h),
    simpanPaket: (d, x, me, w) => simpanPaket(d, paketX(d, x), x.f || {}, me, w),
    hapusPaket: (d, x, me, w) => hapusPaket(d, paketX(d, x), me, w),
    aturTunggu: (d, x, me, w) => aturTunggu(d, tugas(d, x), x, me, w),
    simpanAlur: (d, x, me, w, h) => simpanAlur(d, proyekX(d, x), x.f || {}, me, w, h),
    hapusProyek: (d, x, me, w) => hapusProyek(d, proyekX(d, x), me, w),
    ubahProyek: (d, x, me, w) => ubahProyek(d, proyekX(d, x), x.f || {}, me, w),
    // Proyek umum (2.51.0).
    pindahTahapUmum: (d, x, me, w) => pindahTahapUmum(d, tugas(d, x), x.tahap || '', me, w),
    // Penutupan Proyek umum ditinjau Manager (2.52.0).
    ajukanTutupUmum: (d, x, me, w) => ajukanTutupUmum(d, proyekX(d, x), x.catatan || '', me, w),
    jawabTutupUmum: (d, x, me, w) => jawabTutupUmum(d, proyekX(d, x), !!x.setuju, x.alasan || '', me, w),
    hapusTask: (d, x, me, w) => hapusTask(d, x.tasks || x.task, me, w),
    ubahNamaPaket: (d, x, me, w) => ubahNamaPaket(d, paketX(d, x), x.nama, me, w),
    elaborasiPaket: (d, x, me, w, h) => elaborasiPaket(d, paketX(d, x), x.f || {}, me, w, h),
    simpanDashboard: (d, x, me, w) => simpanDashboard(d, me, x.f || {}, x.id || '', w),
    hapusDashboard: (d, x, me, w) => hapusDashboard(d, me, x.id, w),
    // Permintaan lanjutan (2.36.0).
    mintaLanjutan: (d, x, me, w, h) => mintaLanjutan(d, tugas(d, x), x.f || {}, me, w, h),
    terimaPermintaan: (d, x, me, w, h) => terimaPermintaan(d, cariDi(d.permintaan, x.permintaan, 'Permintaan'), x.f || {}, me, w, h),
    tolakPermintaan: (d, x, me, w) => tolakPermintaan(d, cariDi(d.permintaan, x.permintaan, 'Permintaan'), x.alasan, me, w),
    batalkanPermintaan: (d, x, me, w) => batalkanPermintaan(d, cariDi(d.permintaan, x.permintaan, 'Permintaan'), me, w),
    alihkanPermintaan: (d, x, me, w) => alihkanPermintaan(d, cariDi(d.permintaan, x.permintaan, 'Permintaan'), x.ke, me, w),
    aturUrutanProyek: (d, x, me, w) => aturUrutanProyek(d, proyekX(d, x), !!x.ketat, me, w),
    // Permintaan ke tim DAE (2.46.0).
    kirimMintaDae: (d, x, me, w, h) => kirimMintaDae(d, teks(x.proyek) ? proyekX(d, x) : null, x.f || {}, me, w, h),
    kirimMintaTim: (d, x, me, w, h) => kirimMintaTim(d, teks(x.proyek) ? proyekX(d, x) : null, x.f || {}, me, w, h),
    terimaMintaTim: (d, x, me, w, h) => terimaMintaTim(d, mintaDaeX(d, x), x.f || {}, me, w, h),
    ubahMintaDae: (d, x, me, w, h) => ubahMintaDae(d, mintaDaeX(d, x), x.f || {}, me, w, h),
    terimaMintaDae: (d, x, me, w, h) => terimaMintaDae(d, mintaDaeX(d, x), x.f || {}, me, w, h),
    tolakMintaDae: (d, x, me, w) => tolakMintaDae(d, mintaDaeX(d, x), x.alasan, me, w),
    tanyaMintaDae: (d, x, me, w) => tanyaMintaDae(d, mintaDaeX(d, x), x.teks, me, w),
    balasMintaDae: (d, x, me, w) => balasMintaDae(d, mintaDaeX(d, x), x.teks, me, w),
    komentariMintaDae: (d, x, me, w) => komentariMintaDae(d, mintaDaeX(d, x), x.teks, me, w),
    nilaiMintaDae: (d, x, me, w) => nilaiMintaDae(d, mintaDaeX(d, x), x.nilai || {}, me, w),
    aturPetaMintaDae: (d, x, me, w) => aturPetaMintaDae(d, x.peta || {}, me, w),
    // Pulihkan task yang terhapus (2.44.0).
    pulihkanTask: (d, x, me, w) => pulihkanTask(d, x, me, w),
    // Perpanjangan tenggat (2.41.0).
    ajukanPerpanjangan: (d, x, me, w, h) => ajukanPerpanjangan(d, tugas(d, x), x.f || {}, me, w, h),
    jawabPerpanjangan: (d, x, me, w, h) => jawabPerpanjangan(d, cariDi(d.perpanjangan, x.perpanjangan, 'Pengajuan perpanjangan'), x.f || {}, me, w, h),
    batalkanPerpanjangan: (d, x, me, w) => batalkanPerpanjangan(d, cariDi(d.perpanjangan, x.perpanjangan, 'Pengajuan perpanjangan'), me, w),
  };
  /* Menjalankan satu perintah dengan aturan, lalu menyamakan tahap proyek (seperti sesudah klik
     di aplikasi). Tak pernah melempar: { ok, hasil, pindah } atau { ok: false, galat }. Yang gagal
     bisa saja sudah mengubah sebagian data, jadi pemanggil menyusun ulang datanya. */
  function jalankanPerintah(data, p) {
    const fn = Object.prototype.hasOwnProperty.call(AKSI_DATA, p.aksi) ? AKSI_DATA[p.aksi] : null;
    if (!fn) return { ok: false, galat: `Perubahan "${p.aksi}" tidak dikenal.` };
    try {
      const hasil = fn(data, p.isi || {}, p.oleh, p.at, p.hari || isoHari(p.at));
      return { ok: true, hasil, pindah: segarkanTahap(data, p.at, p.oleh) };
    } catch (e) {
      return { ok: false, galat: e && e.message ? e.message : String(e) };
    }
  }
  /* Perintah dari browser, diperiksa server sebelum dijalankan. Satu perintah muat di satu sel
     spreadsheet (batas sel 50.000 karakter). */
  const ISI_PERINTAH_MAKS = 40000;
  function periksaPerintah(p) {
    if (!p || typeof p !== 'object') throw new Error('Perubahan kosong.');
    const aksi = String(p.aksi || '');
    if (!Object.prototype.hasOwnProperty.call(AKSI_DATA, aksi)) throw new Error(`Perubahan "${aksi || '(kosong)'}" tidak dikenal.`);
    if (!p.isi || typeof p.isi !== 'object' || Array.isArray(p.isi)) throw new Error('Isi perubahan tidak valid.');
    const json = JSON.stringify(p.isi);
    if (json.length > ISI_PERINTAH_MAKS) throw new Error('Perubahan ini terlalu besar untuk disimpan sekaligus.');
    const id = String(p.id || '');
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new Error('ID perubahan tidak valid.');
    const hari = String(p.hari || '');
    if (hari && !/^\d{4}-\d{2}-\d{2}$/.test(hari)) throw new Error('Tanggal perubahan tidak valid.');
    return { id, aksi, isi: JSON.parse(json), hari, at: Number(p.at) || 0 };
  }
  /* Hasil perintah dalam bentuk kecil (ID saja), untuk dikirim balik ke browser. */
  function ringkasHasil(h) {
    if (!h || typeof h !== 'object') return null;
    if (h.project && Array.isArray(h.tasks)) return { project: h.project.id, tasks: h.tasks.map(t => t.id) };
    if (Number.isInteger(h.dipindah) && h.inisiatif) return { dipindah: h.dipindah, tetap: h.tetap, inisiatif: h.inisiatif };
    if (Number.isInteger(h.disetujui)) return { disetujui: h.disetujui };
    return h.id ? { id: h.id } : null;
  }
  /* Koleksi data real. Link Saya dan Catatan Saya tetap pribadi di browser. DEPAN = data baru
     ditaruh di depan, sama dengan fungsi pembuatnya (unshift); selebihnya di belakang (push). */
  const KOLEKSI_REAL = ['projects', 'tasks', 'packages', 'inisiatif', 'permintaan', 'permintaanDae', 'perpanjangan', 'setoran', 'dashboards', 'nomor'];
  const DEPAN = new Set(['projects', 'tasks', 'packages', 'inisiatif', 'permintaan', 'permintaanDae', 'perpanjangan']);
  /* Perubahan dari a ke b: baris yang baru atau berubah (pasang), yang hilang (hapus), dan
     log baru. Membandingkan per baris lewat JSON-nya. */
  function bedaData(a, b) {
    const ubah = {};
    for (const k of KOLEKSI_REAL) {
      const lama = new Map((a[k] || []).map(x => [x.id, JSON.stringify(x)]));
      const ada = new Set();
      const pasang = [];
      for (const x of b[k] || []) {
        ada.add(x.id);
        if (lama.get(x.id) !== JSON.stringify(x)) pasang.push(x);
      }
      const hapus = [...lama.keys()].filter(id => !ada.has(id));
      if (pasang.length || hapus.length) ubah[k] = { ...(pasang.length ? { pasang } : {}), ...(hapus.length ? { hapus } : {}) };
    }
    const logLama = new Set((a.log || []).map(l => l.id));
    const log = (b.log || []).filter(l => !logLama.has(l.id));
    if (log.length) ubah.log = log;
    return ubah;
  }
  /* Menerapkan perubahan apa adanya: hapus, timpa di tempat, lalu yang baru di depan/belakang. */
  function terapkanUbah(data, ubah) {
    if (!ubah) return data;
    for (const k of KOLEKSI_REAL) {
      const u = ubah[k];
      if (!u) continue;
      const daftar = data[k] || (data[k] = []);
      if (u.hapus && u.hapus.length) {
        const buang = new Set(u.hapus);
        for (let i = daftar.length - 1; i >= 0; i--) if (buang.has(daftar[i].id)) daftar.splice(i, 1);
      }
      const posisi = new Map(daftar.map((x, i) => [x.id, i]));
      const baru = [];
      for (const x of u.pasang || []) {
        const i = posisi.get(x.id);
        if (i === undefined) baru.push(x);
        else daftar[i] = x;
      }
      if (baru.length) {
        if (DEPAN.has(k)) daftar.unshift(...baru);
        else daftar.push(...baru);
      }
    }
    if (ubah.log && ubah.log.length) {
      data.log = data.log || [];
      data.log.unshift(...ubah.log);
      if (data.log.length > 1000) data.log.length = 1000;
    }
    return data;
  }

  return {
    MANAGER, KAPASITAS, STATUS, TAHAP, PERAN, ORANG,
    JENIS_MASTER, PLATFORM, PRIORITAS, KATEGORI_SEMUA, aturMaster, periksaMaster, susunMaster, salahMaster, daftarMaster, labelPrioritas,
    ORANG_BAWAAN, DEV, PERAN_ORANG, TIM_LEAD, susunOrang, salahOrganogram, periksaOrang, aturOrang, nonaktif,
    orang, timDari, inisial, isoHari, selisihHari, tambahHari, akhirPekan, jarakHariKerja, hariKerjaBerikut, tambahHariKerja, hariTelat, wajibHariKerja, TENGGAT_AKHIR_PEKAN,
    selesai, aktif, indeks, depsBelum, duplikatPaket, duplikatProyek, waktuKumpul, hariKumpul, lewatTenggat,
    BATAS_MUNDUR_KERJA, hariWib, jamWib, bacaWaktuKerja, teksWaktuKerja, adaJamKerja, waktuEfektif, hariEfektif, pakaiTanggalKerja, hariInput, terakhirEfektif,
    jenisTanggalKerja, bolehTanggalKerja, perluTanyaSelesai, bawaanSelesaiKerja, ubahTanggalKerja, FITUR,
    TIM_INISIATIF, STATUS_INISIATIF, bolehLihatInisiatif, bolehKelolaInisiatif, cariInisiatif, inisiatifBaru, ubahInisiatif, hapusInisiatif, tempelInisiatif, ringkasInisiatif, terhambat, ditandaiTertahan, telat, peninjau, bolehUbah, picBoleh, bolehBuatTask, subBolehBagi, bolehUbahTask, alasanTunggu,
    anakInisiatif, turunanInisiatif, jejakInisiatif, namaJalurInisiatif, urutInisiatif,
    pindahPembaruan, MAKS_PINDAH_PEMBARUAN,
    anakTask, bolehBuatAnak, alasanTakBisaBagi, picTurunan, pilihanPicUbah, taskAnak, tambahSubtask, ubahSubtask, hapusSubtask, tungguTahap,
    aksiUntuk, terapkanAksi, aksiPindah, catatLog, taskBaru, proyekBaru,
    JENIS_UMUM, TEMPLAT_TAHAP, TAHAP_UMUM_MAKS, proyekUmum, bolehKelolaUmum, rapikanTahapUmum, ubahProyekUmum, pilihanPicUmum, bolehTaskUmum,
    pindahTahapUmum, ringkasProyekUmum, namaTahapUmum, timPemilikUmum,
    peninjauTutup, tutupDiajukan, bolehAjukanTutup, ajukanTutupUmum, jawabTutupUmum, antreTutupUmum, semuaBeresUmum,
    penugasanManager, tinjauRutin, TANPA_TINJAU_RUTIN,
    bantuanLuarTim, menungguAmbil, penanggung, menanggung, lingkupSetim, calonBantuan, bolehJawabBantuan, ambilBantuan, tolakBantuan,
    MAKS_SETUJUI_BANYAK, bolehSetujuiBanyak, versiTinjauan, setujuiBanyak,
    TIM, SUB_TAHAP, subTahap, leadSub, namaSub, timOrang, timTask, jenisJalur, tahapDariKode, picSah,
    syaratAjukan, labelKeadaan, isiOutput, tambahBukti, hapusBukti, ubahTask, timProyek,
    namaTahap, SINGKAT_TAHAP, singkatTahap, tahapBerikut, ringkasProyek, antreKeputusan, tahapDihitung, segarkanTahap, siklusTutup, mulaiSiklus,
    KEPUTUSAN, setKeputusan, setArsip,
    pekerjaanSaya, perhatian, lingkupBoleh, lingkupAwal, lingkupSah, lingkupOrang, lingkupTask, lingkupKom, sorotProyek,
    angkaKerja, jumlahAngka, judulPembaruan, linimasaInisiatif, tanggapanPembaruan, belumDitanggapi,
    gabungDaftarPribadi, gabungPribadi, gabungMilik, periksaMilik, ringkasMilik, sidikMilik, MILIK_BUTIR_MAKS, MILIK_KIRIM_MAKS,
    ringkasPembaruan, bolehPembaruanProyek, sambungProyek, pembaruanProyek, ringkasPembaruanProyek,
    STATUS_PANJANG, pemberiTask, panjangMenunggu, panjangTask, bolehAjukanPanjang, bolehJawabPanjang, ajukanPerpanjangan, jawabPerpanjangan,
    batalkanPerpanjangan, panjangMasuk, pulihkanTask,
    STATUS_MINTA, leadDari, anggotaTimLead, peninjauMinta, bolehMinta, bolehJawabMinta, bolehAlihkanMinta, bolehBatalMinta, mintaLanjutan, terimaPermintaan, tolakPermintaan,
    batalkanPermintaan, alihkanPermintaan, permintaanDari, asalPermintaan, permintaanMasuk, hariKerja, umurMinta, mintaLama, BATAS_MINTA, kolomPapan, bebanOrang, laporan, cari,
    anggotaTimKode, mintaKeDae, tujuanMinta, timKu, bolehMintaTim, tujuanMintaTim, alasanTakBisaMintaTim, proyekMintaTim, kirimMintaTim, terimaMintaTim, proyekTerimaMinta, subTerimaMinta, jenisTerimaMinta, mintaTimMenunggu,
    TIM_DAE, JENIS_MINTA_DAE, perluTinjau, peringatanPeninjauDae, timPemintaDae, mintaDaeTanpaPeninjau, pengawasDae, alasanTakBisaPulihMintaDae, STATUS_MINTA_DAE, LANGKAH_MINTA_DAE, labelJenisMinta, peninjauDae, anggotaDae, bolehLihatMintaDae, bolehKelolaMintaDae,
    bolehAturPetaMintaDae, bolehKomentarMintaDae, bolehUbahMintaDae, bolehCatatMintaDae, calonPemintaDae, tujuanMintaDae, bukaMintaDae, timPemilikProyek, alasanTakBisaMintaDae, bolehMintaDae, kirimMintaDae,
    ubahMintaDae, terimaMintaDae, tolakMintaDae, tanyaMintaDae, balasMintaDae, komentariMintaDae, aturPetaMintaDae, petaMintaDae, cariMintaDae,
    mintaDaeProyek, asalMintaDae, taskMintaDae, mintaDaeMenunggu, langkahMintaDae, mintaDaeTerbuka, keteranganMintaDae, revisiTerakhir,
    KUOTA_DAE, TARGET_LAYANAN_DAE, MULAI_KPI_LAYANAN, KRITERIA_NILAI, PANDUAN_NILAI, HARI_UBAH_NILAI, NILAI_WAJIB_KOMENTAR, artiNilai, timPengirimDae, lihatSemuaMintaDae, lihatMintaDae,
    mintaDaeTerlihat, proyekMintaDae, kuotaDae, kuotaBulanDae, penilaianDae, sudahDinilaiDae, belumDinilaiDae, rataNilaiDae, batasUbahNilaiDae, calonPenilaiDae, alasanTakBisaNilaiDae, bolehNilaiDae,
    periksaNilaiDae, nilaiMintaDae, mintaDaeDitanya, mintaDaeBelumDinilai, kuartalDari, rentangKuartal, daftarKuartalDae, disetujuiDae, tepatMintaDae, rekapLayananDae,
    PERIODE, rentang, laporanPeriode, PERIODE_REKAP, BATAS_DIAM_INISIATIF, rentangRekap, bolehRekapOrang, bolehRekapInisiatif, wadahTask, TANGGAP_CEPAT, cepatTanggapan, diamInisiatif, rekapKerja, SUSUN_REKAP, kelompokRekap, daftarTask, rentangTask, gridBulan, geserBulan,
    terlibat, notifikasi, JENIS_LOG, saringLog,
    notifikasiPengembangan, pembaruanBelumDibaca,
    JENIS_PERISTIWA, REAKSI, BATAS_PESAN, ruangTask, ruangProyek, ruangTim, bacaRuang, anggotaTim, bolehRuang, ruangTimSaya,
    periksaPeristiwa, susunObrolan, sebutan, menyebut, tanyaTerbuka, aktivitasTask, daftarUtas,
    PAKET_IDENTITAS, PAKET_PRODUK, KATEGORI_PAKET, SATUAN_PAKET, hitungTarget, ringkasPaket, bolehUbahPaket, paketBaru, simpanPaket, hapusPaket,
    setoranPaket, sisaTerbuka, elaborasiPaket, bolehSetor, setorkan, hapusSetoran, tautkanPaket, rencanaSinkronPaket, bersihItemPaket, batchLangkah, labelBatch,
    CAPAIAN, namaCapaian, batchSetoran, ALUR_PAKET, langkahAlur, proyekPengisi, paketProyek,
    paketTertaut, paketUtamaProyek, ikutPaket, capaianSub, saranSetor, perluSetoran, belumDisetor,
    FOLDER_UMUM, tautanRapi, judulTautan, kartuTautan, pesanCepatUntuk, kelompokFolder, simpanLink, simpanCatatan, tandaiLink, sematkanCatatan, hapusMilik, gantiNamaFolder, hapusFolder,
    WARNA_CATATAN, warnaiCatatan, pindahFolderCatatan, hapusCatatan, pulihkanCatatan, hitungChecklist, centangBaris, teksBarisCatatan, tandaiBarisTask, namaBerkas,
    JENIS_BLOK, blokCatatan, teksBlok, teksBlokDanBaris, nomorDaftar, pindahBlokKe, geserBlok, duplikatBlok,
    FOTO_MAKS, fotoSah, periksaFoto,
    AKSEN, AKSEN_BAWAAN, LATAR, KUAT_LATAR, PADAT, HURUF, HALAMAN_AWAL, BAHASA_TAMPILAN, STATUS_SIAP, EMOJI_STATUS, STATUS_TEKS_MAKS, SAMPUL_MAKS, sampulSah,
    tampilanBawaan, periksaTampilan, statusAktif, tokenAksen, kontras,
    IKON_DASHBOARD, simpanDashboard, hapusDashboard,
    centangSubtask, dataKosong, AKSI_DATA, jalankanPerintah, periksaPerintah, ringkasHasil, KOLEKSI_REAL, bedaData, terapkanUbah,
    KODE_AI, AKSI_AGEN, PESAN_AGEN, PERAN_IZIN, IZIN, izin, izinPeran,
    ULANG_AGENDA, PENGINGAT_AGENDA, periksaAgenda, adaPadaTanggal, kejadianAgenda, waktuPengingat, periksaEmail,
    JAWABAN_ACARA, KAIT_ACARA, PESERTA_MAKS, acaraBersama, pemilikAgenda, ikutAcara, bolehLihatAgenda, jawabanAcara, rekapJawaban, pengingatUntuk,
    kejadianBerikut, bentrokAcara, periksaPeserta, gabungAcara, jawabAcara, ubahNotulen, tandaiTindak, notifAcara,
    tautanGoogle, icsAgenda, teksKalender, wajibIzin, tolakIzin,
    platformPaket, rapikanPlatform, jadwalDaftar, daftarBeririsan, ubahNamaPaket,
    SINGKAT_TIM, singkatTim, labelTim, TIM_PROYEK, tugasSiklus, timJalur, ditunggu, tungguBelum, masihMenahan, pengingatFase, aturUrutanProyek, proyekKetat, putaranTunggu, tungguSingkat, faseTim, gerbangProyek, putaranProyek,
    alurKerja, akarTask, judulTask, judulPokok, simpanAlur, bolehSusunAlur, tebakSub, kunciInput, perluSyarat, MAKS_LANGKAH_ALUR, taskUtama, pelakuTask, QC_KONTEN, pembuatKonten, salahQc, LIBUR, liburPada, RUMUS_KPI, ATURAN_KPI, hitungKpi,
    bolehAturTunggu, aturTunggu, ringkasHapusProyek, hapusProyek, ubahProyek, SUB_TERKUNCI, kodeSubBerikut, salahHapusSub, pindahSub, bolehHapusTask, ringkasHapusTask, hapusTask, MAKS_HAPUS_TASK,
  };
}));
