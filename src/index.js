// Cloudflare Worker: tests the public YouTube-audio servers from Cloudflare's side.
// Open  https://<your-worker>.workers.dev/probe  in Safari and send the result text.
const VID = "dQw4w9WgXcQ";
const LIST = [
  ["inv", "https://yt.chocolatemoo53.com"],
  ["inv", "https://inv.nadeko.net"],
  ["inv", "https://invidious.nerdvpn.de"],
  ["inv", "https://invidious.tiekoetter.com"],
  ["piped", "https://pipedapi.kavin.rocks"],
  ["piped", "https://piped-api.privacy.com.de"],
  ["piped", "https://pipedapi.adminforge.de"],
  ["piped", "https://api.piped.yt"],
  ["piped", "https://pipedapi.drgns.space"],
  ["piped", "https://pipedapi.owo.si"],
  ["piped", "https://pipedapi.ducks.party"],
  ["piped", "https://piped-api.codespace.cz"],
  ["piped", "https://pipedapi.reallyaweso.me"],
  ["piped", "https://api.piped.private.coffee"],
  ["piped", "https://pipedapi.darkness.services"],
  ["piped", "https://pipedapi.orangenet.cc"],
];
const H = { "User-Agent": "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/605.1.15", "Accept": "*/*" };

async function tf(url, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { headers: H, signal: c.signal }); } finally { clearTimeout(t); }
}
async function speed(url) {
  const c = new AbortController(), to = setTimeout(() => c.abort(), 12000), t = Date.now();
  const r = await fetch(url, { headers: H, signal: c.signal });
  const first = Date.now() - t;
  if (!r.ok) throw new Error("audio HTTP " + r.status);
  const rd = r.body.getReader(); let b = 0; const t1 = Date.now();
  for (;;) { const x = await rd.read(); if (x.done) break; b += x.value.length; if (b >= 1048576) { c.abort(); break; } }
  clearTimeout(to);
  const sec = Math.max(0.05, (Date.now() - t1) / 1000);
  return { first, mbps: b / 1048576 / sec };
}
async function one([kind, base]) {
  const t = Date.now();
  if (kind === "inv") {
    const v = await tf(base + "/api/v1/videos/" + VID + "?local=true", 14000);
    if (!v.ok) throw new Error("lookup HTTP " + v.status);
    const j = await v.json(); const info = Date.now() - t;
    const f = (j.adaptiveFormats || []).filter(f => /^audio\/webm/.test(f.type)).sort((a, b) => b.bitrate - a.bitrate)[0];
    if (!f) throw new Error("no webm audio");
    return { info, ...(await speed(f.url[0] === "/" ? base + f.url : f.url)) };
  }
  const v = await tf(base + "/streams/" + VID, 14000);
  if (!v.ok) throw new Error("lookup HTTP " + v.status);
  const j = await v.json(); const info = Date.now() - t;
  const f = (j.audioStreams || []).filter(f => /^audio\/webm/.test(f.mimeType || "")).sort((a, b) => b.bitrate - a.bitrate)[0];
  if (!f) throw new Error("no webm audio");
  return { info, ...(await speed(f.url)) };
}
async function probe() {
  const res = await Promise.allSettled(LIST.map(one));
  const lines = [], ok = [];
  res.forEach((r, i) => {
    const [kind, base] = LIST[i], name = base.replace("https://", "");
    if (r.status === "fulfilled") {
      const v = r.value, good = v.mbps >= 0.5;
      lines.push((good ? "OK   " : "SLOW ") + name + " [" + kind + "]: lookup " + v.info + " ms, first data " + v.first + " ms, " + v.mbps.toFixed(2) + " MB/s");
      if (good) ok.push([v.info + v.first + 1500 / Math.max(0.05, v.mbps), name]);
    } else lines.push("FAIL " + name + " [" + kind + "]: " + (r.reason && r.reason.name === "AbortError" ? "timed out" : r.reason && r.reason.message));
  });
  ok.sort((a, b) => a[0] - b[0]);
  lines.push("", "Best first: " + (ok.length ? ok.map(x => x[1]).join(", ") : "none worked well"));
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" } });
}
export default {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/probe") return probe();
    return new Response("X.ZON probe worker. Open /probe", { headers: { "content-type": "text/plain" } });
  },
};
