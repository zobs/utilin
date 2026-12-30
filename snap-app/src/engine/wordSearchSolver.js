import { ExactTrie, NO_NODE, START_NODE } from './englishTrie.js';
import { CustomDictionary, EnglishDictionary } from './dictionary.js';
import { cleanAlpha, isSubsequence, levenshteinDistance, sorted } from './stringUtil.js';

const NUM_LETTERS = 26;
const SEARCH_STEP_LIMIT = 10_000_000;

export class WordSearchSolver {
    constructor() {
        this.cachedEnglishTrie = null;
        this.cachedEnglishDict = null;
    }

    getTrie(dictionary) {
        if (dictionary instanceof EnglishDictionary) {
            if (this.cachedEnglishDict !== dictionary) {
                this.cachedEnglishTrie = ExactTrie.of(dictionary.words);
                this.cachedEnglishDict = dictionary;
            }
            return this.cachedEnglishTrie;
        }
        return ExactTrie.of(dictionary.words);
    }

    /**
     * @param {string[]} gridRows
     * @param {EnglishDictionary|CustomDictionary} dictionary
     * @param {boolean} boggle
     * @param {number[]} minLengths minLengths[d] = minimum word length for Levenshtein distance d
     */
    find(gridRows, dictionary, boggle, minLengths) {
        const height = gridRows.length;
        const grid = new Array(height);
        let maxWidth = 0;
        for (let y = 0; y < height; y++) {
            const row = gridRows[y].toUpperCase();
            if (row.length > maxWidth) maxWidth = row.length;
            const codes = new Int32Array(row.length);
            for (let x = 0; x < row.length; x++) {
                const c = row.charCodeAt(x) - 65;
                codes[x] = (c >= 0 && c < NUM_LETTERS) ? c : -1;
            }
            grid[y] = codes;
        }

        const trie = this.getTrie(dictionary);
        const maxEdits = minLengths.length - 1;
        const visited = new Uint8Array(height * Math.max(1, maxWidth));
        const stride = Math.max(1, maxWidth);

        const pathX = [];
        const pathY = [];
        const chars = [];
        const results = [];
        let remainingSteps = SEARCH_STEP_LIMIT;

        // Deduplication helper for states packed as (node << 1) | edits (supports maxEdits <= 1)
        const addState = (list, seen, node, edits) => {
            const key = node * 2 + edits;
            if (!seen.has(key)) {
                seen.add(key);
                list.push(key);
            }
        };

        // Expand epsilon transitions (deletion of a letter in the dictionary word) when edits === 0 < maxEdits
        const expandEpsilon = (list, seen) => {
            if (maxEdits === 0) return;
            const baseLen = list.length;
            for (let i = 0; i < baseLen; i++) {
                const key = list[i];
                if ((key & 1) !== 0) continue; // already used 1 edit
                const node = key >>> 1;
                let mask = trie.childMask[node];
                const baseOffset = node * NUM_LETTERS;
                while (mask !== 0) {
                    const bit = mask & -mask;
                    const letter = 31 - Math.clz32(bit);
                    addState(list, seen, trie.children[baseOffset + letter], 1);
                    mask ^= bit;
                }
            }
        };

        // Initial trie positions: (START_NODE, 0) plus its 1-edit epsilon children if fuzzy
        const initPositions = [START_NODE * 2];
        if (maxEdits > 0) {
            const initSeen = new Set(initPositions);
            expandEpsilon(initPositions, initSeen);
        }

        const advancePositions = (prevPositions, letter) => {
            const next = [];
            if (maxEdits === 0) {
                for (let i = 0; i < prevPositions.length; i++) {
                    const node = prevPositions[i] >>> 1;
                    const child = trie.getChild(node, letter);
                    if (child !== NO_NODE) {
                        next.push(child * 2);
                    }
                }
                return next;
            }

            const seen = new Set();
            for (let i = 0; i < prevPositions.length; i++) {
                const key = prevPositions[i];
                const node = key >>> 1;
                const edits = key & 1;

                // 1. Exact character match
                const matchChild = trie.getChild(node, letter);
                if (matchChild !== NO_NODE) {
                    addState(next, seen, matchChild, edits);
                }

                if (edits === 0) {
                    // 2. Insertion in grid (consume grid letter, stay at same trie node)
                    addState(next, seen, node, 1);

                    // 3. Substitution (grid letter replaces a different trie edge)
                    let mask = trie.childMask[node];
                    const baseOffset = node * NUM_LETTERS;
                    while (mask !== 0) {
                        const bit = mask & -mask;
                        const k = 31 - Math.clz32(bit);
                        if (k !== letter) {
                            addState(next, seen, trie.children[baseOffset + k], 1);
                        }
                        mask ^= bit;
                    }
                }
            }

            // 4. Deletion in grid (skip 1 trie letter after advancing)
            expandEpsilon(next, seen);
            return next;
        };

        const checkResults = (positions) => {
            if (chars.length === 0) return;
            const currentStr = String.fromCharCode(...chars);
            let emittedWords = null;
            for (let i = 0; i < positions.length; i++) {
                const node = positions[i] >>> 1;
                const word = trie.getWord(node);
                if (word === undefined) continue;
                if (emittedWords !== null && emittedWords.has(word)) continue;

                const d = maxEdits === 0 ? 0 : levenshteinDistance(word, currentStr);
                if (d <= maxEdits && word.length >= minLengths[d]) {
                    if (emittedWords === null) emittedWords = new Set();
                    emittedWords.add(word);
                    const path = new Array(pathX.length);
                    for (let k = 0; k < pathX.length; k++) {
                        path[k] = { x: pathX[k], y: pathY[k] };
                    }
                    results.push({ path, word, levenshteinDistance: d });
                }
            }
        };

        const visitCell = (x, y, positions, dx, dy) => {
            if (remainingSteps === 0) return;
            remainingSteps--;

            checkResults(positions);

            if (boggle) {
                for (let ndy = -1; ndy <= 1; ndy++) {
                    const ny = y + ndy;
                    if (ny < 0 || ny >= height) continue;
                    const row = grid[ny];
                    for (let ndx = -1; ndx <= 1; ndx++) {
                        if (ndx === 0 && ndy === 0) continue;
                        const nx = x + ndx;
                        if (nx < 0 || nx >= row.length) continue;
                        const vIdx = ny * stride + nx;
                        if (visited[vIdx]) continue;
                        const letter = row[nx];
                        if (letter < 0) continue;

                        const nextPositions = advancePositions(positions, letter);
                        if (nextPositions.length === 0) continue;

                        visited[vIdx] = 1;
                        pathX.push(nx);
                        pathY.push(ny);
                        chars.push(letter + 65);

                        visitCell(nx, ny, nextPositions, 0, 0);

                        pathX.pop();
                        pathY.pop();
                        chars.pop();
                        visited[vIdx] = 0;
                        if (remainingSteps === 0) return;
                    }
                }
            } else if (dx === 0 && dy === 0) {
                // Straight mode: second step picks one of 8 directions
                for (let ndy = -1; ndy <= 1; ndy++) {
                    const ny = y + ndy;
                    if (ny < 0 || ny >= height) continue;
                    const row = grid[ny];
                    for (let ndx = -1; ndx <= 1; ndx++) {
                        if (ndx === 0 && ndy === 0) continue;
                        const nx = x + ndx;
                        if (nx < 0 || nx >= row.length) continue;
                        const vIdx = ny * stride + nx;
                        if (visited[vIdx]) continue;
                        const letter = row[nx];
                        if (letter < 0) continue;

                        const nextPositions = advancePositions(positions, letter);
                        if (nextPositions.length === 0) continue;

                        visited[vIdx] = 1;
                        pathX.push(nx);
                        pathY.push(ny);
                        chars.push(letter + 65);

                        visitCell(nx, ny, nextPositions, ndx, ndy);

                        pathX.pop();
                        pathY.pop();
                        chars.pop();
                        visited[vIdx] = 0;
                        if (remainingSteps === 0) return;
                    }
                }
            } else {
                // Straight mode: continue in fixed (dx, dy) direction
                const nx = x + dx;
                const ny = y + dy;
                if (ny >= 0 && ny < height && nx >= 0 && nx < grid[ny].length) {
                    const vIdx = ny * stride + nx;
                    if (!visited[vIdx]) {
                        const letter = grid[ny][nx];
                        if (letter >= 0) {
                            const nextPositions = advancePositions(positions, letter);
                            if (nextPositions.length > 0) {
                                visited[vIdx] = 1;
                                pathX.push(nx);
                                pathY.push(ny);
                                chars.push(letter + 65);

                                visitCell(nx, ny, nextPositions, dx, dy);

                                pathX.pop();
                                pathY.pop();
                                chars.pop();
                                visited[vIdx] = 0;
                            }
                        }
                    }
                }
            }
        };

        // Start from every cell in the grid
        remainingSteps--; // matches root step in Java
        for (let y = 0; y < height && remainingSteps > 0; y++) {
            const row = grid[y];
            for (let x = 0; x < row.length && remainingSteps > 0; x++) {
                const letter = row[x];
                if (letter < 0) continue;
                const nextPositions = advancePositions(initPositions, letter);
                if (nextPositions.length === 0) continue;

                const vIdx = y * stride + x;
                visited[vIdx] = 1;
                pathX.push(x);
                pathY.push(y);
                chars.push(letter + 65);

                visitCell(x, y, nextPositions, 0, 0);

                pathX.pop();
                pathY.pop();
                chars.pop();
                visited[vIdx] = 0;
            }
        }

        // Sort matching Java's exact scoring formula
        results.sort((a, b) => {
            const scoreA = dictionary.getFrequency(a.word) * Math.pow(NUM_LETTERS, a.word.length - 2 * a.levenshteinDistance);
            const scoreB = dictionary.getFrequency(b.word) * Math.pow(NUM_LETTERS, b.word.length - 2 * b.levenshteinDistance);
            return scoreB - scoreA;
        });

        // Deduplicate overlapping paths for the same word (symmetric difference <= 3) and cap at 200
        const filteredResults = [];
        const filteredPathSets = [];
        for (let i = 0; i < results.length; i++) {
            const res = results[i];
            const pathSet = new Set(res.path.map(p => p.y * stride + p.x));
            let duplicate = false;
            for (let j = 0; j < filteredResults.length; j++) {
                if (filteredResults[j].word !== res.word) continue;
                const otherSet = filteredPathSets[j];
                let symDiff = 0;
                for (const p of pathSet) {
                    if (!otherSet.has(p)) symDiff++;
                }
                for (const p of otherSet) {
                    if (!pathSet.has(p)) symDiff++;
                }
                if (symDiff <= 3) {
                    duplicate = true;
                    break;
                }
            }
            if (!duplicate) {
                filteredResults.push(res);
                filteredPathSets.push(pathSet);
                if (filteredResults.length === 200) break;
            }
        }

        return { results: filteredResults, hitLimit: remainingSteps === 0 };
    }
}

export function solveWordSearchRequest(solver, englishDictionary, request) {
    const wordBank = request.wordBank || [];
    let wordLengths;
    if (wordBank.length > 0) {
        wordLengths = request.fuzzy ? [0, 0] : [0];
    } else if (request.boggle) {
        wordLengths = request.fuzzy ? [5, 7] : [5];
    } else {
        wordLengths = request.fuzzy ? [3, 5] : [3];
    }

    const dictionary = wordBank.length === 0 ? englishDictionary : new CustomDictionary(wordBank);
    return solver.find(request.grid || [], dictionary, Boolean(request.boggle), wordLengths);
}

export function findWordsRequest(dictionary, request) {
    const minLength = request.minLength ?? null;
    const maxLength = request.maxLength ?? null;
    const minFreq = request.minFreq ?? null;
    const regex = request.regex ? new RegExp('^(?:' + request.regex.toUpperCase() + ')$') : null;
    const containsSubsequence = request.containsSubsequence ? cleanAlpha(request.containsSubsequence) : null;
    const containedSubsequence = request.containedSubsequence ? cleanAlpha(request.containedSubsequence) : null;
    const contains = request.contains ? sorted(cleanAlpha(request.contains)) : null;
    const contained = request.contained ? sorted(cleanAlpha(request.contained)) : null;

    const words = [];
    const allWords = dictionary.words;
    const allFreqs = dictionary.freqs;
    for (let i = 0; i < allWords.length; i++) {
        const word = allWords[i];
        if (minLength !== null && word.length < minLength) continue;
        if (maxLength !== null && word.length > maxLength) continue;
        if (minFreq !== null && allFreqs[i] < minFreq) continue;
        if (regex !== null && !regex.test(word)) continue;
        if (containsSubsequence !== null && !isSubsequence(word, containsSubsequence)) continue;
        if (containedSubsequence !== null && !isSubsequence(containedSubsequence, word)) continue;
        if (contains !== null && !isSubsequence(sorted(word), contains)) continue;
        if (contained !== null && !isSubsequence(contained, sorted(word))) continue;
        words.push(word);
        if (words.length === 100) break;
    }
    return { words };
}
