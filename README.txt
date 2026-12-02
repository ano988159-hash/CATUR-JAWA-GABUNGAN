CATUR JAWA MULTIPLAYER - PANDUAN MENJALANKAN

1. Ekstrak folder CATUR-JAWA-GABUNGAN.
2. Buka folder tersebut di VS Code (File > Open Folder).
3. Buka Terminal > New Terminal.
4. Jalankan: npm install
5. Setelah selesai, jalankan: npm start
6. Buka browser: http://localhost:3000

CARA BERMAIN ONLINE DI KOMPUTER YANG SAMA:
- Buka alamat localhost:3000 pada dua jendela/browser berbeda.
- Jendela pertama klik Buat Room Baru.
- Salin kode room.
- Jendela kedua masukkan kode tersebut lalu klik Gabung Room.

CATATAN:
- Jangan menjalankan npm start dua kali pada port 3000.
- Jika terminal menampilkan EADDRINUSE, server lain masih memakai port 3000.
  Hentikan server lama dengan Ctrl+C di terminal yang menjalankannya.
- Untuk bermain dari perangkat/jaringan berbeda, aplikasi perlu di-hosting atau
  server perlu diekspos dengan layanan tunnel. localhost hanya bisa diakses
  dari komputer sendiri.
