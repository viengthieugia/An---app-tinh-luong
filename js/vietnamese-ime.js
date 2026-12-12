(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const IME_STORAGE_KEY = 'so_luong_5nv_ime_v1';

  // Base vowels and their 6 tones: [none, sac(1), huyen(2), hoi(3), nga(4), nang(5)]
  const VOWEL_TABLE = {
    a: ['a', 'á', 'à', 'ả', 'ã', 'ạ'],
    A: ['A', 'Á', 'À', 'Ả', 'Ã', 'Ạ'],
    ă: ['ă', 'ắ', 'ằ', 'ẳ', 'ẵ', 'ặ'],
    Ă: ['Ă', 'Ắ', 'Ằ', 'Ẳ', 'Ẵ', 'Ặ'],
    â: ['â', 'ấ', 'ầ', 'ẩ', 'ẫ', 'ậ'],
    Â: ['Â', 'Ấ', 'Ầ', 'Ẩ', 'Ẫ', 'Ậ'],
    e: ['e', 'é', 'è', 'ẻ', 'ẽ', 'ẹ'],
    E: ['E', 'É', 'È', 'Ẻ', 'Ẽ', 'Ẹ'],
    ê: ['ê', 'ế', 'ề', 'ể', 'ễ', 'ệ'],
    Ê: ['Ê', 'Ế', 'Ề', 'Ể', 'Ễ', 'Ệ'],
    i: ['i', 'í', 'ì', 'ỉ', 'ĩ', 'ị'],
    I: ['I', 'Í', 'Ì', 'Ỉ', 'Ĩ', 'Ị'],
    o: ['o', 'ó', 'ò', 'ỏ', 'õ', 'ọ'],
    O: ['O', 'Ó', 'Ò', 'Ỏ', 'Õ', 'Ọ'],
    ô: ['ô', 'ố', 'ồ', 'ổ', 'ỗ', 'ộ'],
    Ô: ['Ô', 'Ố', 'Ồ', 'Ổ', 'Ỗ', 'Ộ'],
    ơ: ['ơ', 'ớ', 'ờ', 'ở', 'ỡ', 'ợ'],
    Ơ: ['Ơ', 'Ớ', 'Ờ', 'Ở', 'Ỡ', 'Ợ'],
    u: ['u', 'ú', 'ù', 'ủ', 'ũ', 'ụ'],
    U: ['U', 'Ú', 'Ù', 'Ủ', 'Ũ', 'Ụ'],
    ư: ['ư', 'ứ', 'ừ', 'ử', 'ữ', 'ự'],
    Ư: ['Ư', 'Ứ', 'Ừ', 'Ử', 'Ữ', 'Ự'],
    y: ['y', 'ý', 'ỳ', 'ỷ', 'ỹ', 'ỵ'],
    Y: ['Y', 'Ý', 'Ỳ', 'Ỷ', 'Ỹ', 'Ỵ']
  };

  const CHAR_INFO = {};
  Object.keys(VOWEL_TABLE).forEach(function (base) {
    VOWEL_TABLE[base].forEach(function (ch, toneIdx) {
      CHAR_INFO[ch] = { base: base, tone: toneIdx };
    });
  });

  const MODIFIED_BASES = new Set(['ă', 'Ă', 'â', 'Â', 'ê', 'Ê', 'ô', 'Ô', 'ơ', 'Ơ', 'ư', 'Ư']);
  const ALL_VI_LETTER_RE =
    /[a-zA-ZàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđĐ]/;

  function isVowel(ch) {
    return Boolean(CHAR_INFO[ch]);
  }

  function withTone(ch, toneIdx) {
    const info = CHAR_INFO[ch];
    if (!info) return ch;
    return VOWEL_TABLE[info.base][toneIdx] || ch;
  }

  function stripToneFromChar(ch) {
    const info = CHAR_INFO[ch];
    return info ? info.base : ch;
  }

  function getWordTone(chars) {
    for (let i = 0; i < chars.length; i++) {
      const info = CHAR_INFO[chars[i]];
      if (info && info.tone > 0) return { index: i, tone: info.tone };
    }
    return { index: -1, tone: 0 };
  }

  function findToneTargetIndex(chars) {
    const vowelIndices = [];
    for (let i = 0; i < chars.length; i++) {
      if (isVowel(chars[i])) vowelIndices.push(i);
    }
    if (!vowelIndices.length) return -1;

    // Ignore 'u' in 'qu' and 'i' in 'gi' if followed by another vowel
    let filtered = vowelIndices.slice();
    if (
      filtered.length > 1 &&
      filtered[0] === 1 &&
      (chars[0] === 'q' || chars[0] === 'Q') &&
      (stripToneFromChar(chars[1]).toLowerCase() === 'u')
    ) {
      filtered = filtered.slice(1);
    } else if (
      filtered.length > 1 &&
      filtered[0] === 1 &&
      (chars[0] === 'g' || chars[0] === 'G') &&
      (stripToneFromChar(chars[1]).toLowerCase() === 'i')
    ) {
      filtered = filtered.slice(1);
    }

    // Prefer modified vowels (ă, â, ê, ô, ơ, ư); if ươ, prefer ơ
    const modIndices = filtered.filter(function (idx) {
      return MODIFIED_BASES.has(CHAR_INFO[chars[idx]].base);
    });
    if (modIndices.length === 1) return modIndices[0];
    if (modIndices.length >= 2) return modIndices[modIndices.length - 1];

    if (filtered.length === 1) return filtered[0];

    const lastVowelIdx = filtered[filtered.length - 1];
    const hasTrailingConsonant = lastVowelIdx < chars.length - 1;

    if (filtered.length === 2) {
      const b0 = CHAR_INFO[chars[filtered[0]]].base.toLowerCase();
      const b1 = CHAR_INFO[chars[filtered[1]]].base.toLowerCase();
      if (!hasTrailingConsonant && (b0 === 'o' || b0 === 'u') && (b1 === 'a' || b1 === 'e' || b1 === 'y')) {
        return filtered[1];
      }
      return hasTrailingConsonant ? filtered[1] : filtered[0];
    }

    // 3+ vowels: place on middle vowel
    return filtered[1];
  }

  function applyToneToWord(chars, newTone) {
    const cur = getWordTone(chars);
    if (newTone === 0) {
      if (cur.index === -1) return { changed: false };
      const out = chars.slice();
      out[cur.index] = stripToneFromChar(out[cur.index]);
      return { changed: true, chars: out };
    }
    const targetIdx = findToneTargetIndex(chars);
    if (targetIdx === -1) return { changed: false };

    // Pressing the same tone again -> undo tone and append literal key
    if (cur.tone === newTone) {
      const out = chars.slice();
      out[cur.index] = stripToneFromChar(out[cur.index]);
      return { changed: true, chars: out, appendLiteral: true };
    }

    const out = chars.slice();
    if (cur.index !== -1) {
      out[cur.index] = stripToneFromChar(out[cur.index]);
    }
    out[targetIdx] = withTone(out[targetIdx], newTone);
    return { changed: true, chars: out };
  }

  function replaceVowelBase(ch, newLowerBase) {
    const info = CHAR_INFO[ch];
    if (!info) return ch;
    const isUpper = info.base === info.base.toUpperCase() && info.base !== info.base.toLowerCase();
    const targetBase = isUpper ? newLowerBase.toUpperCase() : newLowerBase;
    return VOWEL_TABLE[targetBase] ? VOWEL_TABLE[targetBase][info.tone] : ch;
  }

  function applyCircumflex(chars, targetLower, modLower) {
    // Search backward for matching vowel
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = CHAR_INFO[chars[i]];
      if (!info) continue;
      const bLow = info.base.toLowerCase();
      if (bLow === targetLower) {
        const out = chars.slice();
        out[i] = replaceVowelBase(chars[i], modLower);
        return { changed: true, chars: out };
      }
      // Undo if already modified (e.g., â + a -> aa)
      if (bLow === modLower) {
        const out = chars.slice();
        out[i] = replaceVowelBase(chars[i], targetLower);
        return { changed: true, chars: out, appendLiteral: true };
      }
    }
    return { changed: false };
  }

  function applyBreveOrHorn(chars, modeKey) {
    // modeKey: 'w' (Telex) or '7'/'8' (VNI)
    const out = chars.slice();

    // Check for 'u' + 'o' cluster -> 'ư' + 'ơ' (skip 'qu')
    if (modeKey === 'w' || modeKey === '7') {
      for (let i = out.length - 2; i >= 0; i--) {
        const c1 = CHAR_INFO[out[i]];
        const c2 = CHAR_INFO[out[i + 1]];
        if (!c1 || !c2) continue;
        const b1 = c1.base.toLowerCase();
        const b2 = c2.base.toLowerCase();
        const isQu = i > 0 && (out[i - 1] === 'q' || out[i - 1] === 'Q') && b1 === 'u';
        if (!isQu && b1 === 'u' && b2 === 'o') {
          out[i] = replaceVowelBase(out[i], 'ư');
          out[i + 1] = replaceVowelBase(out[i + 1], 'ơ');
          return { changed: true, chars: out };
        }
        if (!isQu && b1 === 'ư' && b2 === 'ơ') {
          out[i] = replaceVowelBase(out[i], 'u');
          out[i + 1] = replaceVowelBase(out[i + 1], 'o');
          return { changed: true, chars: out, appendLiteral: true };
        }
      }
    }

    for (let i = out.length - 1; i >= 0; i--) {
      const info = CHAR_INFO[out[i]];
      if (!info) continue;
      const bLow = info.base.toLowerCase();
      if (modeKey === 'w') {
        if (bLow === 'a') {
          out[i] = replaceVowelBase(out[i], 'ă');
          return { changed: true, chars: out };
        }
        if (bLow === 'o') {
          out[i] = replaceVowelBase(out[i], 'ơ');
          return { changed: true, chars: out };
        }
        if (bLow === 'u') {
          const isQu = i > 0 && (out[i - 1] === 'q' || out[i - 1] === 'Q');
          if (!isQu) {
            out[i] = replaceVowelBase(out[i], 'ư');
            return { changed: true, chars: out };
          }
        }
        if (bLow === 'ă' || bLow === 'ơ' || bLow === 'ư') {
          const revert = bLow === 'ă' ? 'a' : bLow === 'ơ' ? 'o' : 'u';
          out[i] = replaceVowelBase(out[i], revert);
          return { changed: true, chars: out, appendLiteral: true };
        }
      } else if (modeKey === '7') {
        if (bLow === 'o' || bLow === 'u') {
          const isQu = bLow === 'u' && i > 0 && (out[i - 1] === 'q' || out[i - 1] === 'Q');
          if (!isQu) {
            out[i] = replaceVowelBase(out[i], bLow === 'o' ? 'ơ' : 'ư');
            return { changed: true, chars: out };
          }
        }
        if (bLow === 'ơ' || bLow === 'ư') {
          out[i] = replaceVowelBase(out[i], bLow === 'ơ' ? 'o' : 'u');
          return { changed: true, chars: out, appendLiteral: true };
        }
      } else if (modeKey === '8') {
        if (bLow === 'a') {
          out[i] = replaceVowelBase(out[i], 'ă');
          return { changed: true, chars: out };
        }
        if (bLow === 'ă') {
          out[i] = replaceVowelBase(out[i], 'a');
          return { changed: true, chars: out, appendLiteral: true };
        }
      }
    }

    // Telex standalone 'w' -> 'ư' (if no vowel in word or right after consonant)
    if (modeKey === 'w') {
      const hasVowel = out.some(isVowel);
      if (!hasVowel) {
        out.push('ư');
        return { changed: true, chars: out };
      }
    }

    return { changed: false };
  }

  function applyDStroke(chars) {
    const out = chars.slice();
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i] === 'd') {
        out[i] = 'đ';
        return { changed: true, chars: out };
      }
      if (out[i] === 'D') {
        out[i] = 'Đ';
        return { changed: true, chars: out };
      }
      if (out[i] === 'đ') {
        out[i] = 'd';
        return { changed: true, chars: out, appendLiteral: true };
      }
      if (out[i] === 'Đ') {
        out[i] = 'D';
        return { changed: true, chars: out, appendLiteral: true };
      }
    }
    return { changed: false };
  }

  /**
   * Transform (wordBeforeKey, key) using mode 'telex' | 'vni' | 'off'.
   * Returns { changed: boolean, text: string }
   */
  function processKey(word, key, mode) {
    if (!mode || mode === 'off' || !key || key.length !== 1) {
      return { changed: false, text: word + key };
    }
    const chars = Array.from(word);
    const kLow = key.toLowerCase();
    let res = { changed: false };

    if (mode === 'telex') {
      const toneMap = { s: 1, f: 2, r: 3, x: 4, j: 5, z: 0 };
      if (Object.prototype.hasOwnProperty.call(toneMap, kLow)) {
        res = applyToneToWord(chars, toneMap[kLow]);
      } else if (kLow === 'a') {
        res = applyCircumflex(chars, 'a', 'â');
      } else if (kLow === 'e') {
        res = applyCircumflex(chars, 'e', 'ê');
      } else if (kLow === 'o') {
        res = applyCircumflex(chars, 'o', 'ô');
      } else if (kLow === 'w') {
        res = applyBreveOrHorn(chars, 'w');
        // Handle 'W' uppercase at empty word
        if (res.changed && !word && key === 'W') {
          res.chars = ['Ư'];
        }
      } else if (kLow === 'd') {
        res = applyDStroke(chars);
      }
    } else if (mode === 'vni') {
      const vniTone = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '0': 0 };
      if (Object.prototype.hasOwnProperty.call(vniTone, key)) {
        res = applyToneToWord(chars, vniTone[key]);
      } else if (key === '6') {
        // Check a, e, o in order from right to left
        for (let i = chars.length - 1; i >= 0; i--) {
          const info = CHAR_INFO[chars[i]];
          if (!info) continue;
          const b = info.base.toLowerCase();
          if (b === 'a' || b === 'e' || b === 'o') {
            res = applyCircumflex(chars, b, b === 'a' ? 'â' : b === 'e' ? 'ê' : 'ô');
            break;
          }
          if (b === 'â' || b === 'ê' || b === 'ô') {
            res = applyCircumflex(chars, b === 'â' ? 'a' : b === 'ê' ? 'e' : 'o', b);
            break;
          }
        }
      } else if (key === '7') {
        res = applyBreveOrHorn(chars, '7');
      } else if (key === '8') {
        res = applyBreveOrHorn(chars, '8');
      } else if (key === '9') {
        res = applyDStroke(chars);
      }
    }

    if (!res.changed) {
      return { changed: false, text: word + key };
    }
    // Re-normalize tone position in case vowel cluster changed (e.g. "hòa" + "n" or "tươ" + "i")
    let outChars = res.chars;
    const toneInfo = getWordTone(outChars);
    if (toneInfo.tone > 0) {
      const idealIdx = findToneTargetIndex(outChars);
      if (idealIdx !== -1 && idealIdx !== toneInfo.index) {
        outChars[toneInfo.index] = stripToneFromChar(outChars[toneInfo.index]);
        outChars[idealIdx] = withTone(outChars[idealIdx], toneInfo.tone);
      }
    }
    const resultText = outChars.join('') + (res.appendLiteral ? key : '');
    return { changed: true, text: resultText };
  }

  function loadMode() {
    try {
      const m = localStorage.getItem(IME_STORAGE_KEY);
      if (m === 'telex' || m === 'vni' || m === 'off') return m;
    } catch (e) {
      // ignore
    }
    return 'telex';
  }

  function saveMode(mode) {
    try {
      localStorage.setItem(IME_STORAGE_KEY, mode);
    } catch (e) {
      // ignore
    }
  }

  function isEligibleInput(el) {
    if (!el || el.readOnly || el.disabled) return false;
    if (el.dataset && el.dataset.noIme === '1') return false;
    if (el.classList && el.classList.contains('input-money')) return false;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      return type === 'text' || type === 'search';
    }
    return false;
  }

  function initDOMBinding() {
    if (typeof document === 'undefined' || document.body.dataset.imeBound) return;
    document.body.dataset.imeBound = '1';

    let isComposingOS = false;
    document.addEventListener(
      'compositionstart',
      function () {
        isComposingOS = true;
      },
      true
    );
    document.addEventListener(
      'compositionend',
      function () {
        isComposingOS = false;
      },
      true
    );

    // Capture phase so updated Vietnamese text is visible to downstream input listeners
    document.addEventListener(
      'input',
      function (e) {
        if (isComposingOS || e.isComposing) return;
        const mode = loadMode();
        if (mode === 'off') return;
        const el = e.target;
        if (!isEligibleInput(el)) return;

        // Only handle single-character insertion (ignore paste/delete)
        if (e.inputType && e.inputType !== 'insertText' && e.inputType !== 'insertCompositionText') {
          return;
        }
        const inserted = e.data;
        if (inserted !== undefined && inserted !== null && inserted.length !== 1) return;

        const caret = el.selectionStart;
        if (caret === null || caret === undefined || caret < 1 || caret !== el.selectionEnd) return;

        const val = el.value;
        const key = val.charAt(caret - 1);
        if (!/^[a-zA-Z0-9]$/.test(key)) return;

        // Find current word before key
        let wordStart = caret - 1;
        while (wordStart > 0 && ALL_VI_LETTER_RE.test(val.charAt(wordStart - 1))) {
          wordStart--;
        }
        const word = val.slice(wordStart, caret - 1);
        const res = processKey(word, key, mode);
        if (!res.changed) return;

        const before = val.slice(0, wordStart);
        const after = val.slice(caret);
        const nextVal = before + res.text + after;
        const nextCaret = wordStart + res.text.length;

        el.value = nextVal;
        try {
          el.setSelectionRange(nextCaret, nextCaret);
        } catch (err) {
          // ignore
        }
      },
      true
    );
  }

  App.ime = {
    processKey: processKey,
    loadMode: loadMode,
    saveMode: saveMode,
    initDOMBinding: initDOMBinding
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = App.ime;
  }
})(typeof window !== 'undefined' ? window : globalThis);
