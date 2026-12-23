/* SCODE Party characters and reaction stickers: original art, drawn in code. */
'use strict';
const Chars = (() => {
  const K = '#16131f';
  const st = `stroke="${K}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;
  const sw = (w, c = K) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const BODY = [
    'M12 106 C10 60 20 32 50 32 C80 32 90 60 88 106Z',                                                       // egg
    'M22 106 L22 52 C22 32 34 24 50 24 C66 24 78 32 78 52 L78 106Z',                                         // tall
    'M10 106 L12 50 C13 38 20 34 30 34 L70 34 C80 34 87 38 88 50 L90 106Z',                                  // block
    'M8 106 L17 80 L9 68 L21 58 L16 43 L32 44 L36 29 L50 38 L64 29 L68 44 L84 43 L79 58 L91 68 L83 80 L92 106Z', // spiky
    'M8 106 C2 90 8 78 16 76 C8 60 20 46 32 50 C34 32 66 32 68 50 C80 46 92 60 84 76 C92 78 98 90 92 106Z',  // cloud
    'M4 106 C16 92 30 58 40 36 C44 27 56 27 60 36 C70 58 84 92 96 106Z',                                     // cone
  ];
  const TOPY = [32, 24, 34, 36, 38, 30];
  // toppers, drawn around x=50, y=0 = top of the head
  const TOP = {
    antenna:c => `<path d="M50 4 C50 -8 58 -8 58 -16" fill="none" ${st}/><circle cx="58" cy="-18" r="6" fill="#ffd23f" ${st}/>`,
    horns:c => `<path d="M30 6 C22 0 18 -8 20 -18 C28 -14 36 -8 40 2Z M70 6 C78 0 82 -8 80 -18 C72 -14 64 -8 60 2Z" fill="#fffaf0" ${st}/>`,
    cat:c => `<path d="M22 14 L20 -12 L42 2Z M78 14 L80 -12 L58 2Z" fill="${c}" ${st}/><path d="M26 6 L25 -4 L34 2Z M74 6 L75 -4 L66 2Z" fill="#ff9ec7"/>`,
    bear:c => `<circle cx="24" cy="5" r="11" fill="${c}" ${st}/><circle cx="76" cy="5" r="11" fill="${c}" ${st}/>`,
    mohawk:c => `<path d="M34 5 L36 -12 L43 -2 L48 -18 L55 -3 L63 -14 L66 5Z" fill="#ff3b4e" ${st}/>`,
    bow:c => `<path d="M66 4 L48 -7 L48 15Z M66 4 L84 -7 L84 15Z" fill="#ff5fa2" ${st}/><circle cx="66" cy="4" r="5.5" fill="#ffd23f" ${sw(4)}/>`,
    sprout:c => `<path d="M50 4 L50 -6" ${st}/><path d="M50 -6 C36 -6 32 -16 34 -20 C46 -20 50 -14 50 -6Z M50 -6 C64 -6 68 -16 66 -20 C54 -20 50 -14 50 -6Z" fill="#19c37d" ${st}/>`,
    crown:c => `<path d="M30 6 L26 -14 L39 -4 L50 -18 L61 -4 L74 -14 L70 6Z" fill="#ffd23f" ${st}/>`,
    beanie:c => `<path d="M22 14 C22 -10 78 -10 78 14Z" fill="#38c6ff" ${st}/><rect x="18" y="8" width="64" height="11" rx="5" fill="#fffaf0" ${st}/><circle cx="50" cy="-9" r="7" fill="#fffaf0" ${st}/>`,
    curl:c => `<path d="M50 4 C44 -14 64 -20 66 -8 C67 -1 56 -2 58 -8" fill="none" ${st}/>`,
    unicorn:c => `<path d="M43 4 L52 -22 L58 5Z" fill="#fffaf0" ${st}/><path d="M46 -3 L56 -7 M49 -11 L55 -13" ${sw(3)}/>`,
    prop:c => `<path d="M32 9 C32 -5 68 -5 68 9Z" fill="#ff8a1f" ${st}/><path d="M50 -2 L50 -9" ${st}/><g class="prop"><path d="M50 -10 C40 -18 28 -14 28 -10 C28 -6 40 -4 50 -10 C60 -4 72 -6 72 -10 C72 -14 60 -18 50 -10Z" fill="#ffd23f" ${st}/></g>`,
  };
  // [body, topper, eyes, extra]
  const CAST = [[0, 'cat', 2, 'cheek'], [4, 'antenna', 2, ''], [2, 'bear', 2, 'cheek'], [3, 'crown', 1, ''], [1, 'antenna', 1, 'spots'], [5, 'unicorn', 2, 'cheek'], [0, 'bear', 3, ''], [1, 'beanie', 2, 'fang'],
    [2, 'horns', 1, 'fang'], [4, 'curl', 2, 'cheek'], [3, 'mohawk', 2, 'fang'], [5, 'sprout', 1, ''], [0, 'bow', 2, 'cheek'], [2, 'mohawk', 9, ''], [1, 'horns', 3, 'fang'], [4, 'sprout', 2, 'spots'],
    [0, 'antenna', 1, ''], [2, 'prop', 2, 'spots'], [5, 'beanie', 2, 'fang'], [3, 'sprout', 3, ''], [1, 'crown', 2, 'cheek'], [4, 'unicorn', 9, ''], [0, 'prop', 3, 'fang'], [2, 'bow', 1, 'cheek']];
  function eyes(n, y, m){
    const lid = m === 'smug' || m === 'sad', big = m === 'shock' ? 1.22 : 1, up = m === 'happy';
    const one = (x, r, dx = 0) => {
      r *= big;
      if(m === 'sleep') return `<path d="M${x - r} ${y} Q${x} ${y + r * .8} ${x + r} ${y}" fill="none" ${st}/>`;
      if(up && n !== 1) return `<path d="M${x - r * .85} ${y + r * .35} Q${x} ${y - r * 1.1} ${x + r * .85} ${y + r * .35}" fill="none" ${sw(5.5)}/>`;
      return `<g class="eye"><circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${st}/><circle cx="${x + dx}" cy="${y + (m === 'sad' ? r * .25 : 0)}" r="${r * .5}" fill="${K}"/><circle cx="${x + dx + r * .18}" cy="${y - r * .2}" r="${r * .17}" fill="#fff"/></g>` +
        (lid ? `<path d="M${x - r - 1} ${y - r * (m === 'sad' ? (x < 50 ? .2 : 1.1) : .35)} L${x + r + 1} ${y - r * (m === 'sad' ? (x < 50 ? 1.1 : .2) : .35)}" ${st}/>` : '');
    };
    if(n === 1) return one(50, 15);
    if(n === 3) return one(30, 8) + one(50, 10) + one(70, 8);
    if(n === 9) return `<g fill="#38c6ff" ${st}><rect x="22" y="${y - 10}" width="25" height="19" rx="7"/><rect x="53" y="${y - 10}" width="25" height="19" rx="7"/><path d="M47 ${y - 2} L53 ${y - 2}"/></g><path d="M27 ${y + 4} L35 ${y - 6} M58 ${y + 4} L66 ${y - 6}" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
    return one(36, 11) + one(64, 11);
  }
  function mouth(y, m, fang){
    const f = fang ? `<path d="M41 ${y} l4 7 l4 -7Z M53 ${y} l4 7 l4 -7Z" fill="#fff" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>` : '';
    if(m === 'happy') return `<path d="M34 ${y - 2} Q50 ${y + 2} 66 ${y - 2} Q64 ${y + 18} 50 ${y + 18} Q36 ${y + 18} 34 ${y - 2}Z" fill="${K}" ${st}/><path d="M41 ${y + 12} Q50 ${y + 6} 59 ${y + 12} Q56 ${y + 17} 50 ${y + 17} Q44 ${y + 17} 41 ${y + 12}Z" fill="#ff5a6e"/>${f}`;
    if(m === 'sad') return `<path d="M39 ${y + 8} Q50 ${y - 5} 61 ${y + 8}" fill="none" ${st}/>`;
    if(m === 'shock') return `<ellipse cx="50" cy="${y + 7}" rx="8" ry="10" fill="${K}"/><ellipse cx="50" cy="${y + 12}" rx="5" ry="4" fill="#ff5a6e"/>`;
    if(m === 'smug') return `<path d="M40 ${y + 4} Q54 ${y + 9} 63 ${y - 2}" fill="none" ${st}/>${fang ? `<path d="M52 ${y + 5} l4 7 l4 -9Z" fill="#fff" stroke="${K}" stroke-width="2.5"/>` : ''}`;
    if(m === 'sleep') return `<ellipse cx="50" cy="${y + 5}" rx="5" ry="4" fill="${K}"/>`;
    return `<path d="M37 ${y} Q50 ${y + 12} 63 ${y}" fill="none" ${st}/>${f}`;
  }
  const svg = (i, color, mood) => flat(raw(i, color, mood));
  function raw(i, color, mood = 'ok'){
    const [b, t, e, x] = CAST[((i % CAST.length) + CAST.length) % CAST.length], ty = TOPY[b], ey = ty + (b === 5 ? 27 : 23), my = ey + (e === 1 ? 21 : 18);
    return `<svg class="ch m-${mood}" viewBox="0 -4 100 108"><g class="chb"><g transform="translate(0 ${ty})">${['beanie', 'crown', 'bow', 'prop', 'curl', 'antenna', 'sprout'].includes(t) ? '' : TOP[t](color)}</g><path d="${BODY[b]}" fill="${color}" ${st}/>
      <path d="M${b === 5 ? 38 : 26} ${ty + 22} Q${b === 5 ? 40 : 28} ${ty + 11} ${b === 5 ? 46 : 38} ${ty + 8}" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round" fill="none"/>
      ${x === 'spots' ? `<g fill="${K}" opacity=".18"><circle cx="24" cy="${my + 18}" r="6"/><circle cx="36" cy="${my + 26}" r="4"/><circle cx="76" cy="${my + 20}" r="7"/><circle cx="66" cy="${my + 27}" r="3"/></g>` : ''}
      ${['beanie', 'crown', 'bow', 'prop', 'curl', 'antenna', 'sprout'].includes(t) ? `<g transform="translate(0 ${ty})">${TOP[t](color)}</g>` : ''}
      ${x === 'cheek' ? `<g fill="#ff5fa2" opacity=".55"><ellipse cx="25" cy="${my + 1}" rx="7" ry="5"/><ellipse cx="75" cy="${my + 1}" rx="7" ry="5"/></g>` : ''}${eyes(e, ey, mood)}${mouth(my, mood, x === 'fang')}</g></svg>`;
  }
  /* ---------- reaction stickers: same 12 slots as before, custom art ---------- */
  const face = (fill, inner) => `<circle cx="50" cy="50" r="42" fill="${fill}" ${st}/><path d="M20 38 Q26 20 42 15" stroke="#fff" stroke-opacity=".7" stroke-width="6" stroke-linecap="round" fill="none"/>${inner}`;
  const R = {
    '😂':face('#ffd23f', `<path d="M24 42 Q32 32 40 42 M60 42 Q68 32 76 42" fill="none" ${st}/><path d="M26 54 Q50 58 74 54 Q70 82 50 82 Q30 82 26 54Z" fill="${K}" ${st}/><path d="M36 74 Q50 62 64 74 Q58 81 50 81 Q42 81 36 74Z" fill="#ff5a6e"/><path d="M12 48 q-8 12 0 16 q8 -2 6 -14Z M88 48 q8 12 0 16 q-8 -2 -6 -14Z" fill="#38c6ff" ${sw(3.5)}/>`),
    '🔥':`<path d="M50 6 C54 24 78 32 78 60 C78 80 66 94 50 94 C34 94 22 80 22 62 C22 50 30 44 32 32 C40 36 42 42 43 46 C50 38 52 22 50 6Z" fill="#ff5a2e" ${st}/><path d="M50 46 C54 56 64 60 64 72 C64 82 58 88 50 88 C42 88 36 82 36 73 C36 64 46 60 50 46Z" fill="#ffd23f" ${sw(3.5)}/>`,
    '😱':face('#9fe3ff', `<circle cx="34" cy="42" r="10" fill="#fff" ${st}/><circle cx="66" cy="42" r="10" fill="#fff" ${st}/><circle cx="34" cy="43" r="3.5" fill="${K}"/><circle cx="66" cy="43" r="3.5" fill="${K}"/><ellipse cx="50" cy="72" rx="10" ry="14" fill="${K}"/><path d="M14 76 C8 60 20 56 24 66 L27 82 M86 76 C92 60 80 56 76 66 L73 82" fill="#9fe3ff" ${st}/>`),
    '👏':`<g transform="rotate(-18 50 55)"><path d="M30 88 L30 46 C30 40 38 40 38 46 L38 30 C38 23 47 23 47 30 L47 26 C47 19 56 19 56 26 L56 30 C56 24 64 24 64 31 L64 62 L70 54 C75 48 82 53 78 60 L66 84 C64 90 58 92 52 92 L36 92 C32 92 30 90 30 88Z" fill="#ffd23f" ${st}/><path d="M38 46 L38 58 M47 34 L47 56 M56 34 L56 56" ${sw(3.5)}/></g><path d="M12 30 L20 36 M24 12 L29 22 M46 6 L46 14" ${sw(5,'#fff')}/>`,
    '💀':`<path d="M50 8 C24 8 12 26 12 46 C12 60 20 66 26 70 L26 84 C26 90 30 92 34 92 L66 92 C70 92 74 90 74 84 L74 70 C80 66 88 60 88 46 C88 26 76 8 50 8Z" fill="#fffaf0" ${st}/><circle cx="33" cy="48" r="11" fill="${K}"/><circle cx="67" cy="48" r="11" fill="${K}"/><path d="M50 58 L45 68 L55 68Z" fill="${K}"/><path d="M42 78 L42 91 M50 78 L50 91 M58 78 L58 91" ${sw(3.5)}/>`,
    '😭':face('#ffd23f', `<path d="M24 44 Q32 50 40 44 M60 44 Q68 50 76 44" fill="none" ${st}/><path d="M36 72 Q50 56 64 72 Q50 78 36 72Z" fill="${K}" ${st}/><path d="M25 50 L25 84 Q32 92 39 84 L39 50Z M61 50 L61 84 Q68 92 75 84 L75 50Z" fill="#38c6ff" ${sw(3.5)}/>`),
    '🙄':face('#ffd23f', `<circle cx="34" cy="42" r="12" fill="#fff" ${st}/><circle cx="66" cy="42" r="12" fill="#fff" ${st}/><circle cx="37" cy="35" r="5" fill="${K}"/><circle cx="69" cy="35" r="5" fill="${K}"/><path d="M36 70 L64 66" ${st}/>`),
    '😡':face('#ff4b3e', `<path d="M22 32 L42 42 M78 32 L58 42" ${sw(6)}/><circle cx="35" cy="48" r="5" fill="${K}"/><circle cx="65" cy="48" r="5" fill="${K}"/><path d="M32 74 Q50 58 68 74 L66 78 Q50 72 34 78Z" fill="#fff" ${st}/>`),
    '🤯':`<path d="M20 50 L80 50 C84 78 70 94 50 94 C30 94 16 78 20 50Z" fill="#ffd23f" ${st}/><path d="M14 44 C6 34 18 24 26 28 C24 12 44 6 50 16 C58 4 78 12 74 28 C84 24 94 36 86 44 C80 52 70 44 66 50 C60 42 54 54 48 48 C42 56 38 44 32 50 C26 44 20 52 14 44Z" fill="#ff8a1f" ${st}/><circle cx="37" cy="62" r="7" fill="#fff" ${st}/><circle cx="63" cy="62" r="7" fill="#fff" ${st}/><circle cx="37" cy="62" r="2.5" fill="${K}"/><circle cx="63" cy="62" r="2.5" fill="${K}"/><ellipse cx="50" cy="80" rx="6" ry="8" fill="${K}"/>`,
    '❤️':`<path d="M50 90 C20 68 8 50 10 34 C12 16 36 10 50 30 C64 10 88 16 90 34 C92 50 80 68 50 90Z" fill="#ff3b5e" ${st}/><path d="M21 40 Q20 26 33 24" stroke="#fff" stroke-opacity=".8" stroke-width="7" stroke-linecap="round" fill="none"/>`,
    '👀':`<ellipse cx="29" cy="50" rx="21" ry="30" fill="#fff" ${st}/><ellipse cx="71" cy="50" rx="21" ry="30" fill="#fff" ${st}/><g class="look"><circle cx="35" cy="56" r="11" fill="${K}"/><circle cx="77" cy="56" r="11" fill="${K}"/><circle cx="39" cy="51" r="4" fill="#fff"/><circle cx="81" cy="51" r="4" fill="#fff"/></g>`,
    '🎉':`<path d="M12 90 L34 36 L66 68Z" fill="#ffd23f" ${st}/><path d="M22 66 L38 82 M29 49 L55 74" ${sw(6,'#ff3b4e')}/><ellipse cx="50" cy="52" rx="22" ry="9" transform="rotate(45 50 52)" fill="#ff8a1f" ${st}/><path d="M56 34 C52 20 66 18 60 6 M68 46 C82 50 82 36 94 42" fill="none" stroke="#38c6ff" stroke-width="6" stroke-linecap="round"/><g ${sw(3)}><circle cx="78" cy="20" r="6" fill="#ff5fa2"/><rect x="38" y="12" width="10" height="10" transform="rotate(20 43 17)" fill="#19c37d"/><rect x="80" y="60" width="10" height="10" transform="rotate(35 85 65)" fill="#ffd23f"/></g>`,
  };
  const sticker = k => `<svg class="rx" viewBox="-4 -4 108 108">${R[k] || R['❤️']}</svg>`;
  /* flat look: shapes lose their outline, thin line-work stays */
  const flat = s => s.replace(/<(path|circle|rect|g|ellipse)([^>]*)>/g, (m, t, a) => /fill="(?!none)/.test(a) ? `<${t}${a.replace(/ stroke(-\w+)?="[^"]*"/g, '')}>` : m);
  return { svg, sticker, count:CAST.length };
})();
