/* Coba ulang otomatis di agen/klien.js: koneksi yang tersendat sebelum permintaan terkirim
   dicoba lagi sendiri, galat lain langsung dilaporkan. fetch diganti tiruan; tanpa jaringan. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const { buatKlien, belumTerkirim } = require('../agen/klien');

const tanpaEnv = path.join(os.tmpdir(), 'tak-ada-agen-ulang.env');
const galat = (code, pesan = 'fetch failed') => Object.assign(new TypeError(pesan), { cause: Object.assign(new Error(code), { code }) });
const balasan = isi => new Response(JSON.stringify(isi), { status: 200, headers: { 'Content-Type': 'application/json' } });

function pasangFetch(t, urutan) {
  const asli = globalThis.fetch;
  const panggil = [];
  globalThis.fetch = async (url, init) => {
    panggil.push(JSON.parse(init.body).action);
    const x = urutan.shift();
    if (x instanceof Error) throw x;
    return balasan(x);
  };
  t.after(() => { globalThis.fetch = asli; });
  return panggil;
}
const klien = () => buatKlien({ alamat: 'https://pt.contoh', kunci: 'kunci-uji', berkasEnv: tanpaEnv, folderData: os.tmpdir(), jedaUlangMs: [0, 0] });

test('belumTerkirim: hanya galat sebelum permintaan terkirim', () => {
  for (const k of ['UND_ERR_CONNECT_TIMEOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN']) assert.equal(belumTerkirim(galat(k)), true, k);
  for (const k of ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT']) assert.equal(belumTerkirim(galat(k)), false, k);
  assert.equal(belumTerkirim(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })), false);
  const agregat = codes => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new AggregateError(codes.map(code => Object.assign(new Error(code), { code })))) });
  assert.equal(belumTerkirim(agregat(['UND_ERR_CONNECT_TIMEOUT', 'EHOSTUNREACH'])), true);
  assert.equal(belumTerkirim(agregat(['UND_ERR_CONNECT_TIMEOUT', 'ECONNRESET'])), false);
  assert.equal(belumTerkirim(agregat([])), false);
});

test('sambungan tersendat dua kali lalu berhasil: tak ada galat', async t => {
  const panggil = pasangFetch(t, [galat('UND_ERR_CONNECT_TIMEOUT'), galat('EAI_AGAIN'), { success: true, me: 'ali' }]);
  assert.equal(await klien().masuk(), 'ali');
  assert.deepEqual(panggil, ['masukAgen', 'masukAgen', 'masukAgen']);
});

test('tetap tersendat: berhenti setelah 3 kali dan pesannya menyebut jumlah coba', async t => {
  const panggil = pasangFetch(t, [galat('UND_ERR_CONNECT_TIMEOUT'), galat('UND_ERR_CONNECT_TIMEOUT'), galat('UND_ERR_CONNECT_TIMEOUT'), { success: true, me: 'ali' }]);
  await assert.rejects(klien().masuk(), e => {
    assert.equal(e.kode, 'JARINGAN');
    assert.equal(e.message, 'ProductTrack di https://pt.contoh tak terjangkau (UND_ERR_CONNECT_TIMEOUT, sudah dicoba 3 kali).');
    return true;
  });
  assert.equal(panggil.length, 3);
});

test('galat yang mungkin sudah sampai server tidak diulang (aksi menulis tak tergandakan)', async t => {
  for (const kode of ['ECONNRESET', 'ECONNREFUSED']) {
    const panggil = pasangFetch(t, [galat(kode), { success: true, me: 'ali' }]);
    await assert.rejects(klien().masuk(), { message: `ProductTrack di https://pt.contoh tak terjangkau (${kode}).` });
    assert.equal(panggil.length, 1, kode);
  }
});
