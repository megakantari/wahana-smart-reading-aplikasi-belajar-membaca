// Kosakata bergambar. Setiap kata di sini punya ilustrasi SVG di client/src/art.jsx.
export const VOCAB = Object.fromEntries(`a-pel bo-la ci-cak da-du em-ber fo-to ga-jah ha-ri-mau i-kan je-ruk ku-da le-bah ma-ta na-nas om-bak pi-sang qur-an ro-ti sa-pi to-pi u-lar vas wor-tel xi-lo-fon yo-yo ze-bra
bu-ku ba-ju ka-ki gi-gi sa-pu pa-lu su-su ko-pi ba-tu pa-di na-si ma-du ru-sa la-bu pe-ta pi-ta da-si so-fa pa-ku ke-ju ku-e a-pi i-bu a-yah ra-di-o se-pa-tu ke-la-pa bo-ne-ka ke-re-ta ce-la-na me-ja
be-bek ku-cing bu-rung bu-lan ru-mah mo-bil hu-jan po-hon bu-nga pa-yung bin-tang ka-pal se-mut ka-tak a-yam te-lur ba-lon sen-dok ge-las mo-nyet pen-sil kur-si lam-pu a-wan ke-lin-ci ma-ta-ha-ri se-ko-lah tas`
  .split(/\s+/).map(s => [s.replace(/-/g, ''), s.split('-')]));

export const LETTER_WORD = { a:'apel',b:'bola',c:'cicak',d:'dadu',e:'ember',f:'foto',g:'gajah',h:'harimau',i:'ikan',j:'jeruk',k:'kuda',l:'lebah',m:'mata',n:'nanas',o:'ombak',p:'pisang',q:'quran',r:'roti',s:'sapi',t:'topi',u:'ular',v:'vas',w:'wortel',x:'xilofon',y:'yoyo',z:'zebra' };

export const LETTER_NAME = { a:'A',b:'Be',c:'Ce',d:'De',e:'E',f:'Ef',g:'Ge',h:'Ha',i:'I',j:'Je',k:'Ka',l:'El',m:'Em',n:'En',o:'O',p:'Pe',q:'Ki',r:'Er',s:'Es',t:'Te',u:'U',v:'Fe',w:'We',x:'Eks',y:'Ye',z:'Zet' };
export const VOWELS = ['a','i','u','e','o'];

export const SKILLS = [
  { id:'huruf',    name:'Mengenali huruf',            short:'Huruf' },
  { id:'bunyi',    name:'Mengenali bunyi huruf',      short:'Bunyi' },
  { id:'suku',     name:'Membaca suku kata',          short:'Suku kata' },
  { id:'gabung',   name:'Menggabungkan suku kata',    short:'Gabung' },
  { id:'kata',     name:'Membaca kata',               short:'Kata' },
  { id:'kalimat',  name:'Membaca kalimat',            short:'Kalimat' },
  { id:'paragraf', name:'Membaca paragraf',           short:'Paragraf' },
  { id:'paham',    name:'Memahami isi bacaan',        short:'Pemahaman' },
];
export const LEVELS = ['Belum berkembang','Mulai berkembang','Berkembang sesuai target','Mahir'];

export const PHASES = [
  { id:1, days:[1,4],   land:'Taman Huruf',       goal:'Mengenal huruf vokal dan konsonan', skill:'huruf' },
  { id:2, days:[5,8],   land:'Lembah Bunyi',      goal:'Menghubungkan huruf dan bunyi',     skill:'bunyi' },
  { id:3, days:[9,12],  land:'Sungai Suku Kata',  goal:'Membaca suku kata sederhana',       skill:'suku' },
  { id:4, days:[13,16], land:'Jembatan Kata',     goal:'Menggabungkan suku kata jadi kata', skill:'gabung' },
  { id:5, days:[17,20], land:'Hutan Pola',        goal:'Membaca kata dengan pola beragam',  skill:'kata' },
  { id:6, days:[21,24], land:'Bukit Kalimat',     goal:'Membaca kalimat pendek',            skill:'kalimat' },
  { id:7, days:[25,28], land:'Kebun Paragraf',    goal:'Membaca paragraf sederhana',        skill:'paragraf' },
  { id:8, days:[29,32], land:'Istana Cerita',     goal:'Membaca dan memahami cerita',       skill:'paham' },
];
export const phaseOf = d => PHASES[Math.min(7, Math.max(0, Math.floor((d - 1) / 4)))];

export const BADGES = {
  langkah_pertama:  { name:'Langkah Pertama',   desc:'Menyelesaikan tantangan pertama', icon:'bunga' },
  penjelajah_huruf: { name:'Penjelajah Huruf',  desc:'Menuntaskan Taman Huruf',          icon:'apel' },
  detektif_bunyi:   { name:'Detektif Bunyi',    desc:'Menuntaskan Lembah Bunyi',         icon:'burung' },
  jago_suku_kata:   { name:'Jago Suku Kata',    desc:'Menuntaskan Sungai Suku Kata',     icon:'ikan' },
  penyusun_kata:    { name:'Penyusun Kata',     desc:'Menuntaskan Jembatan Kata',        icon:'kereta' },
  pemburu_kata:     { name:'Pemburu Kata',      desc:'Menuntaskan Hutan Pola',           icon:'harimau' },
  pendaki_kalimat:  { name:'Pendaki Kalimat',   desc:'Menuntaskan Bukit Kalimat',        icon:'matahari' },
  pembaca_hebat:    { name:'Pembaca Hebat',     desc:'Menuntaskan Kebun Paragraf',       icon:'buku' },
  bintang_wahana:   { name:'Bintang Wahana',    desc:'Menuntaskan seluruh petualangan',  icon:'bintang' },
  pantang_menyerah: { name:'Pantang Menyerah',  desc:'10 kali mencoba lagi sampai bisa', icon:'semut' },
  rajin_belajar:    { name:'Rajin Belajar',     desc:'Belajar di 5 hari berbeda',        icon:'lebah' },
};
export const PHASE_BADGE = ['penjelajah_huruf','detektif_bunyi','jago_suku_kata','penyusun_kata','pemburu_kata','pendaki_kalimat','pembaca_hebat','bintang_wahana'];

// Koleksi karakter yang ditukar dengan koin (bukan uang sungguhan).
export const COLLECTION = { bebek:30, kucing:30, ikan:40, katak:40, semut:50, ayam:50, burung:60, kelinci:60, sapi:70, monyet:80, kuda:90, rusa:100, zebra:110, gajah:120, harimau:150 };
export const FREE_AVATARS = ['lebah','kak_lala','kak_bimo'];
