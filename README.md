# sniper
Seni Permainan Petanque (SNIPER) Built by Passion, for Champions

Website: https://sniperpetanque.my.id/

- `index.html`: seluruh halaman, gaya, dan skrip.
- `assets/img/`: foto dan logo (WebP). Untuk mengganti foto, timpa file dengan nama yang sama.
- `data/prestasi.json`: rekap medali di halaman Prestasi. Tambah satu baris per kejuaraan; total dan peringkat dihitung otomatis.
- `absen/`: pemindai QR absensi latihan untuk pelatih (belum ditautkan dari halaman utama). `API` di `absen/app.js` adalah URL `/exec` Apps Script spreadsheet absensi; `/absen/?uji` membuka mode uji dengan atlet contoh. Naikkan `?v=` di `absen/index.html` bila `app.js` diubah. `absen/vendor/` berisi jsQR (Apache-2.0) dan qrcode-generator (MIT).

Setiap halaman punya alamat sendiri: `#home`, `#about`, `#prestasi`, `#fasilitas`, `#shop`, `#partner`, `#join`, `#rapor`, `#spect`. Alamat lama `#kompetisi` dialihkan ke `#prestasi`.

`rapor/` adalah Rapor Online (atlet dan dashboard pelatih). Datanya diambil dari Apps Script di spreadsheet rapor lewat fungsi `doPost`, dan PIN diperiksa di sana.

Domain diatur lewat berkas `CNAME`. Jangan dihapus, karena alamat website akan putus.
