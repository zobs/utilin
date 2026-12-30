export const MAX_NUM_RESULTS = 100;
const SEARCH_LIMIT = 4000;

function createSeededRandom(seed) {
    let state = seed >>> 0;
    return function nextInt(bound) {
        // Mulberry32
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        return Math.floor(r * bound);
    };
}

function compareResults(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (b.message > a.message) return 1;
    if (b.message < a.message) return -1;
    return 0;
}

export class GenericSolverImpl {
    constructor() {
        this.nextInt = createSeededRandom(0);
    }

    solve(start, transitions, model) {
        let currStates = [{ state: start, tokens: [], score: 0 }];
        let nextStates = [];
        // Keep top MAX_NUM_RESULTS unique messages sorted by score desc, message desc
        const bestByMessage = new Map();
        let bestList = [];
        let bestDirty = false;
        let minTopScore = -Infinity;

        const addResult = (message, score) => {
            if (Number.isNaN(score)) return;
            const prev = bestByMessage.get(message);
            if (prev !== undefined && prev >= score) return;
            if (bestByMessage.size >= MAX_NUM_RESULTS && prev === undefined && score < minTopScore) {
                return;
            }
            bestByMessage.set(message, score);
            bestDirty = true;
        };

        const flushBest = () => {
            if (!bestDirty) return;
            bestList = Array.from(bestByMessage, ([message, score]) => ({ message, score }));
            bestList.sort(compareResults);
            if (bestList.length > MAX_NUM_RESULTS) {
                for (let k = MAX_NUM_RESULTS; k < bestList.length; k++) {
                    bestByMessage.delete(bestList[k].message);
                }
                bestList.length = MAX_NUM_RESULTS;
            }
            minTopScore = bestList.length >= MAX_NUM_RESULTS ? bestList[bestList.length - 1].score : -Infinity;
            bestDirty = false;
        };

        for (let i = 0; i < 1000 && currStates.length > 0; i++) {
            const newCurrStates = [];
            const newNextStates = nextStates;
            flushBest();
            const scoreThreshold = Math.max(this.approxScoreThreshold(currStates), minTopScore);

            for (let s = 0; s < currStates.length; s++) {
                const fullState = currStates[s];
                if (fullState.score < scoreThreshold) continue;

                const priorProbabilities = model.getProbabilities(fullState.tokens);
                const stateTokens = fullState.tokens;
                const stateScore = fullState.score;

                transitions(fullState.state, (nextState, posteriorProbabilities) => {
                    if (posteriorProbabilities === null) {
                        if (nextState !== null) {
                            newCurrStates.push({ state: nextState, tokens: stateTokens, score: stateScore });
                        } else {
                            addResult(model.toMessage(stateTokens), stateScore);
                        }
                        return;
                    }
                    for (let j = 0; j < priorProbabilities.length; j++) {
                        const probability = priorProbabilities[j] * posteriorProbabilities[j];
                        if (probability === 0) continue;
                        const newTokens = stateTokens.slice();
                        newTokens.push(j);
                        const newScore = stateScore + Math.log(probability) + 2;
                        if (nextState !== null) {
                            newNextStates.push({ state: nextState, tokens: newTokens, score: newScore });
                        } else {
                            addResult(model.toMessage(newTokens), newScore);
                        }
                    }
                });
            }

            currStates = newCurrStates;
            if (currStates.length === 0 || nextStates.length > 1_000_000) {
                currStates = nextStates;
                nextStates = [];
            }
        }

        flushBest();
        return bestList;
    }

    approxScoreThreshold(states) {
        const len = states.length;
        if (len < SEARCH_LIMIT) return -Infinity;
        const samples = new Float64Array(SEARCH_LIMIT);
        for (let i = 0; i < SEARCH_LIMIT; i++) {
            samples[i] = states[this.nextInt(len)].score;
        }
        samples.sort();
        const idx = Math.floor(SEARCH_LIMIT - Math.floor((SEARCH_LIMIT * SEARCH_LIMIT) / len));
        return samples[Math.max(0, Math.min(SEARCH_LIMIT - 1, idx))];
    }
}
