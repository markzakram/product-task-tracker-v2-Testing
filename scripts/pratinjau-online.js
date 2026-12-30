/* =============================================================================
   pratinjau-online.js — menyusun situs pratinjau mandiri untuk ditunjukkan ke orang lain.

     npm run pratinjau:online [folder]   →  <folder>/situs/          (siap diunggah)
                                            <folder>/KODE-AKSES.txt  (kode untuk membuka)
                                            <folder>/unggah.js       (mengunggah, dengan pengaman)

   Bawaannya G:/Ali/code/producttrack-pratinjau. Foldernya WAJIB di luar repo git: dari dalam repo,
   Vercel CLI memakai proyek yang terhubung ke remote-nya, yaitu situs ProductTrack asli. Itu pernah
   terjadi (30 Des 2026) dan menimpa situs asli. unggah.js menolak jalan bila proyek tujuannya
   bukan producttrack-pratinjau.

   Isinya hanya berkas aplikasi dan data contoh. Tidak ada .env, kredensial, atau alamat
   spreadsheet asli, dan variabel lingkungan penyimpanan di server hosting dibuang saat mulai.
   Dibuat ulang = data contoh baru; kode akses dan sambungan proyek hosting (.vercel) tetap.
   Skrip ini tidak mengunggah apa pun.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const AKAR = path.join(__dirname, '..');
const WADAH = path.resolve(process.argv[2] || 'G:/Ali/code/producttrack-pratinjau');
const SITUS = path.join(WADAH, 'situs');
const BERKAS_KUNCI = path.join(WADAH, 'kunci.json');
const API = ['_diagnostik.js', '_mysql-core.js', '_real.js', '_sesi.js', '_sheets.js', '_skema.js'];

const RPC = `/* Dibuat oleh scripts/pratinjau-online.js. Data contoh di memori; tidak tersambung ke mana pun. */
for (const k of Object.keys(process.env)) if (/^(GOOGLE|MYSQL|DB_|SPREADSHEET|DATA_BACKEND|SUMBER|AGEN|DEV_PIN|ACCESS_PIN|SESSION_SECRET)/i.test(k)) delete process.env[k];
Object.assign(process.env, require('./_kunci.json'), { SPREADSHEET_ID: '1pratinjau_data_contoh_di_memori_saja_000000' });
const sheet = require('./_sheets');
const { sheetPalsu } = require('./_sheet-palsu');
const { tabs, alur } = require('./_data.json');
const palsu = sheetPalsu(tabs, { email: 'contoh@contoh.iam.gserviceaccount.com' });
sheet.klien = async () => palsu.k;
module.exports = require('./_alur-contoh')(require('./_rpc'), new Map(alur));
`;

const UNGGAH = `/* Mengunggah situs pratinjau, hanya ke proyek Vercel "producttrack-pratinjau". */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const SITUS = path.join(__dirname, 'situs'), NAMA = 'producttrack-pratinjau';
const batal = p => { console.error('DIBATALKAN: ' + p + ' Tidak ada yang diunggah.'); process.exit(1); };
for (let d = SITUS; ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, '.git'))) batal('folder ini berada di dalam repo git.'); if (d === path.dirname(d)) break; }
let p = null;
try { p = JSON.parse(fs.readFileSync(path.join(SITUS, '.vercel', 'project.json'), 'utf8')); } catch { batal('folder belum disambungkan ke proyek ' + NAMA + '.'); }
if (p.projectName !== NAMA || !p.projectId || p.projectId === 'prj_1N4WAkfs5LQr4GFmrDbzqo0IORkf') batal('proyek tujuannya "' + p.projectName + '", bukan ' + NAMA + '.');
console.log('Proyek tujuan: ' + p.projectName);
if (process.argv.includes('--cek')) process.exit(0);
const env = { ...process.env, VERCEL_PROJECT_ID: p.projectId, VERCEL_ORG_ID: p.orgId };
process.exit(spawnSync('npx --yes vercel deploy --prod', { cwd: SITUS, env, shell: true, stdio: 'inherit' }).status || 0);
`;

const dalamRepo = d => { for (; ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, '.git'))) return true; if (d === path.dirname(d)) return false; } };

async function susun() {
  if (dalamRepo(WADAH)) throw new Error('Folder tujuan harus di luar repo git: ' + WADAH);
  const { siapkanData } = require('./pratinjau');
  const { tabs, alur } = await siapkanData();
  fs.mkdirSync(WADAH, { recursive: true });
  let kunci;
  try { kunci = JSON.parse(fs.readFileSync(BERKAS_KUNCI, 'utf8')); } catch {
    kunci = { ACCESS_PIN: String(crypto.randomInt(10000000, 100000000)), SESSION_SECRET: crypto.randomBytes(32).toString('hex') };
    fs.writeFileSync(BERKAS_KUNCI, JSON.stringify(kunci));
  }
  for (const d of ['api', 'public']) fs.rmSync(path.join(SITUS, d), { recursive: true, force: true });
  fs.mkdirSync(path.join(SITUS, 'api'), { recursive: true });
  fs.cpSync(path.join(AKAR, 'public'), path.join(SITUS, 'public'), { recursive: true });
  const api = nama => path.join(SITUS, 'api', nama);
  for (const f of API) fs.copyFileSync(path.join(AKAR, 'api', f), api(f));
  fs.copyFileSync(path.join(AKAR, 'api', 'rpc.js'), api('_rpc.js'));
  fs.copyFileSync(path.join(AKAR, 'test', 'bantu', 'sheet-palsu.js'), api('_sheet-palsu.js'));
  fs.copyFileSync(path.join(AKAR, 'scripts', '_alur-contoh.js'), api('_alur-contoh.js'));
  fs.writeFileSync(api('rpc.js'), RPC);
  fs.writeFileSync(api('_kunci.json'), JSON.stringify(kunci));
  fs.writeFileSync(api('_data.json'), JSON.stringify({ tabs, alur }));
  const { version } = require('../package.json');
  const tulis = (f, isi) => fs.writeFileSync(path.join(SITUS, f), JSON.stringify(isi, null, 2) + '\n');
  tulis('package.json', { name: 'producttrack-pratinjau', version, private: true, engines: { node: '>=22' } });
  tulis('vercel.json', {
    $schema: 'https://openapi.vercel.sh/vercel.json', cleanUrls: true,
    functions: { 'api/rpc.js': { includeFiles: '{api/_*,public/inti.js,package.json}' } },
    headers: [{ source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }],
  });
  fs.writeFileSync(path.join(WADAH, 'KODE-AKSES.txt'), `Kode akses pratinjau ProductTrack: ${kunci.ACCESS_PIN}\r\n`);
  fs.writeFileSync(path.join(WADAH, 'unggah.js'), UNGGAH);
  return SITUS;
}

if (require.main === module) susun().then(d => { console.log('Situs pratinjau siap: ' + d); console.log('Kode akses: ' + path.join(WADAH, 'KODE-AKSES.txt')); }).catch(e => { console.error(e); process.exit(1); });
module.exports = { susun };
