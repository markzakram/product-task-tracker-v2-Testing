/* =============================================================================
   panduan.js — isi halaman Panduan, dan pencari contohnya di data contoh.

   Isinya berupa data (judul, tujuan, langkah); tampilannya digambar app.js. Ilustrasinya
   juga dibuat app.js, dari komponen aplikasi sendiri dengan teks contoh, bukan tangkapan
   layar: selalu sesuai tampilan terbaru, dan berkas publik tak memuat data sungguhan
   (folder public/ bisa dibuka tanpa PIN).

   cariContoh() memilih contoh yang cocok di data yang sedang dimuat, mis. task staff yang
   syarat ajukannya belum lengkap, supaya tombol "Coba sekarang" tetap jalan walau data
   contoh diimpor ulang. null = contohnya sudah terpakai (mis. proyeknya sudah diarsipkan);
   Reset data contoh mengembalikannya.

   Dipakai browser (window.Panduan) dan tes (require).
   ========================================================================== */

(function (akar, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else akar.Panduan = buat();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Tab halaman Panduan. Staff, Lead, dan Manager sama dengan nama peran di inti.js. */
  const BAGIAN = [
    { id: 'mulai', judul: 'Mulai di sini', ket: 'Tiga hal yang perlu diketahui sebelum mencoba.' },
    { id: 'konsep', judul: 'Konsep', ket: 'Aturan yang berlaku di semua halaman.' },
    { id: 'staff', judul: 'Staff', ket: 'Mengerjakan task sampai disetujui.' },
    { id: 'lead', judul: 'Lead', ket: 'Membagi pekerjaan, meninjau hasil, dan mengubah rancangan paket jadi proyek.' },
    { id: 'manager', judul: 'Manager', ket: 'Membaca keadaan divisi dan memutuskan nasib proyek.' },
    { id: 'istilah', judul: 'Istilah', ket: 'Kamus singkat istilah yang dipakai di aplikasi.' },
  ];

  /* Ilustrasi yang tersedia; gambarnya ada di app.js (ILUSTRASI). */
  const ILUSTRASI = ['reset', 'palet', 'status', 'kode', 'tahap', 'progres', 'syarat', 'revisi', 'tahan', 'antrean', 'tinjau', 'formtask',
    'elaborasi', 'keputusan', 'bottleneck'];

  /* **teks** = tebal. coba: true = ada tombol "Coba sekarang" (lihat cariContoh). */
  const PANDUAN = [
    {
      id: 'mulai-prototipe', peran: 'mulai', judul: 'Apa yang sedang Anda buka', tujuan: 'Mengenal aplikasi dan data contohnya.', ilustrasi: 'reset',
      langkah: [
        'Ini prototipe **ProductTrack v2**: alur kerja Divisi Produk mengikuti PRD v3, dengan tahap kerja Riset, Rancangan, Produksi, Tayang, dan QC.',
        'Datanya **data contoh**: data v1 sungguhan ditambah skenario latihan. Ada paket TKA yang sedang diproduksi, paket OJK yang siklusnya sudah selesai, dan paket UTBK yang belum dielaborasi.',
        'Perubahan Anda hanya tersimpan **di browser ini**. Coba apa saja; orang lain tidak terganggu.',
        'Ingin mengulang dari awal? Tekan **Reset data contoh** di kaki sidebar (di ponsel: Menu).',
      ],
    },
    {
      id: 'mulai-profil', peran: 'mulai', judul: 'Masuk sebagai siapa', tujuan: 'Melihat aplikasi dari sisi Staff, Lead, atau Manager.',
      langkah: [
        'Setelah PIN, pilih profil Anda sendiri. Tampilan menyesuaikan peran: Staff dan Lead mulai di **Hari Ini**, Manager di **Proyek**.',
        'Profil **bergembok** memakai **PIN pribadi**: masukkan PIN-nya saat memilih profil itu. PIN-nya dipasang lewat mode Dev, jadi orang lain tak bisa menulis pesan atau mengganti foto atas nama Anda.',
        'Untuk melihat sisi peran lain, klik foto Anda di kanan atas (di samping lonceng), lalu **Ganti profil**.',
        'Pasang **foto profil**: klik foto atau inisial Anda di kaki sidebar, atau buka menu foto di kanan atas lalu **Ganti foto profil**. Pilih foto, geser dan perbesar di bingkai bulat, lalu **Simpan foto**. Fotonya terlihat semua orang.',
        'Tombol **Coba sekarang** di panduan ini pindah ke profil yang cocok dengan sendirinya. Kotak **langkah panduan** di pojok bawah menemani selama Anda mencoba.',
      ],
    },
    {
      id: 'mulai-menu', peran: 'mulai', judul: 'Peta menu', tujuan: 'Tahu halaman mana untuk apa.',
      langkah: [
        '**Ringkasan**: **Hari Ini** (pekerjaan Anda per tenggat; Lead juga melihat antrean timnya), **Dashboard**, dan **Laporan**.',
        '**Pekerjaan**, berurutan seperti alurnya: **Rancangan Paket** (target paket) → **Proyek** (alur kerjanya) → **Task** → **Komunikasi** (utas per task, ruang tim, dan ruang proyek). **Permintaan** berisi permintaan antartim: yang **Terkirim** dari tim Anda dan yang **Masuk** ke tim Anda; Manager dan Dev melihat semuanya. Tim DAE, Manager, dan Dev juga melihat **Pengembangan**.',
        '**Task** satu halaman dengan lima tampilan. Deretan ikon di atas daftar menggantinya: Daftar, Kanban, Per orang, Timeline, dan **Kalender tim** (tenggat task, acara bersama, dan pendaftaran paket). Saringannya berlaku di semua tampilan.',
        'Yang terlihat mengikuti peran: **Staff** melihat task-nya sendiri, **Lead** juga task timnya (**Tim saya**), dan **Manager** juga para Lead serta seluruh divisi (**Semua**).',
        '**Ruang Saya**: **Kalender Saya** (agenda pribadi dan acara yang Anda ikuti), Link Saya (termasuk tautan tim), Catatan Saya, dan **Rekap Saya** (apa yang sudah Anda kerjakan per periode).',
        '**Manajer**: **Riwayat Aktivitas** (Manager) dan **Master** (Lead dan Manager), tempat daftar pilihan bersama diatur. Itu bawaannya: siapa yang boleh membuka halaman ini dan apa saja yang boleh dilakukan tiap peran diatur mode Dev di **Panel Dev → Izin**.',
        '**Sesuaikan tampilan** dan **Setel status** ada di menu foto Anda di kanan atas: warna aksen, latar, sampul, kepadatan, ukuran huruf, halaman awal, dan status ber-emoji. Semuanya milik profil Anda dan ikut ke perangkat lain.',
        '**Tema**: tombol bulan/matahari di samping lonceng memindah terang ↔ gelap dengan sekali klik. Untuk mengikuti tema perangkat, klik foto Anda di kanan atas lalu pilih **Sistem**; di menu yang sama ada **Ganti profil** dan **Keluar**. Pilihannya tersimpan di browser ini; bisa juga lewat Ctrl+K, ketik "tema".',
      ],
    },
    {
      id: 'mulai-cepat', peran: 'mulai', judul: 'Cari cepat, notifikasi, dan tautan', tujuan: 'Bergerak cepat tanpa menelusuri menu.', ilustrasi: 'palet',
      langkah: [
        'Tekan **Ctrl+K** (di Mac: ⌘K) atau klik kotak cari di atas. Ketik nama task, kode PRD, proyek, paket, catatan, atau halaman, lalu **Enter**.',
        'Kotak yang sama menjalankan aksi: **Tambah task**, **Catatan baru**, **Ganti profil**, **Reset data contoh**, dan lainnya.',
        '**Lonceng** di kanan atas berisi yang menyangkut Anda: task baru, task yang dikembalikan atau disetujui, tinjauan yang menunggu, pesan baru, serta sebutan dan pertanyaan untuk Anda.',
        'Setiap halaman, task, proyek, dan paket punya alamat sendiri. Tombol **Salin tautan** menyalinnya untuk dikirim di chat, dan tombol Back browser berfungsi.',
      ],
    },
    {
      id: 'mulai-ruang', peran: 'mulai', judul: 'Link Saya', tujuan: 'Menyimpan tautan kerja, serapi apa pun banyaknya.', coba: true,
      langkah: [
        'Tempel alamat di kotak atas lalu **Enter**; judulnya terisi sendiri. Bisa juga cukup **Ctrl+V** di halaman itu.',
        'Di data real, link tersimpan di server untuk profil Anda, jadi sama di alamat, browser, dan perangkat mana pun.',
        'Link dikelompokkan dalam kartu per folder. Klik **nama folder** untuk menciutkan atau membukanya, atau **Ciutkan semua** sekaligus. Pilihan ini diingat di browser ini.',
        'Menu **⋯** di kartu folder: **Sematkan ke atas** (paling atas, di atas Tautan tim), buka semua link sekaligus, ganti nama, atau hapus folder. Kartu berisi lebih dari 6 link dipotong; **Lihat semua** membukanya.',
        'Ikon di atas kartu berganti antara tampilan **kartu** dan **daftar ringkas**. Di komputer, **seret** link ke kartu folder lain untuk memindahkannya; ke Favorit berarti menandainya **★**.',
        'Kartu **Tautan tim** berisi dashboard dan laporan tim (dulu menu Dashboard Lain), dikelola Manager.',
      ],
    },
    {
      id: 'mulai-catatan', peran: 'mulai', judul: 'Catatan Saya', tujuan: 'Mencatat, mencentang, dan mengubah catatan jadi task.', coba: true,
      langkah: [
        'Pilih tampilan **dua panel** (daftar + editor) atau **kartu** (editor terbuka di jendela). Catatan dikelompokkan per folder yang bisa diciutkan; yang disematkan selalu di atas.',
        'Catatan **tersimpan sendiri** saat Anda menulis; **Ctrl+S** menyimpan seketika. Mulai dari **Templat** bila perlu: notulen rapat, rencana minggu, checklist QC, 1-on-1, atau tabel rencana produksi.',
        'Tulis langsung, seperti di Notion: tak ada mode Baca atau Sunting. Ketik **/** untuk memilih blok: judul, checklist, daftar, **tabel**, kutipan, atau garis pemisah. Toolbar di atas isi berisi pilihan yang sama.',
        'Pintasan: **#** lalu spasi untuk judul, **-** untuk daftar, **[]** untuk checklist, **1.** untuk daftar bernomor. **Enter** di checklist membuat butir berikutnya; Enter di butir kosong keluar dari daftar. **Tab** menjorokkan butir.',
        'Centang checklist langsung dengan mengekliknya. Di tabel, **Tab** pindah ke sel berikutnya; tombol di bawah tabel menambah atau menghapus baris dan kolom. Tempel sel dari Google Sheets untuk mengisi tabel sekaligus.',
        '**Pilih beberapa baris**: **Ctrl+A** untuk semua isi, seret tetikus melewati beberapa baris, Shift+klik, atau ketuk pegangan **⋮⋮** di kiri baris. Lalu **Delete** menghapus, **Ctrl+C**/**Ctrl+X** menyalin atau memotong, **Ctrl+D** menggandakan, dan **Alt+Shift+↑/↓** memindah; tombolnya juga muncul di toolbar. **Esc** kembali menulis.',
        '**Pindah baris**: seret pegangan **⋮⋮** ke tempat garis biru. Pintasan lain: **Ctrl+Enter** mencentang checklist, **Ctrl+Shift+X** mencoret, **Ctrl+E** menandai kode.',
        '**Jadikan task** membuat task dari satu blok catatan; nomor task-nya ditempel di ujung blok itu dan bisa diklik. **Ctrl+Z** mengurungkan perubahan.',
        'Beri **warna** untuk menandai catatan dan saring menurut warnanya. **Riwayat versi** menyimpan isi lama, jadi suntingan yang keliru bisa dipulihkan.',
        'Di data real, catatan tersimpan di server untuk profil Anda, jadi tetap ada saat Anda masuk dari alamat, browser, atau perangkat lain, juga sesudah **Keluar**. Kalau koneksi putus Anda tetap bisa menulis: isinya aman di browser dan terkirim otomatis begitu tersambung, dan keterangan di atas editor memberi tahu kalau belum terkirim.',
        'Catatan Saya boleh dibuka di beberapa tab sekaligus: isinya digabung dan tab lain ikut diperbarui. Kalau catatan yang sama diubah di dua perangkat, yang terbaru dipakai dan isi yang lain masuk **Riwayat versi**. Catatan yang hilang tanpa dihapus, tetapi riwayat versinya masih ada, ditawarkan lewat **Lihat dan pulihkan** di atas daftar.',
        'Tombol **Pilih** di atas daftar memilih beberapa catatan sekaligus untuk dihapus, dipindah ke folder, atau diberi warna. Catatan juga bisa diseret ke folder lain, atau ke **Disematkan**.',
        'Salah hapus? Tekan **Urungkan** pada pesan yang muncul (atau **Ctrl+Z**) dalam 10 detik; catatan dan riwayat versinya kembali.',
        'Catatan pribadi hanya tampil untuk profil Anda di aplikasi, tetapi tersimpan di Spreadsheet tim. Profil tanpa PIN bisa dibuka siapa saja yang tahu PIN umum, jadi pasang **PIN profil** kalau isinya penting. **Riwayat versi** tetap di browser tempat catatan ditulis. Unduh sebagai .txt atau **PDF** bila perlu disimpan di tempat lain; untuk PDF, pilih **Simpan sebagai PDF** di jendela cetak yang terbuka.',
      ],
    },
    {
      id: 'mulai-rekap', peran: 'mulai', judul: 'Rekap Saya', tujuan: 'Merangkum apa yang sudah dikerjakan, untuk dilaporkan atau bahan KPI.', coba: true,
      langkah: [
        'Buka **Rekap Saya** di Ruang Saya. Isinya otomatis dari task Anda; tak ada yang perlu diisi lagi.',
        'Pilih periode: **Minggu ini**, **Minggu lalu**, **Bulan ini**, **Bulan lalu**, atau **Pilih tanggal**. Yang selesai dihitung dalam periode itu; masih berjalan, terlambat, dan tertahan adalah keadaan hari ini.',
        '**Kelompokkan** yang selesai menurut **Proyek & inisiatif**, **Per hari**, atau **Per paket**. Pilihannya diingat di browser ini.',
        'Setiap task selesai menampilkan hasil kerja, tautan bukti, setoran ke rancangan paket, dan tanda **lewat tenggat** bila dikumpulkan sesudah tenggatnya. Task selesai tanpa hasil kerja disebut di atas supaya bisa dilengkapi.',
        'Pekerjaan yang baru diinput belakangan masuk ke periode saat dikerjakan: isi **Tanggal pengerjaan** saat menambah task rutin atau pembaruan, atau tekan **Ubah tanggal kerja** di detail task (paling lama 60 hari ke belakang, hanya oleh PIC-nya). Di rekap tertulis juga kapan diinput.',
        'Tim DAE juga melihat pembaruan Pengembangan dengan angka kerjanya (commit, sesi), tanggapan Manager, dan **Perlu dijawab** bila Manager menunggu jawaban Anda. Di samping ada **Inisiatif yang Anda pegang**: yang aktif tetapi tak diperbarui 7 hari atau lebih ditandai kuning.',
        '**Salin teks** menyiapkan rekap untuk WhatsApp atau email (tanda bintang jadi huruf tebal). Centang **Sertakan yang masih berjalan** dan **Sertakan tautan** sesuai kebutuhan. **Unduh PDF** membuka jendela cetak; pilih **Simpan sebagai PDF**.',
        '**Lead** bisa memilih **Tim** atau satu anggota timnya. **Manager** bisa memilih tim mana pun, satu orang, atau **Seluruh divisi**.',
      ],
    },
    {
      id: 'mulai-acara', peran: 'mulai', judul: 'Membuat acara dan rapat', tujuan: 'Mengundang orang dari tim mana pun, lalu mencatat hasilnya.', coba: true,
      langkah: [
        'Di **Kalender Saya**, tekan **Buat acara**. Bisa juga dari kartu **Acara** di halaman proyek, paket, atau inisiatif, atau ikon kalender di detail task (PIC dan peninjaunya langsung jadi peserta).',
        'Isi judul, tanggal, jam, lalu lokasi atau tautan rapat (Meet/Zoom) bila ada.',
        'Di **Peserta**, centang orangnya, atau tekan **+ RAD**, **+ LNA**, … untuk satu tim sekaligus. Peserta yang sudah punya acara lain di jam itu bertanda kuning.',
        'Centang **Terbuka** untuk acara yang boleh diikuti siapa pun, mis. demo produk atau sharing session. Tanpa itu, acaranya hanya terlihat oleh Anda dan pesertanya.',
        'Tautkan ke proyek, paket, atau inisiatif supaya acaranya tampil di halaman itu, lalu **Simpan**. Peserta mendapat notifikasi dan menjawab hadir atau tidak.',
        'Sesudah rapat, buka acaranya dan tekan **Tulis notulen**. Tambahkan butir tindak lanjut dengan PIC-nya, lalu **Jadikan task** di tiap butir.',
        'Pengingat ProductTrack hanya berbunyi selama aplikasinya terbuka. Untuk pengingat di ponsel, tekan **Google Calendar** atau **Unduh .ics** di detail acara.',
      ],
    },

    {
      id: 'konsep-status', peran: 'konsep', judul: 'Empat status dan labelnya', tujuan: 'Membaca keadaan task sekilas.', ilustrasi: 'status', coba: true,
      langkah: [
        'Setiap task berjalan lewat empat status: **Antre → Dikerjakan → Ditinjau → Selesai**.',
        'Label di sebelahnya dihitung sendiri: **Siap** (boleh dimulai), **Menunggu** (yang ditunggunya belum selesai: pekerjaan timnya, serah-terima dari tim lain, atau persetujuan Manager), **Revisi** (dikembalikan peninjau), dan **Tertahan** (ada hambatan, disertai alasan).',
        'Yang ditunggu dianggap cukup begitu **diajukan** untuk ditinjau atau **ditandai tertahan**: langkah berikutnya boleh mulai tanpa menunggu tinjauannya atau hambatannya beres. Task yang tertahan sendiri baru bisa lanjut setelah tandanya dilepas, dan **penutupan proyek** tetap menunggu semua task disetujui.',
        'Task proyek baru **Selesai** setelah disetujui peninjau. Task rutin langsung ditandai selesai oleh PIC-nya, kecuali yang dibuat staff sendiri: ditinjau Lead-nya dulu (task **show/hide harian** tidak).',
      ],
    },
    {
      id: 'konsep-kode', peran: 'konsep', judul: 'Jenis pekerjaan dan tim pemilik', tujuan: 'Memahami kode seperti DV8 atau E1 di setiap task.', ilustrasi: 'kode', coba: true,
      langkah: [
        'Setiap task punya **jenis pekerjaan** (mis. Produksi soal, QC soal). Kodenya hanya tampil di Master; awalannya menunjukkan kelompok: **A** Riset, **D** Rancangan, **DV** Produksi, **I** Tayang, **E** QC. Kode **R** (R1–R4) untuk pekerjaan rutin di luar proyek.',
        'Kode menentukan **tim pemilik**: **DAE** Data & AI Engineer, **RAD** Research, Academic & Development, **LNA** Learning & Architecture, **CLO** Content & Learning Operation, dan **MG** Manager. **Ketuk** kode, chip tim, atau label (mis. **Menunggu**) di mana pun: artinya muncul di tempat, dengan tautan ke **Istilah**.',
        'Peninjau: task staff ditinjau Lead-nya, task Lead ditinjau Manager. Permintaan awal, target, rancangan produk, dan penutupan proyek selalu ditinjau Manager, kecuali task turunan: itu ditinjau Lead yang membaginya.',
        'Daftar jenis pekerjaan diatur Lead dan Manager di halaman **Master**: kode baru bisa ditambah, nama, tim pemilik, dan tinjauannya diubah, dan yang tak dipakai lagi dinonaktifkan. Yang belum pernah dipakai task bisa **dihapus**; nomor lain tak bergeser dan kodenya tak dipakai ulang, jadi kode baru melanjutkan dari nomor terbesar (mis. E13).',
        'Kode berwarna biru muda menandai pekerjaan **lepas** warisan v1: pekerjaan produk yang tidak masuk proyek mana pun.',
      ],
    },
    {
      id: 'konsep-tahap', peran: 'konsep', judul: 'Alur per tim dan siklus', tujuan: 'Tahu siapa menunggu siapa di sebuah proyek.', ilustrasi: 'tahap', coba: true,
      langkah: [
        'Buka tab **Alur** di proyek, atau tampilan **Alur** di Task, untuk melihat satu rangkaian kerja dari awal sampai hasil.',
        '**Buat alur** (Lead dan Manager): tiap langkah cukup nama, PIC, dan tenggat, atau tekan **Isi langkah standar**. Pekerjaan yang boleh kapan saja ditambah di bagian **Di luar urutan**. Jenis pekerjaan, tanggal mulai, dan langkah yang bersamaan ada di **Rincian**. **Susun alur** mengubahnya kapan saja, dan **Duplikat** menyalin kerangkanya.',
        'Urutan di alur hanya **penunjuk giliran**: langkah berikutnya boleh dimulai duluan. Yang terkunci hanya **input ke SIADU**, sampai QC-nya disetujui; Lead atau Manager bisa membukanya di **Susun alur**.',
        'Langkah Anda bisa dikerjakan langsung di kartunya: cari di **Giliran Anda**, tekan **Mulai kerjakan**, lalu **Isi hasil dan ajukan**.',
        'QC soal, materi, dan video dikerjakan **orang lain**, bukan pembuatnya. Setelah QC disetujui, tim berikutnya diberi tahu.',
        'Halaman proyek punya tab **Pekerjaan** (alur dan task di luar alur), **Semua task**, dan **Info proyek** (keputusan, paket, persetujuan Manager, acara, riwayat). Kartu tim di bawahnya menunjukkan kemajuan tiap tim dan apa yang sedang dikerjakan; klik satu tim untuk menyaring.',
        'Urutan **fleksibel** secara bawaan: task Produksi boleh dimulai walau Riset timnya belum selesai. Yang belum beres tampil sebagai **pengingat** di detail task, tanpa menahan.',
        'Tim yang berbeda **tidak saling menunggu**, kecuali lewat **serah-terima** yang diatur Lead (mis. input LNA menunggu soal dari RAD). Permintaan awal dan target dari Manager sebaiknya selesai dulu; di proyek yang fleksibel ini juga hanya pengingat. Serah-terima yang diatur dan **penutupan proyek** tetap menahan.',
        '**Urutan ketat**: Lead atau Manager bisa memilih **Ketatkan urutan** di menu **⋯** proyek. Di proyek yang diketatkan, task baru bisa dimulai setelah pekerjaan timnya yang lebih awal selesai dan permintaan awal disetujui Manager. **Longgarkan urutan** mengembalikannya. Keadaannya tertulis di **Info proyek**.',
        '**Lead mengatur urutan timnya** lewat tombol **Atur urutan tunggu** (di **Semua task** proyek atau detail task): task mana yang ditunggu, termasuk dari tim lain, dan apakah ikut urutan pekerjaan timnya. Elaborasi paket sudah menyusun langkah tiap target jadi satu **alur**. Urutan yang membuat task saling menunggu ditolak.',
        'Proyek selalu terbuka di **Pekerjaan**, dengan **Giliran Anda** paling atas.',
        'Kartu **Perlu perhatian Anda** berisi yang belum terlihat di Giliran Anda: permintaan bantuan, revisi, yang terlambat, dan yang tertahan, masing-masing dengan tombolnya.',
        '**Hapus task**: di tab **Semua task** proyek, tekan **Pilih untuk dihapus**, centang task-nya (atau **Pilih semua**), lalu **Hapus**. Klik kartu tim dulu kalau hanya task satu tim. Turunan ikut terhapus bersama induknya. Satu task juga bisa dihapus dari tombol tempat sampah di detail task. Yang boleh: Manager, Lead untuk task timnya, dan staff untuk task yang ia buat sendiri.',
        'Proyek selesai setelah **penutupannya** disetujui Manager (**Info proyek → Tambah penutupan**). Penutupan menunggu semua task lain.',
        'Sesudah QC tidak ada tahap keenam. Manager memilih: **arsipkan** (tuntas), **mulai siklus berikutnya** (alur diulang dari Riset untuk perbaikan atau versi berikutnya), atau **tahan**.',
      ],
    },
    {
      id: 'konsep-progres', peran: 'konsep', judul: 'Progres rancangan paket', tujuan: 'Membaca angka progres paket.', ilustrasi: 'progres', coba: true,
      langkah: [
        'Setiap target paket yang dielaborasi menjadi satu **alur**. Contoh Latsol: Produksi soal → QC soal → Input ke SIADU → Generate paket → QC SIADU, Web, Android → Tayang. Input menunggu QC soal disetujui; urutan lainnya penunjuk giliran.',
        'Progres naik per **capaian**, saat langkahnya disetujui: konten siap **40%**, ter-input **60%**, lolos QC **85%**, tayang **100%** (bawaan PRD; nama dan bobotnya diatur Lead atau Manager di **Master**).',
        'Batang progres: biru = sudah tayang, biru muda = sebagian jalan, arsir ungu = sedang digarap.',
        'Di tabel target, satu chip = satu alur. Klik chip untuk membuka langkah bercapaian berikutnya.',
      ],
    },

    {
      id: 'staff-hari', peran: 'staff', judul: 'Melihat pekerjaan hari ini', tujuan: 'Tahu apa yang dikerjakan lebih dulu.', coba: true,
      langkah: [
        'Buka **Hari Ini**. **Kerjakan sekarang** berisi task yang terlambat dan yang bertenggat hari ini, dengan tombol **Mulai** langsung di barisnya; di bawahnya **7 hari ke depan**. Angka di bawah sapaan bisa diklik untuk melompat ke bagiannya.',
        'Baris **Konfirmasi** berarti tim lain meminta bantuan Anda. Baca catatannya, lalu tekan **Ambil** atau **Tolak** (wajib beri alasan). Sesudah diambil, catatannya ada di **Keterangan** task dan hasilnya ditinjau Lead yang meminta. Lead Anda juga bisa menjawabnya.',
        'Yang belum perlu ditindak dilipat dengan jumlahnya; klik judulnya untuk membuka. **Nanti**: tenggat lebih dari seminggu lagi, atau tanpa tenggat. **Belum bisa dikerjakan**: menunggu task lain, sedang ditinjau, atau tertahan, lengkap dengan alasannya.',
        '**Saya bantu** berisi task orang lain yang melibatkan Anda. Ceklis pengerjaan milik PIC task-nya, jadi ada di task Anda sendiri.',
        'Klik sebuah task untuk membuka detail dan tombol-tombolnya.',
        'Kartu **Agenda saya hari ini** berisi aktivitas pribadi Anda dari **Kalender Saya** (grup Ruang Saya): tambahkan agenda dengan jam, pengulangan, dan pengingat. Hanya Anda yang melihatnya.',
        'Undangan acara (rapat, review, sharing session) dari tim mana pun juga masuk Kalender Saya dan lonceng. Jawab **Hadir**, **Mungkin**, atau **Tidak hadir** di bagian **Menunggu jawaban Anda**.',
        'Bahasa tampilan (Indonesia atau English) dipilih dari menu akun di kanan atas; tersimpan untuk profil Anda.',
      ],
    },
    {
      id: 'staff-ajukan', peran: 'staff', judul: 'Mengerjakan task proyek sampai diajukan', tujuan: 'Menyelesaikan satu langkah proyek lalu mengirimnya ke peninjau.', ilustrasi: 'syarat', coba: true,
      langkah: [
        'Buka task-nya. Kartu **Langkah berikutnya** di atas memberi tahu apa yang perlu dilakukan sekarang. Kalau masih Antre, tekan **Mulai kerjakan** di bilah bawah.',
        'Di tab **Kerjakan**, buka **Hasil kerja** lalu tulis output-nya (mis. "40 soal lolos QC"), lalu tekan **Simpan**.',
        'Kalau ada, tempel tautan hasil kerja (Drive, Sheets, SIADU, …) lalu tekan **Tambah tautan**. Tautan ini opsional.',
        'Centang semua **ceklis pengerjaan**, kalau ada. Bilah **Syarat ajukan** di atasnya terisi satu per satu, dan yang masih kurang tertulis di bawahnya.',
        'Butir ceklis boleh punya **tautan** (opsional), mis. dokumen atau folder kerjanya: isi kolom **Tautan** saat menambah atau mengubah butir ceklis, lalu buka dari ikon di sampingnya.',
        'Setelah lengkap, tombol **Ajukan tinjau ke …** aktif. Tekan, dan task pindah ke Ditinjau.',
      ],
    },
    {
      id: 'staff-revisi', peran: 'staff', judul: 'Task dikembalikan (Revisi)', tujuan: 'Memperbaiki task yang belum disetujui.', ilustrasi: 'revisi', coba: true,
      langkah: [
        'Task yang dikembalikan kembali ke Dikerjakan dengan label **Revisi**.',
        'Alasannya tampil di kartu **Langkah berikutnya**; riwayat lengkapnya di tab **Riwayat**, dan percakapannya di tab **Diskusi**.',
        'Perbaiki hasilnya, perbarui output atau tautannya bila perlu, lalu **Ajukan** lagi.',
      ],
    },
    {
      id: 'staff-tahan', peran: 'staff', judul: 'Menandai task tertahan', tujuan: 'Memberi tahu tim bahwa ada hambatan.', ilustrasi: 'tahan', coba: true,
      langkah: [
        'Di detail task, tekan **Tandai tertahan** dan tulis alasannya, mis. "menunggu akses SIADU".',
        'Task tertahan tampil merah bagi Lead dan Manager, dan ikut terhitung di Dashboard.',
        'Setelah hambatannya beres, tekan **Lepas tanda tertahan**, lalu lanjutkan.',
        'Kalau tenggatnya tak terkejar, tekan **Minta perpanjangan tenggat** di samping tenggat (atau **Minta perpanjangan** di baris terlambat pada Hari Ini), pilih tanggal baru (hari kerja), dan tulis alasannya. Pengajuan langsung ke pemberi task; tenggat baru berlaku setelah disetujui.',
      ],
    },
    {
      id: 'staff-rutin', peran: 'staff', judul: 'Pekerjaan rutin (kode R)', tujuan: 'Mengerjakan task di luar proyek.', coba: true,
      langkah: [
        'Task rutin punya jenis: Rekap & administrasi, Report berkala, Show/hide harian, atau Pemeliharaan data.',
        'Yang **diberikan Lead** dan semua task **show/hide harian** tidak perlu ditinjau: tekan **Mulai kerjakan**, lalu **Tandai selesai** begitu beres.',
        'Yang **Anda buat sendiri** (selain show/hide harian) langsung bisa dikerjakan, tapi setelah beres tekan **Ajukan tinjau ke** Lead Anda. Output dan tautan hasil opsional. Kalau dikembalikan, perbaiki sesuai catatannya lalu ajukan lagi.',
        'Ketepatan waktu dihitung dari saat Anda **mengajukan**, jadi tidak terpengaruh kapan Lead sempat meninjau. Tanggal pengerjaan yang Anda isi terlihat oleh Lead.',
      ],
    },
    {
      id: 'staff-tambah', peran: 'staff', judul: 'Menambah task sendiri', tujuan: 'Mencatat pekerjaan Anda yang belum ada di daftar.', coba: true,
      langkah: [
        'Tekan **Tambah task** di kanan atas (di ponsel: tombol **+**).',
        'Di **Task ini untuk apa?**, pilih **Rutin** (kode R) untuk pekerjaan harian, atau **Proyek** bila pekerjaannya bagian dari proyek. Pilih sendiri jenis rutin atau **jenis pekerjaan**-nya; tidak ada pilihan bawaan. Jenis pekerjaan proyek yang tersedia hanya milik tim Anda; kotak cari muncul bila daftarnya panjang.',
        'PIC-nya otomatis Anda sendiri. Menyerahkan task ke orang lain tetap lewat Lead.',
        'Lead Anda mendapat notifikasi. Setelah beres, ajukan ke Lead untuk ditinjau, baik task proyek maupun rutin. Hanya task **show/hide harian** yang langsung ditandai selesai.',
        'Salah ketik? Task buatan sendiri bisa diperbaiki lewat **Ubah** di detail task.',
      ],
    },
    {
      id: 'staff-diskusi', peran: 'staff', judul: 'Berdiskusi di Komunikasi', tujuan: 'Bertanya, memberi kabar, dan menjawab tanpa keluar dari aplikasi.', coba: true,
      langkah: [
        'Buka **Komunikasi**. Kiri: **Belum dibaca**, **Menyebut saya**, **Perlu jawaban**, ruang tim, dan ruang proyek. Tengah: utas. Kanan: percakapan.',
        'Pesan tersimpan bersama di spreadsheet v2: semua orang melihat percakapan yang sama. Di detail task, bagian **Diskusi** memuat utas yang sama.',
        'Ketik **@** untuk menyebut orang (@Kiki) atau peran (@lead, @all atau @semua untuk semua orang). Yang disebut mendapat notifikasi di lonceng.',
        'Arahkan kursor ke pesan (di ponsel: ketuk) untuk memberi reaksi, **membalas** dengan kutipan, atau mengubah dan menghapus pesan sendiri.',
        'Tombol **?** di kotak tulis menandai pesan **perlu jawaban** dari orang yang disebut. Pesan itu ada di **Perlu jawaban** orang itu sampai dibalas atau ditandai beres.',
        'Enter mengirim, Shift+Enter membuat baris baru. Format ringan: **tebal** dengan dua bintang, _miring_ dengan garis bawah.',
        'Di utas task, **balasan cepat** di atas kotak tulis menyesuaikan peran Anda dan status task-nya (di ponsel: tombol kilat). Menekannya hanya menyisipkan teks, jadi masih bisa diubah sebelum dikirim.',
        'Kepala utas memuat aksi utama (Ajukan, Setujui, Kembalikan). **Tarik dari tinjauan** dan **Buka kembali** ada di menu **⋯** dan meminta konfirmasi. **Info task** di bawahnya bisa dibuka untuk output, proyek, dan syarat ajukan.',
        'Tautan Google Sheets, Docs, Slides, Forms, dan Drive tampil sebagai kartu kecil. Beberapa kejadian task berturut-turut (disetujui, dibuka kembali, diajukan) diringkas jadi satu baris; ketuk untuk melihat semuanya.',
      ],
    },
    {
      id: 'staff-minta', peran: 'staff', judul: 'Meminta lanjutan ke tim lain', tujuan: 'Meminta orang lain melanjutkan hasil kerja Anda, dan menjawab permintaan yang masuk.',
      langkah: [
        'Task Anda sudah **diajukan** atau **selesai**, dan hasilnya perlu dilanjutkan orang lain (mis. rancangan selesai, perlu dibuatkan prototype)? Buka detail task-nya, lalu tekan **Minta lanjutan**.',
        'Pilih orangnya (tim mana pun), tulis yang dibutuhkan, saran jenis pekerjaan, dan tenggat harapan. Proyek dan tautan ke task Anda ikut terlampir. Lead dan Manager juga bisa meminta dari task timnya.',
        'Permintaan belum jadi task. Penerimanya melihat kartu **Permintaan masuk** di **Hari Ini** dan notifikasi di lonceng. Kalau yang Anda pilih staff, Lead-nya ikut diberi tahu.',
        'Penerima menekan **Terima** (memilih PIC, jenis pekerjaan, dan tenggat; task masuk Antre di proyek yang sama dan tertaut ke task Anda), **Tolak** dengan alasan, atau **Tanya** lewat obrolan task asal.',
        'Saat task itu diajukan, yang meninjau adalah Lead tim Anda (tim peminta), bukan Manager. Manager hanya memantau. Pengecualiannya jenis pekerjaan yang memang direview Manager, dan permintaan di dalam tim sendiri.',
        'Lead tim penerima bisa **Alihkan** permintaan ke anggota timnya. Permintaan yang 2 hari kerja belum dijawab muncul di **Perlu perhatian** Dashboard.',
        'Status permintaan Anda ada di bagian **Permintaan lanjutan** pada task asal: menunggu, diterima (dengan tautan task barunya), atau ditolak beserta alasannya. Selama belum dijawab Anda bisa **Batalkan**; yang ditolak bisa **Kirim ulang** ke orang lain.',
      ],
    },

    {
      id: 'staff-minta-dae', peran: 'staff', judul: 'Meminta tim DAE membangun sesuatu', tujuan: 'Mengirim permintaan ke tim DAE, dengan atau tanpa proyek, lalu meninjau dan menilai hasilnya.',
      langkah: [
        'Tekan **Minta ke tim DAE** di **Ruang Saya**, di halaman **Permintaan**, atau di bawah judul proyek. Semua anggota RAD, LNA, dan CLO bisa mengirim (bagi Lead tombolnya **Minta ke tim lain**, lalu pilih DAE); anggota DAE membuat task biasa, dan Manager hanya mengawasi. Permintaan yang Anda sampaikan lewat chat atau rapat bisa dicatat Lead DAE atas nama Anda: Anda diberi tahu, dan tetap Anda yang meninjau serta menilai hasilnya.',
        'Isi **Yang diminta**. **Proyek** boleh dibiarkan **Tidak terkait proyek**; daftarnya hanya proyek yang punya task tim Anda. Pilih **Jenis**, tulis **Kebutuhan**, dan kalau perlu **Hasil yang diharapkan** (acuan Anda saat menilai), **Bahan riset** satu per baris ("Judul | https://…"), serta **Tenggat yang diharapkan**. Jenis menentukan inisiatif tujuan di DAE; Lead DAE bisa menggantinya.',
        'Permintaan belum jadi task. Lead DAE diberi tahu, lalu **menerima** (jadi task DAE di sebuah inisiatif), **bertanya** (statusnya **Ditanya** sampai Anda membalas; Anda juga bisa **Sunting** permintaannya), atau **menolak** dengan alasan.',
        'Statusnya ada di halaman **Permintaan**, yang berisi permintaan tim Anda, dan di blok **Permintaan ke tim lain** pada halaman proyeknya kalau proyek dipilih: Dikirim → Diterima → Dikerjakan → Ditinjau → Selesai, ditambah Ditanya, Revisi, atau Ditolak, lengkap dengan PIC DAE, tenggat, dan inisiatifnya.',
        'Hasilnya **wajib Anda tinjau**, bukan Lead Anda atau Manager. Saat PIC DAE mengajukan hasilnya, Anda diberi tahu dan task-nya masuk **Hari Ini**; blok permintaan juga punya tombolnya. **Setujui** menyelesaikan task dan permintaan; **Kembalikan untuk revisi** meminta catatan dan mengembalikan task ke PIC DAE, dan bisa berulang.',
        'Saat menekan **Setujui**, nilai hasilnya 1–10 untuk **Ketepatan waktu**, **Kesesuaian hasil**, dan **Komunikasi**. Panduannya: 1–4 kurang, 5–7 cukup, 8 sesuai harapan, 9–10 melebihi harapan. Komentar wajib kalau ada nilai 5 ke bawah. Belum sempat? Tekan **Setujui, nilai nanti**: permintaannya menunggu di **Hari Ini**, bagian **Belum dinilai**. Nilai bisa Anda ubah selama 7 hari. Kalau task-nya dibuka kembali lalu disetujui lagi, Anda menilai ulang.',
        'Kalau Anda tidak aktif lagi, atau ternyata PIC task-nya sendiri, yang meninjau adalah Lead tim Anda, lalu anggota aktif lain tim Anda (yang terlibat di proyek asal didahulukan). Tidak pernah Manager atau Dev. Kalau tim Anda tak punya anggota aktif sama sekali, hasilnya tetap menunggu dengan peringatan, dan Lead DAE serta Manager hanya memantau.',
        'Perpanjangan tenggat untuk task hasil permintaan Anda juga **Anda** yang memutuskan (bukan Manager). Kalau task-nya dihapus, dipulihkan, atau dibuka kembali sesudah Anda setujui, Anda diberi tahu lewat lonceng.',
      ],
    },
    {
      id: 'lead-antrean', peran: 'lead', judul: 'Memecah langkah jadi task turunan', tujuan: 'Membagi pekerjaan langkah yang Anda pegang ke staff tim, atau ke diri sendiri.', ilustrasi: 'antrean', coba: true,
      langkah: [
        'Langkah proyek yang jenis pekerjaan-nya milik tim Anda dan sudah bisa dimulai masuk **Kerjakan sekarang** di Hari Ini, bertanda **Siap dibagi**. Tekan **Bagi ke staff** di barisnya (atau di kartu **Perlu perhatian Anda** di halaman proyek): detail task terbuka di bagian **Task turunan**, siap diisi. **Kerjakan sendiri** memulainya tanpa task turunan.',
        'Buka langkahnya. Di bagian **Task turunan**, tulis bagian pekerjaannya, pilih PIC-nya (staff tim, atau **Anda sendiri**) dan tenggat, lalu tekan **Buat task turunan**. Ulangi untuk bagian lain.',
        '**Perlu bantuan tim lain?** Pilih PIC dari kelompok **Tim lain**, misalnya Dhea dari CLO, lalu isi **Catatan untuk PIC** dan tenggatnya (keduanya wajib). PIC itu atau Lead-nya menjawab **Ambil** atau **Tolak**. Task tetap di tim Anda, bertanda **Bantuan untuk** tim Anda, dan hasilnya Anda tinjau. Yang ditolak kembali ke Anda beserta alasannya; yang belum dijawab tampil di **Bantuan belum dijawab** di Hari Ini.',
        'Task turunan tampil menjorok di bawah langkah Anda. Yang dipegang staff Anda tinjau; yang Anda pegang sendiri langsung ditandai selesai. Lewat **Ubah task**, PIC langkah utama juga bisa diganti ke Lead atau staff aktif tim Anda, termasuk sesudah dibagi. PIC tiap task turunan tetap masing-masing.',
        'Setelah semua task turunan selesai, PIC langkah utama melengkapi output dan mengajukan ke peninjaunya. Tanpa task turunan pun bisa: kerjakan sendiri lewat **Mulai kerjakan**.',
        'Task tim Anda yang PIC-nya staff (di tahap mana pun, mis. Rancangan) juga bisa Anda bagi dari detail task-nya. Task yang sudah selesai atau sedang ditinjau tak bisa ditambah task turunan; alasannya tampil di bagian itu.',
      ],
    },
    {
      id: 'lead-tinjau-rutin', peran: 'lead', judul: 'Meninjau task rutin buatan tim', tujuan: 'Memeriksa pekerjaan yang dicatat staff sendiri di luar proyek.',
      langkah: [
        'Staff boleh membuat task rutin untuk dirinya sendiri tanpa menunggu izin. Anda diberi tahu saat task-nya dibuat, dan lagi saat hasilnya diajukan.',
        'Yang menunggu tinjauan ada di **Hari Ini**. Buka task-nya, lalu **Setujui** atau **Kembalikan** dengan catatan.',
        'Ada beberapa? Tekan **Setujui beberapa task** di **Hari Ini** atau **Task**, buka **Lihat hasil kerja**, centang yang sudah diperiksa, lalu setujui sekaligus. Daftarnya hanya task rutin buatan tim Anda; task proyek tetap ditinjau satu per satu.',
        'Kalau staff mengisi tanggal pengerjaan, tanggal itu tampil bersama tanggal pengajuannya. Tepat waktu atau tidaknya dihitung dari tanggal pengajuan.',
        'Tidak ikut ditinjau: task **show/hide harian**, task rutin yang Anda berikan ke staff, dan task Anda sendiri. Kalau Lead tidak aktif, yang meninjau Manager.',
      ],
    },
    {
      id: 'lead-minta-tim', peran: 'lead', judul: 'Meminta kerjaan ke tim lain', tujuan: 'Mengirim permintaan ke tim mana pun tanpa task atau proyek dasar, lalu meninjau hasilnya.',
      langkah: [
        'Tekan **Minta ke tim lain** di **Ruang Saya**, di halaman **Permintaan**, atau di bawah judul proyek. Khusus Lead. Staff bisa meminta lewat Anda, atau memakai permintaan lanjutan dari task-nya.',
        'Pilih **Ke tim**, lalu isi **Yang diminta**, **Kebutuhan**, dan **Tenggat yang diharapkan** (wajib). **Proyek** dan **Bahan** boleh kosong. Kalau memilih DAE, isi juga **Jenis**; permintaannya memakai kuota DAE dan Anda nilai setelah selesai.',
        'Permintaan ditujukan ke tim, dan Lead-nya yang memutuskan siapa yang mengerjakan. Anda boleh menyebut harapan lewat **Usulan PIC**; orangnya baru diberi tahu setelah permintaan diterima. Lead tim itu diberi tahu, lalu **menerima** dan memilih PIC-nya, **bertanya**, atau **menolak** dengan alasan. Tenggatnya bisa ia ubah saat menerima.',
        'Ikuti statusnya di **Permintaan → Terkirim**. Selama belum dijawab Anda bisa **Sunting**.',
        'Hasilnya **Anda yang meninjau**: **Setujui** atau **Kembalikan untuk revisi**. PIC wajib mengisi output sebelum mengajukan. Perpanjangan tenggatnya juga Anda yang memutuskan. Manager hanya memantau.',
      ],
    },
    {
      id: 'lead-terima-tim', peran: 'lead', judul: 'Menjawab permintaan dari tim lain', tujuan: 'Menerima, bertanya, atau menolak permintaan yang masuk ke tim Anda.',
      langkah: [
        'Permintaan baru masuk lonceng, **Hari Ini**, dan lencana **Permintaan**. Buka **Permintaan → Masuk**, lalu pilih permintaannya.',
        '**Terima, buat task**: pilih **PIC** dari tim Anda dan periksa **Tenggat**. Kalau pengirim mengusulkan orang, PIC sudah terisi dengan usulannya dan boleh Anda ganti. Kalau permintaannya terkait proyek, pilih jenis pekerjaan milik tim Anda; kalau tidak, jenis rutinnya opsional. Task masuk Antre.',
        '**Tanya dulu** kalau kebutuhannya belum jelas; pengirim diberi tahu dan membalas di permintaan itu. **Tolak** wajib disertai alasan.',
        'Hasilnya ditinjau pengirim permintaan, bukan Anda. Menghapus task-nya mengembalikan permintaan ke Menunggu.',
      ],
    },
    {
      id: 'lead-terima-dae', peran: 'lead', judul: 'Menerima permintaan ke tim DAE (Lead DAE)', tujuan: 'Menjawab permintaan dari tim lain, menjaga kuota bulanan, dan membaca Rekap KPI.',
      langkah: [
        'Buka **Permintaan** (Pekerjaan, di bawah Pengembangan). Lencananya berisi yang **menunggu**. Saringan: Semua, Menunggu, Diterima, Ditolak. Permintaan baru juga masuk lonceng.',
        'Pilih permintaan untuk membaca kebutuhan, bahan risetnya, proyek asal, dan diskusinya. Tiga pilihan: **Terima, buat task**, **Tanya dulu**, atau **Tolak**.',
        '**Terima, buat task**: pilih **Masuk ke inisiatif** (terisi dari jenis permintaan, hanya inisiatif Aktif, boleh diganti), **PIC** (anggota DAE), dan **Tenggat** (bawaan: tenggat yang diharapkan). Task DAE masuk Antre sebagai pembaruan inisiatif itu, memuat kebutuhan dan bahan riset, dan tertaut ke permintaan dan proyek asalnya (kalau ada).',
        '**Kuota** DAE 4 permintaan diterima per bulan, dan pemakaiannya tampil di form Terima. Sesudah penuh, permintaan tetap bisa diterima setelah konfirmasi dan ditandai **Di luar kuota**.',
        'Di kotak **Masuk ke inisiatif**, klik untuk melihat semua tujuan, atau langsung ketik nama, subinisiatif, atau ID, misalnya **Generator SKD**. Pilih dengan klik, atau panah dan Enter; Esc kembali ke pilihan semula. Permintaan yang tidak cocok ke inisiatif mana pun sebaiknya masuk ke satu inisiatif penampung, misalnya **Permintaan Tim Lain**; task-nya bisa dipindahkan belakangan dengan **Pindahkan pembaruan**.',
        'Task ini **wajib ditinjau pengirim permintaan**: PIC mengisi output lalu mengajukan, pengirim menyetujui atau mengembalikan untuk revisi. PIC tidak bisa menyetujui task-nya sendiri, dan Manager tidak ikut meninjau. Menghapus task ini mengembalikan permintaan ke Menunggu; memulihkannya (Komunikasi) menautkannya lagi ke permintaan dan tetap ditinjau pengirim, kecuali permintaan itu sudah diterima lagi dengan task lain. Task-nya diberi penanda **Diminta dari <proyek> · <tim>** di halaman inisiatif, atau **Diminta tim <tim>** kalau tidak terkait proyek.',
        '**Tanya dulu**: pertanyaan masuk ke diskusi permintaan dan pengirim diberi tahu. **Tolak**: alasan wajib, pengirim diberi tahu.',
        '**Rekap KPI** (di atas daftar) merangkum layanan DAE per kuartal: nilai tiap tim, pencapaian terhadap target 8, tepat waktu, putaran revisi, belum dinilai, dan di luar kuota. **Salin ringkasan** menyiapkan teksnya untuk Cerebrum Center. Kuartal 4 2026 adalah uji coba dan tidak dihitung KPI.',
        'Permintaan masuk lewat chat atau rapat? Tekan **Catat permintaan ke DAE** di **Ruang Saya** atau halaman **Permintaan**, lalu pilih **Atas nama** siapa. Orang itu menjadi pengirimnya: dia diberi tahu, membalas, meninjau, dan menilai hasilnya. Permintaannya tetap Anda terima dulu dan ikut kuota bulanan. Selama belum diterima atau ditolak, Anda bisa **Sunting**. Salah pilih orang? **Tolak** dengan alasan singkat, lalu catat lagi.',
        '**Peta jenis → inisiatif** (tombol di atas daftar) menentukan inisiatif bawaan tiap jenis. Jenis yang belum dipetakan: inisiatifnya dipilih saat menerima. Siapa yang boleh menerima, mencatat, dan memetakan diatur Dev di **Panel Dev → Izin** (bawaannya Lead DAE; Manager tidak pernah, kolomnya tak bisa dicentang). Hanya inisiatif **Aktif** yang bisa dipetakan; inisiatif yang ditunda tidak menerima permintaan.',
      ],
    },
    {
      id: 'lead-tinjau', peran: 'lead', judul: 'Meninjau hasil kerja', tujuan: 'Menyetujui atau mengembalikan task yang diajukan.', ilustrasi: 'tinjau', coba: true,
      langkah: [
        'Task yang menunggu Anda ada di **Kerjakan sekarang** (Hari Ini, bertanda **Tinjau**), di kartu **Perlu perhatian Anda** di halaman proyeknya, dan di **Menunggu tinjauan Anda** (Proyek).',
        'Buka task-nya: di tab **Kerjakan**, **Hasil kerja** dan ceklisnya sudah terbuka untuk diperiksa; percakapannya di tab **Diskusi**.',
        'Tekan **Setujui** kalau sudah benar. Kalau langkah itu bercapaian, progres paketnya ikut naik.',
        'Kalau belum, tekan **Kembalikan** dan tulis yang perlu diperbaiki. Task kembali ke PIC dengan label Revisi.',
        'Task yang lahir dari **permintaan lanjutan** tim Anda (mis. DAE membuat generator dari hasil kerja RAD) ditinjau oleh Anda sebagai Lead tim peminta, bukan oleh Manager atau Lead tim pengerjanya. Manager hanya memantau.',
      ],
    },
    {
      id: 'lead-pengembangan', peran: 'lead', judul: 'Menyusun inisiatif dan subinisiatif (tim DAE)', tujuan: 'Mengelompokkan pekerjaan berkelanjutan dan pembaruannya.',
      langkah: [
        'Buka **Pengembangan**, lalu **Inisiatif baru** untuk wadah utama seperti **Generator Soal**. Buka wadahnya dan tekan **Tambah subinisiatif** untuk membuat **Generator Soal OJK**, lalu tambahkan turunan lagi sesuai kebutuhan. PIC awal mengikuti induk dan boleh diganti.',
        'Untuk menyusun inisiatif yang sudah ada, buka **Ubah → Inisiatif induk**. Task, ID, dan diskusi tetap ikut bersama cabangnya. Pilih tingkat utama untuk melepas cabang dari induknya.',
        'Isi **Ubah → Tautan** dengan repo, dokumen, atau dashboard inisiatif. Tautannya tampil sebagai tombol di daftar **Pengembangan**, di kartu subinisiatif, dan di kepala halaman, jadi bisa langsung dibuka tanpa membuka inisiatifnya dulu.',
        '**Pindahkan inisiatif** membawa seluruh wadah beserta isinya ke induk lain, misalnya ProductTrack ke dalam ProdukApp. **Pindahkan pembaruan** hanya membawa task yang Anda centang ke tujuan pilihan; tombol **Pindahkan** di setiap pembaruan langsung memilih task tersebut.',
        'Di form pemindahan pembaruan, cari judul/ID/asal dan centang task. **Pilih hasil pencarian** mencentang hasil yang terlihat; centang sebelumnya tetap ikut walau tersembunyi oleh pencarian. Periksa jumlah pilihan, lalu **Pindahkan** (maksimal 200). Status, tanggal selesai, komentar, dan bukti tetap ikut. **Batal** tidak mengubah apa pun.',
        '**Termasuk turunan** menampilkan ringkasan, task berjalan, dan riwayat seluruh cabang; **Di sini saja** hanya menampilkan pembaruan langsung. Klik jalur nama untuk menuju asal pembaruan.',
        '**Rekap** di kepala halaman inisiatif merangkum pembaruan semua PIC dalam satu periode, per subinisiatif, hari, atau orang, mengikuti cakupan **Termasuk turunan** atau **Di sini saja**. Bisa disalin sebagai teks atau diunduh PDF.',
        '**Tambah pembaruan** membuat task di wadah yang sedang dibuka. **Hapus** pada task berjalan atau riwayat menghapus task sesuai izin setelah konfirmasi, sementara wadah inisiatif tetap ada.',
        'Pembaruan yang diinput belakangan: ubah **Tanggal pengerjaan** ke hari mulai dikerjakan. Saat ditandai selesai, Anda ditanya **Kapan selesai dikerjakan?**. Riwayat, rekap, dan tanggal terakhir diperbarui memakai tanggal itu, dengan keterangan kapan diinput. Salah tanggal? Tekan **Ubah tanggal kerja** di detail task.',
        'Saat menambah pembaruan, isi **Tautan hasil kerja (opsional)** dan **Label tautan (opsional)** bila ada dokumen, hasil scraping, atau dashboard. Keduanya boleh kosong. Tautan tampil pada pembaruan berjalan dan riwayat; untuk menambah atau menghapus tautan pada task yang sudah ada, buka detail task → **Hasil kerja**.',
      ],
    },
    {
      id: 'lead-buat', peran: 'lead', judul: 'Membuat task', tujuan: 'Menambah pekerjaan dengan kode dan PIC yang tepat.', ilustrasi: 'formtask', coba: true,
      langkah: [
        'Tekan **Tambah task**, lalu di **Task ini untuk apa?** pilih **Proyek** atau **Rutin**. Dari halaman proyek, proyeknya sudah terpilih; kalau satu tim sedang disaring, hanya jenis pekerjaan tim itu yang ditawarkan.',
        'Pilih proyek dan **jenis pekerjaan**-nya (wajib; tidak ada pilihan bawaan). Jenis pekerjaan tim Anda di atas; tim lain dilipat di **Jenis pekerjaan tim lain**. Tiap baris menyebut fasenya, timnya bila bukan tim Anda, dan bila direview Manager.',
        'Pilih **PIC**: anggota tim Anda, atau Lead tim pemilik kalau jenis pekerjaan itu milik tim lain (mis. DV8 Input dipegang Lead LNA).',
        'Kalau PIC-nya staff Anda (atau Anda sendiri) dan Anda memegang task di kelompok yang sama, pilih **Task induk** supaya task ini menjadi task turunannya.',
        'Isi tenggat dan keterangan (prioritas dan output ada di **Lainnya**), lalu tekan **Tambah task**. Tenggat harus hari kerja (Senin–Jumat); keterlambatan dihitung dalam hari kerja, jadi Sabtu dan Minggu tak ikut dihitung.',
        'Proyek yang salah dibuat bisa dihapus lewat **Hapus proyek** di menu **⋯** halaman proyeknya (Lead dan Manager). Semua task dan setoran paketnya ikut hilang, jadi ID proyeknya harus diketik ulang; untuk proyek yang sudah selesai, pilih **arsipkan saja**.',
        'Task yang terlanjur ikut terhapus (data real) masih bisa dikembalikan: buka utasnya di **Komunikasi**, lalu tekan **Pulihkan sebagai task rutin**. ID-nya tetap, ceklis dan buktinya ikut, dan boleh langsung ditempel ke inisiatif.',
      ],
    },
    {
      id: 'lead-umum', peran: 'lead', judul: 'Membuat Proyek umum', tujuan: 'Menjalankan pekerjaan di luar rancangan paket, mis. rekrutmen atau acara.',
      langkah: [
        'Di **Proyek**, tekan **Proyek baru**. Lead membuat **Proyek umum** untuk timnya sendiri; Manager juga bisa memilih **Proyek produk**.',
        'Isi nama, tim lain yang ikut, **Lead proyek**, tenggat, dan **tahap** (mis. Lowongan, Seleksi, Wawancara, Onboarding). Mulai dari templat bila cocok; tahap boleh dikosongkan.',
        'Tahap hanya mengelompokkan task: task di tahap berikutnya boleh mulai kapan saja. Tak ada jenis pekerjaan atau penutupan resmi.',
        'Tambah task dari halaman proyeknya: **Tambah task** di kepala, atau **+ Tambah task di …** di tiap tahap. PIC: Anda, staff tim Anda, atau Lead tim lain yang terlibat.',
        'Task-nya ditinjau seperti task proyek: staff mengajukan, Anda menyetujui; task Anda ditinjau Manager.',
        'Ganti tampilan lewat **Daftar**, **Papan** (seret kartu ke tahap lain), atau **Linimasa**. Manager dan tim membahas proyek di **Diskusi proyek**.',
        'Setelah semua task selesai, tekan **Ajukan penutupan ke Manager**. Manager meninjau hasilnya, lalu menyetujui (proyek diarsipkan) atau mengembalikannya dengan alasan; Anda diberi tahu jawabannya.',
        'Tahap, tim, Lead, dan tenggat diubah lewat **Ubah**.',
      ],
    },
    {
      id: 'lead-elaborasi', peran: 'lead', judul: 'Elaborasi rancangan paket jadi proyek', tujuan: 'Mengubah target paket menjadi langkah kerja.', ilustrasi: 'elaborasi', coba: true,
      langkah: [
        'Buka **Rancangan Paket**, pilih paketnya, lalu tekan **Elaborasi jadi proyek**.',
        'Centang target yang dikerjakan; awalnya belum ada yang tercentang (**Centang semua** bila semuanya). Jumlahnya boleh dikecilkan, mis. target 10 tapi proyek ini 5.',
        'Pilih **Alur lengkap per jenis**, lalu coret langkah yang tidak perlu.',
        'Pilih **proyek tujuan** (baru atau yang sudah ada) dan tenggat. Kotak pratinjau menghitung berapa task yang akan dibuat dan untuk siapa saja; tombolnya menulis jumlahnya, mis. **Buat 43 task**.',
        'Tiap target jadi satu **alur**: input menunggu QC soalnya disetujui, urutan lainnya penunjuk giliran. Lead bisa mengubahnya lewat **Susun alur**.',
      ],
    },
    {
      id: 'lead-alur-paket', peran: 'lead', judul: 'Dari rancangan paket sampai task staff', tujuan: 'Urutan kerja perancang paket dan Lead tim, supaya tak ada task ganda.',
      langkah: [
        '**Perancang paket** (Lead atau Manager) membuat rancangan paket dan mengisi targetnya. Kebutuhan dari Lead tim, mis. spesifikasi soal atau bahannya, ditulis di catatan per kategori dan **Tautan** paket, jadi sudah terbaca sebelum pekerjaannya dibagi.',
        'Perancang menekan **Elaborasi jadi proyek** (lihat **Elaborasi rancangan paket jadi proyek**). Tiap langkah alur menjadi task yang dipegang **Lead tim** pemilik jenis pekerjaan-nya, mis. produksi soal ke Lead RAD dan input ke Lead LNA. Langkah yang tak perlu dicoret di form elaborasi.',
        'Lead tim mendapat notifikasi task baru. Langkah yang sudah bisa dimulai muncul di **Hari Ini** bertanda **Siap dibagi**, dengan tombol **Bagi ke staff**.',
        'Lead tim mengisi detailnya di detail task: membagi pekerjaan ke staff lewat **task turunan** (lihat **Memecah langkah jadi task turunan**), lalu melengkapi keterangan dan tenggat lewat **Ubah task**, serta **Ceklis pengerjaan**. Hasil kerja staff ditinjau Lead itu.',
        'Progres paket naik sendiri begitu langkah bercapaian disetujui; tak perlu menyetor manual.',
        '**Hindari** membuat task sendiri untuk pekerjaan paket sebelum elaborasi: hasil elaborasi akan menggandakannya, atau task itu harus disambung ke paket satu per satu lewat **Setoran ke rancangan paket**.',
      ],
    },
    {
      id: 'lead-pantau', peran: 'lead', judul: 'Memantau tim', tujuan: 'Melihat beban dan hambatan tim.', ilustrasi: 'bottleneck', coba: true,
      langkah: [
        'Di **Task**, pilih tampilan **Per orang** (ikon di atas daftar) untuk melihat beban tiap anggota tim.',
        'Tab **Terlambat**, **Tertahan**, dan **Tinjauan saya** di atas daftar langsung menyaring task yang perlu ditindak.',
        '**Dashboard** dibuka dengan **Perlu perhatian**: beban di atas kapasitas, pekerjaan yang ditunggu banyak task lain, yang terlambat dan tertahan, masing-masing dengan tombol ke task-nya.',
        '**Laporan** merangkum per minggu atau bulan; **Salin ringkasan** siap ditempel di chat.',
        '**Rekap Saya → Tim** merinci apa yang dikerjakan tim dalam periode itu, per orang, proyek, hari, atau paket, beserta hasil kerja dan kontribusinya ke rancangan paket. Klik nama di **Per orang** untuk rekap satu anggota.',
      ],
    },

    {
      id: 'manager-proyek', peran: 'manager', judul: 'Membaca halaman Proyek', tujuan: 'Melihat keadaan semua proyek sekilas.', coba: true,
      langkah: [
        'Bawaannya **Per paket**: tiap rancangan paket menjadi folder berisi proyeknya, dengan progres paket, jumlah task terlambat dan **belum disetor**, serta tim yang terlibat. Folder yang memuat task tim Anda disorot. Ketuk panah di kepala folder untuk melipatnya; **Semua proyek** menampilkan daftar biasa.',
        'Proyek yang juga mengisi paket lain tampil sebagai baris **ikut mengisi** di folder paket itu. Paket utama dan paket yang ikut diisi diatur di halaman proyek, bagian **Rancangan paket**.',
        'Setiap baris menunjukkan tim beserta fasenya (mis. **RAD Dev**, **CLO ✓**; ketuk chip-nya untuk artinya), progres siklus, dan keadaannya: Sesuai rencana, Berisiko, Siklus selesai, dan lainnya.',
        'Kotak **Proyek selesai** berisi proyek yang penutupannya sudah disetujui.',
        'Klik proyek untuk melihat alurnya dan kemajuan tiap tim. Persetujuan Manager dan keputusan proyek ada di **Info proyek**. Peringatan merah muncul kalau ada task yang saling menunggu.',
        '**Hapus proyek** (Manager dan Lead; menu **⋯** di halaman proyek, bersama **Ubah proyek** dan **Duplikat proyek**) menghapus proyek beserta semua task dan setoran paketnya, setelah ID proyeknya diketik ulang. Untuk proyek yang sudah selesai, lebih aman **arsipkan**: semuanya tetap ada dan bisa diaktifkan lagi. Task yang terlanjur terhapus bisa dipulihkan sebagai task rutin dari utasnya di **Komunikasi**.',
      ],
    },
    {
      id: 'manager-setujui-banyak', peran: 'manager', judul: 'Menyetujui beberapa task sekaligus', tujuan: 'Menyelesaikan task yang sudah diperiksa melalui pilihan sendiri.',
      langkah: [
        'Buka **Hari Ini**, **Task**, atau daftar **Proyek**, lalu **Setujui beberapa task**. Daftarnya hanya berisi task **Ditinjau** yang boleh Anda setujui.',
        'Cari berdasarkan judul, ID, PIC, atau proyek. Buka **Lihat hasil kerja** untuk membaca output, keterangan, dan tautan bukti, lalu centang task yang telah Anda periksa.',
        '**Pilih hasil pencarian** memilih baris yang terlihat. Pilihan sebelumnya tetap ikut walau tersembunyi; jumlahnya ditampilkan. **Kosongkan** melepas semua centang.',
        'Periksa jumlah pada **Setujui N task**, lalu tekan untuk menyetujui hanya pilihan itu (maksimal 200). **Batal** menutup tanpa perubahan.',
        'Jika ada task yang berubah, hilang, atau tidak lagi bisa disetujui, seluruh proses ditolak. Tutup form dan periksa ulang daftar terbaru. Task permintaan yang menjadi tinjauan tim peminta tetap dipantau Manager.',
      ],
    },
    {
      id: 'manager-siklus', peran: 'manager', judul: 'Keputusan sesudah siklus selesai', tujuan: 'Menutup proyek, atau mengulangnya untuk perbaikan.', ilustrasi: 'keputusan', coba: true,
      langkah: [
        'Proyek muncul di kotak **Proyek selesai** setelah **penutupannya** disetujui.',
        '**Selesai, arsipkan**: proyek tuntas dan pindah ke Arsip. Task dan riwayatnya tetap tersimpan.',
        '**Mulai siklus berikutnya**: alur diulang dari Riset untuk perbaikan dari hasil evaluasi atau versi berikutnya. Task siklus lama tetap ada.',
        '**Tahan**: keputusan ditunda; proyek keluar dari antrean sampai dilanjutkan.',
      ],
    },
    {
      id: 'manager-baru', peran: 'manager', judul: 'Membuat proyek baru', tujuan: 'Memulai pekerjaan di luar rancangan paket.', coba: true,
      langkah: [
        'Di **Proyek**, tekan **Proyek baru**, lalu isi nama, platform, dan tujuannya.',
        'Tambahkan task pertamanya, biasanya **permintaan awal** lalu **target** (Info proyek → Persetujuan Manager).',
        'Pilih keputusan proyek (**Build, Improve, Maintain, Hold**) di halaman proyek.',
        'Pekerjaan dari rancangan paket tidak perlu dibuat manual: pakai **Elaborasi jadi proyek**.',
      ],
    },
    {
      id: 'manager-dashboard', peran: 'manager', judul: 'Membaca Dashboard', tujuan: 'Melihat beban dan hambatan divisi.', ilustrasi: 'bottleneck', coba: true,
      langkah: [
        '**Perlu perhatian** di paling atas: orang yang memegang task aktif melebihi kapasitas, orang yang pekerjaannya ditunggu 3 task lain atau lebih, task terlambat, task tertahan, dan proyek berisiko. Tiap baris punya tombol untuk melihatnya.',
        'Ubin di bawahnya: task aktif, terlambat, tertahan, menunggu tinjauan, dan selesai 30 hari. Ubin Terlambat dan Tertahan bisa diklik untuk membuka Task yang tersaring.',
        'Tabel **Per orang**: task aktif dari kapasitas, **Ditunggu task lain** (berapa task lain menunggu pekerjaannya selesai), **Menunggu tinjauannya**, terlambat, dan selesai 30 hari. Angka Ditunggu task lain yang tinggi berarti orang itu perlu dibantu, atau pekerjaannya dibagi.',
        'Pembagian per status, tim pemilik, platform, dan proyek per tahap ada di **Rincian lain** (dilipat).',
      ],
    },
    {
      id: 'manager-inisiatif', peran: 'manager', judul: 'Memantau dan menanggapi inisiatif', tujuan: 'Membaca pembaruan pekerjaan berkelanjutan dan memberi tanggapan.',
      langkah: [
        'Lonceng memberi kabar saat task pembaruan dibuat atau selesai. Jalur lengkap menunjukkan pengembangan yang berubah; klik untuk membuka task di subinisiatifnya. Menu **Pengembangan** dan pohon induk/anak juga menampilkan **pembaruan belum dibaca**.',
        'Membuka lonceng atau daftar saja tidak menghapus penanda Pengembangan. Gunakan **Tandai dibaca** pada task, atau **Tandai N pembaruan dibaca** untuk cakupan detail yang sedang dibuka. Ini tidak menambah tanggapan. Status baca tersimpan di browser per profil dan sumber data, belum tersinkron antarperangkat. Awalnya mencakup 30 hari terakhir.',
        'Buka **Pengembangan**. Inisiatif ditampilkan sebagai pohon; panah membuka atau melipat cabang. Setiap baris menampilkan progres seluruh task turunannya dan jumlah pembaruan yang **belum Anda tanggapi**.',
        'Buat wadah utama seperti **Generator Soal**, **Pengumpulan Data**, atau **Aplikasi Internal** melalui **Inisiatif baru**. Buka wadahnya, lalu **Tambah subinisiatif**, misalnya **Generator Soal OJK → Integrasi Platform Latihan**. PIC awal mengikuti induk, dan boleh diganti.',
        'Untuk menyusun pekerjaan lama, buka **Ubah → Inisiatif induk**. Seluruh cabang, task, dan diskusi tetap ikut tanpa berubah ID. Pilih tingkat utama untuk melepaskan dari induknya. Inisiatif tidak bisa diletakkan di dalam dirinya sendiri atau turunannya.',
        '**Pindahkan inisiatif** menyediakan pemindahan seluruh wadah ke induk lain. **Pindahkan pembaruan** memilih satu atau beberapa task dalam cakupan yang sedang dibuka, termasuk pembaruan lama. Cari dan centang task, pilih tujuan, periksa jumlahnya, lalu **Pindahkan**; status, tanggal selesai, diskusi, dan bukti tetap ikut. **Batal** tidak mengubah data.',
        'Di halaman inisiatif, empat angka di atas memberi gambaran cepat: pembaruan 30 hari, commit dan sesi kerja 7 hari (kalau dicatat), dan kapan terakhir diperbarui.',
        '**Menugaskan pekerjaan**: di **Tambah pembaruan**, pilih PIC, isi **Tenggat**, dan biarkan **Penugasan: ditinjau saya sebelum selesai** tercentang. PIC mengajukannya dengan hasil kerja; Anda menyetujui atau mengembalikannya. Penugasan yang berjalan terkumpul di kotak **Ditugaskan Manager**. Pembaruan lama bisa dijadikan penugasan lewat **Ubah task**.',
        'Cakupan **Termasuk turunan** menggabungkan ringkasan, task berjalan, dan riwayat seluruh cabang; **Di sini saja** membatasi ke task yang langsung ditempel di wadah ini. Jalur nama pada pembaruan menunjukkan asalnya. Status dan PIC setiap wadah tetap diatur sendiri, tidak otomatis berubah saat induknya diubah.',
        'Gunakan **Hapus** pada task berjalan atau riwayat pembaruan untuk menghapus task sesuai izin. Konfirmasi menjelaskan data yang ikut terhapus; wadah inisiatif tetap ada. Wadah yang masih memiliki subinisiatif atau task tidak dapat dihapus.',
        'Pembaruan dikelompokkan per hari, terbaru di atas, lengkap dengan ringkasan, angka kerja, dan buktinya. Saringan **Belum ditanggapi** menyisakan yang belum dikomentari siapa pun.',
        'Tautan hasil kerja pada pembaruan berjalan maupun riwayat bisa langsung dibuka. Saat **Tambah pembaruan**, tautan dan labelnya boleh diisi atau dikosongkan. Tautan tambahan dikelola dari **Hasil kerja** di detail task.',
        'Tekan **Tanggapi** di pembaruannya: pilih **Bagus**, **Perlu dibahas**, atau **Pertanyaan**, tambahkan teks bila perlu, lalu **Kirim tanggapan**. Centang **Perlu jawaban** supaya PIC diminta menjawab (tercentang sendiri untuk Pertanyaan dan Perlu dibahas).',
        'Tanggapan tersimpan di diskusi task pembaruannya: PIC diberi tahu, bisa membalas dari halaman ini, tab Diskusi task, atau Komunikasi. Tanggapan Anda bertanda **Manager**.',
        '**Rekap** di halaman inisiatif merangkum pembaruan per periode: berapa yang sudah dan belum ditanggapi, pertanyaan yang belum dijawab, dan subinisiatif aktif yang tak diperbarui 7 hari atau lebih (ditandai kuning).',
        '**Pembaruan proyek**: task rutin tim DAE yang disambungkan ke sebuah proyek tampil di tab **Pembaruan** halaman proyek itu, dengan linimasa dan **Tanggapi** yang sama. Tab itu bertanda bila ada pembaruan 30 hari terakhir yang belum Anda tanggapi.',
      ],
    },
    {
      id: 'manager-minta-dae', peran: 'manager', judul: 'Mengawasi permintaan ke tim DAE', tujuan: 'Melihat permintaan lintas tim ke DAE tanpa menjadi gerbangnya.',
      langkah: [
        'Buka **Permintaan** untuk melihat semua permintaan ke tim DAE (permintaan antartim lain ada di **Antartim**): siapa yang meminta, dari proyek mana (kalau ada), jenisnya, dan statusnya. **Rekap KPI** di atas daftar merangkum nilai layanan DAE per kuartal, dengan **Salin ringkasan** untuk Cerebrum Center. Di halaman proyek, blok **Permintaan ke tim lain** menampilkan langkahnya.',
        'Anda bisa **Tulis komentar** di permintaan mana pun, juga sesudah diterima. Komentar tidak mengubah status, dan pengirim serta Lead DAE diberi tahu.',
        'Anda **tidak** menerima, bertanya, menolak, meninjau, atau menilai: Lead DAE menjawab permintaan, dan hasil kerja DAE ditinjau pengirim permintaannya (Lead tim peminta bila pengirimnya tak aktif). Izin menerima dan memetakan tidak pernah berlaku bagi Anda, berapa pun yang dicentang di **Panel Dev → Izin**. Hasil yang belum punya peninjau aktif muncul di **Hari Ini** Anda sebagai **Menunggu peninjau · dipantau**, hanya untuk dilihat.',
      ],
    },
    {
      id: 'manager-paket', peran: 'manager', judul: 'Memantau progres rancangan paket', tujuan: 'Tahu seberapa jauh paket menuju tayang.', ilustrasi: 'progres', coba: true,
      langkah: [
        'Di **Rancangan Paket**, kartu tiap paket menampilkan progres berbobot dan jumlah yang sudah tayang.',
        'Di dalam paket ada kolom **Tayang**, **Progres**, dan **Digarap** per target. Chip per alur menunjukkan capaiannya.',
        '**Salin ke sheet Marsel** menyalin isi paket sesuai susunan kolom sheet Master Marsel.',
      ],
    },
    {
      id: 'manager-master', peran: 'manager', judul: 'Mengatur Master (Lead dan Manager)', tujuan: 'Mengubah daftar pilihan yang dipakai semua orang.', coba: true,
      langkah: [
        'Buka **Master** di grup Manajer. Isinya daftar pilihan yang dipakai semua orang: **jenis pekerjaan**, **kategori paket** dan alurnya, **platform**, **satuan**, label prioritas, capaian dan bobotnya, serta nama tim.',
        'Yang sudah dipakai data tidak dihapus, hanya **dinonaktifkan**: tak ditawarkan lagi, tapi task dan paket lamanya tetap terbaca. Panah atas-bawah mengatur urutan platform, satuan, dan kategori.',
        '**Hapus jenis pekerjaan**: tombol tempat sampah di baris jenis pekerjaan. Hanya yang belum dipakai task mana pun dan tak ada di alur paket; kalau sudah dipakai, jendelanya menawarkan **Nonaktifkan**. Kode yang dihapus tak dipakai ulang dan bisa **dipulihkan** dari bagian **Sudah dihapus**. Final approval (E12) tak bisa dihapus karena menutup proyek.',
        '**Pindahkan ke kode lain** (tombol panah di baris jenis pekerjaan): kalau hanya kegiatannya yang ingin dipindah, mis. dari E10 ke I9. Nama, tim, dan review pindah ke kode baru, alur paket ikut; kode lama dihapus kalau belum dipakai task, selain itu dinonaktifkan.',
        '**Kategori paket**: susun alur langkahnya dan tandai capaiannya berurutan (konten, input, QC, tayang; tak boleh mundur). Satu capaian boleh dipasang di beberapa langkah, mis. semua langkah QC: progresnya naik setelah semua langkah itu selesai. Langkah lain biarkan Tanpa capaian. Urutan langkah diatur dengan menyeret pegangan ≡ atau tombol naik/turun. Kategori baru langsung muncul di form rancangan paket dan di salinan sheet Marsel.',

        'Perubahan tersimpan di spreadsheet v2 dan berlaku bagi semua orang saat aplikasi dimuat ulang.',
      ],
    },
  ];

  const ISTILAH = [
    ['Status', 'Antre, Dikerjakan, Ditinjau, atau Selesai. Hanya empat ini.'],
    ['Label', 'Keadaan yang dihitung dari status: **Siap**, **Menunggu**, **Revisi**, dan **Tertahan**.'],
    ['Jenis pekerjaan', 'Kode langkah kerja: A, D, DV, I, dan E di dalam proyek; R untuk rutin. Daftarnya diatur Lead dan Manager di Master.'],
    ['Tim pemilik', 'Tim yang memegang sebuah jenis pekerjaan: DAE, RAD, LNA, CLO, atau MG (Manager). Nama dan singkatannya diatur di Master.'],
    ['Antrean tim', 'Langkah proyek yang sudah bisa dimulai, di Hari Ini Lead tim pemiliknya (bertanda **Siap dibagi**): dikerjakan sendiri atau dibagi ke staff lewat task turunan.'],
    ['Task turunan', 'Bagian pekerjaan yang dibuat Lead di bawah task yang ia pegang, untuk staff timnya atau untuk dirinya sendiri (dulu disebut task anak). Tampil menjorok di bawah induknya; yang dipegang staff ditinjau Lead itu. Induknya baru bisa diajukan setelah semua turunannya selesai.'],
    ['Syarat ajukan', 'Syarat sebelum task proyek diajukan: output, ceklis, task turunan (kalau ada), task yang ditunggu sudah diajukan, tertahan, atau selesai, dan tidak tertahan.'],
    ['Serah-terima', 'Task yang diatur menunggu task lain, juga dari tim lain. Begitu task yang ditunggu diajukan untuk ditinjau atau ditandai tertahan, task berikutnya sudah bisa mulai sejajar; penutupan proyek tetap menunggu semuanya disetujui.'],
    ['Peninjau', 'Yang menyetujui task proyek: Lead untuk task staff-nya (termasuk task turunan), Manager untuk task Lead dan kode bertanda Manager. Task hasil permintaan ke tim DAE atau antartim ditinjau pengirim permintaannya (cadangannya Lead tim peminta, lalu anggota aktif lain tim itu); Manager hanya memantau.'],
    ['Permintaan ke tim DAE', 'Permintaan dari anggota tim lain (lewat **Minta ke tim DAE**, atau dicatat Lead DAE atas nama mereka), dengan atau tanpa proyek, agar DAE membangun generator, dashboard, otomasi, atau lainnya. Lead DAE menerimanya jadi task di sebuah inisiatif, bertanya, atau menolak; hasilnya ditinjau dan dinilai pengirim. Dikelola di halaman **Permintaan**; Manager hanya mengawasi.'],
    ['Permintaan antartim', 'Permintaan dari seorang Lead ke tim RAD, LNA, atau CLO lewat **Minta ke tim lain**, tanpa perlu task atau proyek dasar. Lead tim tujuan memilih PIC-nya, dan pengirim meninjau hasilnya. Tanpa kuota dan penilaian.'],
    ['KPI Layanan', 'Rata-rata nilai tim peminta atas hasil permintaan ke tim DAE dalam satu kuartal, dibandingkan target 8. Dihitung untuk permintaan yang disetujui mulai 1 Januari 2027, dan tampil di **Permintaan → Rekap KPI**.'],
    ['Jalur', '**Proyek** (alur per tim), **rutin** (kode R), atau **lepas** (kode proyek di luar proyek, warisan v1). Di form Tambah task dipilih lewat **Task ini untuk apa?**, ditambah **Pembaruan** untuk pembaruan inisiatif atau proyek (tim DAE dan Manager).'],
    ['Kelompok pekerjaan', 'Riset, Rancangan, Produksi, Tayang, dan QC. Hanya mengelompokkan jenis pekerjaan saat memilihnya; yang menentukan giliran adalah alur.'],
    ['Urutan tunggu', 'Yang sebaiknya selesai dulu sebelum sebuah task jalan: langkah sebelumnya di alur dan serah-terima yang diatur Lead (boleh dari tim lain).'],
    ['Siklus', 'Satu putaran proyek, dari awal sampai penutupannya disetujui. Siklus berikutnya opsional.'],
    ['Keputusan proyek', 'Build, Improve, Maintain, atau Hold (ditahan).'],
    ['Rancangan paket', 'Isi produk dan target per kategori sebuah paket (Latsol, Tryout, Materi, dan lainnya; kategorinya diatur di Master).'],
    ['Elaborasi', 'Mengubah target paket menjadi alur kerja di sebuah proyek.'],
    ['Batch', 'Rangkaian langkah untuk satu target dari satu kali elaborasi.'],
    ['Capaian', 'Titik progres alur: konten siap, ter-input, lolos QC, dan tayang (100%). Bobotnya diatur di Master.'],
    ['Setoran', 'Catatan bahwa sebuah langkah membawa target paket sampai capaian tertentu.'],
    ['Bottleneck', 'Skor orang yang paling banyak ditunggu: task orang lain × 2 + tinjauan × 2 + task telat.'],
    ['Data contoh', 'Data latihan di aplikasi ini. **Reset data contoh** di kaki sidebar mengembalikannya ke awal. Pesan Komunikasi tidak ikut di-reset.'],
    ['Ruang', 'Tempat obrolan di Komunikasi: utas per task, ruang proyek (terbuka untuk semua), dan ruang tim (anggota tim dan Manager).'],
    ['Blok', 'Satu bagian catatan: paragraf, judul, daftar, checklist, tabel, kutipan, atau garis pemisah. Ketik / di catatan untuk memilihnya.'],
    ['Master', 'Halaman Lead dan Manager (dan Dev) untuk daftar pilihan bersama: jenis pekerjaan, kategori paket, platform, satuan, prioritas, capaian, dan nama tim. Menghapus = menonaktifkan, supaya data lama yang memakainya tetap terbaca.'],
    ['Tampilan pribadi', 'Warna aksen, latar (wallpaper), sampul profil, kepadatan, ukuran huruf, dan halaman awal milik satu profil. Diatur lewat foto Anda di kanan atas → Sesuaikan tampilan, dan ikut ke perangkat mana pun.'],
    ['Status', 'Emoji dan teks singkat (mis. 🏖️ Cuti) di samping nama dan foto Anda, terlihat semua orang, dan hilang sendiri sesudah waktunya.'],
    ['PIN profil', 'PIN pribadi sebuah profil (4–8 angka), diminta saat memilih profil itu dan dipasang lewat mode Dev. Berbeda dari PIN aplikasi yang dipakai bersama.'],
    ['Inisiatif', 'Wadah pekerjaan berkelanjutan di menu Pengembangan, sementara khusus tim DAE dan Manager. Bisa memiliki subinisiatif bertingkat. Tiap pembaruannya berupa task yang tetap terhitung di Hari Ini, beban, dan Laporan; pembaruan dari permintaan tetap mengikuti aturan tinjauannya.'],
    ['Pembaruan proyek', 'Task rutin yang disambungkan ke proyek yang berjalan terus, lewat **Pembaruan untuk** di form Tambah task atau di detail task-nya. Tetap rutin: tanpa tinjauan dan tak mengubah progres. Tampil di tab **Pembaruan** proyeknya, tempat Manager menanggapi. Sementara khusus tim DAE dan Manager.'],
    ['Izin', 'Daftar apa yang boleh dilakukan Manager, Lead, dan Staff, mis. membuat proyek, menghapus paket, atau membuka Laporan. Diatur mode Dev di Panel Dev → Izin dengan centang per peran; yang mengikuti struktur tim dan alur tinjauan tetap.'],
    ['Perlu jawaban', 'Tanda pada pesan yang menunggu jawaban orang yang disebut. Hilang setelah orang itu membalas atau menandainya beres.'],
  ];

  const potong = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1).trimEnd() + '…' : String(s));

  /* Contoh untuk tombol "Coba sekarang" sebuah panduan, dipilih dari data yang sedang dimuat.
     Hasil: { profil?, view, tampilan?, tugas?, task?, proyek?, paket?, dash?, ket } (tampilan & tugas = setelan halaman Task) — atau null kalau
     contohnya tak ada lagi. profil kosong = tetap di profil yang sedang dipakai. Contoh milik
     `me` sendiri diutamakan, supaya profil tak perlu berganti kalau tak perlu. */
  function cariContoh(id, data, I, hariIni, me = '') {
    const perId = I.indeks(data);
    const adaProfil = x => I.ORANG.some(o => o.id === x);
    const staf = x => adaProfil(x) && I.orang(x).peran === 'staff';
    const lead = I.ORANG.filter(o => o.peran === 'lead').map(o => o.id);
    const pilihLead = nama => (lead.includes(me) ? me : lead.includes(nama) ? nama : lead[0]);
    // Task pertama yang cocok, yang PIC-nya `me` lebih dulu.
    const cari = cocok => data.tasks.find(t => t.pic === me && cocok(t)) || data.tasks.find(cocok);
    const arsip = new Set(data.projects.filter(p => p.arsip).map(p => p.id));
    const proyekAktif = t => t.lane === 'proyek' && I.aktif(t) && !arsip.has(t.project);
    const keTask = (t, profil = t && t.pic) => (t ? { profil, view: 'hari', task: t.id, ket: `${t.id} · ${potong(t.title, 70)}` } : null);
    // Proyek contoh: hasil elaborasi paket yang masih paling banyak task terbukanya.
    const proyekContoh = () => data.projects.filter(p => !p.arsip && p.paket)
      .map(p => [p, data.tasks.filter(t => t.project === p.id && I.aktif(t)).length])
      .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p]) => p)[0] || null;
    // Paket contoh: yang paling banyak disetor (progresnya paling "hidup").
    const paketContoh = () => data.packages.map(p => [p, (data.setoran || []).filter(s => s.paket === p.id).length])
      .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p]) => p)[0] || null;
    const kePaket = (p, profil) => (p ? { profil, view: 'paket', paket: p.id, ket: `${p.id} · ${p.namaPaket || p.program || p.id}` } : null);
    const keProyek = (p, profil) => (p ? { profil, view: 'proyek', proyek: p.id, ket: `${p.id} · ${p.name}` } : null);

    switch (id) {
      case 'konsep-status': return { view: 'task', tampilan: 'kanban', ket: 'Task · Kanban' };
      case 'konsep-kode': return { view: 'task', tampilan: 'daftar', ket: 'Task · Daftar' };
      case 'konsep-tahap': return keProyek(proyekContoh());
      case 'konsep-progres': return kePaket(paketContoh());

      case 'staff-hari': {
        const n = new Map();
        for (const t of data.tasks) if (I.aktif(t) && staf(t.pic)) n.set(t.pic, (n.get(t.pic) || 0) + 1);
        const [terbanyak] = [...n.entries()].sort((a, b) => b[1] - a[1]);
        const siapa = n.has(me) ? me : terbanyak && terbanyak[0];
        return siapa ? { profil: siapa, view: 'hari', ket: `Hari Ini ${I.orang(siapa).pendek}` } : null;
      }
      case 'staff-ajukan': {
        // Utamakan yang sedang dikerjakan tapi output-nya belum ada; kalau tak ada, yang siap dimulai.
        const kurang = t => I.syaratAjukan(t, perId).some(s => !s.ok && s.kunci === 'output');
        return keTask(cari(t => proyekAktif(t) && staf(t.pic) && t.status === 'Dikerjakan' && !t.tertahan && !I.depsBelum(t, perId).length && kurang(t))
          || cari(t => proyekAktif(t) && staf(t.pic) && I.labelKeadaan(t, perId) === 'Siap'));
      }
      case 'staff-revisi':
        return keTask(cari(t => staf(t.pic) && I.labelKeadaan(t, perId) === 'Revisi') || cari(t => adaProfil(t.pic) && I.labelKeadaan(t, perId) === 'Revisi'));
      case 'staff-tahan':
        return keTask(cari(t => staf(t.pic) && I.ditandaiTertahan(t)) || cari(t => adaProfil(t.pic) && I.ditandaiTertahan(t)));
      case 'staff-rutin':
        return keTask(cari(t => staf(t.pic) && I.aktif(t) && !t.tertahan && I.jenisJalur(t) === 'rutin' && /^R/.test(t.sub || '')));
      case 'staff-tambah': return { profil: staf(me) ? me : 'kiki', view: 'task', ket: 'Task · tombol Tambah task' };
      case 'staff-diskusi': return { view: 'komunikasi', ket: 'Komunikasi' };
      case 'mulai-ruang': return { view: 'link', ket: 'Link Saya' };
      case 'mulai-catatan': return { view: 'catatan', ket: 'Catatan Saya' };
      case 'mulai-acara': return { view: 'agenda', ket: 'Kalender Saya' };
      case 'mulai-rekap': return { view: 'rekap', ket: 'Rekap Saya' };

      case 'lead-antrean':
        for (const l of lead.includes(me) ? [me, ...lead.filter(x => x !== me)] : lead) {
          const g = I.pekerjaanSaya(data, l, hariIni).grup.find(x => x.kunci === 'antrean');
          if (g && g.isi.length) return keTask(g.isi[0].t, l);
        }
        return null;
      case 'lead-tinjau': {
        const t = data.tasks.find(x => x.status === 'Ditinjau' && lead.includes(me) && I.peninjau(x) === me)
          || data.tasks.find(x => x.status === 'Ditinjau' && lead.includes(I.peninjau(x)));
        return t ? keTask(t, I.peninjau(t)) : null;
      }
      case 'lead-buat': return keProyek(proyekContoh(), pilihLead('andika'));
      case 'lead-elaborasi': {
        const terbuka = p => I.ringkasPaket(p, I.setoranPaket(data, p, perId)).terbuka > 0;
        const p = data.packages.find(x => terbuka(x) && !I.proyekPengisi(data, x.id).some(y => !y.arsip)) || data.packages.find(terbuka);
        return kePaket(p, pilihLead('alya'));
      }
      case 'lead-pantau': return { profil: pilihLead('alya'), view: 'task', tampilan: 'orang', tugas: { lingkup: 'tim' }, ket: 'Task · Per orang' };

      case 'manager-proyek': return { profil: I.MANAGER, view: 'proyek', ket: 'Halaman Proyek' };
      case 'manager-siklus': return keProyek(I.antreKeputusan(data, hariIni)[0], I.MANAGER);
      case 'manager-baru': return { profil: I.MANAGER, view: 'proyek', ket: 'Halaman Proyek' };
      case 'manager-dashboard': return { profil: I.MANAGER, view: 'dashboard', dash: { lingkup: 'semua' }, ket: 'Dashboard divisi' };
      case 'manager-paket': return kePaket(paketContoh(), I.MANAGER);
      case 'manager-master': return { profil: I.MANAGER, view: 'master', ket: 'Halaman Master' };
      default: return null;
    }
  }

  return { BAGIAN, ILUSTRASI, PANDUAN, ISTILAH, cariContoh };
}));
