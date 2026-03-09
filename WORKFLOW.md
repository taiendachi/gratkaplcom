# Workflow Otomasi Publishing TechEdu Blog

Sistem ini dirancang untuk mempublikasikan artikel dari Google Sheets ke website static secara otomatis dalam waktu kurang dari 1 menit.

## 1. Google Sheet CMS
Buat Google Sheet dengan kolom berikut:
- **Title**: Judul artikel
- **Category**: Kategori (AI, Media Sosial, dll)
- **Short Answer**: Jawaban ringkas untuk AI Overview
- **Content**: Isi artikel dalam format Markdown
- **Image URL**: Link gambar utama
- **Status**: (Draft / Published)

## 2. Google Apps Script
Tambahkan script di Google Sheets (Extensions > Apps Script) untuk mengirim data ke GitHub API ketika status berubah menjadi "Published".

```javascript
function onEdit(e) {
  var sheet = e.source.getActiveSheet();
  var range = e.range;
  if (range.getColumn() == 6 && e.value == "Published") { // Kolom Status
    publishToGitHub(range.getRow());
  }
}

function publishToGitHub(row) {
  var sheet = SpreadsheetApp.getActiveSheet();
  var data = sheet.getRange(row, 1, 1, 5).getValues()[0];
  
  var payload = {
    title: data[0],
    category: data[1],
    short_answer: data[2],
    content: data[3],
    image: data[4],
    date: new Date().toISOString().split('T')[0]
  };

  // Kirim ke GitHub API (Repository Dispatch atau Create File)
  // Gunakan GitHub Personal Access Token
}
```

## 3. GitHub Actions (Opsional)
Jika Anda menggunakan Repository Dispatch, GitHub Actions akan menerima payload dan membuat file `.md` baru di folder `/content/posts/`.

## 4. Vercel Deployment
Vercel akan mendeteksi perubahan di repository GitHub (push baru) dan menjalankan perintah:
`npm run build`

Script `scripts/build.js` akan:
1. Membaca semua file Markdown di `/content/posts/`.
2. Mengonversinya menjadi HTML menggunakan template di `/templates/`.
3. Menghasilkan file statis di folder `/public/`.
4. Memperbarui `sitemap.xml`, `rss.xml`, dan `search.json`.

## 5. Website Live
Website akan terupdate secara otomatis dan siap diindex oleh Google dan AI Crawler.
