export function isSubsequence(outer, inner) {
    let index = 0;
    for (let i = 0; i < inner.length; i++) {
        index = outer.indexOf(inner[i], index) + 1;
        if (index === 0) {
            return false;
        }
    }
    return true;
}

export function sorted(str) {
    return str.split('').sort().join('');
}

export function levenshteinDistance(a, b) {
    const bLen = b.length;
    const costs = new Int32Array(bLen + 1);
    for (let j = 0; j <= bLen; j++) {
        costs[j] = j;
    }
    for (let i = 1; i <= a.length; i++) {
        costs[0] = i;
        let nw = i - 1;
        const ac = a.charCodeAt(i - 1);
        for (let j = 1; j <= bLen; j++) {
            const cj = Math.min(
                1 + Math.min(costs[j], costs[j - 1]),
                ac === b.charCodeAt(j - 1) ? nw : nw + 1
            );
            nw = costs[j];
            costs[j] = cj;
        }
    }
    return costs[bLen];
}

export function cleanAlpha(s) {
    return s.toUpperCase().replace(/[^A-Z]/g, '');
}
