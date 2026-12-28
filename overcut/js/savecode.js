// A save code holds your whole career, records, livery and settings, so you can move them to another phone or website.
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
export async function makeCode(settings) {
  const u = new TextEncoder().encode(JSON.stringify(settings));
  return typeof CompressionStream === 'undefined' ? 'OCS0.' + b64(u) : 'OCS1.' + b64(await pipe(u, new CompressionStream('deflate-raw')));
}
// gives back the save, or null when the code is cut short or is not a save code
export async function readCode(text) {
  const m = /OCS([01])\.([\w-]+)/.exec(text.replace(/\s+/g, '')); if (!m) return null;
  try { let u = un64(m[2]); if (m[1] === '1') u = await pipe(u, new DecompressionStream('deflate-raw')); const s = JSON.parse(new TextDecoder().decode(u).replace(/[<>]/g, '')); return s && typeof s === 'object' && s.rec && s.liv ? s : null; } catch (e) { return null; }
}
