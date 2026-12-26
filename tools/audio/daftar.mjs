// Daftar semua ucapan: node tools/audio/daftar.mjs > daftar.json
import { allAudioKeys } from '../../shared/curriculum.js'; import { WAWA_KEYS, audioFile, groupOf, spoken } from '../../shared/keys.js';
const o = (k, voices) => ({ key:k, group:groupOf(k), file:audioFile(k), text:spoken(k), voices }); console.log(JSON.stringify([...allAudioKeys().map(k => o(k, ['lala', 'bimo'])), ...WAWA_KEYS.map(k => o(k, ['wawa']))]));
