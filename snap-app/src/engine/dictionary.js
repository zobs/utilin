export const BIWORD_FREQUENCY_MULTIPLIER = 10000;

function lowerBound(arr, target) {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (arr[mid] < target) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    return lo;
}

/**
 * Sorted dictionary backed by parallel arrays (words sorted lexicographically + Float64Array frequencies)
 * for low memory overhead and fast binary-search prefix scans.
 */
export class EnglishDictionary {
    constructor(words, freqs, wordFreqMap, biwords) {
        this.words = words;
        this.freqs = freqs;
        this.wordFreqMap = wordFreqMap;
        this.biwords = biwords;
    }

    static fromTexts(count1wText, count2wText) {
        const singleEntries = [];
        const lines1 = count1wText.split(/\r?\n/);
        for (let i = 0; i < lines1.length; i++) {
            const line = lines1[i];
            if (!line) continue;
            const tab = line.indexOf('\t');
            if (tab === -1) {
                const parts = line.trim().split(/\s+/);
                if (parts.length >= 2) {
                    singleEntries.push([parts[0].toUpperCase(), Number(parts[1])]);
                }
            } else {
                const word = line.slice(0, tab).toUpperCase();
                const freq = Number(line.slice(tab + 1));
                singleEntries.push([word, freq]);
            }
        }

        // Deduplicate (last value wins, matching Java TreeMap.put) and sort lexicographically
        const dedup = new Map();
        for (let i = 0; i < singleEntries.length; i++) {
            dedup.set(singleEntries[i][0], singleEntries[i][1]);
        }
        const words = Array.from(dedup.keys()).sort();
        const freqs = new Float64Array(words.length);
        for (let i = 0; i < words.length; i++) {
            freqs[i] = dedup.get(words[i]);
        }

        // Parse biwords: "word1 word2\tfreq"
        const rawBiwords = new Map();
        const lines2 = count2wText.split(/\r?\n/);
        for (let i = 0; i < lines2.length; i++) {
            const line = lines2[i];
            if (!line) continue;
            const tab = line.indexOf('\t');
            let w1, w2, freq;
            if (tab !== -1) {
                const space = line.indexOf(' ');
                if (space === -1 || space > tab) continue;
                w1 = line.slice(0, space).toUpperCase();
                w2 = line.slice(space + 1, tab).toUpperCase();
                freq = Number(line.slice(tab + 1)) * BIWORD_FREQUENCY_MULTIPLIER;
            } else {
                const parts = line.trim().split(/\s+/);
                if (parts.length < 3) continue;
                w1 = parts[0].toUpperCase();
                w2 = parts[1].toUpperCase();
                freq = Number(parts[2]) * BIWORD_FREQUENCY_MULTIPLIER;
            }
            let inner = rawBiwords.get(w1);
            if (!inner) {
                inner = new Map();
                rawBiwords.set(w1, inner);
            }
            inner.set(w2, freq);
        }

        const biwords = new Map();
        for (const [w1, inner] of rawBiwords) {
            const bWords = Array.from(inner.keys()).sort();
            const bFreqs = new Float64Array(bWords.length);
            for (let i = 0; i < bWords.length; i++) {
                bFreqs[i] = inner.get(bWords[i]);
            }
            biwords.set(w1, { words: bWords, freqs: bFreqs });
        }

        return new EnglishDictionary(words, freqs, dedup, biwords);
    }

    getFrequency(word) {
        return this.wordFreqMap.get(word) || 0;
    }

    forEachWithPrefix(prefix, callback) {
        const words = this.words;
        const freqs = this.freqs;
        const start = lowerBound(words, prefix);
        for (let i = start; i < words.length; i++) {
            const w = words[i];
            if (!w.startsWith(prefix)) break;
            callback(w, freqs[i]);
        }
    }

    forEachBiwordWithPrefix(prevWord, prefix, callback) {
        const entry = this.biwords.get(prevWord);
        if (!entry) return;
        const { words, freqs } = entry;
        const start = lowerBound(words, prefix);
        for (let i = start; i < words.length; i++) {
            const w = words[i];
            if (!w.startsWith(prefix)) break;
            callback(w, freqs[i]);
        }
    }
}

export class CustomDictionary {
    constructor(rawWords) {
        const dedup = new Map();
        for (const word of rawWords) {
            const cleaned = word.toUpperCase().replace(/[^A-Z]+/g, '');
            if (cleaned.length > 0) {
                dedup.set(cleaned, 1);
            }
        }
        this.words = Array.from(dedup.keys()).sort();
        this.wordFreqMap = dedup;
    }

    getFrequency(word) {
        return this.wordFreqMap.get(word) || 0;
    }
}
