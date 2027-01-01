// Data kurasi; versi baru harus menyimpan identitas dan halaman sumbernya sendiri.
const MI_CURRICULUM = {
  version: 'mi-2025.4',
  subjects: {
    'al-quran-hadis': {
      name: 'Al-Qur’an Hadis',
      aliases: ['al quran hadis', 'quran hadis', 'alquran hadis', 'quran dan hadis', 'al quran dan hadis'],
      cpByPhase: {
        C: {
          source: {
            id: 'kepdirjen-pendis-9941-2025', title: 'Kepdirjen Pendis Nomor 9941 Tahun 2025', year: 2025,
            pages: '13–14', locator: 'Lampiran A · Al-Qur’an Hadis · §3 Fase C (kelas V–VI MI)', verification: 'verified',
            url: 'https://min2sbb.sch.id/wp-content/uploads/2025/12/SK-Dirjen-Pendis-9941-2025-CP-PAI-dan-Bahasa-Arab.pdf#page=14'
          },
          // Ringkasan manusia, bukan redaksi resmi. Redaksi lengkap ada di tautan lampiran.
          summary: [
            'Tajwid: mempraktikkan bacaan mim sukun, waqaf dan wasal, serta bacaan ra (tafkhim, tarqiq, dan jawazul wajhain).',
            'Al-Qur’an dan Hadis: menghafal dan menulis ayat, surah, serta hadis terkait ciri orang munafik, kepedulian pada anak yatim, keutamaan memberi, dan amal saleh; menjelaskan makna dan menerapkannya dalam keseharian.',
            'Keterampilan proses: mengamati dan mengelompokkan temuan; menyusun pertanyaan dan prediksi dengan bimbingan; menyelidiki, mengolah serta membandingkan informasi; mengevaluasi, berefleksi, dan menyajikan hasil.'
          ].join('\n')
        }
      },
      materialsByGrade: {
        6: {
          defaultEdition: 'btu-kemenag-2025',
          editions: {
            'btu-kemenag-2025': {
              source: {
                id: 'btu-kemenag-al-quran-hadis-mi-6-2025', title: 'Buku Siswa Al-Qur’an Hadis MI Kelas VI — Kementerian Agama RI',
                year: 2025, isbn: '9786022933748', pages: 'xvi–xix (daftar isi)', verification: 'verified',
                url: 'https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%206.pdf',
                catalogUrl: 'https://kemenag.go.id/informasi/buku-teks-utama-btu-mata-pelajaran-pai-dan-bahasa-arab-pada-mi-mts-dan-ma'
              },
              semesterBasis: 'Pemetaan WONG MIT berdasarkan dua blok asesmen sumatif (hlm. 59–62 dan 116–121); buku tidak memberi label semester.',
              semesters: {
                1: [
                  { id: 'vi-01', title: 'Bab I — Hukum bacaan ra', pages: '1–14', topic: 'Membedakan dan menerapkan tafkhim, tarqiq, dan jawazul wajhain pada huruf ra sesuai konteks bacaan.', anchors: ['bacaan ra', 'huruf ra', 'tafkhim', 'tarqiq', 'jawazul'] },
                  { id: 'vi-02', title: 'Bab II — Surah Al-‘Alaq', pages: '15–29', topic: 'Pelafalan, hafalan, terjemahan, dan pesan membaca serta belajar dari Surah Al-‘Alaq.', anchors: ['alaq'] },
                  { id: 'vi-03', title: 'Bab III — Ayat Al-Qur’an tentang keutamaan memberi', pages: '30–44', topic: 'Al-Baqarah ayat 261 dan Al-Hadid ayat 18 dalam kaitannya dengan sedekah dan infak.', anchors: ['baqarah', 'hadid', 'sedekah', 'infak'], requiredReferences: [['baqarah', 261], ['hadid', 18]] },
                  { id: 'vi-04', title: 'Bab IV — Hadis tentang keutamaan memberi', pages: '45–58', topic: 'Pelafalan, hafalan, terjemahan, dan makna hadis keutamaan memberi (tangan di atas dan tangan di bawah); contoh perilaku berbagi.', anchors: ['memberi', 'berbagi', 'sedekah', 'tangan di atas'] }
                ],
                2: [
                  { id: 'vi-05', title: 'Bab V — Surah Al-Bayyinah', pages: '63–77', topic: 'Pelafalan, hafalan, terjemahan, dan isi kandungan Surah Al-Bayyinah.', anchors: ['bayyinah'] },
                  { id: 'vi-06', title: 'Bab VI — Surah Al-Insyirah', pages: '78–90', topic: 'Pelafalan, hafalan, terjemahan, dan isi kandungan Surah Al-Insyirah.', anchors: ['insyirah'] },
                  { id: 'vi-07', title: 'Bab VII — Surah An-Nahl ayat 97', pages: '91–102', topic: 'Pelafalan, hafalan, terjemahan, dan makna An-Nahl ayat 97 terkait iman dan amal saleh.', anchors: ['nahl'], requiredReferences: [['nahl', 97]] },
                  { id: 'vi-08', title: 'Bab VIII — Hadis tentang amal saleh', pages: '103–115', topic: 'Pelafalan, hafalan, terjemahan, dan makna hadis tentang amal saleh beserta contoh penerapan.', anchors: ['amal saleh', 'amal salih'] }
                ]
              }
            }
          }
        }
      }
    }
  }
};

const PENDIS_URL = 'https://min2sbb.sch.id/wp-content/uploads/2025/12/SK-Dirjen-Pendis-9941-2025-CP-PAI-dan-Bahasa-Arab.pdf';
const BSKAP_URL = 'https://kurikulum.kemendikdasmen.go.id/file/1753929861_manage_file.pdf';
const KEMENAG_BOOKS_URL = 'https://lampung.kemenag.go.id/kanwil-kementerian-agama-provinsi-lampung/info/buku-teks-utama-btu-mata-pelajaran-pai-dan-bahasa-arab-pada-mi-mts-dan-ma';
const SIBI_BOOKS_URL = 'https://buku.kemendikdasmen.go.id/katalog/buku-kurikulum-merdeka';
const BSKAP_AMENDMENT_URL = 'https://bkpdm.kemendikdasmen.go.id/publikasi/capaian-pembelajaran-baru-telah-terbit-yang-berubah-hanya-mata-pelajaran-agama-dan-budi-pekerti';
const MI_PROCESS = 'Amati, ajukan pertanyaan, olah hasil, refleksikan, dan komunikasikan temuan sesuai tingkat kemandirian fase.';
const AR_PROCESS = 'Gunakan kemampuan menyimak, berbicara, membaca, memirsa, menulis, dan mempresentasikan.';

function cpRows(name, authority, rows) {
  const pendis = authority === 'pendis';
  return Object.fromEntries(rows.map(([phase, first, last, summary]) => [phase, { summary, source: {
    id: pendis ? 'kepdirjen-pendis-9941-2025' : 'kepka-bskap-046-2025',
    title: pendis ? 'Kepdirjen Pendis Nomor 9941 Tahun 2025' : 'Kepka BSKAP Nomor 046/H/KR/2025',
    year: 2025, verification: 'verified',
    pages: pendis ? (first === last ? String(first - 1) : `${first - 1}–${last - 1}`) : (first === last ? String(first) : `${first}–${last}`),
    locator: `${pendis ? 'Lampiran I' : 'Lampiran II · halaman PDF'} · ${name} · Fase ${phase}`,
    url: `${pendis ? PENDIS_URL : BSKAP_URL}#page=${first}`,
    ...(!pendis ? { amendment: 'Kepka BKPDM Nomor 020 Tahun 2026 tidak mengubah CP mapel ini.', amendmentUrl: BSKAP_AMENDMENT_URL } : {})
  } }]));
}

function registerMiSubject(id, name, aliases, authority, rows) {
  const subject = MI_CURRICULUM.subjects[id] || { name, aliases, cpByPhase: {}, materialsByGrade: {} };
  Object.assign(subject.cpByPhase, cpRows(name, authority, rows));
  subject.bookCatalog = authority === 'pendis' ? KEMENAG_BOOKS_URL : SIBI_BOOKS_URL;
  MI_CURRICULUM.subjects[id] = subject;
}

registerMiSubject('al-quran-hadis', 'Al-Qur’an Hadis', [], 'pendis', [
  ['A', 12, 12, `Mengenal serta menulis huruf hijaiyah dan harakat; mempraktikkan gunnah dan alif lam qamariyah/syamsiyah. Menghafal dan menjelaskan surah pendek dan hadis tentang kebersihan, belajar, serta berbakti kepada orang tua. ${MI_PROCESS}`],
  ['B', 13, 14, `Mempraktikkan kalkalah, mad tabi’i, izhar halqi, ikhfa’ hakiki, idgam dan iqlab. Menghafal, menulis, dan memaknai surah pilihan serta hadis tentang salat berjemaah, persaudaraan, takwa, niat, dan silaturahmi. ${MI_PROCESS}`]
]);
registerMiSubject('akidah-akhlak', 'Akidah Akhlak', ['aqidah akhlak', 'aqidah akhlaq', 'akidah dan akhlak'], 'pendis', [
  ['A', 43, 44, `Jelaskan syahadat, rukun iman, sifat Allah, iman kepada malaikat, dan beberapa asmaulhusna. Biasakan kalimah thayyibah, hidup bersih, jujur, rendah hati, serta adab sehari-hari; teladani Nabi Muhammad dan Nuh. ${MI_PROCESS}`],
  ['B', 44, 45, `Kenali asmaulhusna, iman pada kitab dan rasul. Terapkan kalimah thayyibah, syukur, tolong-menolong dan amanah; jaga adab kepada orang tua, guru, dan teman, melalui keteladanan Ibrahim dan Ismail. ${MI_PROCESS}`],
  ['C', 46, 47, `Hubungkan asmaulhusna dengan perilaku; jelaskan hari akhir, qada, dan qadar. Praktikkan kalimah thayyibah serta tanggung jawab dan adab bertetangga; ambil teladan keberanian dan kesabaran dari kisah Musa dan Isa. ${MI_PROCESS}`]
]);
registerMiSubject('fikih', 'Fikih', ['fiqih', 'fiqh', 'fikih mi'], 'pendis', [
  ['A', 69, 69, `Kenali rukun Islam dan syahadat; tirukan taharah, salat fardu dan berjemaah, azan, ikamah, serta zikir setelah salat. ${MI_PROCESS}`],
  ['B', 70, 70, `Jelaskan puasa Ramadan, salat Jumat dan beberapa salat sunah, rukhsah salat, khitan, tanda balig dan cara bersuci dari hadas besar. ${MI_PROCESS}`],
  ['C', 71, 72, `Bedakan zakat fitrah, infak dan sedekah; jelaskan kurban, haji, umrah, halal dan haram. Terapkan konsep jual beli dan pinjam meminjam, hindari gasab, serta pahami ketentuan barang temuan. ${MI_PROCESS}`]
]);
registerMiSubject('ski', 'Sejarah Kebudayaan Islam', ['ski', 'sejarah kebudayaan islam mi'], 'pendis', [
  ['B', 89, 90, `Kenali masyarakat Arab pra-Islam; jelaskan kehidupan, kerasulan, dakwah dan hijrah Rasulullah serta makna Isra Mikraj. Tarik pelajaran melalui pengamatan, penelusuran sumber, dan penyajian sederhana. ${MI_PROCESS}`],
  ['C', 90, 91, `Refleksikan dakwah Rasulullah di tengah masyarakat Madinah dan peristiwa menjelang akhir hayat beliau. Telaah teladan Khulafaur Rasyidin dan peran Wali Sanga dalam perkembangan Islam di Indonesia. ${MI_PROCESS}`]
]);
registerMiSubject('bahasa-arab', 'Bahasa Arab', ['b arab', 'bhs arab', 'arab'], 'pendis', [
  ['A', 98, 99, `Kenali bunyi, kosakata dan pola kalimat sederhana tentang perkenalan, keluarga, rumah, madrasah, hobi dan lingkungan. ${AR_PROCESS}`],
  ['B', 99, 99, `Identifikasi sapaan dan pertanyaan serta ungkapan tentang pelajaran, binatang, sakit, olahraga, teman, alamat, profesi, keluarga dan Indonesia. ${AR_PROCESS}`],
  ['C', 99, 100, `Pahami informasi dan bacaan pendek tentang anggota tubuh, kebun binatang, ruang di rumah dan sekolah, jam serta kegiatan liburan. ${AR_PROCESS}`]
]);

registerMiSubject('pancasila', 'Pendidikan Pancasila', ['ppkn', 'pkn', 'pancasila', 'pendidikan kewarganegaraan'], 'bskap', [
  ['A', 82, 83, 'Kenali lambang negara dan sila Pancasila, patuhi aturan keluarga, hargai identitas diri dan perbedaan, serta bekerja sama menjaga lingkungan terdekat.'],
  ['B', 83, 84, 'Jelaskan makna sila dan teladani para perumusnya; jalankan aturan, hak, dan kewajiban di rumah/sekolah. Hargai keragaman dan kenali lingkungan tempat tinggal sebagai bagian NKRI.'],
  ['C', 84, 85, 'Jelaskan sejarah dan kesatuan sila Pancasila; terapkan norma, hak dan kewajiban, serta musyawarah. Hargai keragaman budaya dan lakukan gotong royong untuk persatuan NKRI.']
]);
registerMiSubject('bahasa-indonesia', 'Bahasa Indonesia', ['b indonesia', 'bhs indonesia', 'b indo', 'bind', 'bi'], 'bskap', [
  ['A', 94, 95, 'Pahami percakapan dan cerita yang didengar, baca kata sederhana dengan fasih, tanggapi secara santun, dan tulis teks sederhana tentang diri dan lingkungan.'],
  ['B', 95, 95, 'Temukan ide pokok, pendukung, pesan dan informasi dari teks lisan, cetak atau digital. Berpartisipasi dalam percakapan dan presentasi, serta tulis teks dengan rangkaian kalimat yang baik.'],
  ['C', 95, 96, 'Analisis informasi dan nilai dari teks lisan serta visual atau tertulis, sampaikan gagasan/pengalaman dengan terstruktur, dan tulis teks sesuai tujuan dan konteks.']
]);
registerMiSubject('matematika', 'Matematika', ['mtk', 'mat'], 'bskap', [
  ['A', 111, 112, 'Bangun intuisi bilangan cacah hingga 100; selesaikan penjumlahan/pengurangan dengan benda konkret, kenali pecahan sederhana, pola, pengukuran, bentuk ruang/datar, dan sajikan data sederhana.'],
  ['B', 112, 114, 'Gunakan nilai tempat hingga 10.000, operasi hitung, kelipatan/faktor, pecahan, desimal dan persen. Gunakan pola dan kesetaraan, ukur dengan satuan baku, telaah bangun datar dan interpretasikan data.'],
  ['C', 114, 116, 'Gunakan bilangan cacah, operasi, pecahan/desimal dan rasio untuk memecahkan masalah. Gunakan kesetaraan dan pola, ukuran dan geometri bangun, serta representasi dan analisis data dan peluang sederhana.']
]);
registerMiSubject('ipas', 'Ilmu Pengetahuan Alam dan Sosial', ['ipas', 'ilmu pengetahuan alam sosial'], 'bskap', [
  ['B', 149, 151, `Jelaskan pancaindra, siklus hidup, perubahan wujud, energi dan gaya. Hubungkan lingkungan, budaya, sejarah lokal, peran sosial, peta dan pengelolaan keuangan. ${MI_PROCESS}`],
  ['C', 151, 152, `Telaah sistem tubuh dan kesehatan, ekosistem, bunyi/cahaya, energi, tata surya dan perubahan bumi. Hubungkan geografi, keragaman dan sejarah Indonesia serta kegiatan ekonomi dan kearifan lokal. ${MI_PROCESS}`]
]);
registerMiSubject('bahasa-inggris', 'Bahasa Inggris', ['b inggris', 'bhs inggris', 'english'], 'bskap', [
  ['B', 133, 134, 'Pahami dan tanggapi teks lisan, tulis atau multimodal sederhana mengenai kehidupan sehari-hari; komunikasikan gagasan dalam teks pendek sesuai konteks.'],
  ['C', 134, 135, 'Pahami alur, gagasan utama dan rincian teks pendek mengenai topik sehari-hari; tanggapi secara lisan dengan kalimat sederhana dan sampaikan gagasan secara tertulis atau multimodal.']
]);
registerMiSubject('pjok', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', ['pjok', 'penjas', 'penjaskes', 'pendidikan jasmani olahraga kesehatan', 'olahraga'], 'bskap', [
  ['A', 310, 311, 'Praktikkan gerak dasar dalam berbagai situasi, ikuti aturan dan kerja sama, serta biasakan kegiatan jasmani dan perilaku hidup sehat.'],
  ['B', 311, 312, 'Perhalus keterampilan dan rangkaian gerak, pilih strategi sederhana, praktikkan fair play, dan kenali kaitan aktivitas jasmani dengan kebugaran dan kesehatan.'],
  ['C', 312, 313, 'Sesuaikan keterampilan dan strategi gerak lintas situasi; evaluasi efektivitasnya, susun aturan partisipasi yang adil, dan praktikkan aktivitas untuk kebugaran dan kesehatan.']
]);
registerMiSubject('seni-musik', 'Seni Musik', ['musik'], 'bskap', [
  ['A', 238, 239, 'Kenali nada dan irama lewat tubuh atau instrumen. Beri tanggapan sehari-hari atas praktik musik. Tirukan pola nada dan irama, kenali bunyi alat, serta cara memainkan dan membersihkannya. Ciptakan pola irama sederhana dan tunjukkan kegembiraan saat bermusik.'],
  ['B', 239, 240, 'Kenali nada dan pola irama lewat tubuh atau instrumen. Beri umpan balik dengan istilah musik. Tirukan pola irama dan melodi, kenali ciri dan bunyi alat serta cara memainkan dan merawatnya. Ciptakan bunyi dengan tubuh atau alat setempat dan tunjukkan minat bermusik.'],
  ['C', 240, 241, 'Terapkan nada, irama dan melodi dengan alat ritmis dan melodis. Tanggapi karya dan praktik memakai istilah musik yang tepat. Eksplorasi pola, tempo, melodi dan notasi, cari sumber bunyi setempat serta gunakan dan rawat alat sesuai bahannya. Kembangkan pola irama yang berakar pada kearifan lokal dan tunjukkan minat serta rasa ingin tahu.']
]);
registerMiSubject('seni-rupa', 'Seni Rupa', ['rupa'], 'bskap', [
  ['A', 246, 247, 'Kenali unsur rupa pada benda dan karya di sekitar. Renungkan dan apresiasi karya sendiri. Eksplorasi alat dan bahan. Buat karya dari pengalaman dan pengamatan lingkungan, lalu hubungkan karya dengan perasaan diri.'],
  ['B', 247, 247, 'Identifikasi unsur rupa dan prinsip desain pada benda atau karya. Apresiasi karya diri dan teman dengan kosakata seni rupa. Uji alat, bahan dan prosedur penggunaannya. Ciptakan karya dari pengalaman dan pengamatan yang menyentuh perasaan atau mewakili harapan.'],
  ['C', 247, 248, 'Jelaskan unsur rupa dan prinsip desain pada benda atau karya. Renungkan dan apresiasi karya diri dan teman dengan kosakata seni rupa. Uji variasi teknik penggunaan alat dan bahan. Wujudkan imajinasi dari pengalaman atau pengamatan menjadi karya yang mewakili minat.']
]);
registerMiSubject('seni-tari', 'Seni Tari', ['tari'], 'bskap', [
  ['A', 256, 257, 'Kenali tari sebagai komunikasi dan jelajahi gerak, ruang, tenaga dan waktu, di tempat dan berpindah. Kenali unsur itu dan ungkapkan pencapaian diri. Peragakan gerak dengan percaya diri dan etika penampil serta penonton. Rangkai gerak sederhana yang padu dan tunjukkan rasa ingin tahu serta antusiasme.'],
  ['B', 257, 258, 'Amati latar bentuk penyajian tari dan coba unsur gerak dengan level serta arah hadap. Kenali unsur itu dan nilai pencapaian diri. Peragakan tari dengan kerja sama dan saling menghargai. Kembangkan gerak dengan perubahan level dan arah hadap serta tunjukkan rasa ingin tahu dan usaha.'],
  ['C', 258, 258, 'Amati bentuk tari tradisi dan unsur pendukungnya untuk mengekspresikan diri. Kenali unsur pendukung dan nilai pencapaian dengan mempertimbangkan masukan. Tampilkan rangkaian gerak bersama dengan peran aktif. Susun gerak tradisi atau kreasi memakai desain kelompok dan tanggapi peristiwa sekitar melalui sajian tari.']
]);
registerMiSubject('seni-teater', 'Seni Teater', ['teater'], 'bskap', [
  ['A', 264, 264, 'Amati, tanggapi dan tirukan gerak serta suara untuk mengungkapkan emosi. Ceritakan pengalaman, emosi dan karya dengan bahasa sehari-hari. Kenali alat bantu permainan peran. Coba beragam peran dan mainkan lakon, serta ikuti arahan gerak dan lagu.'],
  ['B', 264, 265, 'Kenali dasar pemeranan lewat peniruan dan gunakan gerak serta vokal yang sesuai. Kenali kaitan lingkungan dan pengalaman bermain. Pilih properti yang sesuai dengan tokoh. Amati ragam peran dan mainkan lakon cerita, serta kenali bentuk lakonnya.'],
  ['C', 265, 266, 'Amati kebiasaan tokoh dan gunakan improvisasi berkelompok untuk melatih aksi, reaksi dan pengembangan cerita. Ungkapkan pendapat tentang tokoh dan watak. Identifikasi properti sesuai cerita. Mainkan berbagai peran dari hasil pengamatan, secara individu atau kelompok, berdasarkan minat dan pengalaman.']
]);
registerMiSubject('koding-ka', 'Koding dan Kecerdasan Artifisial', ['koding dan ka', 'koding ka', 'coding dan ai', 'koding dan ai'], 'bskap', [
  ['C', 343, 343, 'Urai masalah sederhana dan tulis instruksi logis. Pahami teknologi dan keamanan informasi pribadi, buat konten digital, serta kenali manfaat, keterbatasan dan etika kecerdasan artifisial.']
]);
registerMiSubject('seni-budaya', 'Seni dan Budaya', ['seni budaya', 'sbdp', 'sbk', 'seni budaya dan prakarya', 'seni budaya keterampilan', 'seni budaya dan keterampilan', 'seni dan budaya dan prakarya'], 'bskap', []);
registerMiSubject('muatan-lokal', 'Muatan Lokal', ['mulok'], 'bskap', []);

function btuChapter(grade, n, title, pages, topic, anchors) { return { id: `${grade}-${String(n).padStart(2, '0')}`, title, pages, topic, anchors }; }
MI_CURRICULUM.subjects['al-quran-hadis'].materialsByGrade[5] = {
  defaultEdition: 'btu-kemenag-2025', editions: { 'btu-kemenag-2025': {
    source: { id: 'btu-kemenag-al-quran-hadis-mi-5-2025', title: 'Buku Siswa Al-Qur’an Hadis MI Kelas V — Kementerian Agama RI',
      year: 2025, isbn: '9786022933731', pages: 'xii–xv (daftar isi)', verification: 'verified', url: 'https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%205.pdf' },
    semesterBasis: 'Semester ganjil/genap tercantum di daftar isi buku.',
    semesters: {
      1: [
        btuChapter('v', 1, 'Bab I — Aku suka mempelajari hukum bacaan mim sukun', '1–15', 'Mengenali, membedakan dan menerapkan hukum mim sukun.', ['mim sukun']),
        btuChapter('v', 2, 'Bab II — Aku cinta Surah Al-‘Adiyat', '16–29', 'Pelafalan, hafalan, terjemahan, dan kandungan Surah Al-‘Adiyat.', ['adiyat', 'aladiyat']),
        btuChapter('v', 3, 'Bab III — Aku cinta Surah Al-Ma’un', '30–45', 'Pelafalan, hafalan, terjemahan, dan kandungan Surah Al-Ma’un.', ['maun', 'almaun']),
        btuChapter('v', 4, 'Bab IV — Aku senang menghindari perilaku munafik', '46–61', 'Pelafalan, hafalan dan pemahaman hadis ciri-ciri orang munafik; contoh perilaku untuk menghindarinya.', ['munafik'])
      ],
      2: [
        btuChapter('v', 5, 'Bab V — Aku suka belajar hukum waqaf dan wasal', '67–82', 'Mengenal ketentuan waqaf dan wasal serta menerapkannya ketika membaca.', ['waqaf', 'wasal']),
        btuChapter('v', 6, 'Bab VI — Aku cinta Surah At-Tin', '83–97', 'Pelafalan, hafalan, terjemahan, dan kandungan Surah At-Tin.', ['at tin', 'attin']),
        btuChapter('v', 7, 'Bab VII — Aku cinta Surah Ad-Duha', '98–115', 'Pelafalan, hafalan, terjemahan, dan kandungan Surah Ad-Duha.', ['ad duha', 'adduha']),
        btuChapter('v', 8, 'Bab VIII — Aku senang menyayangi anak yatim', '116–130', 'Membaca, menghafal, menerjemahkan dan memahami hadis menyayangi anak yatim.', ['anak yatim'])
      ]
    }
  } }
};
MI_CURRICULUM.subjects['bahasa-indonesia'].materialsByGrade[1] = {
  defaultEdition: 'sibi-revisi-2023', editions: { 'sibi-revisi-2023': {
    source: { id: 'sibi-bahasa-indonesia-1-aku-bisa-revisi', title: 'Bahasa Indonesia: Aku Bisa! untuk SD/MI Kelas I',
      year: 2023, isbn: '9786231183620', pages: 'vi–vii (daftar isi)', verification: 'verified',
      url: 'https://repositori.kemendikdasmen.go.id/35871/1/Bahasa_Indonesia_BS_KLS_I_Rev.pdf#page=6',
      catalogUrl: 'https://buku.kemendikdasmen.go.id/katalog/bahasa-indonesia-aku-bisa-untuk-sd-mi-kelas-i-edisi-revisi' },
    semesterBasis: 'Pemetaan WONG MIT: empat bab awal dan empat bab akhir sesuai urutan daftar isi. Buku tidak melabeli semester di daftar isi.',
    semesters: {
      1: [
        btuChapter('bi1', 1, 'Bab 1 — Bunyi Apa?', '1–26', 'Menyimak dan membedakan bunyi serta mengenal huruf melalui kata sederhana.', ['bunyi']),
        btuChapter('bi1', 2, 'Bab 2 — Ayo, Bermain!', '27–54', 'Bahasa sederhana tentang bermain dengan aman dan mengikuti instruksi.', ['bermain', 'permainan']),
        btuChapter('bi1', 3, 'Bab 3 — Awas Kuman!', '55–82', 'Menyimak dan menyampaikan pesan sederhana tentang menjaga kebersihan.', ['kuman', 'kebersihan', 'bersih']),
        btuChapter('bi1', 4, 'Bab 4 — Aku Bisa!', '83–108', 'Bahasa tentang kegiatan dan gerak yang dapat dilakukan anak.', ['gerak', 'kegiatan', 'aktivitas'])
      ],
      2: [
        btuChapter('bi1', 5, 'Bab 5 — Teman Baru', '109–136', 'Menyimak dan menggunakan ungkapan sederhana saat berkenalan dan berteman.', ['teman', 'berkenalan', 'perkenalan']),
        btuChapter('bi1', 6, 'Bab 6 — Temanku Berbeda', '139–164', 'Membaca dan berdiskusi dengan bahasa sederhana tentang perbedaan teman.', ['berbeda', 'perbedaan']),
        btuChapter('bi1', 7, 'Bab 7 — Aku Ingin', '165–194', 'Mengutarakan keinginan menggunakan ungkapan atau kalimat sederhana.', ['ingin', 'keinginan']),
        btuChapter('bi1', 8, 'Bab 8 — Di Sekitar Rumah', '195–221', 'Membaca atau menyebutkan kata sederhana tentang lingkungan sekitar rumah.', ['rumah', 'lingkungan'])
      ]
    }
  } }
};

// Only register reviewed, complete annual lists. Never halve a partial PDF or AI response.
function annualMapping(chapters, count, boundary) {
  if (!Number.isInteger(count) || count < 2 || chapters.length !== count) return null;
  const first = boundary ?? Math.ceil(count / 2);
  if (!Number.isInteger(first) || first < 1 || first >= count) return null;
  return {
    semesterBasis: boundary == null
      ? `Pemetaan WONG MIT: ${first} + ${Math.floor(count / 2)} menurut urutan materi setahun; bukan pembagian semester resmi.`
      : `Mengikuti batas semester atau asesmen akhir semester pada sumber setelah materi ke-${first}.`,
    semesters: { 1: chapters.slice(0, first), 2: chapters.slice(first) }
  };
}

// Ringkasan topik menurut urutan sumber, bukan kutipan judul. Angka halaman PDF
// merujuk daftar isi/pemetaan bila halaman pembuka tiap bab tidak dituliskan.
function registerAnnual(id, grade, source, count, boundary, topics, pages = []) {
  const subject = MI_CURRICULUM.subjects[id];
  const edition = source.id;
  const chapters = topics.split('|').map((row, index) => {
    const [title, detail] = row.split('~');
    const topic = detail || title;
    const words = curriculumKey(topic).split(' ').filter(word => word.length >= 3 &&
      !/^(dan|dari|dengan|untuk|tentang|dalam|pada|yang|serta|atau|aku|saya|mengenal|belajar|surah|hadis|kalimat|kegiatan|melalui|sederhana)$/.test(word));
    return btuChapter(`${id}-${grade}`, index + 1, title, pages[index] || source.pages, topic, [...new Set(words)]);
  });
  const mapping = annualMapping(chapters, count, boundary);
  if (!mapping || chapters.some(ch => !ch.title || !ch.anchors.length) || (pages.length && pages.length !== count)) {
    throw new Error(`Kurasi tidak lengkap: ${edition}`);
  }
  subject.materialsByGrade[grade] = { defaultEdition: edition, editions: {
    [edition]: { source: { ...source, verification: 'verified', locator: 'Ringkasan topik WONG MIT sesuai urutan sumber' }, ...mapping }
  } };
}

registerAnnual('matematika', 4, {
  id: 'sibi-matematika-4-hobri-2022', title: 'Matematika untuk SD/MI Kelas IV — Hobri dkk.',
  year: 2022, isbn: '9786022449089', pages: 'v–vi (daftar isi)',
  url: 'https://repositori.kemendikdasmen.go.id/35863/1/Matematika-BS-KLS-IV.pdf#page=5',
  catalogUrl: 'https://buku.kemendikdasmen.go.id/katalog/Matematika-untuk-SDMI-Kelas-IV'
}, 6, null, 'Bilangan cacah sampai 10.000~Bilangan cacah hingga 10.000, nilai tempat, operasi hitung, faktor dan kelipatan|Pecahan~Pecahan senilai, desimal dan persen|Pola gambar dan pola bilangan|Pengukuran luas dan volume|Bangun datar~Ciri, komposisi dan dekomposisi bangun datar|Piktogram dan diagram batang',
['1–54', '55–84', '85–102', '103–138', '139–176', '177–194']);
registerAnnual('koding-ka', 6, {
  id: 'panduan-kka-6-2025', title: 'Panduan Mata Pelajaran Koding dan Kecerdasan Artifisial · Pemetaan Materi Esensial kelas 6 (bukan buku siswa)',
  year: 2025, pages: 'PDF 28–30', url: 'https://repositori.kemendikdasmen.go.id/33639/1/33.%20Final%20Panduan%20Mata%20Pelajaran%20Panduan%20Mata%20Pelajaran%20Koding%20dan%20Kecerdasan%20Artifisial_12_Sep_2025_revisi%203.pdf#page=28'
}, 4, null, 'Algoritma, simbol dan uji instruksi logis|Internet aman, dampak teknologi dan berbagi konten digital positif|Cara kerja, dampak dan etika kecerdasan artifisial|Belajar dari data, klasifikasi, prediksi dan keterbatasan KA');

// BEGIN annual references
registerAnnual('akidah-akhlak', 1, {"id":"btu-kemenag-akidah-akhlak-mi-1-2025","title":"Buku Siswa Akidah Akhlak MI Kelas 1 — Kemenag RI","year":2025,"isbn":"9786022933885","pages":"PDF 7–11 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Akidah%20Akhlak%20Kelas%201.pdf"},
  10, 5, "Syahadat|Asmaulhusna Ar-Rahman dan Ar-Rahim|Basmalah dan hamdalah|Hidup sehat dan bersih|Adab belajar|Rukun iman|Asmaulhusna Al-Malik dan Al-Quddus|Sikap jujur|Adab mandi dan berpakaian|Kisah Nabi Muhammad");
registerAnnual('akidah-akhlak', 2, {"id":"btu-kemenag-akidah-akhlak-mi-2-2025","title":"Buku Siswa Akidah Akhlak MI Kelas 2 — Kemenag RI","year":2025,"isbn":"9786022933892","pages":"PDF 7–11 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Akidah%20Akhlak%20Kelas%202.pdf"},
  10, 5, "Sifat wajib Allah|As-Salam dan Al-Mu’min|Taawuz|Akhlak terpuji|Adab bersin dan menguap|Iman kepada malaikat|Al-Muhaimin dan Al-Aziz|Akhlak tercela|Adab makan dan minum|Kisah Nabi Nuh");
registerAnnual('akidah-akhlak', 3, {"id":"btu-kemenag-akidah-akhlak-mi-3-2025","title":"Buku Siswa Akidah Akhlak MI Kelas 3 — Kemenag RI","year":2025,"isbn":"9786022933908","pages":"PDF 7–11 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Akidah%20Akhlak%20Kelas%203.pdf"},
  8, null, "Iman kepada kitab Allah|Zikir Subhanallah dan Allahu Akbar|Amanah dan tanggung jawab|Menghormati orang tua dan guru|Al-Halim, Al-Wahhab, Al-Kabir dan Al-Azim|Syukur atas ciptaan Allah|Menghindari serakah dan berbagi|Ketaatan Nabi Ibrahim");
registerAnnual('akidah-akhlak', 4, {"id":"btu-kemenag-akidah-akhlak-mi-4-2025","title":"Buku Siswa Akidah Akhlak MI Kelas 4 — Kemenag RI","year":2025,"isbn":"9786022933915","pages":"PDF 7–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Akidah%20Akhlak%20Kelas%204.pdf"},
  8, 4, "Asmaulhusna As-Sami dan Al-Basir|Syukur dan pantang menyerah|Menjauhi sifat kikir|Keteladanan Nabi Ismail|Iman kepada nabi dan rasul|Berani dan tolong-menolong|Menjauhi kufur nikmat|Adab berteman");
registerAnnual('akidah-akhlak', 5, {"id":"btu-kemenag-akidah-akhlak-mi-5-2025","title":"Buku Siswa Akidah Akhlak MI Kelas 5 — Kemenag RI","year":2025,"isbn":"9786022933922","pages":"PDF 7–9 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Akidah%20Akhlak%20Kelas%205.pdf"},
  9, 5, "Sifat Allah melalui asmaulhusna|Istigfar|Sabar, tobat dan pemaaf|Menghindari marah, fasik dan pilih kasih|Adab bertamu|Iman kepada hari akhir|Haukalah|Mandiri dan disiplin|Keteguhan, kedermawanan dan tawakal Nabi Musa");
registerAnnual('akidah-akhlak', 6, {"id":"btu-kemenag-akidah-akhlak-mi-6-2025","title":"Buku Siswa Akidah Akhlak MI Kelas 6 — Kemenag RI","year":2025,"isbn":"9786022933939","pages":"PDF 7–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Akidah%20Akhlak%20Kelas%206.pdf"},
  9, null, "Mengesakan Allah melalui asmaulhusna|Empati dan kalimat tarji|Tanggung jawab, adil dan bijaksana|Menghindari iri hati dan egois|Adab bertetangga dan bermasyarakat|Iman kepada qada dan kadar|Kalimat tahlil|Cinta lingkungan|Kesabaran Nabi Isa");
registerAnnual('al-quran-hadis', 1, {"id":"btu-kemenag-al-quran-hadis-mi-1-2025","title":"Buku Siswa Al-Qur’an Hadis MI Kelas 1 — Kemenag RI","year":2025,"isbn":"9786022933694","pages":"PDF 8–12 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%201.pdf"},
  8, 4, "Huruf hijaiah|Tanda baca huruf hijaiah|Surah Al-Fatihah|Surah An-Nas|Hijaiah bersambung, tanwin, sukun dan tasydid|Surah Al-Falaq|Surah Al-Ikhlas|Hadis kebersihan");
registerAnnual('al-quran-hadis', 2, {"id":"btu-kemenag-al-quran-hadis-mi-2-2025","title":"Buku Siswa Al-Qur’an Hadis MI Kelas 2 — Kemenag RI","year":2025,"isbn":"9786022933700","pages":"PDF 14–18 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%202.pdf"},
  8, 4, "Bacaan gunah atau gunnah|Surah Al-Lahab|Surah An-Nasr|Hadis keutamaan mempelajari Al-Qur’an|Alif lam qamariyah dan syamsiyah|Surah Al-Kafirun|Surah Al-Kausar|Hadis hormat kepada orang tua");
registerAnnual('al-quran-hadis', 3, {"id":"btu-kemenag-al-quran-hadis-mi-3-2025","title":"Buku Siswa Al-Qur’an Hadis MI Kelas 3 — Kemenag RI","year":2025,"isbn":"9786022933717","pages":"PDF 16–20 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%203.pdf"},
  12, 6, "Bacaan kalkalah|Surah Al-Fatihah|Surah An-Nas|Surah Al-Falaq|Surah Al-Ikhlas|Hadis salat berjemaah|Mad tabi’i|Surah Al-Lahab|Surah An-Nasr|Surah Al-Kafirun|Surah Al-Kausar|Hadis persaudaraan");
registerAnnual('al-quran-hadis', 4, {"id":"btu-kemenag-al-quran-hadis-mi-4-2025","title":"Buku Siswa Al-Qur’an Hadis MI Kelas 4 — Kemenag RI","year":2025,"isbn":"9786022933724","pages":"PDF 13–16 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%204.pdf"},
  11, 6, "Izhar dan ikhfa|Surah At-Takasur|Surah Al-Asr|Surah Al-Fil|Surah Quraisy|Hadis takwa|Idgam dan iqlab|Surah Az-Zalzalah|Surah Al-Qari’ah|Hadis niat|Hadis silaturahmi");
registerAnnual('bahasa-arab', 1, {"id":"btu-kemenag-bahasa-arab-mi-1-2025","title":"Buku Siswa Bahasa Arab MI Kelas 1 — Kemenag RI","year":2025,"isbn":"9786022934080","pages":"PDF 8–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Bahasa%20Arab%20Kelas%201.pdf"},
  4, 2, "Perkenalan|Keluarga|Rumah|Sekolah");
registerAnnual('bahasa-arab', 2, {"id":"btu-kemenag-bahasa-arab-mi-2-2025","title":"Buku Siswa Bahasa Arab MI Kelas 2 — Kemenag RI","year":2025,"isbn":"9786022934097","pages":"PDF 8–9 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Bahasa%20Arab%20Kelas%202.pdf"},
  5, null, "Hobi|Nama buah|Warna|Alat transportasi|Pemandangan alam");
registerAnnual('bahasa-arab', 3, {"id":"btu-kemenag-bahasa-arab-mi-3-2025","title":"Buku Siswa Bahasa Arab MI Kelas 3 — Kemenag RI","year":2025,"isbn":"9786022934103","pages":"PDF 8–12 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Bahasa%20Arab%20Kelas%203.pdf"},
  6, null, "Mata pelajaran|Nama hewan|Penyakit|Olahraga|Teman|Taman");
registerAnnual('bahasa-arab', 4, {"id":"btu-kemenag-bahasa-arab-mi-4-2025","title":"Buku Siswa Bahasa Arab MI Kelas 4 — Kemenag RI","year":2025,"isbn":"9786022934110","pages":"PDF 8–13 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Bahasa%20Arab%20Kelas%204.pdf"},
  6, null, "Alamat|Profesi|Cita-cita|Rumah|Anggota keluarga|Indonesia");
registerAnnual('bahasa-arab', 5, {"id":"btu-kemenag-bahasa-arab-mi-5-2025","title":"Buku Siswa Bahasa Arab MI Kelas 5 — Kemenag RI","year":2025,"isbn":"9786022934127","pages":"PDF 14–18 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Bahasa%20Arab%20Kelas%205.pdf"},
  5, null, "Anggota tubuh|Kebun binatang|Ruang tamu dan ruang belajar|Perpustakaan|Kantin");
registerAnnual('bahasa-arab', 6, {"id":"btu-kemenag-bahasa-arab-mi-6-2025","title":"Buku Siswa Bahasa Arab MI Kelas 6 — Kemenag RI","year":2025,"isbn":"9786022934134","pages":"PDF 14–15 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Bahasa%20Arab%20Kelas%206.pdf"},
  4, null, "Jam dan waktu|Kecintaan pada bahasa Arab|Kegiatan liburan|Tamasya dan rekreasi");
registerAnnual('bahasa-indonesia', 2, {"id":"sibi-3669","title":"Bahasa Indonesia Keluargaku Unik untuk SD/MI Kelas II (Edisi Revisi)","year":2024,"isbn":"9786233881333","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-indonesia-keluargaku-unik-untuk-sd-mi-kelas-ii-edisi-revisi"},
  8, null, "Mengenal perasaan|Menjaga kesehatan|Berhati-hati di mana saja|Keunikan keluarga|Berteman dalam keragaman|Bijak memakai uang|Sayang lingkungan|Hobi menjadi prestasi");
registerAnnual('bahasa-indonesia', 3, {"id":"sibi-3942","title":"Bahasa Indonesia: Kawan Seiring untuk SD/MI Kelas III (Edisi Revisi)","year":2025,"isbn":"9786340033151","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-indonesia-kawan-seiring-untuk-sdmi-kelas-iii-edisi-revisi"},
  4, null, "Kawan seiring|Menyampaikan pendapat|Pribadi yang hebat|Menyelamatkan lingkungan");
registerAnnual('bahasa-indonesia', 4, {"id":"sibi-3261","title":"Bahasa Indonesia Lihat Sekitar untuk SD/MI Kelas IV (Edisi Revisi)","year":2023,"isbn":"9786231183637","pages":"PDF 6–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-indonesia-lihat-sekitar-untuk-sdmi-kelas-iv-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/37073/"},
  8, null, "Sudah besar|Di bawah atap|Lihat sekitar|Meliuk dan menerjang|Bertukar dan membayar|Satu titik|Asal-usul|Kesehatan raga");
registerAnnual('bahasa-indonesia', 5, {"id":"sibi-3718","title":"Bahasa Indonesia: Bergerak Bersama untuk SD/MI Kelas V (Edisi Revisi)","year":2024,"isbn":"9786233881340","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-indonesia-bergerak-bersama-untuk-sd-mi-kelas-v-edisi-revisi"},
  6, null, "Keunikan diri|Buku sebagai jendela dunia|Ekspresi diri lewat hobi|Belajar berwirausaha|Cinta Indonesia|Sayangi bumi");
registerAnnual('bahasa-indonesia', 6, {"id":"sibi-3915","title":"Bahasa Indonesia: Anak-Anak yang Mengubah Dunia untuk SD/MI Kelas VI (Edisi Revisi)","year":2025,"isbn":"9786340026177","pages":"PDF 5 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-indonesia-anak-anak-yang-mengubah-dunia-untuk-sdmi-kelas-vi-edisi-revisi"},
  4, null, "Anak yang mengubah dunia|Cerita Nusantara|Minat dan bakat|Dari hobi menjadi profesi");
registerAnnual('bahasa-inggris', 3, {"id":"sibi-3708","title":"Bahasa Inggris: English for Nusantara Kids untuk SD/MI Kelas III","year":2024,"isbn":"9786233882422","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-inggris-english-for-nusantara-kids-untuk-sd-mi-kelas-iii"},
  6, null, "Memperkenalkan diri|Keluarga|Kegiatan keluarga di rumah|Sekolah|Ruang kelas|Guru");
registerAnnual('bahasa-inggris', 4, {"id":"sibi-3710","title":"Bahasa Inggris: English for Nusantara Kids untuk SD/MI Kelas IV","year":2024,"isbn":"9786233882439","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-inggris-english-for-nusantara-kids-untuk-sd-mi-kelas-iv"},
  6, null, "Rutinitas pagi|Waktu makan|Mainan|Aktivitas di sekolah|Pelajaran olahraga|Hari sekolah dan ulang tahun");
registerAnnual('bahasa-inggris', 5, {"id":"sibi-3712","title":"Bahasa Inggris: English for Nusantara Kids untuk SD/MI Kelas V","year":2024,"isbn":"9786233882446","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-inggris-english-for-nusantara-kids-untuk-sd-mi-kelas-v"},
  6, null, "Membeli buah dan sayur dalam bahasa Inggris|Kosakata dapur|Berkunjung ke rumah teman|Kegiatan pasar|Di perpustakaan|Membaca cerita");
registerAnnual('bahasa-inggris', 6, {"id":"sibi-3714","title":"Bahasa Inggris: English for Nusantara Kids untuk SD/MI Kelas VI","year":2024,"isbn":"9786233882453","pages":"PDF 5–8 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/bahasa-inggris-english-for-nusantara-kids-untuk-sd-mi-kelas-vi"},
  6, null, "Sayuran sehat|Kebiasaan menjaga kebersihan|Kunjungan ke kebun binatang|Permainan|Klub sepulang sekolah|Proyek sekolah");
registerAnnual('fikih', 1, {"id":"btu-kemenag-fikih-mi-1-2025","title":"Buku Siswa Fikih MI Kelas 1 — Kemenag RI","year":2025,"isbn":"9786022933953","pages":"PDF 8–11 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Fikih%20Kelas%201.pdf"},
  6, null, "Rukun Islam|Dua kalimat syahadat|Najis dan hadas|Wudu|Tayamum|Istinja");
registerAnnual('fikih', 2, {"id":"btu-kemenag-fikih-mi-2-2025","title":"Buku Siswa Fikih MI Kelas 2 — Kemenag RI","year":2025,"isbn":"9786022933960","pages":"PDF 8–11 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Fikih%20Kelas%202.pdf"},
  4, 2, "Azan dan ikamah|Salat dan kedekatan kepada Allah|Salat berjemaah|Zikir dan doa");
registerAnnual('fikih', 3, {"id":"btu-kemenag-fikih-mi-3-2025","title":"Buku Siswa Fikih MI Kelas 3 — Kemenag RI","year":2025,"isbn":"9786022933977","pages":"PDF 8–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Fikih%20Kelas%203.pdf"},
  7, 3, "Salat sunah rawatib|Rukhsah salat bagi orang sakit|Rukhsah salat bagi musafir|Menyambut Ramadan|Puasa Ramadan|Salat tarawih dan witir|Puasa sunah");
registerAnnual('fikih', 4, {"id":"btu-kemenag-fikih-mi-4-2025","title":"Buku Siswa Fikih MI Kelas 4 — Kemenag RI","year":2025,"isbn":"9786022933984","pages":"PDF 8–9 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Fikih%20Kelas%204.pdf"},
  8, null, "Khitan|Tanda balig|Mandi wajib|Salat Jumat|Salat Idain|Salat Duha|Salat Tahajud|Salat Istikharah");
registerAnnual('fikih', 5, {"id":"btu-kemenag-fikih-mi-5-2025","title":"Buku Siswa Fikih MI Kelas 5 — Kemenag RI","year":2025,"isbn":"9786022933991","pages":"PDF 8–9 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Fikih%20Kelas%205.pdf"},
  6, 3, "Zakat fitrah|Infak|Sedekah|Kurban|Haji|Umrah");
registerAnnual('fikih', 6, {"id":"btu-kemenag-fikih-mi-6-2025","title":"Buku Siswa Fikih MI Kelas 6 — Kemenag RI","year":2025,"isbn":"9786022934004","pages":"PDF 8–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/Fikih%20Kelas%206.pdf"},
  6, 3, "Makanan halal dan haram|Minuman halal dan haram|Jual beli|Pinjam meminjam barang|Gasab|Barang temuan");
registerAnnual('ipas', 3, {"id":"sibi-3919","title":"Ilmu Pengetahuan Alam dan Sosial untuk SD/MI Kelas III (Edisi Revisi)","year":2025,"isbn":"9786340021639","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/ilmu-pengetahuan-alam-dan-sosial-untuk-sdmi-kelas-iii-edisi-revisi"},
  8, null, "Keajaiban tubuh|Dahulu, kini dan nanti|Peduli dan berbagi|Siklus hidup|Bijak berbelanja kebutuhan|Energi dan kekuatan|Jejak penjelajah|Tiga wujud zat");
registerAnnual('ipas', 4, {"id":"sibi-3289","title":"Ilmu Pengetahuan Alam dan Sosial untuk SD/MI Kelas IV (Edisi Revisi)","year":2023,"isbn":"9786231184450","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/ilmu-pengetahuan-alam-dan-sosial-untuk-sd-mi-kelas-iv-edisi-revisi"},
  8, null, "Perubahan bentuk energi|Gaya di sekitar|Tempat tinggal|Iklim dan perubahannya|Kekhasan daerah|Peran di sekolah dan masyarakat|Keragaman budaya dan kearifan lokal|Pelestarian lingkungan");
registerAnnual('ipas', 5, {"id":"sibi-3677","title":"Ilmu Pengetahuan Alam dan Sosial untuk SD/MI Kelas V (Edisi Revisi)","year":2024,"isbn":"9786233881609","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/ilmu-pengetahuan-alam-dan-sosial-untuk-sd-mi-kelas-v-edisi-revisi"},
  8, null, "Letak Indonesia|Kemajuan daerah|Harmoni ekosistem|Air sebagai sumber kehidupan|Sejarah daerah|Perubahan diri|Cahaya|Bunyi");
registerAnnual('ipas', 6, {"id":"sibi-3885","title":"Ilmu Pengetahuan Alam dan Sosial untuk SD/MI Kelas VI (Edisi Revisi)","year":2025,"isbn":"9786340021646","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/ilmu-pengetahuan-alam-dan-sosial-untuk-sdmi-kelas-vi-edisi-revisi"},
  6, null, "Gizi dan kesehatan pencernaan|Sistem pernapasan|Jejak pahlawan|Kearifan lokal dan persatuan bangsa|Energi masa depan|Penjelajahan jagat raya");
registerAnnual('koding-ka', 5, {"id":"sibi-3848","title":"Koding dan Kecerdasan Artifisial untuk SD/MI Kelas V","year":2025,"isbn":"9786340020373","pages":"PDF 5 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/koding-dan-kecerdasan-artifisial-untuk-sdmi-kelas-v","catalogUrl":"https://repositori.kemendikdasmen.go.id/35833/"},
  4, null, "Berpikir komputasional untuk memecahkan masalah|Teknologi digital, perangkat dan keamanan|Kecerdasan artifisial, manusia dan mesin cerdas|Klasifikasi dan pengaruh data masukan pada kecerdasan artifisial");
registerAnnual('matematika', 1, {"id":"sibi-1491","title":"Matematika untuk SD/MI Kelas I","year":2022,"isbn":"9786022448778","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/Matematika-untuk-SDMI-Kelas-I","catalogUrl":"https://repositori.kemendikdasmen.go.id/35868/"},
  8, null, "Membilang sampai 10|Penjumlahan sampai 10|Pengurangan sampai 10|Bentuk|Membilang sampai 20|Penjumlahan dan pengurangan sampai 20|Mengukur panjang benda|Diagram");
registerAnnual('matematika', 2, {"id":"sibi-1868","title":"Matematika untuk SD/MI Kelas II","year":2022,"isbn":"9786024279158","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/matematika-untuk-sdmi-kelas-ii"},
  8, null, "Membilang sampai 50|Penjumlahan dan pengurangan|Bentuk di sekitar|Posisi benda dan pola|Pecahan|Pengukuran berat dan waktu|Membilang sampai 100|Diagram turus dan gambar");
registerAnnual('matematika', 3, {"id":"sibi-2250","title":"Matematika untuk SD/MI Kelas III","year":2022,"isbn":"9786024279356","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/matematika-untuk-sdmi-kelas-iii"},
  5, null, "Bilangan cacah sampai 1.000|Kalimat matematika|Pengukuran panjang dan berat|Unsur bangun datar|Penyajian data dalam tabel");
registerAnnual('matematika', 5, {"id":"sibi-1871","title":"Matematika untuk SD/MI Kelas V","year":2022,"isbn":"9786024279165","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/matematika-untuk-sdmi-kelas-v"},
  9, null, "Bilangan cacah sampai 100.000|KPK dan FPB|Bilangan pecahan|Keliling bangun datar|Luas bangun datar|Sudut|Perbandingan ciri bangun datar|Data|Bilangan cacah sampai 1.000.000");
registerAnnual('matematika', 6, {"id":"sibi-2298","title":"Matematika untuk SD/MI Kelas VI","year":2022,"isbn":"9786024279172","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/matematika-untuk-sdmi-kelas-vi"},
  4, null, "Pecahan dan desimal|Rasio|Kubus dan balok|Peluang");
registerAnnual('pancasila', 1, {"id":"sibi-2786","title":"Pendidikan Pancasila untuk SD/MI Kelas I","year":2023,"isbn":"9786231946157","pages":"PDF 8 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-pancasila-untuk-sdmi-kelas-i","catalogUrl":"https://repositori.kemendikdasmen.go.id/37063/"},
  4, null, "Diri dan teman|Patuh pada aturan|Mengenal Indonesia|Diri dan lingkungan");
registerAnnual('pancasila', 2, {"id":"sibi-2833","title":"Pendidikan Pancasila untuk SD/MI Kelas II","year":2023,"isbn":"9786231946300","pages":"PDF 8–9 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-pancasila-untuk-sdmi-kelas-ii"},
  4, null, "Patuh pada aturan|Perilaku Pancasila|Diri dan teman|Peduli lingkungan");
registerAnnual('pancasila', 3, {"id":"sibi-2792","title":"Pendidikan Pancasila untuk SD/MI Kelas III","year":2023,"isbn":"9786231946317","pages":"PDF 8–9 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-pancasila-untuk-sdmi-kelas-iii"},
  4, null, "Anak Indonesia|Patuh pada aturan|Indahnya perbedaan|Mengenal Pancasila");
registerAnnual('pancasila', 4, {"id":"sibi-2798","title":"Pendidikan Pancasila untuk SD/MI Kelas IV","year":2023,"isbn":"9786231946508","pages":"PDF 8–10 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-pancasila-untuk-sdmi-kelas-iv"},
  4, null, "Lingkungan sekitar|Disiplin|Kerja sama di lingkungan|Pancasila dalam diri");
registerAnnual('pancasila', 5, {"id":"sibi-2804","title":"Pendidikan Pancasila untuk SD/MI Kelas V","year":2023,"isbn":"9786231946515","pages":"PDF 8–9 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-pancasila-untuk-sdmi-kelas-v"},
  4, null, "Pancasila dalam kehidupan|Norma dalam kehidupan|Keragaman budaya Indonesia|Lingkungan sekitar");
registerAnnual('pancasila', 6, {"id":"sibi-2810","title":"Pendidikan Pancasila untuk SD/MI Kelas VI","year":2023,"isbn":"9786231946522","pages":"PDF 8–10 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-pancasila-untuk-sdmi-kelas-vi"},
  7, null, "Nilai Pancasila|Pengamalan Pancasila untuk kebahagiaan bersama|Norma, hak dan kewajiban|Musyawarah|Menghormati perbedaan budaya dan agama|Provinsi bagian NKRI|Menjaga persatuan dan kesatuan");
registerAnnual('pjok', 1, {"id":"sibi-3700","title":"Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas I","year":2024,"isbn":"9786233885430","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sd-mi-kelas-i","catalogUrl":"https://repositori.kemendikdasmen.go.id/35830/"},
  6, null, "Gerak di tempat|Gerak berpindah tempat|Gerak menggunakan benda|Bermain bersama|Kesehatan dan kebugaran|Kesehatan dan keselamatan");
registerAnnual('pjok', 2, {"id":"sibi-3822","title":"Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas II","year":2024,"isbn":"9786233885447","pages":"PDF 5 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sdmi-kelas-ii"},
  5, null, "Gerak badan|Permainan|Kesehatan badan|Makanan sehat|Gerak aman");
registerAnnual('pjok', 3, {"id":"sibi-3997","title":"Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas III","year":2025,"isbn":"9786340031720","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sdmi-kelas-iii"},
  5, null, "Kelincahan gerak|Strategi permainan|Kekompakan tim|Aktif dan sehat setiap hari|Menjaga tubuh");
registerAnnual('pjok', 4, {"id":"sibi-3702","title":"Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas IV","year":2024,"isbn":"9786233885454","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sd-mi-kelas-iv"},
  5, null, "Keterampilan gerak|Permainan|Rangkaian gerak|Kebugaran tubuh|Hidup sehat");
registerAnnual('pjok', 5, {"id":"sibi-3737","title":"Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas V","year":2024,"isbn":"9786233885461","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sdmi-kelas-v"},
  5, null, "Eksplorasi gerak berjalan dan berlari|Kesadaran ruang dan taktik gerak|Aturan permainan|Eksplorasi gerak dalam komunitas|Hidup sehat dan aktif");
registerAnnual('pjok', 6, {"id":"sibi-3965","title":"Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SD/MI Kelas VI","year":2025,"isbn":"9786340031737","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sdmi-kelas-vi"},
  5, null, "Gerak dan taktik|Permainan adil dan kompak|Kesehatan dan kekuatan tubuh|Makanan sehat untuk bergerak|Pertolongan dan keselamatan diri");
registerAnnual('seni-musik', 1, {"id":"sibi-3309","title":"Panduan Guru Seni Musik untuk SD/MI Kelas I (Edisi Revisi)","year":2023,"isbn":"9786231183873","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-musik-untuk-sd-mi-kelas-i-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35947/"},
  4, null, "Bermain dan bernyanyi|Tepuk tangan|Mendengarkan bunyi|Bermain musik");
registerAnnual('seni-musik', 2, {"id":"sibi-3730","title":"Panduan Guru Seni Musik untuk SD/MI Kelas II (Edisi Revisi)","year":2024,"isbn":"9786233883207","pages":"PDF 6–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-musik-untuk-sdmi-kelas-ii-edisi-revisi"},
  5, null, "Musik dan unsurnya|Bermain melalui musik|Kreasi alat musik sederhana|Kekuatan bunyi|Ensambel musik");
registerAnnual('seni-musik', 3, {"id":"sibi-4000","title":"Panduan Guru Seni Musik untuk SD/MI Kelas III (Edisi Revisi)","year":2025,"isbn":"9786340031447","pages":"PDF 5–8 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-musik-untuk-sdmi-kelas-iii-edisi-revisi"},
  4, null, "Nada, bunyi dan irama|Karakteristik alat musik dan bunyi|Praktik bermusik|Apresiasi musik");
registerAnnual('seni-musik', 4, {"id":"sibi-3307","title":"Panduan Guru Seni Musik untuk SD/MI Kelas IV (Edisi Revisi)","year":2023,"isbn":"9786231183880","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-musik-untuk-sd-mi-kelas-iv-edisi-revisi"},
  4, null, "Irama dan ragam alat musik|Birama dan bunyi|Melodi dan notasi angka|Kreasi musik");
registerAnnual('seni-musik', 5, {"id":"sibi-3727","title":"Panduan Guru Seni Musik untuk SD/MI Kelas V (Edisi Revisi)","year":2024,"isbn":"9786233883214","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-musik-untuk-sdmi-kelas-v-edisi-revisi"},
  6, null, "Alat musik ritmis dan melodis|Unsur musik|Apresiasi musik|Bermain alat musik sederhana|Menyanyikan lagu|Kreasi musik sederhana");
registerAnnual('seni-musik', 6, {"id":"sibi-3996","title":"Panduan Guru Seni Musik untuk SD/MI Kelas VI (Edisi Revisi)","year":2025,"isbn":"9786340031454","pages":"PDF 6–8 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-musik-untuk-sdmi-kelas-vi-edisi-revisi"},
  4, null, "Eksplorasi bunyi|Bermain alat musik|Kreasi musik|Pertunjukan dan apresiasi musik");
registerAnnual('seni-rupa', 1, {"id":"sibi-3301","title":"Panduan Guru Seni Rupa untuk SD/MI Kelas I (Edisi Revisi)","year":2023,"isbn":"9786231185167","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-rupa-untuk-sd-mi-kelas-i-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35940/"},
  4, null, "Eksplorasi media seni rupa|Menceritakan hasil pengamatan|Karakteristik alat dan bahan|Tiga unsur rupa di sekitar");
registerAnnual('seni-rupa', 2, {"id":"sibi-3673","title":"Panduan Guru Seni Rupa untuk SD/MI Kelas II (Edisi Revisi)","year":2024,"isbn":"9786233881555","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-rupa-untuk-sd-mi-kelas-ii-edisi-revisi"},
  6, null, "Garis, bidang dan warna|Pendapat tentang karya seni rupa|Ide berkarya|Teknik, alat dan bahan|Karya dua dan tiga dimensi|Kreasi seni rupa");
registerAnnual('seni-rupa', 3, {"id":"sibi-3933","title":"Panduan Guru Seni Rupa untuk SD/MI Kelas III (Edisi Revisi)","year":2025,"isbn":"9786340031522","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-rupa-untuk-sdmi-kelas-iii-edisi-revisi"},
  5, null, "Seni rupa sekitar|Membicarakan karya|Kreasi warna|Gunting dan tempel|Hewan dalam bentuk tiga dimensi");
registerAnnual('seni-rupa', 4, {"id":"sibi-3299","title":"Panduan Guru Seni Rupa untuk SD/MI Kelas IV (Edisi Revisi)","year":2023,"isbn":"9786231185174","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-rupa-untuk-sd-mi-kelas-iv-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35939/"},
  6, null, "Menggambar sketsa|Karakteristik alat dan bahan|Karya dua dan tiga dimensi|Konstruksi sederhana|Menanggapi karya seni rupa|Karya seni yang berdampak");
registerAnnual('seni-rupa', 5, {"id":"sibi-3674","title":"Panduan Guru Seni Rupa untuk SD/MI Kelas V (Edisi Revisi)","year":2024,"isbn":"9786233881562","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-rupa-untuk-sd-mi-kelas-v-edisi-revisi"},
  6, null, "Unsur dan prinsip seni rupa|Ritme pada objek sekitar|Proporsi dan komposisi gambar|Simpul dan makrame|Anyaman|Karya rupa dari limbah");
registerAnnual('seni-rupa', 6, {"id":"sibi-3932","title":"Panduan Guru Seni Rupa untuk SD/MI Kelas VI (Edisi Revisi)","year":2025,"isbn":"9786340031539","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-rupa-untuk-sdmi-kelas-vi-edisi-revisi"},
  5, null, "Keindahan di sekitar|Belajar dari karya orang lain|Ide dan gagasan|Karya yang mewakili diri|Seniman cilik");
registerAnnual('seni-tari', 1, {"id":"sibi-3291","title":"Panduan Guru Seni Tari untuk SD/MI Kelas I (Edisi Revisi)","year":2023,"isbn":"9786231184221","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-tari-untuk-sd-mi-kelas-i-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35924/"},
  2, null, "Gerak dengan rangsangan|Gerak tari");
registerAnnual('seni-tari', 2, {"id":"sibi-3671","title":"Panduan Guru Seni Tari untuk SD/MI Kelas II (Edisi Revisi)","year":2024,"isbn":"9786233881494","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-tari-untuk-sd-mi-kelas-ii-edisi-revisi"},
  3, null, "Eksplorasi unsur utama tari|Membuat gerak tari|Apresiasi gerak tari sederhana");
registerAnnual('seni-tari', 3, {"id":"sibi-2244","title":"Buku Panduan Guru Seni Tari untuk SD/MI Kelas III","year":2022,"isbn":"9786022447672","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/buku-panduan-guru-seni-tari-untuk-sdmi-kelas-iii"},
  3, null, "Gerak dan ekspresi|Menari bersama|Apresiasi tari");
registerAnnual('seni-tari', 4, {"id":"sibi-3293","title":"Panduan Guru Seni Tari untuk SD/MI Kelas IV (Edisi Revisi)","year":2023,"isbn":"9786231184238","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-tari-untuk-sd-mi-kelas-iv-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35931/"},
  3, null, "Gerak dan makna permainan egrang|Gerak dan makna permainan engklek|Tari dari cerita fabel");
registerAnnual('seni-tari', 5, {"id":"sibi-3675","title":"Panduan Guru Seni Tari untuk SD/MI Kelas V (Edisi Revisi)","year":2024,"isbn":"9786233881500","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-tari-untuk-sd-mi-kelas-v-edisi-revisi"},
  2, null, "Keragaman tari tradisi dan unsur pendukung|Desain kelompok dalam tari tradisi");
registerAnnual('seni-tari', 6, {"id":"sibi-2292","title":"Buku Panduan Guru Seni Tari untuk SD/MI Kelas VI","year":2022,"isbn":"9786022448402","pages":"PDF 5–7 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/buku-panduan-guru-seni-tari-untuk-sdmi-kelas-vi"},
  4, null, "Bentuk dan teknik gerak tari tradisional|Menata gerak tari kreasi baru|Unsur pendukung tari|Pergelaran tari");
registerAnnual('seni-teater', 1, {"id":"sibi-3311","title":"Panduan Guru Seni Teater untuk SD/MI Kelas I (Edisi Revisi)","year":2023,"isbn":"9786231184047","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sd-mi-kelas-i-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35949/"},
  4, null, "Dunia teater|Bermain tablo|Pantomim|Berkreasi dan berkolaborasi");
registerAnnual('seni-teater', 2, {"id":"sibi-3672","title":"Panduan Guru Seni Teater untuk SD/MI Kelas II (Edisi Revisi)","year":2024,"isbn":"9786233881531","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sd-mi-kelas-ii-edisi-revisi"},
  4, null, "Bermain suara|Bermain peran|Imajinasi|Bercerita");
registerAnnual('seni-teater', 3, {"id":"sibi-3938","title":"Panduan Guru Seni Teater untuk SD/MI Kelas III (Edisi Revisi)","year":2025,"isbn":"9786340031645","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sdmi-kelas-iii-edisi-revisi"},
  4, null, "Meniru gerak|Menulis cerita|Improvisasi|Pentas mini");
registerAnnual('seni-teater', 4, {"id":"sibi-3313","title":"Panduan Guru Seni Teater untuk SD/MI Kelas IV (Edisi Revisi)","year":2023,"isbn":"9786231184054","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sd-mi-kelas-iv-edisi-revisi","catalogUrl":"https://repositori.kemendikdasmen.go.id/35950/"},
  3, null, "Peran binatang dan peristiwa alam|Peran dalam cerita kehidupan sehari-hari|Peran dalam fabel dan legenda");
registerAnnual('seni-teater', 5, {"id":"sibi-3676","title":"Panduan Guru Seni Teater untuk SD/MI Kelas V (Edisi Revisi)","year":2024,"isbn":"9786233881548","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sd-mi-kelas-v-edisi-revisi"},
  4, null, "Eksplorasi gerak dan suara|Eksplorasi peran|Memerankan karakter|Adaptasi cerita");
registerAnnual('seni-teater', 6, {"id":"sibi-3939","title":"Panduan Guru Seni Teater untuk SD/MI Kelas VI (Edisi Revisi)","year":2025,"isbn":"9786340031652","pages":"PDF 5–6 (daftar isi dan urutan topik)","url":"https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sdmi-kelas-vi-edisi-revisi"},
  4, null, "Dasar pemeranan|Menulis lakon|Mewujudkan tokoh|Pementasan");
registerAnnual('ski', 3, {"id":"btu-kemenag-ski-mi-3-2025","title":"Buku Siswa SKI MI Kelas 3 — Kemenag RI","year":2025,"isbn":"9786022934394","pages":"PDF 7–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/SKI%20Kelas%203.pdf"},
  8, 5, "Tradisi Arab sebelum Islam|Mata pencaharian masyarakat Arab sebelum Islam|Agama dan kepercayaan Arab sebelum Islam|Masa kanak-kanak Nabi Muhammad|Masa remaja Nabi Muhammad|Masa dewasa Nabi Muhammad|Kerasulan Nabi Muhammad|Bukti kerasulan Nabi Muhammad");
registerAnnual('ski', 4, {"id":"btu-kemenag-ski-mi-4-2025","title":"Buku Siswa SKI MI Kelas 4 — Kemenag RI","year":2025,"isbn":"9786022934400","pages":"PDF 7–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/SKI%20Kelas%204.pdf"},
  7, null, "Ketabahan Nabi Muhammad dan sahabat|Kepribadian Nabi Muhammad|Hijrah ke Habasyah|Hijrah ke Thaif|Isra Mikraj|Masyarakat Yasrib sebelum hijrah|Hijrah Nabi Muhammad ke Madinah");
registerAnnual('ski', 5, {"id":"btu-kemenag-ski-mi-5-2025","title":"Buku Siswa SKI MI Kelas 5 — Kemenag RI","year":2025,"isbn":"9786022934417","pages":"PDF 7–12 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/SKI%20Kelas%205.pdf"},
  9, null, "Persatuan umat di Madinah|Perdamaian dengan nonmuslim|Penyebaran Islam di Semenanjung Arabia|Pembersihan Ka’bah dari kemusyrikan|Haji Wadak dan akhir hayat Rasulullah|Keteladanan Abu Bakar|Keteladanan Umar bin Khattab|Keteladanan Utsman bin Affan|Keteladanan Ali bin Abi Thalib");
registerAnnual('ski', 6, {"id":"btu-kemenag-ski-mi-6-2025","title":"Buku Siswa SKI MI Kelas 6 — Kemenag RI","year":2025,"isbn":"9786022934424","pages":"PDF 7–10 (daftar isi dan urutan topik)","url":"https://cms2025.kemenag.go.id/storage/files/SKI%20Kelas%206.pdf"},
  9, 5, "Maulana Malik Ibrahim|Sunan Ampel|Sunan Giri|Sunan Bonang|Sunan Drajat|Sunan Kalijaga|Sunan Muria|Sunan Kudus|Sunan Gunung Jati");
// END annual references

function curriculumKey(value) {
  return String(value || '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/['‘’ʼ`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\b(?:hadits|hadist)\b/g, 'hadis');
}

const MI_SUBJECT_KEYS = new Map();
for (const [id, entry] of Object.entries(MI_CURRICULUM.subjects)) {
  for (const alias of [entry.name, ...entry.aliases]) MI_SUBJECT_KEYS.set(curriculumKey(alias), id);
}

function lookupCurriculum(subjectName, phase, grade, semesterScope, sourceType) {
  const subjectId = MI_SUBJECT_KEYS.get(curriculumKey(subjectName));
  if (!subjectId) return null;
  const subject = MI_CURRICULUM.subjects[subjectId];
  const cp = subject.cpByPhase[phase] || null;
  const gradeMaterials = sourceType === 'none' ? subject.materialsByGrade[grade] : null;
  const edition = gradeMaterials?.editions[gradeMaterials.defaultEdition];
  const semesters = semesterScope === '2 Semester' ? [1, 2] : [semesterScope === 'Semester 1' ? 1 : 2];
  const materials = edition && semesters.every(s => edition.semesters[s]?.length) ? {
    edition: gradeMaterials.defaultEdition, source: edition.source, semesterBasis: edition.semesterBasis,
    chapters: semesters.flatMap(s => edition.semesters[s].map(chapter => ({ ...chapter, semester: `Semester ${s}` })))
  } : null;
  return { subjectId, subjectName: subject.name, phase, cp, materials, bookCatalog: subject.bookCatalog };
}

function curriculumProvenance(reference, selectedPdf) {
  if (!reference) return null;
  return {
    version: MI_CURRICULUM.version, subjectId: reference.subjectId, subjectName: reference.subjectName, phase: reference.phase,
    ...(reference.cp ? { cp: { kind: 'official_source_summary', ...reference.cp.source } } : {}),
    ...(reference.materials ? { material: { kind: 'curated_book', edition: reference.materials.edition,
      ...reference.materials.source, semesterBasis: reference.materials.semesterBasis } } :
      selectedPdf ? { material: { kind: 'teacher_pdf', title: selectedPdf, verification: 'teacher_selected' } } :
        { materialStatus: 'draft', bookCatalog: reference.bookCatalog })
  };
}

const ART_GUIDES = {
  'seni-rupa': 'https://drive.google.com/file/d/1sZQ8f_P3GlLwo5wYbu02pBa7clfswIjl/view',
  'seni-musik': 'https://drive.google.com/file/d/1yEKYWTAOxcM0AxU86YAp6c31CfUktZY2/view',
  'seni-tari': 'https://drive.google.com/file/d/1CJw6vhxLloix-GCnq6TjBX8O2WtmYbVK/view',
  'seni-teater': 'https://drive.google.com/file/d/1JHJg7xGJbM3KMDHN3KU2FMyMZgp0jX5R/view'
};
const ART_ELEMENTS = ['Mengalami', 'Merefleksikan', 'Berpikir dan Bekerja Artistik', 'Menciptakan', 'Berdampak'];

function isArtsSubject(subjectName) {
  return typeof subjectName === 'string' && MI_SUBJECT_KEYS.get(curriculumKey(subjectName)) === 'seni-budaya';
}

function artsCurriculum(artType, phase, grade, scope) {
  if (typeof artType !== 'string' || !Object.prototype.hasOwnProperty.call(ART_GUIDES, artType)) return null;
  const subject = MI_CURRICULUM.subjects[artType];
  const reference = lookupCurriculum(subject.name, phase, grade, scope, 'none');
  if (!reference?.cp || !reference.materials) return null;
  return {
    ...reference,
    guide: { title: `Panduan Mata Pelajaran ${subject.name} BSKAP 2025`, url: ART_GUIDES[artType] }
  };
}

function artSelection(body, phase, grade, scope) {
  const reference = artsCurriculum(body.artType, phase, grade, scope);
  if (!reference) return null;
  const { artThemeIds: ids, artExtraTheme: extra = '' } = body;
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length ||
      typeof extra !== 'string' || extra.length > 300) return null;
  const chapters = reference.materials.chapters.filter(chapter => ids.includes(chapter.id));
  if (chapters.length !== ids.length) return null;
  return { reference, chapters, extra: extra.trim() };
}

function artsPdfTypes(text) {
  const normalized = ` ${curriculumKey(text)} `;
  return Object.keys(ART_GUIDES).filter(id => normalized.includes(` ${id.replace('-', ' ')} `));
}

function validateCuratedItems(result, chapters) {
  const invalid = () => { throw new Error('TP/IKTP tidak merujuk semua materi kurasi yang diminta.'); };
  if (!Array.isArray(result.items) || result.items.length !== chapters.length) invalid();
  const byId = new Map(result.items.map(item => [item?.materialId, item]));
  return chapters.map(chapter => {
    const item = byId.get(chapter.id);
    if (!item) invalid();
    const { tp, iktp } = item;
    for (const field of [tp, iktp]) {
      if (typeof field !== 'string' || !field.trim() || field.length > 700) invalid();
      const text = ` ${curriculumKey(field)} `;
      if (!chapter.anchors.some(anchor => text.includes(` ${anchor} `))) invalid();
    }
    const combined = curriculumKey(`${tp} ${iktp}`);
    for (const [surah, verse] of chapter.requiredReferences || []) {
      const matches = [...combined.matchAll(new RegExp(`\\b${surah}(?: ayat)? (\\d+)\\b`, 'g'))];
      if (!matches.length || matches.some(match => Number(match[1]) !== verse)) invalid();
    }
    return { materialId: chapter.id, semester: chapter.semester, chapterTitle: chapter.title,
      pages: chapter.pages, tp: tp.trim(), iktp: iktp.trim() };
  });
}
