import { NUM_LETTERS } from './englishTokens.js';

const CACHE_MAX_SIZE = 100_000;

function cacheSet(map, key, value) {
    if (map.size >= CACHE_MAX_SIZE) {
        // Evict oldest entry (Map preserves insertion order)
        const firstKey = map.keys().next().value;
        map.delete(firstKey);
    }
    map.set(key, value);
}

export class EnglishModel {
    constructor(dictionary) {
        this.dictionary = dictionary;
        this.nextLetterFrequenciesCache = new Map();
        this.singlePrefixFrequenciesCache = new Map();
    }

    getProbabilities(tokens) {
        const lastIndex = tokens.lastIndexOf(0);
        const prefix = this.toMessageSlice(tokens, lastIndex + 1, tokens.length);
        let prevWord = null;
        if (lastIndex !== -1) {
            const prevSpace = lastIndex > 0 ? tokens.lastIndexOf(0, lastIndex - 1) : -1;
            prevWord = this.toMessageSlice(tokens, prevSpace + 1, lastIndex);
        }

        const cacheKey = prevWord === null ? ('\0' + prefix) : (prevWord + '|' + prefix);
        let cached = this.nextLetterFrequenciesCache.get(cacheKey);
        if (cached !== undefined) {
            return cached;
        }

        const baseFreqs = this.getCachedFrequencies(prefix);
        const frequencies = new Float64Array(baseFreqs);

        // Bias toward words that appear in the bi-word list after the previous word
        if (prevWord !== null) {
            const prefixLen = prefix.length;
            this.dictionary.forEachBiwordWithPrefix(prevWord, prefix, (word, frequency) => {
                if (word.length === prefixLen) {
                    frequencies[0] += frequency;
                } else {
                    const idx = word.charCodeAt(prefixLen) - 64;
                    if (idx >= 1 && idx <= NUM_LETTERS) {
                        frequencies[idx] += frequency;
                    }
                }
            });
        }

        let totalProb = 0;
        for (let i = 0; i < frequencies.length; i++) {
            totalProb += frequencies[i];
        }
        if (totalProb > 0) {
            const invTotal = 1 / totalProb;
            for (let i = 0; i < frequencies.length; i++) {
                frequencies[i] *= invTotal;
            }
        }

        cacheSet(this.nextLetterFrequenciesCache, cacheKey, frequencies);
        return frequencies;
    }

    toMessage(tokens) {
        return this.toMessageSlice(tokens, 0, tokens.length);
    }

    toMessageSlice(tokens, start, end) {
        let actualEnd = end;
        if (actualEnd > start && tokens[actualEnd - 1] === 0) {
            actualEnd--;
        }
        if (actualEnd <= start) return '';
        let out = '';
        for (let i = start; i < actualEnd; i++) {
            const t = tokens[i];
            out += t === 0 ? ' ' : String.fromCharCode(t + 64);
        }
        return out;
    }

    getCachedFrequencies(prefix) {
        let cached = this.singlePrefixFrequenciesCache.get(prefix);
        if (cached !== undefined) {
            return cached;
        }
        const frequencies = new Float64Array(NUM_LETTERS + 1);
        const prefixLen = prefix.length;
        this.dictionary.forEachWithPrefix(prefix, (word, frequency) => {
            if (word.length === prefixLen) {
                frequencies[0] += frequency;
            } else {
                const idx = word.charCodeAt(prefixLen) - 64;
                if (idx >= 1 && idx <= NUM_LETTERS) {
                    frequencies[idx] += frequency;
                }
            }
        });
        cacheSet(this.singlePrefixFrequenciesCache, prefix, frequencies);
        return frequencies;
    }
}
