/* ABSENSI LATIHAN SNIPER · © Gede Wirabuana Putra dan SNIPER Petanque Club
   API = URL /exec Apps Script yang terikat ke spreadsheet Absensi SNIPER.
   Tambahkan ?uji di alamat (atau kosongkan API) untuk mode uji: atlet contoh, data hanya di HP ini. */
const API = 'https://script.google.com/macros/s/AKfycbwElf8GnY5OPkbOfuYrYU1URJYRqjR7Ip8xG6zQaFSMge9fJVCuoRc1e54vCTJlHiCj0A/exec';
const UJI = !API || new URLSearchParams(location.search).has('uji');

const CONTOH = {
  pelatih: ['Pelatih Uji'], pin: '123456',
  atlet: [
    ['1', 'Contoh Ayu', 'SNP-UJI-7K3MQ9XW'], ['2', 'Contoh Bagus', 'SNP-UJI-D4RTH6PA'],
    ['3', 'Contoh Citra', 'SNP-UJI-W8NEC2VJ'], ['4', 'Contoh Dewa', 'SNP-UJI-Q5YFK7ZB'],
    ['5', 'Contoh Eka', 'SNP-UJI-M9GUS3LX'], ['6', 'Contoh Gita', 'SNP-UJI-H2PVA8RD'],
    ['7', 'Contoh Komang', 'SNP-UJI-T6JWN4CE'], ['8', 'Contoh Made', 'SNP-UJI-B3XQY5KF']
  ].map(([no, nama, kode]) => ({ no, nama, hari: '', kode }))
};

const $ = id => document.getElementById(id);
const el = (tag, teks, kelas) => { const e = document.createElement(tag); if (teks != null) e.textContent = teks; if (kelas) e.className = kelas; return e; };
const dua = n => String(n).padStart(2, '0');
const tglIni = (d = new Date()) => `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
const jamIni = (d = new Date()) => `${dua(d.getHours())}:${dua(d.getMinutes())}`;
const tglPanjang = t => new Date(t + 'T00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/* ── Simpanan di HP ── */
const KUNCI = UJI ? 'sniper_absen_uji' : 'sniper_absen';
const KOSONG = () => ({ token: '', pelatih: '', atlet: [], sesi: {}, aktif: '' });
let S = KOSONG();
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KUNCI) || '{}')); } catch (e) { /* simpanan rusak: mulai baru */ }
function simpan() {
  try { localStorage.setItem(KUNCI, JSON.stringify(S)); }
  catch (e) { pita('HP gagal menyimpan data. Jangan tutup halaman ini sebelum data terkirim.'); }
}
const sesiAktif = () => S.sesi[S.aktif];

/* ── Aturan penggabungan. Harus sama dengan menang_() di Code.gs ──
   Alpa otomatis saat sesi ditutup tidak pernah mengalahkan catatan nyata,
   dua pindaian QR memakai jam paling awal, selain itu yang terbaru menang. */
function menang(lama, baru) {
  if (!lama) return true;
  const nyata = r => r.cara !== 'Tutup' && r.status !== 'Batal';
  if (baru.cara === 'Tutup' && nyata(lama)) return false;
  if (lama.cara === 'Tutup' && nyata(baru)) return true;
  if (lama.cara === 'QR' && baru.cara === 'QR') return baru.ubah < lama.ubah;
  return baru.ubah > lama.ubah;
}
function catat(sesi, atlet, status, cara) {
  const d = new Date();
  // ubah selalu naik, supaya perubahan baru tidak kalah oleh catatan lama di milidetik yang sama
  const lama = sesi.catatan[atlet.no];
  const ubah = Math.max(d.getTime(), lama ? lama.ubah + 1 : 0);
  sesi.catatan[atlet.no] = { no: atlet.no, nama: atlet.nama, status, jam: cara === 'Tutup' ? '' : jamIni(d), cara, oleh: S.pelatih, ubah, kirim: false };
}

/* ── Jaringan ── */
async function api(isi) {
  const batas = new AbortController(); const t = setTimeout(() => batas.abort(), 30000);
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(isi), signal: batas.signal });
    return await r.json();
  } finally { clearTimeout(t); }
}
let sedang = false, gagalKirim = '';
const belumKirim = () => Object.values(S.sesi).reduce((n, s) => n + (s.kirim ? 0 : 1) + Object.values(s.catatan).filter(c => !c.kirim).length, 0);
async function sinkron() {
  if (UJI || sedang || !S.token) return statusPita();
  const daftar = Object.values(S.sesi).filter(s => s.id === S.aktif || !s.kirim || Object.values(s.catatan).some(c => !c.kirim));
  if (!daftar.length) return statusPita();
  sedang = true;
  try {
    for (const s of daftar) {
      const { catatan, kirim, ...info } = s;
      const isi = Object.values(catatan).filter(c => !c.kirim).map(({ kirim: _, ...c }) => c);
      const j = await api({ aksi: 'sinkron', token: S.token, sesi: kirim ? { id: info.id } : info, catatan: isi });
      if (!j.ok) {
        gagalKirim = j.pesan || 'Server menolak data.';
        if (j.masuk) { S.token = ''; simpan(); tampil(); }
        return;
      }
      gagalKirim = '';
      const kini = S.sesi[s.id]; if (!kini) continue;
      // Yang diubah selama pengiriman tetap dianggap belum terkirim.
      if (kini.ubah === info.ubah) kini.kirim = true;
      isi.forEach(c => { const k = kini.catatan[c.no]; if (k && k.ubah === c.ubah) k.kirim = true; });
      (j.catatan || []).forEach(c => {
        const k = kini.catatan[c.no];
        if (!k || (k.kirim && k.ubah !== c.ubah) || menang(k, c)) kini.catatan[c.no] = { ...c, kirim: true };
      });
      if (j.sesi && j.sesi.ubah > kini.ubah) Object.assign(kini, j.sesi, { kirim: true });
    }
    // Sesi lama yang sudah ditutup dan terkirim tidak perlu disimpan terus di HP.
    Object.values(S.sesi).forEach(s => { if (s.id !== S.aktif && s.kirim && s.status !== 'Buka' && Object.values(s.catatan).every(c => c.kirim)) delete S.sesi[s.id]; });
    simpan(); gambar();
  } catch (e) { gagalKirim = 'Tidak ada sambungan.'; }
  finally { sedang = false; statusPita(); }
}
function pita(teks, ok) { const p = $('pita'); p.hidden = !teks; p.textContent = teks || ''; p.className = ok ? 'ok' : ''; }
function statusPita() {
  if (UJI) return pita('MODE UJI. Atlet contoh, data hanya tersimpan di HP ini.');
  const n = belumKirim();
  if (n) return pita(`${n} catatan tersimpan di HP, belum terkirim.${gagalKirim ? ' ' + gagalKirim : ''}`);
  if (S.token && S.aktif) return pita('Semua catatan sudah masuk ke Google Sheets.', true);
  pita('');
}

/* ── Tampilan ── */
let layar = '';
function tampil(paksa) {
  const s = sesiAktif();
  layar = paksa || (!S.token ? 'vMasuk' : !s ? 'vSesi' : s.status === 'Tutup' ? 'vRingkas' : 'vPindai');
  ['vMasuk', 'vSesi', 'vPindai', 'vRingkas', 'vKartu'].forEach(v => { $(v).hidden = v !== layar; });
  $('bMenu').hidden = !S.token;
  $('siapa').textContent = S.token ? S.pelatih : 'SNIPER Petanque Club';
  if (layar !== 'vPindai') matikanKamera();
  if (layar === 'vMasuk') siapkanMasuk();
  if (layar === 'vSesi') siapkanSesi();
  if (layar === 'vKartu') gambarKartu();
  gambar(); statusPita(); scrollTo(0, 0);
}
/* Hari Latihan kosong (atau tanpa nama hari) = atlet dijadwalkan di semua hari latihan. Di luar jadwalnya, atlet tidak dihitung Alpa. */
const HARI = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
function terjadwal(a, tanggal) {
  const t = String(a.hari || '').toLowerCase().replace(/[^a-z]/g, ''), ada = HARI.filter(h => t.includes(h));
  return !ada.length || ada.includes(HARI[new Date(tanggal + 'T00:00').getDay()]);
}
function peserta(s) {
  return S.atlet.filter(a => terjadwal(a, s.tanggal) || (s.catatan[a.no] && s.catatan[a.no].status !== 'Batal'));
}
const statusAtlet = (s, a) => { const c = s.catatan[a.no]; return c && c.status !== 'Batal' ? c.status : 'Belum'; };
function hitung(s) { const h = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0, Belum: 0 }; peserta(s).forEach(a => h[statusAtlet(s, a)]++); return h; }
function gambarAngka(kotak, h, kunci) {
  kotak.replaceChildren(...kunci.map(k => { const d = el('div'); d.append(el('b', h[k]), el('span', k === 'Terlambat' ? 'Telat' : k)); return d; }));
}
/* Selisih menit terhadap jam mulai: positif = terlambat, negatif = lebih awal. */
const menit = (s, t) => Math.floor(t / 60000) - Math.floor(new Date(`${s.tanggal}T${s.jam}`).getTime() / 60000);
const lama = m => m < 60 ? `${m} menit` : `${Math.floor(m / 60)} jam${m % 60 ? ` ${m % 60} menit` : ''}`;
function selisih(s, c) {
  if (!['Hadir', 'Terlambat'].includes(c.status)) return '';
  const m = menit(s, c.ubah);
  // Catatan manual: jamnya adalah saat pelatih mencatat, jadi hanya dipakai bila ditandai Terlambat.
  if (c.cara !== 'QR') return c.status === 'Terlambat' && m > 0 ? `terlambat ${lama(m)}` : '';
  return m > 0 ? `terlambat ${lama(m)}` : m < 0 ? `${lama(-m)} lebih awal` : 'tepat waktu';
}
const judul = s => `${tglPanjang(s.tanggal)}, ${s.jam}`;
function gambar() {
  const s = sesiAktif(); if (!s) return;
  const h = hitung(s);
  if (layar === 'vPindai') {
    if (s.status === 'Tutup') return tampil(); // ditutup dari HP lain
    $('judulSesi').textContent = judul(s);
    gambarAngka($('angka'), h, ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Belum']);
    const cari = $('iCari').value.trim().toLowerCase();
    // Saat mencari, tampilkan semua atlet agar atlet di luar jadwal juga bisa dicatat.
    const isi = (cari ? S.atlet.filter(a => a.nama.toLowerCase().includes(cari)) : peserta(s)).map(a => {
      const st = statusAtlet(s, a), c = s.catatan[a.no];
      const b = el('button'), nm = el('span', a.nama, 'nm');
      nm.append(el('small', 'No. ' + a.no + (st !== 'Belum' && c.jam ? ` · ${c.jam} · ${selisih(s, c) || c.cara}` : '')));
      b.append(nm, el('span', st, 'st ' + st)); b.onclick = () => pilihStatus(a);
      const li = el('li'); li.append(b); return li;
    });
    $('daftar').replaceChildren(...(isi.length ? isi : [el('li', 'Tidak ada atlet yang cocok.')]));
  }
  if (layar === 'vRingkas') {
    const n = peserta(s).length, hadir = h.Hadir + h.Terlambat;
    $('rSesi').textContent = judul(s);
    $('rPersen').textContent = (n ? Math.round(hadir / n * 100) : 0) + '%';
    $('rKet').textContent = `${hadir} dari ${n} atlet hadir.`;
    gambarAngka($('rAngka'), h, ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa']);
    const urut = ['Terlambat', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Belum'];
    $('rDaftar').replaceChildren(...peserta(s).map(a => ({ a, st: statusAtlet(s, a), c: s.catatan[a.no] }))
      .sort((x, y) => urut.indexOf(x.st) - urut.indexOf(y.st) || (['Terlambat', 'Hadir'].includes(x.st) ? y.c.ubah - x.c.ubah : 0)).map(({ a, st, c }) => {
        const li = el('li'), nm = el('span', a.nama, 'nm'), datang = ['Terlambat', 'Hadir'].includes(st);
        nm.append(el('small', datang ? [c.jam, selisih(s, c), c.cara === 'Manual' ? 'dicatat manual' : ''].filter(Boolean).join(' · ') : ''));
        li.append(nm, el('span', st, 'st ' + st)); return li;
      }));
    const m = Object.values(s.catatan).filter(c => c.cara === 'Manual' && ['Hadir', 'Terlambat'].includes(c.status)).length;
    $('rManual').textContent = m ? `${m} kehadiran dicatat manual, bukan lewat kartu.` : 'Semua kehadiran dicatat lewat kartu.';
  }
}
function dialog(jdl, isi, tombol) {
  $('dJudul').textContent = jdl; $('dIsi').textContent = isi || '';
  $('dTombol').replaceChildren(...tombol.map(([t, f, k]) => { const b = el('button', t, 'btn ' + (k || '')); b.onclick = () => { $('dlg').close(); if (f) f(); }; return b; }));
  if (!$('dlg').open) $('dlg').showModal();
}
function pilihStatus(a) {
  const s = sesiAktif();
  const set = st => () => { catat(s, a, st, 'Manual'); simpan(); gambar(); sinkron(); };
  const t = ['Hadir', 'Terlambat', 'Izin', 'Sakit'].map(x => [x, set(x), x]);
  if (statusAtlet(s, a) !== 'Belum') t.push(['Hapus tanda', set('Batal'), 'dua-nd']);
  dialog(a.nama, 'Catat kehadiran secara manual:', [...t, ['Kembali', null, 'dua-nd']]);
}

/* ── Masuk ── */
async function siapkanMasuk() {
  $('gMasuk').textContent = '';
  if (UJI) { isiNama(CONTOH.pelatih); $('ketMasuk').textContent = `Mode uji: masuk dengan PIN ${CONTOH.pin}.`; return; }
  if ($('iNama').options.length) return;
  try { const j = await api({ aksi: 'info' }); if (!j.ok) throw 0; isiNama(j.pelatih); }
  catch (e) { $('gMasuk').textContent = 'Daftar pelatih gagal dimuat. Periksa internet, lalu muat ulang halaman.'; }
}
const isiNama = n => $('iNama').replaceChildren(...n.map(x => new Option(x, x)));
$('fMasuk').onsubmit = async e => {
  e.preventDefault(); const nama = $('iNama').value, pin = $('iPin').value.trim();
  $('gMasuk').textContent = ''; $('bMasuk').disabled = true;
  try {
    const j = UJI ? (pin === CONTOH.pin ? { ok: true, token: 'uji', atlet: CONTOH.atlet } : { pesan: 'PIN salah.' })
      : await api({ aksi: 'masuk', nama, pin });
    if (!j.ok) { $('gMasuk').textContent = j.pesan || 'Gagal masuk.'; return; }
    Object.assign(S, { token: j.token, pelatih: nama, atlet: j.atlet }); simpan(); $('iPin').value = ''; tampil(); sinkron();
  } catch (x) { $('gMasuk').textContent = 'Tidak bisa menghubungi server. Periksa internet.'; }
  finally { $('bMasuk').disabled = false; }
};

/* ── Sesi ── */
function siapkanSesi() {
  $('iTgl').value = tglIni(); $('iJam').value = dua(new Date(Date.now() + 1800000).getHours()) + ':00';
  infoJadwal();
}
function infoJadwal() { const t = $('iTgl').value; $('ketJadwal').textContent = t ? `${S.atlet.filter(a => terjadwal(a, t)).length} atlet dijadwalkan pada ${tglPanjang(t)}.` : ''; }
$('iTgl').onchange = infoJadwal;
$('fSesi').onsubmit = e => {
  e.preventDefault();
  const tanggal = $('iTgl').value, jam = $('iJam').value;
  const id = `${tanggal}_${jam}`; // HP lain yang membuka sesi yang sama akan bergabung
  const lama = S.sesi[id];
  S.sesi[id] = { id, tanggal, jam, toleransi: 0, status: 'Buka', oleh: S.pelatih, ubah: Date.now(), kirim: false, catatan: lama ? lama.catatan : {} };
  S.aktif = id; simpan(); tab('Pindai'); tampil(); nyalakanKamera(); sinkron();
};
$('bTutup').onclick = () => {
  const s = sesiAktif(), h = hitung(s);
  if (!(h.Hadir + h.Terlambat)) return dialog('Belum ada yang hadir', 'Bila latihan batal, hapus sesi ini supaya atlet tidak tercatat Alpa.', [
    ['Hapus sesi', () => { s.status = 'Batal'; s.ubah = Date.now(); s.kirim = false; S.aktif = ''; if (UJI) delete S.sesi[s.id]; simpan(); tampil(); sinkron(); }], ['Kembali', null, 'dua-nd']]);
  dialog('Tutup sesi?', h.Belum ? `${h.Belum} atlet yang belum ditandai akan tercatat Alpa.` : 'Semua atlet sudah ditandai.', [['Tutup sesi', () => {
    peserta(s).forEach(a => { if (statusAtlet(s, a) === 'Belum') catat(s, a, 'Alpa', 'Tutup'); });
    s.status = 'Tutup'; s.ubah = Date.now(); s.kirim = false; simpan(); tampil(); sinkron();
  }], ['Kembali', null, 'dua-nd']]);
};
$('bBuka').onclick = () => {
  const s = sesiAktif(); s.status = 'Buka'; s.ubah = Date.now(); s.kirim = false;
  Object.values(s.catatan).forEach(c => { if (c.cara === 'Tutup' && c.status === 'Alpa') catat(s, c, 'Batal', 'Tutup'); });
  simpan(); tampil(); sinkron();
};
$('bBaru').onclick = () => { S.aktif = ''; simpan(); tampil(); sinkron(); };

/* ── Kamera dan pindaian ── */
let arus = null, arah = 'environment', jalan = 0, senter = false, kunciLayar = null, audio = null;
const kanvas = document.createElement('canvas'), ktx = kanvas.getContext('2d', { willReadFrequently: true });
async function nyalakanKamera() {
  matikanKamera();
  const nomor = jalan;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { /* tanpa bunyi */ }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return pesanKamera('Browser ini tidak bisa membuka kamera. Buka halaman ini di Chrome atau Safari, bukan dari dalam WhatsApp atau Instagram.');
  pesanKamera('Membuka kamera. Izinkan bila diminta.', true);
  try {
    const a = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: arah, width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (nomor !== jalan || layar !== 'vPindai') return a.getTracks().forEach(t => t.stop());
    arus = a; $('vid').srcObject = a; await $('vid').play();
  } catch (e) {
    if (nomor !== jalan) return;
    matikanKamera();
    return pesanKamera(e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Ketuk ikon di kiri alamat website, izinkan Kamera, lalu coba lagi.'
      : e.name === 'NotFoundError' ? 'Kamera tidak ditemukan di perangkat ini.' : 'Kamera gagal dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.');
  }
  $('kamPesan').hidden = true; $('alatKam').hidden = false;
  const trek = arus.getVideoTracks()[0];
  trek.onended = () => { matikanKamera(); };
  const bisa = trek.getCapabilities ? trek.getCapabilities() : {}; $('bSenter').hidden = !bisa.torch; senter = false;
  try { kunciLayar = await navigator.wakeLock.request('screen'); } catch (e) { /* tidak didukung */ }
  if (nomor === jalan) putar(nomor);
}
function pesanKamera(t, tunggu) { $('kamPesan').hidden = false; $('kamTeks').textContent = t; $('bKam').hidden = !!tunggu; $('alatKam').hidden = true; }
function matikanKamera() {
  jalan++;
  if (arus) { arus.getTracks().forEach(t => { t.onended = null; t.stop(); }); arus = null; }
  $('vid').srcObject = null; if (kunciLayar) { kunciLayar.release().catch(() => {}); kunciLayar = null; }
  pesanKamera('Kamera mati.');
}
function putar(nomor) {
  if (nomor !== jalan) return;
  const v = $('vid');
  if (v.readyState >= 2 && v.videoWidth && !$('dlg').open) {
    const sisi = Math.min(v.videoWidth, v.videoHeight), uk = Math.min(sisi, 560);
    if (kanvas.width !== uk) kanvas.width = kanvas.height = uk;
    ktx.drawImage(v, (v.videoWidth - sisi) / 2, (v.videoHeight - sisi) / 2, sisi, sisi, 0, 0, uk, uk);
    const q = jsQR(ktx.getImageData(0, 0, uk, uk).data, uk, uk, { inversionAttempts: 'dontInvert' });
    if (q && q.data) terbaca(q.data.trim());
  }
  setTimeout(() => putar(nomor), 110);
}
let kodeAkhir = '', lihatAkhir = 0;
function terbaca(kode) {
  const kini = Date.now(), sama = kode === kodeAkhir && kini - lihatAkhir < 2500;
  kodeAkhir = kode; lihatAkhir = kini; // kartu yang masih di depan kamera tidak dibaca ulang
  if (sama) return;
  const s = sesiAktif(); if (!s || s.status !== 'Buka') return;
  const a = S.atlet.find(x => x.kode === kode);
  if (!a) return hasil('Kartu tidak dikenal', 'Kartu lama, atau bukan kartu SNIPER. Catat lewat Daftar atlet.', 'Alpa', false);
  const c = s.catatan[a.no];
  if (c && ['Hadir', 'Terlambat'].includes(c.status)) return hasil(a.nama, `Sudah absen pukul ${c.jam}`, 'ganda', false);
  const st = menit(s, kini) > 0 ? 'Terlambat' : 'Hadir'; // tepat di menit jam mulai masih Hadir
  catat(s, a, st, 'QR'); simpan();
  hasil(a.nama, st === 'Hadir' ? `Hadir · ${s.catatan[a.no].jam} · ${selisih(s, s.catatan[a.no])}` : `T${selisih(s, s.catatan[a.no]).slice(1)} · ${s.catatan[a.no].jam}`, st, true); gambar(); sinkron();
}
function hasil(nama, ket, kelas, baik) {
  const h = $('hasil'); h.className = kelas; h.replaceChildren(el('b', nama), el('span', ket));
  if (navigator.vibrate) navigator.vibrate(baik ? 120 : [80, 60, 80, 60, 80]);
  if (audio && audio.state === 'running') {
    const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = baik ? 1040 : 260; g.gain.value = .18;
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + (baik ? .14 : .4));
  }
}
$('bKam').onclick = nyalakanKamera;
$('bGanti').onclick = () => { arah = arah === 'environment' ? 'user' : 'environment'; nyalakanKamera(); };
$('bSenter').onclick = () => { senter = !senter; arus.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: senter }] }).catch(() => {}); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) matikanKamera();
  else if (layar === 'vPindai' && !$('pPindai').hidden) { nyalakanKamera(); sinkron(); }
});

function tab(n) {
  ['Pindai', 'Daftar'].forEach(x => { $('p' + x).hidden = x !== n; $('t' + x).setAttribute('aria-selected', x === n); });
}
$('tPindai').onclick = () => { tab('Pindai'); if (!arus) nyalakanKamera(); };
$('tDaftar').onclick = () => { tab('Daftar'); matikanKamera(); gambar(); };
$('iCari').oninput = gambar;

/* ── Kartu QR ── */
let stiker = false;
function gambarKartu() {
  $('tKartu').setAttribute('aria-selected', !stiker); $('tStiker').setAttribute('aria-selected', stiker);
  $('ketKartu').textContent = stiker ? 'Untuk menutup QR lama di kartu anggota. Cetak di kertas stiker A4 dengan skala 100%, lalu potong. Satu lembar memuat 30 stiker.'
    : 'Cetak di kertas A4 dengan skala 100%, lalu potong. Satu lembar memuat 10 kartu.';
  $('bCetak').textContent = stiker ? 'Cetak stiker' : 'Cetak kartu';
  $('lembar').className = stiker ? 'stk' : '';
  $('lembar').replaceChildren(...S.atlet.filter(a => a.kode).map(a => {
    const k = el('div', null, 'kartu'), at = el('div', null, 'at'), logo = el('img'), kr = el('div', null, 'kr'), qr = el('div', null, 'qr');
    logo.src = '../assets/img/logo-bulat.webp'; logo.alt = ''; at.append(logo, 'SNIPER PETANQUE CLUB');
    kr.append(el('b', a.nama), el('span', 'No. ' + a.no));
    const q = qrcode(0, 'M'); q.addData(a.kode); q.make();
    qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); // hanya kotak-kotak, tanpa teks dari data
    if (stiker) { k.className = 'stiker'; k.append(qr, el('b', a.no + '. ' + a.nama), el('small', '© Gede Wirabuana Putra dan SNIPER Petanque Club')); return k; }
    k.append(at, kr, qr, el('div', '© Gede Wirabuana Putra dan SNIPER Petanque Club', 'bw')); return k;
  }));
}
$('tKartu').onclick = () => { stiker = false; gambarKartu(); };
$('tStiker').onclick = () => { stiker = true; gambarKartu(); };
$('bCetak').onclick = () => print();
$('bKembali').onclick = () => tampil();

$('bMenu').onclick = () => dialog('Menu', '', [
  ['Cetak kartu dan stiker QR', () => tampil('vKartu'), 'dua-nd'],
  ...(UJI ? [['Hapus data uji', () => { S = KOSONG(); simpan(); tampil(); }, 'dua-nd']] : [['Perbarui daftar atlet', muatAtlet, 'dua-nd']]),
  ['Keluar', () => {
    if (!UJI && belumKirim()) return dialog('Belum bisa keluar', 'Masih ada catatan yang belum terkirim. Sambungkan internet dulu.', [['Kembali', null, 'dua-nd']]);
    if (UJI) { S.token = ''; } else S = KOSONG();
    simpan(); tampil();
  }, 'dua-nd'], ['Kembali', null, 'dua-nd']]);
async function muatAtlet() {
  try { const j = await api({ aksi: 'atlet', token: S.token }); if (j.ok) { S.atlet = j.atlet; simpan(); tampil(); } else { if (j.masuk) { S.token = ''; simpan(); tampil(); } pita(j.pesan); } }
  catch (e) { pita('Daftar atlet gagal diperbarui. Periksa internet.'); }
}

addEventListener('online', sinkron);
setInterval(() => { if (!document.hidden && S.token && (S.aktif || belumKirim())) sinkron(); }, 20000);
tampil(); if (layar === 'vPindai') nyalakanKamera(); sinkron();
