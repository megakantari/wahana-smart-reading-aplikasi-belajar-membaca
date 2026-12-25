import { allAudioKeys } from '../shared/curriculum.js'; import { audioFile, spoken } from '../shared/keys.js';
console.log(JSON.stringify(allAudioKeys().map(k => ({ key:k, file:audioFile(k), text:spoken(k) }))));
