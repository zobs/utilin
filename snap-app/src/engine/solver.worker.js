/* eslint-disable no-restricted-globals */
import { EnglishDictionary } from './dictionary.js';
import { EnglishModel } from './englishModel.js';
import { PregexSolver, solvePregexRequest } from './pregexSolver.js';
import { WordSearchSolver, findWordsRequest, solveWordSearchRequest } from './wordSearchSolver.js';

let initPromise = null;
let dictionary = null;
let wordSearchSolver = null;
let pregexSolver = null;

function ensureInitialized(baseUrl) {
    if (!initPromise) {
        const prefix = (baseUrl || '').replace(/\/+$/, '');
        initPromise = Promise.all([
            fetch(`${prefix}/data/count_1w.txt`).then(r => {
                if (!r.ok) throw new Error(`Failed to load count_1w.txt (HTTP ${r.status})`);
                return r.text();
            }),
            fetch(`${prefix}/data/count_2w.txt`).then(r => {
                if (!r.ok) throw new Error(`Failed to load count_2w.txt (HTTP ${r.status})`);
                return r.text();
            }),
        ]).then(([text1w, text2w]) => {
            dictionary = EnglishDictionary.fromTexts(text1w, text2w);
            wordSearchSolver = new WordSearchSolver();
            pregexSolver = new PregexSolver(new EnglishModel(dictionary));
        }).catch(err => {
            initPromise = null;
            throw err;
        });
    }
    return initPromise;
}

self.onmessage = async (event) => {
    const { id, type, baseUrl, path, body } = event.data;
    try {
        if (type === 'warmup') {
            await ensureInitialized(baseUrl);
            self.postMessage({ id, ok: true, data: { ready: true } });
            return;
        }

        await ensureInitialized(baseUrl);

        let data;
        if (path === '/words/find') {
            data = findWordsRequest(dictionary, body);
        } else if (path === '/words/search') {
            data = solveWordSearchRequest(wordSearchSolver, dictionary, body);
        } else if (path === '/words/pregex') {
            data = solvePregexRequest(pregexSolver, body);
        } else {
            throw new Error(`Unknown endpoint: ${path}`);
        }

        self.postMessage({ id, ok: true, data });
    } catch (err) {
        self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
    }
};
