# sniper
Seni Permainan Petanque (SNIPER) Built by Passion, for Champions

Website: https://sniperpetanque.my.id/

- `index.html`: seluruh halaman, gaya, dan skrip.
- `assets/img/`: foto dan logo (WebP). Untuk mengganti foto, timpa file dengan nama yang sama.
- `data/prestasi.json`: rekap medali di Portal Kompetisi. Tambah satu baris per kejuaraan; total dan peringkat dihitung otomatis.
- `absen/`: pemindai QR absensi latihan untuk pelatih (belum ditautkan dari halaman utama). `API` di `absen/app.js` kosong berarti mode uji; isi dengan URL `/exec` Apps Script untuk memakai Google Sheets. `absen/vendor/` berisi jsQR (Apache-2.0) dan qrcode-generator (MIT).

Setiap halaman punya alamat sendiri: `#home`, `#about`, `#prestasi`, `#fasilitas`, `#shop`, `#partner`, `#join`, `#rapor`, `#spect`, `#kompetisi`.

Domain diatur lewat berkas `CNAME`. Jangan dihapus, karena alamat website akan putus.
