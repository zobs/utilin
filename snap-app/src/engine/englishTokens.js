export const NUM_LETTERS = 26;

const IS = new Array(NUM_LETTERS);
const PROBABLY = new Array(NUM_LETTERS);
const WILDCARD = new Float64Array(NUM_LETTERS + 1);
const WORD_DELIMITER = new Float64Array(NUM_LETTERS + 1);

for (let i = 0; i < NUM_LETTERS; i++) {
    const isArr = new Float64Array(NUM_LETTERS + 1);
    isArr[i + 1] = 1;
    IS[i] = isArr;

    const probArr = new Float64Array(NUM_LETTERS + 1);
    probArr[i + 1] = 0.8;
    const otherProb = 0.2 / (NUM_LETTERS - 1);
    for (let j = 0; j < NUM_LETTERS; j++) {
        if (j !== i) {
            probArr[j + 1] = otherProb;
        }
    }
    PROBABLY[i] = probArr;

    WILDCARD[i + 1] = 1 / NUM_LETTERS;
}
WORD_DELIMITER[0] = 1;

export function tokenIs(ch) {
    return IS[ch.charCodeAt(0) - 65];
}

export function tokenProbably(ch) {
    return PROBABLY[ch.charCodeAt(0) - 65];
}

export function tokenWildcard() {
    return WILDCARD;
}

export function tokenWordDelimiter() {
    return WORD_DELIMITER;
}
