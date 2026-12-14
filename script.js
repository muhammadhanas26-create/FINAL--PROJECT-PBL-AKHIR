/* ========== 1. PENGATURAN AWAL ========== */

// Mode gelap otomatis mengikuti pengaturan perangkat
if (matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.setAttribute('data-bs-theme', 'dark');

const $ = id => document.getElementById(id);                       // singkatan getElementById
const rp = n => 'Rp' + Math.round(n).toLocaleString('id-ID');      // format rupiah
const BLN = ['Januari','Februari','Maret','April','Mei','Juni','Juli',
             'Agustus','September','Oktober','November','Desember'];

// Data awal (akan ditimpa dengan data tersimpan bila ada)
let db = {
  profil: { nama:'', usaha:'', npwp:'', bentuk:'Orang Pribadi', alamat:'', tarif:0.5, batas:500000000 },
  trx: []
};

/* ========== 2. PENYIMPANAN DATA (localStorage) ========== */

try {
  const s = localStorage.getItem('sipajak');
  if (s) db = Object.assign(db, JSON.parse(s));
} catch (e) {}

const save = () => {
  try { localStorage.setItem('sipajak', JSON.stringify(db)); } catch (e) {}
};

/* ========== 3. ISI NILAI AWAL FORM ========== */

const now = new Date();
$('yr').textContent = now.getFullYear();
$('tTgl').valueAsDate = now;
$('pTahun').value = now.getFullYear();
BLN.forEach((b, i) => $('pBulan').add(new Option(b, i)));
$('pBulan').value = now.getMonth();

/* ========== 4. NAVIGASI ANTAR HALAMAN ========== */

document.querySelectorAll('#nav a').forEach(a => a.onclick = e => {
  e.preventDefault();
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('#nav a').forEach(x => x.classList.remove('active'));
  $(a.dataset.p).classList.add('active');
  a.classList.add('active');
  bootstrap.Collapse.getOrCreateInstance($('menu'), { toggle:false }).hide();
  render();
});

/* ========== 5. RUMUS PAJAK ========== */

// Total pendapatan pada bulan m tahun y
const omzetBulan = (y, m) =>
  db.trx
    .filter(t => t.jenis === 'in' &&
                 new Date(t.tgl).getFullYear() === y &&
                 new Date(t.tgl).getMonth() === m)
    .reduce((s, t) => s + t.jml, 0);

// Omzet kumulatif dari Januari sampai bulan "upto"
const kumulatif = (y, upto) => {
  let s = 0;
  for (let m = 0; m <= upto; m++) s += omzetBulan(y, m);
  return s;
};

// Pajak bulan m = tarif x (omzet kena pajak sampai bulan ini - sampai bulan lalu)
// Omzet kena pajak = omzet kumulatif yang melebihi batas bebas pajak
const pajakBulan = (y, m) => {
  const p = db.profil, r = p.tarif / 100;
  const sekarang = Math.max(0, kumulatif(y, m) - p.batas);
  const lalu = m > 0 ? Math.max(0, kumulatif(y, m - 1) - p.batas) : 0;
  return r * (sekarang - lalu);
};

/* ========== 6. MENAMPILKAN DATA KE LAYAR ========== */

// Mencegah karakter HTML berbahaya pada teks input (keamanan XSS)
const esc = s => s.replace(/[&<>"']/g,
  c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

function render() {
  const p = db.profil, y = now.getFullYear();

  // Profil
  $('dNama').textContent = p.nama || 'Pelaku UMKM';
  ['Nama:nama','Usaha:usaha','Npwp:npwp','Bentuk:bentuk','Alamat:alamat','Tarif:tarif','Batas:batas']
    .forEach(x => { const [k, f] = x.split(':'); $('f' + k).value = p[f]; });

  // Statistik dashboard
  const yr = db.trx.filter(t => new Date(t.tgl).getFullYear() === y);
  const om = yr.filter(t => t.jenis === 'in').reduce((s, t) => s + t.jml, 0);
  const bi = yr.filter(t => t.jenis === 'out').reduce((s, t) => s + t.jml, 0);
  let pj = 0;
  for (let m = 0; m < 12; m++) pj += pajakBulan(y, m);

  $('sOmzet').textContent = rp(om);
  $('sBiaya').textContent = rp(bi);
  $('sPajak').textContent = rp(pj);
  $('sLaba').textContent  = rp(om - bi);

  // Progress bar omzet terhadap batas bebas pajak
  const pc = Math.min(100, om / p.batas * 100);
  $('bar').style.width = pc + '%';
  $('bar').textContent = pc.toFixed(0) + '%';
  $('bar').className = 'progress-bar ' + (pc >= 100 ? 'bg-danger' : pc >= 80 ? 'bg-warning' : 'bg-success');
  $('batasTxt').textContent = rp(om) + ' / ' + rp(p.batas);
  $('batasInfo').textContent = om >= p.batas
    ? 'Omzet sudah melewati batas. Pajak 0,5% berlaku untuk selisihnya.'
    : 'Sisa omzet bebas pajak: ' + rp(p.batas - om);

  // Tabel transaksi (terbaru di atas)
  const rows = [...db.trx].sort((a, b) => b.tgl.localeCompare(a.tgl));
  $('trxBody').innerHTML = rows.length
    ? rows.map(t => `<tr>
        <td>${t.tgl}</td>
        <td>${esc(t.ket)}</td>
        <td><span class="badge text-bg-${t.jenis === 'in' ? 'success' : 'secondary'}">${t.jenis === 'in' ? 'Pendapatan' : 'Pengeluaran'}</span></td>
        <td class="text-end">${rp(t.jml)}</td>
        <td class="text-end"><button class="btn btn-sm btn-outline-danger" onclick="del(${t.id})"><i class="bi bi-trash"></i></button></td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="text-center text-body-secondary py-4">Belum ada transaksi. Tambahkan pendapatan pertama Anda di atas.</td></tr>';
}

/* ========== 7. AKSI PENGGUNA ========== */

// Hapus transaksi
window.del = id => {
  if (confirm('Hapus transaksi ini?')) {
    db.trx = db.trx.filter(t => t.id !== id);
    save(); render();
  }
};

// Simpan profil usaha
$('saveProfil').onclick = () => {
  Object.assign(db.profil, {
    nama: $('fNama').value, usaha: $('fUsaha').value, npwp: $('fNpwp').value,
    bentuk: $('fBentuk').value, alamat: $('fAlamat').value,
    tarif: +$('fTarif').value || 0.5, batas: +$('fBatas').value || 0
  });
  save(); render();
  alert('Profil tersimpan.');
};

// Tambah transaksi (dengan validasi)
$('addTrx').onclick = () => {
  const j = +$('tJml').value, k = $('tKet').value.trim();
  if (!$('tTgl').value || !k || j <= 0) {
    alert('Lengkapi tanggal, keterangan, dan jumlah (lebih dari 0).');
    return;
  }
  db.trx.push({ id: Date.now(), tgl: $('tTgl').value, ket: k, jenis: $('tJenis').value, jml: j });
  save();
  $('tKet').value = ''; $('tJml').value = '';
  render();
};

// Hitung pajak bulanan dan tampilkan hasilnya
$('hitung').onclick = () => {
  const y = +$('pTahun').value, m = +$('pBulan').value, p = db.profil;
  const om = omzetBulan(y, m), kum = kumulatif(y, m), pj = pajakBulan(y, m);
  const bay = new Date(y, m + 1, 15), lap = new Date(y, m + 1, 20);   // jatuh tempo
  const f = d => d.toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric' });

  $('hasil').innerHTML = `<div class="card p-4">
    <h3 class="h5">Perhitungan PPh Final - ${BLN[m]} ${y}</h3>
    <p class="text-body-secondary mb-3">${esc(p.usaha || 'Usaha')} ${p.npwp ? '| NPWP ' + esc(p.npwp) : ''}</p>
    <table class="table"><tbody>
      <tr><td>Omzet bulan ini</td><td class="text-end">${rp(om)}</td></tr>
      <tr><td>Omzet kumulatif Januari - ${BLN[m]}</td><td class="text-end">${rp(kum)}</td></tr>
      <tr><td>Batas omzet bebas pajak</td><td class="text-end">${rp(p.batas)}</td></tr>
      <tr><td>Omzet kena pajak bulan ini</td><td class="text-end">${rp(pj / (p.tarif / 100) || 0)}</td></tr>
      <tr><td>Tarif</td><td class="text-end">${p.tarif}%</td></tr>
      <tr class="table-success fw-bold"><td>Pajak terutang</td><td class="text-end">${rp(pj)}</td></tr>
    </tbody></table>
    <div class="row g-2">
      <div class="col-md-6"><div class="alert alert-info mb-0"><i class="bi bi-cash-coin me-1"></i>Setor paling lambat <b>${f(bay)}</b></div></div>
      <div class="col-md-6"><div class="alert alert-info mb-0"><i class="bi bi-file-earmark-text me-1"></i>Lapor SPT Masa paling lambat <b>${f(lap)}</b></div></div>
    </div>
    ${pj === 0 ? '<p class="mt-3 mb-0 text-body-secondary">Omzet kumulatif belum melewati batas bebas pajak, sehingga pajak bulan ini Rp0.</p>' : ''}
  </div>`;
};

/* ========== 8. JALANKAN PERTAMA KALI ========== */
render();