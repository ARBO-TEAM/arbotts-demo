/**
 * Zero-dependency GPL-free JavaScript port of arbo-g2p v1 (MIT license).
 *
 * Data tables are loaded from arbo_g2p_data.json and tokenizer.json
 * (single source of truth exported by export_spec.py).
 * Curated English subset en_cmudict derived from CMU Pronouncing Dictionary
 * (cmudict.dict), BSD-2-Clause, Copyright (C) 1993-2015 Carnegie Mellon University.
 */

const OUTER_PUNCT_RE = /^([^\p{L}\p{N}_]*)(.*?)([^\p{L}\p{N}_]*)$/u;
const TRIM_NON_WORD_RE = /^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_]+$/gu;
const ALPHA_RE = /^\p{L}+$/u;
const VOWEL_RE = /[aeiou]/;
const SENTENCE_SPLIT_RE = /(?<=[.!?…])\s+/u;
const CLAUSE_SPLIT_RE = /(?<=[,;:])\s+/u;
const WORD_PUNCT_RE = /[\p{L}\p{N}_']+|[.,!?;:"()—–…]/gu;
const PUNCT_TOKEN_RE = /^[.,!?;:"()—–…]$/;
const TRAILING_PUNCT_SPACE_RE = /\s+([.,!?;:)…])/g;
const OPEN_PAREN_SPACE_RE = /([(])\s+/g;

const PHONE_RE = /(?<![\p{L}\p{N}_])\+62(?:[- ]?\d){8,14}\b|\b08\d{1,3}(?:[- ]\d{3,5}){1,3}\b|\b08\d{7,12}\b/gu;
const RUPIAH_RE = /(?:Rp\.?|rupiah\s*)\s*(\d[\d.,]*)/gi;
const VERSION_RE = /(\bversi\s+)?\bv(\d+(?:\.\d+)+)\b/gi;
const TIME_COLON_RE = /\b(\d{1,2}):(\d{2})\b/g;
const TIME_PUKUL_RE = /(?<=\bpukul\s)(\d{1,2})\.(\d{2})\b/gi;
const TIME_JAM_RE = /(?<=\bjam\s)(\d{1,2})\.(\d{2})\b/gi;
const TIME_TZ_RE = /\b(\d{1,2})\.(\d{2})(?=\s*(?:WIB|WITA|WIT)\b)/g;
const ORDINAL_RE = /\bke-(\d+)\b/gi;
const PERCENT_RE = /(\d+(?:,\d+)?)\s*%/g;
const NEGATIVE_RE = /(?:^|(?<=\s))-(\d+(?:,\d+)?)\b/g;
const DECIMAL_RE = /\b(\d+),(\d+)\b/g;
const THOUSAND_INT_RE = /\b\d{1,3}(?:\.\d{3})+\b/g;
const DOT_DECIMAL_RE = /\b(\d+)\.(\d{1,2})\b/g;
const PLAIN_INT_RE = /\b\d+\b/g;
const SLASH_ACRONYM_RE = /\b([A-Z]{1,6})\/(?=[A-Z]{1,6}\b)/g;
const ZERO_VOWEL_ACRONYM_RE = /\b([BCDFGHJKLMNPQRSTVWXYZ]{2,4})\b/g;
const DOT_GO_RE = /(\w+)\.go\.id\b/gi;
const EN_DOLLAR_RE = /\$(\d[\d,]*)/g;

const EN_LONG_VOWELS = {
  a: "eɪ",
  e: "iː",
  i: "aɪ",
  o: "oʊ",
  u: "juː",
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSortedAlternation(keys) {
  return [...keys]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export function createArboG2p(data, tokenizer) {
  const idOnes = data.id_ones;
  const enOnes = data.en_ones;
  const enTens = data.en_tens;
  const idAcronymMap = data.id_acronym_map;
  const idConsonantLetterNames = data.id_consonant_letter_names;
  const idLoanwordMap = data.id_loanword_map;
  const idForceMark = data.id_force_mark;
  const idAcronymEnCollisions = new Set(data.id_acronym_en_collisions);

  const idAcronymRe = new RegExp(
    `\\b(${buildSortedAlternation(Object.keys(idAcronymMap))})\\b`,
    "g",
  );
  const idLoanwordRe = new RegExp(
    `(?<![\\p{L}\\p{N}_-])(${buildSortedAlternation(Object.keys(idLoanwordMap))})(?![\\p{L}\\p{N}_-])`,
    "giu",
  );
  const idDomainSuffixRules = data.id_domain_suffix_rules.map(([pat, repl]) => [
    new RegExp(pat, "gi"),
    repl,
  ]);

  const knownTaling = new Set(data.known_taling);
  const pepetRoots = new Set(data.pepet_roots);
  const pepetPrefixes = data.pepet_prefixes;

  const idProtectedWords = new Set(data.id_protected_words);
  const enCodeSwitchWords = new Set(data.en_code_switch_words);
  const enSafeOrthoRe = new RegExp(data.en_safe_ortho_pattern);
  const enVowelClusterRe = new RegExp(data.en_vowel_cluster_pattern);
  const idVowelClusterPrefixes = data.id_vowel_cluster_prefixes;
  const idVowelClusterSuffixes = data.id_vowel_cluster_suffixes;
  const idHyphenPrefixes = new Set(data.id_hyphen_prefixes);
  const idHyphenSuffixes = new Set(data.id_hyphen_suffixes);
  const enContextParticles = new Set(data.en_context_particles);

  const idDigraphs = data.id_digraphs;
  const idChars = data.id_chars;
  const idPrefixIpa = data.id_prefix_ipa;
  const idOverrides = data.id_overrides;
  const enIpaOverrides = data.en_ipa_overrides;
  const enCmudict = data.en_cmudict || {};
  const enSuffixRules = data.en_suffix_rules;
  const enTrigraphs = data.en_trigraphs;
  const enDigraphs = data.en_digraphs;
  const enChars = data.en_chars;

  const defaultMaxTokens = data.default_max_tokens;
  const digraphAliases = Object.entries(tokenizer.digraph_aliases || {});
  const charAliases = Object.entries(tokenizer.char_aliases || {});
  const stripChars = tokenizer.strip_chars || [];
  const symbols = tokenizer.symbols;
  const bosId = tokenizer.bos_id;
  const eosId = tokenizer.eos_id;

  function idNumToWords(n) {
    if (n < 0) return `minus ${idNumToWords(-n)}`;
    if (n === 0) return "nol";
    if (n < 12) return idOnes[n];
    if (n < 20) return `${idNumToWords(n - 10)} belas`;
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const rem = n % 10;
      return `${idOnes[tens]} puluh${rem ? ` ${idNumToWords(rem)}` : ""}`.trim();
    }
    if (n < 200) {
      return `seratus${n > 100 ? ` ${idNumToWords(n - 100)}` : ""}`.trim();
    }
    if (n < 1000) {
      const hundreds = Math.floor(n / 100);
      const rem = n % 100;
      return `${idOnes[hundreds]} ratus${rem ? ` ${idNumToWords(rem)}` : ""}`.trim();
    }
    if (n < 2000) {
      return `seribu${n > 1000 ? ` ${idNumToWords(n - 1000)}` : ""}`.trim();
    }
    if (n < 1_000_000) {
      const thousands = Math.floor(n / 1000);
      const rem = n % 1000;
      return `${idNumToWords(thousands)} ribu${rem ? ` ${idNumToWords(rem)}` : ""}`.trim();
    }
    if (n < 1_000_000_000) {
      const millions = Math.floor(n / 1_000_000);
      const rem = n % 1_000_000;
      return `${idNumToWords(millions)} juta${rem ? ` ${idNumToWords(rem)}` : ""}`.trim();
    }
    if (n < 1_000_000_000_000) {
      const billions = Math.floor(n / 1_000_000_000);
      const rem = n % 1_000_000_000;
      return `${idNumToWords(billions)} miliar${rem ? ` ${idNumToWords(rem)}` : ""}`.trim();
    }
    const trillions = Math.floor(n / 1_000_000_000_000);
    const rem = n % 1_000_000_000_000;
    return `${idNumToWords(trillions)} triliun${rem ? ` ${idNumToWords(rem)}` : ""}`.trim();
  }

  function idDigitsToWords(digits) {
    const out = [];
    for (const c of digits) {
      out.push(c === "0" ? "kosong" : idOnes[Number(c)]);
    }
    return out.join(" ");
  }

  function expandCommaNum(numStr) {
    const idx = numStr.indexOf(",");
    if (idx !== -1) {
      const whole = numStr.slice(0, idx);
      const frac = numStr.slice(idx + 1);
      const wW = idNumToWords(Number.parseInt(whole, 10));
      const fW = [...frac]
        .map((c) => (c === "0" ? "nol" : idOnes[Number(c)]))
        .join(" ");
      return `${wW} koma ${fW}`;
    }
    return idNumToWords(Number.parseInt(numStr, 10));
  }

  function normalizeIdLoanwords(text, { respellLoanwords = true } = {}) {
    let t = text;
    for (const [pattern, repl] of idDomainSuffixRules) {
      t = t.replace(pattern, repl);
    }
    t = t.replace(SLASH_ACRONYM_RE, "$1 ");
    t = t.replace(idAcronymRe, (m) => idAcronymMap[m]);
    t = t.replace(ZERO_VOWEL_ACRONYM_RE, (_, letters) =>
      [...letters].map((ch) => idConsonantLetterNames[ch]).join(" "),
    );
    if (respellLoanwords) {
      t = t.replace(idLoanwordRe, (m) => idLoanwordMap[m.toLowerCase()]);
    }
    return t;
  }

  function normalizeIdText(text, { respellLoanwords = false } = {}) {
    let t = text.trim();

    t = t.replace(PHONE_RE, (rawMatch) => {
      let raw = rawMatch.trim();
      let prefix = "";
      if (raw.startsWith("+")) {
        prefix = "plus ";
        raw = raw.slice(1).trimStart();
      }
      const groups = raw.split(/[- ]+/).filter(Boolean);
      return prefix + groups.map(idDigitsToWords).join(", ");
    });

    t = t.replace(RUPIAH_RE, (full, numPart) => {
      const numStr = numPart.replaceAll(".", "").replaceAll(",", "");
      if (!/^\d+$/.test(numStr)) return full;
      return `${idNumToWords(Number.parseInt(numStr, 10))} rupiah`;
    });

    t = t.replace(VERSION_RE, (_, prefix, version) => {
      const numWords = version
        .split(".")
        .map((p) => idNumToWords(Number.parseInt(p, 10)))
        .join(" titik ");
      if (prefix) return `${prefix}${numWords}`;
      const versionWord = respellLoanwords ? "fersi" : "versi";
      return `${versionWord} ${numWords}`;
    });

    const expandTime = (_, hourStr, minStr) => {
      const hourW = idNumToWords(Number.parseInt(hourStr, 10));
      let minW;
      if (minStr === "00") {
        minW = "nol nol";
      } else if (minStr.startsWith("0")) {
        minW = `nol ${idNumToWords(Number.parseInt(minStr[1], 10))}`;
      } else {
        minW = idNumToWords(Number.parseInt(minStr, 10));
      }
      return `${hourW} ${minW}`;
    };

    t = t.replace(TIME_COLON_RE, expandTime);
    t = t.replace(TIME_PUKUL_RE, expandTime);
    t = t.replace(TIME_JAM_RE, expandTime);
    t = t.replace(TIME_TZ_RE, expandTime);

    t = t.replace(ORDINAL_RE, (_, numStr) => {
      const n = Number.parseInt(numStr, 10);
      if (n === 1) return "kesatu";
      const words = idNumToWords(n);
      return n < 10 ? `ke${words}` : `ke ${words}`;
    });

    t = t.replace(PERCENT_RE, (_, numStr) => `${expandCommaNum(numStr)} persen`);

    t = t.replace(NEGATIVE_RE, (_, numStr) => `minus ${expandCommaNum(numStr)}`);

    t = t.replace(DECIMAL_RE, (_, whole, frac) => {
      const wW = idNumToWords(Number.parseInt(whole, 10));
      const fW = [...frac]
        .map((c) => {
          const d = Number(c);
          return c === "0" ? "nol" : d < 12 ? idOnes[d] : c;
        })
        .join(" ");
      return `${wW} koma ${fW}`;
    });

    const expandInteger = (match) => {
      const clean = match.replaceAll(".", "");
      if (!/^\d+$/.test(clean)) return match;
      return idNumToWords(Number.parseInt(clean, 10));
    };

    t = t.replace(THOUSAND_INT_RE, expandInteger);

    t = t.replace(DOT_DECIMAL_RE, (_, whole, frac) => {
      const wW = idNumToWords(Number.parseInt(whole, 10));
      const fW = [...frac]
        .map((c) => (c === "0" ? "nol" : idOnes[Number(c)]))
        .join(" ");
      return `${wW} titik ${fW}`;
    });

    t = t.replace(PLAIN_INT_RE, expandInteger);

    t = normalizeIdLoanwords(t, { respellLoanwords });
    t = t.replace(/\s+/g, " ").trim();
    return t;
  }

  function enNumToWords(n) {
    if (n < 0) return `minus ${enNumToWords(-n)}`;
    if (n === 0) return "zero";
    if (n < 20) return enOnes[n];
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const rem = n % 10;
      return `${enTens[tens]}${rem ? ` ${enOnes[rem]}` : ""}`.trim();
    }
    if (n < 1000) {
      const hundreds = Math.floor(n / 100);
      const rem = n % 100;
      return `${enOnes[hundreds]} hundred${rem ? ` ${enNumToWords(rem)}` : ""}`.trim();
    }
    if (n < 1_000_000) {
      const thousands = Math.floor(n / 1000);
      const rem = n % 1000;
      return `${enNumToWords(thousands)} thousand${rem ? ` ${enNumToWords(rem)}` : ""}`.trim();
    }
    const millions = Math.floor(n / 1_000_000);
    const rem = n % 1_000_000;
    return `${enNumToWords(millions)} million${rem ? ` ${enNumToWords(rem)}` : ""}`.trim();
  }

  function normalizeEnText(text) {
    let t = text.trim();
    t = t.replace(EN_DOLLAR_RE, (full, numPart) => {
      const clean = numPart.replaceAll(",", "");
      if (!/^\d+$/.test(clean)) return full;
      return `${enNumToWords(Number.parseInt(clean, 10))} dollars`;
    });
    t = t.replace(PLAIN_INT_RE, (match) => {
      const clean = match.replaceAll(",", "");
      if (!/^\d+$/.test(clean)) return match;
      return enNumToWords(Number.parseInt(clean, 10));
    });
    return t.replace(/\s+/g, " ").trim();
  }

  function normalizeForArboG2p(text, lang = "id") {
    if (lang.toLowerCase().startsWith("en")) {
      return normalizeEnText(text);
    }
    return normalizeIdText(text, { respellLoanwords: false });
  }

  function isEnglishWord(word) {
    const w = word.replace(TRIM_NON_WORD_RE, "").toLowerCase();
    if (!w || !ALPHA_RE.test(w)) return false;
    if (idProtectedWords.has(w)) return false;
    if (enCodeSwitchWords.has(w)) return true;
    if (w.length >= 3 && enSafeOrthoRe.test(w)) return true;
    if (
      w.length >= 4 &&
      enVowelClusterRe.test(w) &&
      !idVowelClusterPrefixes.some((p) => w.startsWith(p)) &&
      !idVowelClusterSuffixes.some((s) => w.endsWith(s))
    ) {
      return true;
    }
    return false;
  }

  function splitIdEnAffix(token) {
    const clean = token.trim();
    if (!clean) return [];

    if (clean.includes("-")) {
      const parts = clean.split("-").filter(Boolean);
      if (parts.length >= 2) {
        const tagged = [];
        const lastIdx = parts.length - 1;
        for (let idx = 0; idx < parts.length; idx += 1) {
          const part = parts[idx];
          const low = part.toLowerCase();
          if (idx === 0 && idHyphenPrefixes.has(low)) {
            tagged.push([part, false]);
          } else if (idx === lastIdx && idHyphenSuffixes.has(low)) {
            tagged.push([part, false]);
          } else {
            tagged.push([part, isEnglishWord(part)]);
          }
        }
        const hasEn = tagged.some(([, flag]) => flag);
        const hasId = tagged.some(([, flag]) => !flag);
        if (hasEn && hasId) return tagged;
        return [[clean, hasEn]];
      }
    }

    const low = clean.toLowerCase();
    if (low.endsWith("nya") && low.length >= 6 && !idProtectedWords.has(low)) {
      const stem = clean.slice(0, -3);
      const suffix = clean.slice(-3);
      if (stem.length >= 3 && isEnglishWord(stem)) {
        return [
          [stem, true],
          [suffix, false],
        ];
      }
    }

    return [[clean, isEnglishWord(clean)]];
  }

  function noPunctBetween(left, right) {
    return !left.trailingPunct && !right.leadingPunct;
  }

  function promoteContextualEnPieces(pieces) {
    const n = pieces.length;
    if (n < 2) return pieces;

    let promoted = pieces.slice();
    for (let pass = 0; pass < 2; pass += 1) {
      let changed = false;
      const nextPieces = promoted.slice();
      for (let i = 0; i < n; i += 1) {
        const piece = promoted[i];
        if (piece.isEn) continue;
        const low = piece.text.toLowerCase();
        const hasLeftEn =
          i > 0 && promoted[i - 1].isEn && noPunctBetween(promoted[i - 1], piece);
        const hasRightEn =
          i + 1 < n && promoted[i + 1].isEn && noPunctBetween(piece, promoted[i + 1]);

        let shouldPromote = false;
        if (enContextParticles.has(low) && (hasLeftEn || hasRightEn)) {
          shouldPromote = true;
        } else if (low === "mode" && hasLeftEn) {
          shouldPromote = true;
        } else if (
          low === "top" &&
          i + 1 < n &&
          promoted[i + 1].text.toLowerCase() === "up" &&
          noPunctBetween(piece, promoted[i + 1])
        ) {
          shouldPromote = true;
        }

        if (shouldPromote) {
          nextPieces[i] = { ...piece, isEn: true };
          changed = true;
        }
      }
      promoted = nextPieces;
      if (!changed) break;
    }
    return promoted;
  }

  function tokenizeBilingual(text) {
    const trimmed = text.trim();
    if (!trimmed) return [];
    const pieces = [];
    for (const rawTok of trimmed.split(/\s+/)) {
      const match = OUTER_PUNCT_RE.exec(rawTok);
      if (!match || !match[2]) {
        pieces.push({
          text: rawTok,
          isEn: false,
          leadingPunct: "",
          trailingPunct: "",
          joinPrev: false,
        });
        continue;
      }
      const [, lead, core, trail] = match;
      const parts = splitIdEnAffix(core);
      const lastIdx = parts.length - 1;
      for (let idx = 0; idx < parts.length; idx += 1) {
        const [partText, isEn] = parts[idx];
        pieces.push({
          text: partText,
          isEn,
          leadingPunct: idx === 0 ? lead : "",
          trailingPunct: idx === lastIdx ? trail : "",
          joinPrev: idx > 0,
        });
      }
    }
    return promoteContextualEnPieces(pieces);
  }

  function resolveIdPepet(word) {
    const w = word.toLowerCase();
    if (knownTaling.has(w)) return w;
    for (const pfx of pepetPrefixes) {
      if (w.startsWith(pfx) && w.length > pfx.length + 2) {
        return pfx.replaceAll("e", "ə") + resolveIdPepet(w.slice(pfx.length));
      }
    }
    const chars = [...w];
    const vowelIndices = [];
    for (let i = 0; i < chars.length; i += 1) {
      if ("aeiou".includes(chars[i])) vowelIndices.push(i);
    }
    if (pepetRoots.has(w)) {
      if (vowelIndices.length >= 2) {
        const penult = vowelIndices[vowelIndices.length - 2];
        if (chars[penult] === "e") {
          chars[penult] = "ə";
        } else {
          const firstE = chars.indexOf("e");
          if (firstE !== -1) chars[firstE] = "ə";
        }
      } else if (vowelIndices.length === 1 && chars[vowelIndices[0]] === "e") {
        chars[vowelIndices[0]] = "ə";
      }
      return chars.join("");
    }
    if (vowelIndices.length >= 2 && chars[vowelIndices[vowelIndices.length - 2]] === "e") {
      chars[vowelIndices[vowelIndices.length - 2]] = "ə";
    }
    return chars.join("");
  }

  function wordToIdIpa(word) {
    const wLow = word.toLowerCase();
    if (!wLow) return "";
    if (hasOwn(idOverrides, wLow)) return idOverrides[wLow];

    let wResolved = resolveIdPepet(wLow);
    if (wResolved.length > 2 && wResolved.endsWith("k") && !wResolved.endsWith("kk")) {
      wResolved = `${wResolved.slice(0, -1)}ʔ`;
    }

    const out = [];
    let i = 0;
    const n = wResolved.length;
    while (i < n) {
      if (i + 2 <= n) {
        const pair = wResolved.slice(i, i + 2);
        if (hasOwn(idDigraphs, pair)) {
          out.push(idDigraphs[pair]);
          i += 2;
          continue;
        }
      }
      const ch = wResolved[i];
      out.push(hasOwn(idChars, ch) ? idChars[ch] : ch);
      i += 1;
    }
    return out.join("");
  }

  function enWordLts(word) {
    let w = word.toLowerCase();
    if (!w) return "";

    let suffixIpa = "";
    let matchedSuffix = false;
    for (const [sfx, ipa] of enSuffixRules) {
      if (w.endsWith(sfx) && w.length > sfx.length + 1) {
        w = w.slice(0, -sfx.length);
        suffixIpa = ipa;
        matchedSuffix = true;
        break;
      }
    }
    if (!matchedSuffix) {
      if (w.endsWith("ed") && w.length > 3) {
        w = w.slice(0, -2);
        const last = w[w.length - 1];
        suffixIpa =
          last === "t" || last === "d"
            ? "ɪd"
            : "pkfsx".includes(last)
              ? "t"
              : "d";
      } else if (w.endsWith("es") && w.length > 3 && "sxz".includes(w[w.length - 3])) {
        w = w.slice(0, -2);
        suffixIpa = "ɪz";
      } else if (w.endsWith("s") && w.length > 2 && !w.endsWith("ss")) {
        w = w.slice(0, -1);
        const last = w[w.length - 1];
        suffixIpa = "aeioulmnrvwbdg".includes(last) ? "z" : "s";
      }
    }

    const silentE =
      w.length > 2 &&
      w.endsWith("e") &&
      !"aeiou".includes(w[w.length - 2]) &&
      VOWEL_RE.test(w.slice(0, -1));
    if (silentE) {
      w = w.slice(0, -1);
    }

    const out = [];
    let i = 0;
    const n = w.length;
    while (i < n) {
      if (i + 3 <= n) {
        const tri = w.slice(i, i + 3);
        if (hasOwn(enTrigraphs, tri)) {
          out.push(enTrigraphs[tri]);
          i += 3;
          continue;
        }
      }
      if (i + 2 <= n) {
        const di = w.slice(i, i + 2);
        if (hasOwn(enDigraphs, di)) {
          out.push(enDigraphs[di]);
          i += 2;
          continue;
        }
      }
      const ch = w[i];
      if (ch === "c") {
        out.push(i + 1 < n && "eiy".includes(w[i + 1]) ? "s" : "k");
      } else if (ch === "g") {
        out.push(i + 1 < n && "eiy".includes(w[i + 1]) ? "ʤ" : "ɡ");
      } else if (ch === "y") {
        out.push(i === 0 ? "j" : n <= 3 ? "aɪ" : "i");
      } else if (silentE && i === n - 2) {
        out.push(
          hasOwn(EN_LONG_VOWELS, ch)
            ? EN_LONG_VOWELS[ch]
            : hasOwn(enChars, ch)
              ? enChars[ch]
              : ch,
        );
      } else {
        out.push(hasOwn(enChars, ch) ? enChars[ch] : ch);
      }
      i += 1;
    }
    return out.join("") + suffixIpa;
  }

  function wordToEnIpa(word) {
    const wLow = word.toLowerCase();
    if (!wLow) return "";
    if (hasOwn(enIpaOverrides, wLow)) return enIpaOverrides[wLow];
    if (hasOwn(enCmudict, wLow)) return enCmudict[wLow];
    return enWordLts(wLow);
  }

  function canonicalizeIpa(ipa) {
    let out = ipa.normalize("NFC");
    for (const [src, dst] of digraphAliases) {
      out = out.replaceAll(src, dst);
    }
    for (const [src, dst] of charAliases) {
      out = out.replaceAll(src, dst);
    }
    for (const ch of stripChars) {
      out = out.replaceAll(ch, "");
    }
    return out;
  }

  function convertSegment(text, convertWord) {
    const tokens = text.match(WORD_PUNCT_RE) || [];
    const parts = [];
    for (const tok of tokens) {
      if (PUNCT_TOKEN_RE.test(tok)) {
        parts.push(tok);
      } else {
        const cleaned = tok.replaceAll("'", "");
        if (cleaned) parts.push(convertWord(cleaned));
      }
    }
    return parts.join(" ").replace(TRAILING_PUNCT_SPACE_RE, "$1");
  }

  function tagAcronymWords(expanded) {
    return expanded
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (idAcronymEnCollisions.has(w.toLowerCase()) ? `${idForceMark}${w}` : w))
      .join(" ");
  }

  function markIdAcronymCollisions(text) {
    let t = text.replaceAll(idForceMark, "");
    t = t.replace(TIME_TZ_RE, "$1:$2");
    t = t.replace(DOT_GO_RE, `$1 dot ${idForceMark}go dot aidi`);
    for (const [pattern, repl] of idDomainSuffixRules) {
      t = t.replace(pattern, repl);
    }
    t = t.replace(SLASH_ACRONYM_RE, "$1 ");
    t = t.replace(idAcronymRe, (m) => tagAcronymWords(idAcronymMap[m]));
    t = t.replace(ZERO_VOWEL_ACRONYM_RE, (_, letters) =>
      tagAcronymWords([...letters].map((ch) => idConsonantLetterNames[ch]).join(" ")),
    );
    return t;
  }

  function textToIpa(text, lang = "id") {
    if (lang.toLowerCase().startsWith("en")) {
      const normalized = normalizeForArboG2p(text, lang);
      if (!normalized) return "";
      return canonicalizeIpa(convertSegment(normalized, wordToEnIpa));
    }

    const normalized = normalizeIdText(markIdAcronymCollisions(text), {
      respellLoanwords: false,
    });
    if (!normalized) return "";

    const pieces = tokenizeBilingual(normalized);
    const cleanedPieces = pieces.map((piece) => {
      const forcedId =
        piece.leadingPunct.includes(idForceMark) || piece.text.includes(idForceMark);
      return {
        text: piece.text.replaceAll(idForceMark, ""),
        isEn: forcedId ? false : piece.isEn,
        leadingPunct: piece.leadingPunct.replaceAll(idForceMark, ""),
        trailingPunct: piece.trailingPunct.replaceAll(idForceMark, ""),
        joinPrev: piece.joinPrev,
      };
    });

    const outParts = [];
    const n = cleanedPieces.length;
    for (let idx = 0; idx < n; idx += 1) {
      const p = cleanedPieces[idx];
      const next = idx + 1 < n ? cleanedPieces[idx + 1] : null;
      let coreIpa;
      if (p.isEn) {
        coreIpa = convertSegment(p.text, wordToEnIpa);
      } else if (
        p.joinPrev &&
        idx > 0 &&
        p.text.toLowerCase() === "ng" &&
        cleanedPieces[idx - 1].text.toLowerCase() === "espeak"
      ) {
        coreIpa = " ɛnʤiː";
      } else if (
        next &&
        next.isEn &&
        next.joinPrev &&
        !p.trailingPunct &&
        hasOwn(idPrefixIpa, p.text.toLowerCase())
      ) {
        coreIpa = idPrefixIpa[p.text.toLowerCase()];
      } else {
        coreIpa = convertSegment(p.text, wordToIdIpa);
      }

      const pieceIpa = `${p.leadingPunct}${coreIpa}${p.trailingPunct}`;
      if (!pieceIpa) continue;
      if (outParts.length > 0 && p.joinPrev) {
        outParts[outParts.length - 1] += pieceIpa;
      } else {
        outParts.push(pieceIpa);
      }
    }

    const raw = outParts
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(TRAILING_PUNCT_SPACE_RE, "$1")
      .replace(OPEN_PAREN_SPACE_RE, "$1");
    return canonicalizeIpa(raw);
  }

  function ipaToIds(ipa, strict = false) {
    const canon = canonicalizeIpa(ipa);
    const ids = [];
    for (const ch of canon) {
      if (hasOwn(symbols, ch)) {
        ids.push(symbols[ch]);
      } else if (strict) {
        const hex = ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
        throw new Error(`Unmapped IPA symbol ${JSON.stringify(ch)} (U+${hex}) in ${JSON.stringify(canon)}`);
      }
    }
    return ids;
  }

  function textToInputIds(text, lang = "id", strict = false) {
    const ipa = textToIpa(text, lang);
    const tokenIds = ipaToIds(ipa, strict);
    if (tokenIds.length === 0) return [];
    return [bosId, ...tokenIds, eosId];
  }

  function splitLongWord(word, maxInner, lang) {
    const chunks = [];
    let buf = "";
    for (const ch of word) {
      const candidate = buf + ch;
      if (buf && ipaToIds(textToIpa(candidate, lang)).length > maxInner) {
        chunks.push(buf);
        buf = ch;
      } else {
        buf = candidate;
      }
    }
    if (buf) chunks.push(buf);
    return chunks;
  }

  function packUnits(units, maxInner, lang) {
    const chunks = [];
    let current = "";
    for (const unit of units) {
      const u = unit.trim();
      if (!u) continue;
      const candidate = current ? `${current} ${u}`.trim() : u;
      if (ipaToIds(textToIpa(candidate, lang)).length <= maxInner) {
        current = candidate;
        continue;
      }
      if (current) {
        chunks.push(current);
        current = "";
      }
      if (ipaToIds(textToIpa(u, lang)).length <= maxInner) {
        current = u;
      } else {
        const clauses = u
          .split(CLAUSE_SPLIT_RE)
          .map((c) => c.trim())
          .filter(Boolean);
        if (clauses.length > 1) {
          chunks.push(...packUnits(clauses, maxInner, lang));
        } else {
          const words = u.split(/\s+/).filter(Boolean);
          if (words.length > 1) {
            chunks.push(...packUnits(words, maxInner, lang));
          } else {
            chunks.push(...splitLongWord(u, maxInner, lang));
          }
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  function chunkTextForParadee(text, maxTokens = defaultMaxTokens, lang = "id") {
    if (maxTokens < 3) {
      throw new Error("maxTokens must be >= 3 to accommodate [0, *tokenIds, 0]");
    }
    const clean = text.trim();
    if (!clean) return [];
    const maxInner = maxTokens - 2;
    const sentences = clean
      .split(SENTENCE_SPLIT_RE)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sentences.length === 0) return [];
    return packUnits(sentences, maxInner, lang);
  }

  return {
    normalizeIdLoanwords,
    normalizeIdText,
    normalizeEnText,
    normalizeForArboG2p,
    isEnglishWord,
    splitIdEnAffix,
    promoteContextualEnPieces,
    tokenizeBilingual,
    wordToIdIpa,
    wordToEnIpa,
    canonicalizeIpa,
    textToIpa,
    ipaToIds,
    textToInputIds,
    chunkTextForParadee,
  };
}

let defaultInstance = null;

export function initArboG2p(data, tokenizer) {
  defaultInstance = createArboG2p(data, tokenizer);
  return defaultInstance;
}

function getDefault() {
  if (!defaultInstance) {
    throw new Error("arbo_g2p not initialized. Call initArboG2p(data, tokenizer) first.");
  }
  return defaultInstance;
}

export const normalizeIdLoanwords = (text, opts) => getDefault().normalizeIdLoanwords(text, opts);
export const normalizeIdText = (text, opts) => getDefault().normalizeIdText(text, opts);
export const normalizeEnText = (text) => getDefault().normalizeEnText(text);
export const normalizeForArboG2p = (text, lang = "id") => getDefault().normalizeForArboG2p(text, lang);
export const isEnglishWord = (word) => getDefault().isEnglishWord(word);
export const splitIdEnAffix = (token) => getDefault().splitIdEnAffix(token);
export const promoteContextualEnPieces = (pieces) => getDefault().promoteContextualEnPieces(pieces);
export const tokenizeBilingual = (text) => getDefault().tokenizeBilingual(text);
export const wordToIdIpa = (word) => getDefault().wordToIdIpa(word);
export const wordToEnIpa = (word) => getDefault().wordToEnIpa(word);
export const canonicalizeIpa = (ipa) => getDefault().canonicalizeIpa(ipa);
export const textToIpa = (text, lang = "id") => getDefault().textToIpa(text, lang);
export const ipaToIds = (ipa, strict = false) => getDefault().ipaToIds(ipa, strict);
export const textToInputIds = (text, lang = "id", strict = false) =>
  getDefault().textToInputIds(text, lang, strict);
export const chunkTextForParadee = (text, maxTokens = 512, lang = "id") =>
  getDefault().chunkTextForParadee(text, maxTokens, lang);
