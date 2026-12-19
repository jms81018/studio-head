// @ts-nocheck
/*
 * Layered procedural portraits (placeholder art until commissioned parts arrive).
 * Ported from design/mockups/shared/portrait.js.
 * Every layer is a "part" chosen by a seed from the actor's id, then coloured, aged and given an era
 * photo treatment. In the game the parts come from pack files (SVG with named colour regions);
 * here they are drawn in code so the mockups need nothing else.
 */
  let uid = 0;
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const rng = (seed) => { let a = hash(seed); return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
  const mix = (a, b, t) => {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };

  const SKIN = ['#f4d6bd', '#ecc19f', '#dfa983', '#c98e63', '#a96f47', '#86543a', '#653b27', '#f1cba6'];
  const HAIR = ['#1b1411', '#2f2016', '#4a2f1d', '#6e4526', '#94602f', '#c99a55', '#e2c27f', '#8e3417'];
  const IRIS = ['#3b2a1e', '#5a3d22', '#2f5d7c', '#4e7a52', '#6b6f78'];
  const HAIR_M = ['crop', 'side', 'feather', 'mullet', 'curls', 'slick', 'wavy'];
  const HAIR_F = ['long', 'feather', 'bob', 'curls', 'updo', 'wavy', 'long'];

  /** Pick every part for a person. Deterministic: same person, same face. */
  function parts(p) {
    const r = rng(p.id || p.name);
    const f = p.gender === 'female';
    return {
      skin: pick(r, SKIN), hair: pick(r, HAIR), iris: pick(r, IRIS),
      rx: 37 + r() * 7, ry: 47 + r() * 7, jaw: (f ? 20 : 25) + r() * 9,
      eye: pick(r, ['round', 'almond', 'narrow', 'hooded']), brow: (f ? 1.6 : 2.6) + r() * 2, browTilt: r() * 6 - 3,
      nose: pick(r, ['button', 'straight', 'broad', 'aquiline']), mouth: pick(r, ['neutral', 'smile', 'smirk', 'grin']),
      style: pick(r, f ? HAIR_F : HAIR_M), recede: !f && r() < 0.45, beard: !f ? pick(r, ['none', 'none', 'none', 'stache', 'stubble', 'beard']) : 'none',
      glasses: r() < 0.18 ? pick(r, ['aviator', 'round']) : 'none', earring: f && r() < 0.5,
      cloth: pick(r, ['#1f2a44', '#5b1f2a', '#2e3b2c', '#3a3a3a', '#7a5c3a', '#264a6e', '#6d2f5e']), top: pick(r, f ? ['blouse', 'blazer', 'turtle'] : ['suit', 'blazer', 'shirt', 'turtle']),
    };
  }

  /** The layers, bottom to top. Each returns SVG. `o` = options, `k` = parts, `g` = derived geometry. */
  const LAYERS = {
    backdrop(o, k, g) {
      if (o.backdrop === false) return '';
      const [a, b] = o.era >= 2005 ? ['#d9dde2', '#aab2bb'] : o.era >= 1995 ? ['#cfc7bb', '#8f8576'] : ['#7d8fa6', '#2c3442'];
      return `<defs><radialGradient id="${g.id}bd" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="200" height="250" fill="url(#${g.id}bd)"/>`;
    },
    hairBack(o, k, g) {
      const c = g.hairColor;
      if (k.style === 'long' || (k.style === 'wavy' && o.gender === 'female')) return `<path d="M${100 - k.rx - 8},${g.cy - 10} C${100 - k.rx - 22},${g.cy + 60} ${100 - k.rx - 14},${g.cy + 92} ${100 - k.rx + 4},${g.cy + 104} L${100 + k.rx - 4},${g.cy + 104} C${100 + k.rx + 14},${g.cy + 92} ${100 + k.rx + 22},${g.cy + 60} ${100 + k.rx + 8},${g.cy - 10} Z" fill="${c}"/>`;
      if (k.style === 'mullet') return `<path d="M${100 - k.rx + 2},${g.cy + 10} C${100 - k.rx - 6},${g.cy + 62} ${100 - 20},${g.cy + 80} 100,${g.cy + 82} C${100 + 20},${g.cy + 80} ${100 + k.rx + 6},${g.cy + 62} ${100 + k.rx - 2},${g.cy + 10} Z" fill="${c}"/>`;
      if (k.style === 'curls') return [...Array(9)].map((_, i) => { const a = Math.PI * (0.95 + i * 0.14); return `<circle cx="${100 + Math.cos(a) * (k.rx + 8)}" cy="${g.cy - 6 + Math.sin(a) * -(k.ry * 0.2) + (i % 2) * 6 + 18}" r="15" fill="${c}"/>`; }).join('');
      return '';
    },
    body(o, k, g) {
      const s = g.skinShade, c = k.cloth, y = g.cy + k.ry - 6;
      const pad = o.era < 1992 && (k.top === 'blazer' || k.top === 'suit') ? 12 : 0; // the decade of shoulder pads
      const neck = `<path d="M${100 - 15},${y - 18} L${100 - 17},${y + 22} Q100,${y + 34} ${100 + 17},${y + 22} L${100 + 15},${y - 18} Z" fill="${g.skin}"/><path d="M${100 - 15},${y - 6} Q100,${y + 8} ${100 + 15},${y - 6} L${100 + 16},${y + 6} Q100,${y + 18} ${100 - 16},${y + 6} Z" fill="${s}" opacity=".7"/>`;
      const torso = `<path d="M${18 - pad},250 C${20 - pad},${y + 34} ${50},${y + 18} ${100 - 20},${y + 14} L100,${y + 40} L${100 + 20},${y + 14} C${150},${y + 18} ${180 + pad},${y + 34} ${182 + pad},250 Z" fill="${c}"/>`;
      let detail = '';
      if (k.top === 'suit' || k.top === 'blazer') detail = `<path d="M${100 - 20},${y + 14} L${100 - 6},${y + 64} L100,${y + 40} Z M${100 + 20},${y + 14} L${100 + 6},${y + 64} L100,${y + 40} Z" fill="${mix(c, '#000000', 0.35)}"/>` + (k.top === 'suit' ? `<path d="M${100 - 8},${y + 22} L100,${y + 30} L${100 + 8},${y + 22} L${100 + 4},${y + 70} L100,${y + 76} L${100 - 4},${y + 70} Z" fill="#8c1d2b"/>` : '');
      if (k.top === 'shirt') detail = `<path d="M${100 - 22},${y + 12} L${100 - 4},${y + 46} L100,${y + 30} L${100 + 4},${y + 46} L${100 + 22},${y + 12} L100,${y + 28} Z" fill="#efe9df"/>`;
      if (k.top === 'turtle') detail = `<path d="M${100 - 21},${y + 6} Q100,${y + 24} ${100 + 21},${y + 6} L${100 + 22},${y + 24} Q100,${y + 40} ${100 - 22},${y + 24} Z" fill="${mix(c, '#ffffff', 0.12)}"/>`;
      if (k.top === 'blouse') detail = `<path d="M${100 - 22},${y + 14} Q100,${y + 52} ${100 + 22},${y + 14}" fill="none" stroke="${mix(c, '#ffffff', 0.3)}" stroke-width="4"/>`;
      const light = `<path d="M${18 - pad},250 C${20 - pad},${y + 34} ${50},${y + 18} ${100 - 20},${y + 14} L${70},250 Z" fill="#ffffff" opacity=".07"/>`;
      return neck + torso + detail + light;
    },
    head(o, k, g) {
      const { cy } = g, rx = k.rx, ry = k.ry, jw = k.jaw;
      const d = `M${100 - rx},${cy} C${100 - rx},${cy - ry * 1.36} ${100 + rx},${cy - ry * 1.36} ${100 + rx},${cy} C${100 + rx},${cy + ry * 0.55} ${100 + jw},${cy + ry * 0.96} 100,${cy + ry} C${100 - jw},${cy + ry * 0.96} ${100 - rx},${cy + ry * 0.55} ${100 - rx},${cy} Z`;
      const ears = [-1, 1].map((s) => `<ellipse cx="${100 + s * (rx - 1)}" cy="${cy + 4}" rx="7" ry="11" fill="${g.skin}"/><ellipse cx="${100 + s * (rx - 1)}" cy="${cy + 4}" rx="3.5" ry="6.5" fill="${g.skinShade}" opacity=".6"/>`).join('');
      // Light from the upper left: a shadow plane on the right, clipped to the head.
      return `${ears}<defs><clipPath id="${g.id}hc"><path d="${d}"/></clipPath></defs><path d="${d}" fill="${g.skin}"/>
        <g clip-path="url(#${g.id}hc)"><ellipse cx="${100 + rx * 1.12}" cy="${cy + 6}" rx="${rx * 0.5}" ry="${ry * 1.4}" fill="${g.skinShade}" opacity=".32"/><ellipse cx="100" cy="${cy + ry * 1.02}" rx="${rx}" ry="${ry * 0.22}" fill="${g.skinShade}" opacity=".25"/>
        <ellipse cx="${100 - rx * 0.35}" cy="${cy - ry * 0.55}" rx="${rx * 0.5}" ry="${ry * 0.3}" fill="#ffffff" opacity=".10"/></g>`;
    },
    age(o, k, g) {
      const a = g.ageAmount;
      if (a <= 0) return '';
      const s = mix(g.skin, '#3a2418', 0.45), { cy } = g;
      return `<g fill="none" stroke="${s}" stroke-linecap="round" opacity="${Math.min(0.75, a)}" stroke-width="1.2">
        <path d="M${100 - 18},${cy - 30} q18,-4 36,0"/>${a > 0.35 ? `<path d="M${100 - 14},${cy - 24} q14,-3 28,0"/>` : ''}
        <path d="M${100 - 14},${cy + 14} q-6,10 -2,22"/><path d="M${100 + 14},${cy + 14} q6,10 2,22"/>
        ${a > 0.3 ? `<path d="M${100 - 31},${cy - 4} l-5,-2 M${100 - 31},${cy} l-6,1 M${100 + 31},${cy - 4} l5,-2 M${100 + 31},${cy} l6,1"/>` : ''}</g>`;
    },
    eyes(o, k, g) {
      const y = g.cy - 2, h = { round: 5.2, almond: 4.2, narrow: 3, hooded: 3.6 }[k.eye];
      return [-1, 1].map((s) => {
        const x = 100 + s * 16;
        const lid = k.eye === 'hooded' ? `<path d="M${x - 8},${y - 2} Q${x},${y - 6} ${x + 8},${y - 2}" stroke="${g.skinShade}" stroke-width="3" fill="none"/>` : '';
        return `<ellipse cx="${x}" cy="${y}" rx="7.5" ry="${h}" fill="#f6f1ea"/><circle cx="${x + s * 0.6}" cy="${y}" r="${Math.min(h, 3.8)}" fill="${k.iris}"/><circle cx="${x + s * 0.6}" cy="${y}" r="1.6" fill="#120c09"/><circle cx="${x - 1.2}" cy="${y - 1.4}" r=".9" fill="#fff"/>
          <path d="M${x - 8},${y} Q${x},${y - h * 1.5} ${x + 8},${y}" stroke="#2a1b14" stroke-width="1.6" fill="none"/>${lid}`;
      }).join('');
    },
    brows(o, k, g) {
      const y = g.cy - 13;
      return [-1, 1].map((s) => `<path d="M${100 + s * 7},${y + 1 + k.browTilt * 0.4} Q${100 + s * 15},${y - 4} ${100 + s * 25},${y + 1 - k.browTilt}" stroke="${g.browColor}" stroke-width="${k.brow}" stroke-linecap="round" fill="none"/>`).join('');
    },
    nose(o, k, g) {
      const y = g.cy, c = g.skinShade;
      const d = { button: `M98,${y + 4} Q96,${y + 16} 100,${y + 18} Q104,${y + 18} 106,${y + 15}`, straight: `M99,${y} L97,${y + 18} Q101,${y + 21} 106,${y + 17}`, broad: `M98,${y + 4} Q92,${y + 18} 99,${y + 20} Q104,${y + 21} 109,${y + 17}`, aquiline: `M99,${y - 2} Q103,${y + 10} 96,${y + 19} Q101,${y + 22} 106,${y + 17}` }[k.nose];
      return `<path d="${d}" stroke="${c}" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="104" cy="${y + 8}" rx="2" ry="6" fill="#fff" opacity=".12"/>`;
    },
    mouth(o, k, g) {
      const y = g.cy + 30, lip = o.gender === 'female' ? mix(g.skin, '#b0283a', 0.55) : mix(g.skin, '#7a3a2c', 0.4);
      const m = o.expression || k.mouth;
      const d = { neutral: `M88,${y} Q100,${y + 2} 112,${y}`, smile: `M87,${y - 1} Q100,${y + 9} 113,${y - 1}`, smirk: `M89,${y + 1} Q102,${y + 3} 113,${y - 3}`, grin: `M86,${y - 2} Q100,${y + 12} 114,${y - 2} Z`, scowl: `M88,${y + 3} Q100,${y - 3} 112,${y + 3}` }[m];
      const fill = m === 'grin' ? `fill="#fbf6ee" stroke="${mix(lip, '#000000', 0.2)}"` : `fill="none" stroke="${mix(lip, '#000000', 0.25)}"`;
      return `<path d="${d}" ${fill} stroke-width="2.4" stroke-linecap="round"/>` + (o.gender === 'female' ? `<path d="M90,${y + 4} Q100,${y + 9} 110,${y + 4}" stroke="${lip}" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>` : '');
    },
    facialHair(o, k, g) {
      const c = g.hairColor, y = g.cy;
      if (k.beard === 'stache') return `<path d="M86,${y + 26} Q100,${y + 18} 114,${y + 26} Q112,${y + 31} 100,${y + 27} Q88,${y + 31} 86,${y + 26} Z" fill="${c}"/>`;
      if (k.beard === 'stubble') return `<path d="M${100 - k.rx + 6},${y + 8} C${100 - k.rx + 8},${y + k.ry * 0.7} ${100 - k.jaw},${y + k.ry * 0.98} 100,${y + k.ry} C${100 + k.jaw},${y + k.ry * 0.98} ${100 + k.rx - 8},${y + k.ry * 0.7} ${100 + k.rx - 6},${y + 8} L${100 + k.rx - 10},${y + 30} Q100,${y + 24} ${100 - k.rx + 10},${y + 30} Z" fill="${c}" opacity=".22"/>`;
      if (k.beard === 'beard') return `<path d="M${100 - k.rx + 3},${y + 4} C${100 - k.rx + 4},${y + k.ry * 0.8} ${100 - k.jaw},${y + k.ry * 1.12} 100,${y + k.ry + 8} C${100 + k.jaw},${y + k.ry * 1.12} ${100 + k.rx - 4},${y + k.ry * 0.8} ${100 + k.rx - 3},${y + 4} L${100 + k.rx - 12},${y + 24} Q100,${y + 18} ${100 - k.rx + 12},${y + 24} Z M90,${y + 33} Q100,${y + 38} 110,${y + 33} Q100,${y + 30} 90,${y + 33} Z" fill="${c}" fill-rule="evenodd"/>`;
      return '';
    },
    hairFront(o, k, g) {
      const c = g.hairColor, hi = mix(c, '#ffffff', 0.18), { cy } = g, rx = k.rx, ry = k.ry, top = cy - ry * 1.02;
      if (g.bald) return `<path d="M${100 - rx - 1},${cy + 2} Q${100 - rx - 3},${cy - 26} ${100 - rx + 10},${cy - 34} L${100 - rx + 6},${cy - 8} Z M${100 + rx + 1},${cy + 2} Q${100 + rx + 3},${cy - 26} ${100 + rx - 10},${cy - 34} L${100 + rx - 6},${cy - 8} Z" fill="${c}"/>`;
      const line = g.recede ? cy - ry * 0.62 : cy - ry * 0.48;
      const shapes = {
        crop: `M${100 - rx - 1},${cy - 4} C${100 - rx - 4},${top - 6} ${100 + rx + 4},${top - 6} ${100 + rx + 1},${cy - 4} L${100 + rx - 5},${line + 4} Q100,${line - 6} ${100 - rx + 5},${line + 4} Z`,
        side: `M${100 - rx - 2},${cy} C${100 - rx - 6},${top - 12} ${100 + rx + 8},${top - 10} ${100 + rx + 2},${cy - 2} L${100 + rx - 4},${line} Q${100 + 4},${line - 14} ${100 - 14},${line - 4} Q${100 - rx + 4},${line + 4} ${100 - rx + 3},${cy - 2} Z`,
        feather: `M${100 - rx - 9},${cy + 8} C${100 - rx - 16},${top - 18} ${100 + rx + 16},${top - 18} ${100 + rx + 9},${cy + 8} C${100 + rx + 2},${cy - 10} ${100 + 20},${line - 2} 100,${line + 4} C${100 - 20},${line - 2} ${100 - rx - 2},${cy - 10} ${100 - rx - 9},${cy + 8} Z`,
        mullet: `M${100 - rx - 3},${cy + 6} C${100 - rx - 8},${top - 14} ${100 + rx + 8},${top - 14} ${100 + rx + 3},${cy + 6} L${100 + rx - 4},${line + 2} Q100,${line - 10} ${100 - rx + 4},${line + 2} Z`,
        slick: `M${100 - rx},${cy - 6} C${100 - rx - 2},${top - 8} ${100 + rx + 2},${top - 8} ${100 + rx},${cy - 6} Q${100 + rx - 6},${line - 6} 100,${line - 10} Q${100 - rx + 6},${line - 6} ${100 - rx},${cy - 6} Z`,
        wavy: `M${100 - rx - 8},${cy + 18} C${100 - rx - 14},${top - 16} ${100 + rx + 14},${top - 16} ${100 + rx + 8},${cy + 18} Q${100 + rx - 2},${line + 4} ${100 + 12},${line - 2} Q${100 - 4},${line + 10} ${100 - 18},${line} Q${100 - rx},${line + 6} ${100 - rx - 8},${cy + 18} Z`,
        long: `M${100 - rx - 8},${cy + 30} C${100 - rx - 14},${top - 14} ${100 + rx + 14},${top - 14} ${100 + rx + 8},${cy + 30} L${100 + rx - 2},${cy} Q${100 + rx - 6},${line} ${100 + 6},${line - 4} Q${100 - 20},${line + 2} ${100 - rx + 2},${cy + 2} Z`,
        bob: `M${100 - rx - 9},${cy + 26} C${100 - rx - 14},${top - 14} ${100 + rx + 14},${top - 14} ${100 + rx + 9},${cy + 26} L${100 + rx - 2},${cy + 24} L${100 + rx - 3},${line + 6} L${100 - rx + 3},${line + 6} L${100 - rx + 2},${cy + 24} Z`,
        updo: `M${100 - rx - 1},${cy - 2} C${100 - rx - 4},${top - 8} ${100 + rx + 4},${top - 8} ${100 + rx + 1},${cy - 2} Q${100 + 10},${line - 10} ${100 - rx + 4},${cy - 4} Z`,
        curls: `M${100 - rx - 6},${cy} C${100 - rx - 12},${top - 22} ${100 + rx + 12},${top - 22} ${100 + rx + 6},${cy} Q100,${line - 8} ${100 - rx - 6},${cy} Z`,
      };
      let extra = '';
      if (k.style === 'updo') extra = `<circle cx="100" cy="${top - 10}" r="15" fill="${c}"/>`;
      if (k.style === 'curls') extra = [...Array(7)].map((_, i) => `<circle cx="${100 - rx + 4 + i * (2 * rx - 8) / 6}" cy="${line - 2 + (i % 2) * 4}" r="7" fill="${c}"/>`).join('');
      const shine = `<path d="M${100 - rx * 0.55},${top + 6} Q${100 - rx * 0.1},${top - 2} ${100 + rx * 0.2},${top + 4}" stroke="${hi}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`;
      return `<path d="${shapes[k.style] || shapes.crop}" fill="${c}"/>${extra}${shine}`;
    },
    accessories(o, k, g) {
      const y = g.cy - 2;
      let s = '';
      if (k.glasses === 'aviator') s += [-1, 1].map((d) => `<path d="M${100 + d * 4},${y - 6} L${100 + d * 27},${y - 7} Q${100 + d * 28},${y + 10} ${100 + d * 15},${y + 11} Q${100 + d * 4},${y + 10} ${100 + d * 4},${y - 6} Z" fill="#3b2b1f" opacity=".35" stroke="#c9a85b" stroke-width="1.4"/>`).join('') + `<path d="M96,${y - 5} L104,${y - 5}" stroke="#c9a85b" stroke-width="1.4"/>`;
      if (k.glasses === 'round') s += [-1, 1].map((d) => `<circle cx="${100 + d * 16}" cy="${y}" r="10" fill="none" stroke="#1d1d1d" stroke-width="2"/>`).join('') + `<path d="M94,${y - 1} Q100,${y - 4} 106,${y - 1}" stroke="#1d1d1d" stroke-width="2" fill="none"/>`;
      if (k.earring) s += [-1, 1].map((d) => `<circle cx="${100 + d * (k.rx - 1)}" cy="${g.cy + 17}" r="3.4" fill="#e4c36a"/>`).join('');
      return s;
    },
    treatment(o, k, g) {
      if (o.treatment === false) return '';
      // The era's photography: warm, soft and grainy headshots in the 80s; clean and cool by the 2010s.
      const t = o.era >= 2005 ? { tint: '#7fa8c9', op: 0.08, grain: 0.05 } : o.era >= 1995 ? { tint: '#c9a27f', op: 0.1, grain: 0.1 } : { tint: '#f0b070', op: 0.1, grain: 0.18 };
      return `<defs><filter id="${g.id}gr"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${t.grain} 0"/></filter>
        <radialGradient id="${g.id}vg" cx="50%" cy="45%" r="70%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${o.era >= 2005 ? 0.12 : 0.38}"/></radialGradient></defs>
        <rect width="200" height="250" fill="${t.tint}" opacity="${t.op}" style="mix-blend-mode:multiply"/><rect width="200" height="250" filter="url(#${g.id}gr)"/><rect width="200" height="250" fill="url(#${g.id}vg)"/>`;
    },
  };
  const ORDER = ['backdrop', 'hairBack', 'body', 'head', 'age', 'eyes', 'brows', 'nose', 'mouth', 'facialHair', 'hairFront', 'accessories', 'treatment'];

  /**
   * person: { id|name, gender, birthYear }  opts: { year, era, expression, backdrop, treatment, only: [layer names] }
   */
  function svg(person, opts = {}) {
    const o = { year: 1985, ...opts, gender: person.gender };
    o.era = o.era ?? o.year;
    // A pack can pin any part (hair style, beard, colours...) with person.look; the seed picks the rest.
    const k = { ...parts(person), ...(person.look || {}) };
    const age = o.year - (person.birthYear ?? o.year - 35);
    const greying = Math.max(0, Math.min(1, (age - 42) / 28));
    const g = {
      id: `p${++uid}`, cy: 108, skin: k.skin, skinShade: mix(k.skin, '#5a3020', 0.28),
      hairColor: mix(k.hair, '#c9c6c0', greying * 0.9), browColor: mix(k.hair, '#bdbab4', greying * 0.6),
      ageAmount: Math.max(0, (age - 32) / 40), recede: k.recede && age > 38, bald: k.recede && age > 62,
    };
    const layers = (o.only || ORDER).map((n) => LAYERS[n](o, k, g)).join('');
    return `<svg viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${String(person.name || '').replace(/[&<>"']/g, '')}">${layers}</svg>`;
  }

export { svg, parts, ORDER, rng, hash, mix };
