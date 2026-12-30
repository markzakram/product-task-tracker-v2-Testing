/* Tab contoh tak punya kolom alur (data real menyimpannya di jurnal), jadi dipasang lagi pada
   balasan muatContoh. Dipakai pratinjau lokal dan pratinjau online. */
module.exports = (rpc, ALUR) => function rpcBeralur(req, res) {
  const kirim = res.end.bind(res);
  res.end = t => {
    if (typeof t !== 'string' || !t.includes('"tasks"')) return kirim(t);
    try {
      const j = JSON.parse(t), isi = (j.data && j.data.tasks) || (j.result && j.result.data && j.result.data.tasks) || [];
      for (const x of isi) if (ALUR.has(x.id)) x.alur = ALUR.get(x.id);
      return kirim(JSON.stringify(j));
    } catch { return kirim(t); }
  };
  return rpc(req, res);
};
