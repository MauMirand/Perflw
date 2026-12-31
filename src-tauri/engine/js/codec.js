/* How values cross between a page and the rules: JSON, with marks for what JSON cannot say. The Electron app copies values as they
   are (structured clone); a field that is `undefined` means something else than one that is null, so it must arrive as undefined.
   { "$": "u" } undefined · "n" a number JSON has no word for · "d" a date · "b" bytes · "m" a Map · "s" a Set · "o" an object with a "$"
   Bytes do not travel as text between a page and the rules: "B" names a place in the block that follows the JSON (pack, unpack). */
globalThis.__codec = (() => {
  'use strict';
  const special = v => (v === undefined || (typeof v === 'number' && !Number.isFinite(v)) || typeof v === 'bigint' || typeof v === 'function' || typeof v === 'symbol'
    || (v !== null && typeof v === 'object' && (v instanceof Date || ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof Map || v instanceof Set || Object.hasOwn(v, '$'))));
  function encoder(toBase64, asMark = u8 => ({ $: 'b', v: toBase64(u8) })) {
    function mark(v) {
      if (v === undefined) return { $: 'u' };
      if (typeof v === 'number') return { $: 'n', v: String(v) };
      if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') throw new Error('An object could not be cloned.');
      if (v instanceof Date) return { $: 'd', v: v.getTime() };
      if (v instanceof ArrayBuffer) return asMark(new Uint8Array(v));
      if (ArrayBuffer.isView(v)) return asMark(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
      if (v instanceof Map) return { $: 'm', v: [...v].map(plain) };
      if (v instanceof Set) return { $: 's', v: [...v].map(plain) };
      const out = {}; for (const key of Object.keys(v)) out[key] = plain(v[key]); return { $: 'o', v: out };
    }
    /* A value with every special part marked. Parts without any are passed on as they are. */
    function plain(v) {
      if (special(v)) return mark(v);
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) { let out = v; for (let i = 0; i < v.length; i += 1) { const now = plain(v[i]); if (now !== v[i] || !(i in v)) { if (out === v) out = v.slice(); out[i] = now; } } return out; }
      if (v instanceof Error) return { message: v.message };
      let out = v; for (const key of Object.keys(v)) { const now = plain(v[key]); if (now !== v[key]) { if (out === v) out = { ...v }; out[key] = now; } } return out;
    }
    return v => JSON.stringify(plain(v));
  }
  function decoder(fromBase64, fromBlock) {
    function back(v) {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) { for (let i = 0; i < v.length; i += 1) v[i] = back(v[i]); return v; }
      switch (v.$) {
        case undefined: for (const key of Object.keys(v)) v[key] = back(v[key]); return v;
        case 'u': return undefined;
        case 'n': return Number(v.v);
        case 'd': return new Date(v.v);
        case 'b': return fromBase64(v.v);
        case 'B': return fromBlock(v.v[0], v.v[1]);
        case 'm': return new Map(v.v.map(back));
        case 's': return new Set(v.v.map(back));
        default: for (const key of Object.keys(v.v)) v.v[key] = back(v.v[key]); return v.v;
      }
    }
    return text => { const v = JSON.parse(text); return text.includes('"$":') ? back(v) : v; };
  }
  /* A value as { text, block }: its JSON and the bytes in it, one after the other. */
  function pack(v) {
    const parts = []; let at = 0;
    const text = encoder(null, u8 => { parts.push(u8); const mark = { $: 'B', v: [at, u8.length] }; at += u8.length; return mark; })(v);
    const block = new Uint8Array(at); at = 0; for (const p of parts) { block.set(p, at); at += p.length; }
    return { text, block };
  }
  const unpack = (text, block, own = u8 => u8) => decoder(null, (at, size) => own(block.slice(at, at + size)))(text);
  return { encoder, decoder, pack, unpack };
})();
