import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import { EnglishDictionary } from './dictionary.js';
import { EnglishModel } from './englishModel.js';
import { tokenIs, tokenWildcard, tokenWordDelimiter } from './englishTokens.js';
import { GenericSolverImpl } from './genericSolver.js';
import { PregexSolver } from './pregexSolver.js';
import { isSubsequence, levenshteinDistance, sorted } from './stringUtil.js';
import { WordSearchSolver, findWordsRequest, solveWordSearchRequest } from './wordSearchSolver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../public/data');

const tLoadStart = performance.now();
const text1w = fs.readFileSync(path.join(dataDir, 'count_1w.txt'), 'utf8');
const text2w = fs.readFileSync(path.join(dataDir, 'count_2w.txt'), 'utf8');
const dictionary = EnglishDictionary.fromTexts(text1w, text2w);
const tLoadMs = performance.now() - tLoadStart;

const model = new EnglishModel(dictionary);
const pregexSolver = new PregexSolver(model);
const wsSolver = new WordSearchSolver();

let passed = 0;
let failed = 0;

function test(name, fn) {
    const t0 = performance.now();
    try {
        fn();
        const ms = (performance.now() - t0).toFixed(1);
        console.log(`  PASS  ${name} (${ms} ms)`);
        passed++;
    } catch (err) {
        const ms = (performance.now() - t0).toFixed(1);
        console.error(`  FAIL  ${name} (${ms} ms): ${err.message}`);
        failed++;
    }
}

console.log(`Loaded dictionary (${dictionary.words.length} words, ${dictionary.biwords.size} biword prefixes) in ${tLoadMs.toFixed(0)} ms`);
console.log(`Heap after dictionary load: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)} MB\n`);

console.log('--- StringUtil & FindWords ---');
test('isSubsequence', () => {
    assert.equal(isSubsequence('', ''), true);
    assert.equal(isSubsequence('snake', 'sake'), true);
    assert.equal(isSubsequence('abracadabra', 'aaaaa'), true);
    assert.equal(isSubsequence('abcabc', 'cba'), false);
    assert.equal(isSubsequence('double', 'oo'), false);
});

test('sorted & levenshteinDistance', () => {
    assert.equal(sorted('cdba'), 'abcd');
    assert.equal(sorted('aB'), 'Ba');
    assert.equal(levenshteinDistance('FUZZY', 'FUXZY'), 1);
    assert.equal(levenshteinDistance('FUZZY', 'FUZY'), 1);
    assert.equal(levenshteinDistance('FUZZY', 'FUZZXY'), 1);
});

test('findWords P.ZZ.E.', () => {
    const { words } = findWordsRequest(dictionary, { minLength: 7, maxLength: 7, regex: 'P.ZZ.E.' });
    assert.deepEqual(words, ['PUZZLED', 'PUZZLER', 'PUZZLES']);
});

console.log('\n--- WordSearchSolverTest ---');
test('findStraight', () => {
    const res = wsSolver.find(['ABC', 'DEF', 'GHI'], dictionary, false, [3]).results.map(r => r.word);
    assert.ok(res.includes('FED'), 'expected FED');
    assert.ok(!res.includes('BEG'), 'did not expect BEG');
});

test('findBoggle', () => {
    const res = wsSolver.find(['ABC', 'DEF', 'GHI'], dictionary, true, [3]).results.map(r => r.word);
    assert.ok(res.includes('FED'), 'expected FED');
    assert.ok(res.includes('BEG'), 'expected BEG');
});

test('findFuzzy (substitution FUXZY -> FUZZY)', () => {
    const res = wsSolver.find(['AFB', 'CUD', 'EXF', 'GZH', 'IYJ'], dictionary, false, [3, 5]).results.map(r => r.word);
    assert.ok(res.includes('FUZZY'), 'expected FUZZY');
});

test('findFuzzy (deletion & insertion)', () => {
    const delRes = wsSolver.find(['PUZLE'], dictionary, false, [3, 5]).results.map(r => r.word);
    assert.ok(delRes.includes('PUZZLE'), 'expected PUZZLE via deletion');
    const insRes = wsSolver.find(['PUZZXLE'], dictionary, false, [3, 5]).results.map(r => r.word);
    assert.ok(insRes.includes('PUZZLE'), 'expected PUZZLE via insertion');
});

test('findNotAlpha', () => {
    const res = wsSolver.find(['ALPHA#'], dictionary, false, [5]).results.map(r => r.word);
    assert.ok(res.includes('ALPHA'), 'expected ALPHA');
});

test('demo 13x13 straight word search', () => {
    const grid = [
        'OHQRECTANGLEP', 'DVQIMHESQWRAK', 'ICAVULQNTHRKO', 'OPXLQUOROAINN',
        'ZNPPAGIMLCHYO', 'ERURAABLHREDG', 'PYETNUEZEFXSA', 'AICGSLCDEHAPT',
        'ROLPOINYBEGHN', 'TELGRIPHUIOEE', 'SURCLATYCONRP', 'GALYLMECRJAEK',
        'MECZHFDIMARYP',
    ];
    const { results } = solveWordSearchRequest(wsSolver, dictionary, { grid, wordBank: [], boggle: false, fuzzy: false });
    const words = results.map(r => r.word);
    assert.ok(words.includes('RECTANGLE'), 'expected RECTANGLE');
    assert.ok(words.includes('PYRAMID'), 'expected PYRAMID');
});

test('demo 20x20 Mario Kart boggle + word bank', () => {
    const grid = [
        'MENIMDLORAIREIMMUSKD', 'WALUIGIGSOPAWTAADALH', 'TERRNAEEWATOELRETTEC',
        'ROIRODRIBYSFORIPOMEA', 'ANDILETTOPEACROFEINE', 'CDRTPAMYWOCLHGTUEAHB',
        'EANILASORSACLASATOCP', 'WDFLSERYORNDORSSPEAH', 'AYBOWSACTTOLVDENEOCB',
        'PSRESSFFLEDAEKPIPOOO', 'YSIADSEIOTESLSDGPIPK', 'CROGDTONHFSONBNITOIU',
        'ASTLAFSIOSETROMURGTC', 'LIPEOSQOOBOTKEPLDAMR', 'ESEDSTUORRYYEFSDVIGI',
        'RINRERAIDTERERNWVSYC', 'TOADAIOCOKTGDSASOCNI', 'HOSIUCTMNCKMOULTEBRE',
        'RILLSEEOUSDLKINGBOOH', 'DRREOTDTMALENRITAINS',
    ];
    const wordBank = [
        'LUIGICIRCUIT', 'MARIOCIRCUIT', 'DAISYCIRCUIT', 'DRYDRYRUINS',
        'MOOMOOMEADOWS', 'COCONUTMALL', 'KOOPACAPE', 'MOONVIEWHIGHWAY',
        'MUSHROOMGORGE', 'DKSUMMIT', 'MAPLETREEWAY', 'BOWSERSCASTLE',
        'TOADSFACTORY', 'WARIOSGOLDMINE', 'GRUMBLEVOLCANO', 'RAINBOWROAD',
    ];
    const { results } = solveWordSearchRequest(wsSolver, dictionary, { grid, wordBank, boggle: true, fuzzy: false });
    assert.ok(results.length >= 10, `expected >= 10 matches, got ${results.length}`);
});

test('fuzzy boggle 4x4', () => {
    const { results } = solveWordSearchRequest(wsSolver, dictionary, {
        grid: ['PUZL', 'ABCD', 'EFGH', 'IJKL'],
        wordBank: [],
        boggle: true,
        fuzzy: true,
    });
    assert.ok(results.length > 0, 'expected fuzzy boggle results');
});

console.log('\n--- GenericSolverTest ---');
test('generic anagram', () => {
    const s = 'AADDDEGILNNOORRRRUU';
    const results = new GenericSolverImpl().solve(
        0,
        (state, emit) => {
            let bits = 0;
            for (let i = 0; i < s.length; i++) {
                if ((state & (1 << i)) !== 0) {
                    bits++;
                } else {
                    const c = s[i];
                    if (i > 0 && s[i - 1] === c && (state & (1 << (i - 1))) === 0) continue;
                    emit(state | (1 << i), tokenIs(c));
                }
            }
            emit(bits === s.length ? null : state, tokenWordDelimiter());
        },
        model
    );
    assert.deepEqual(results[0].message.split(' ').sort(), ['RAILROAD', 'UNDERGROUND']);
});

test('generic wordsearch JAIL', () => {
    const points = [
        { x: 0, y: 0, probs: tokenIs('J') },
        { x: 0, y: 1, probs: tokenIs('A') },
        { x: 1, y: 0, probs: tokenWildcard() },
        { x: 1, y: 1, probs: tokenIs('I') },
    ];
    const results = new GenericSolverImpl().solve(
        { mask: 0, curr: -1 },
        (state, emit) => {
            if (state.mask === (1 << points.length) - 1) {
                emit(null, tokenWordDelimiter());
            }
            for (let i = 0; i < points.length; i++) {
                if (state.mask & (1 << i)) continue;
                if (
                    state.curr === -1 ||
                    Math.abs(points[state.curr].x - points[i].x) + Math.abs(points[state.curr].y - points[i].y) === 1
                ) {
                    emit({ mask: state.mask | (1 << i), curr: i }, points[i].probs);
                }
            }
        },
        model
    );
    assert.equal(results[0].message, 'JAIL');
});

console.log('\n--- PregexSolverTest (all 17 tests) ---');
test('slug', () => {
    assert.equal(pregexSolver.solve('ICANFINDTHESPACESINTHISSLUG')[0].message, 'I CAN FIND THE SPACES IN THIS SLUG');
});
test('wildcards', () => {
    assert.equal(pregexSolver.solve('.H.S.nEH..so.E..KNeWN.E.tE.S')[0].message, 'THIS ONE HAS SOME UNKNOWN LETTERS');
});
test('choices', () => {
    assert.equal(pregexSolver.solve('[AB][MN][RS][VW][DE][op]')[0].message, 'ANSWER');
});
test('wordLengths', () => {
    assert.equal(pregexSolver.solve('d.y..k....h...sw..', [2, 3, 4, 3, 6])[0].message, 'DO YOU KNOW THE ANSWER');
});
test('withLengthsAndFlexibleStart', () => {
    assert.equal(pregexSolver.solve('.....MENON', [10])[0].message, 'PHENOMENON');
});
test('anagram', () => {
    assert.equal(pregexSolver.solve('"<CRROA.UL>"')[0].message, 'ORACULAR');
});
test('anagramMultipleWords', () => {
    assert.deepEqual(pregexSolver.solve('<AADDDEGILNNOORRRRUU>')[0].message.split(' ').sort(), ['RAILROAD', 'UNDERGROUND']);
});
test('rearrangement', () => {
    assert.equal(pregexSolver.solve('<(AS)(EL)(KE)(NE)(TA)(TH)(TO)>')[0].message, 'TAKE THE LAST ONE');
});
test('rearrangementWithWordLengths', () => {
    assert.equal(
        pregexSolver.solve(
            '<(CHA)(DEB)(ERO)(GRA)(HES)(ITY)(LFO)(MPI)(ONC)(REV)(TIT)(TOF)(TOT)(UDE)(WEA)(WIL)(E)>',
            [8, 4, 4, 7, 3, 1, 4, 2, 9, 2, 5]
        )[0].message,
        'CHAMPION CITY WILL FOREVER OWE A DEBT OF GRATITUDE TO THESE'
    );
});
test('rearrangementWithWordLengths2', () => {
    assert.equal(
        pregexSolver.solve(
            '<(ACE)(BLE)(CAL)(CHA)(DAY)(DWI)(EBI)(ERY)(GRA)(HEV)(HIS)(LLE)(LST)(NGE)(REF)(STH)(THT)(TOF)(VES)(WEA)>',
            [2, 3, 5, 4, 3, 4, 7, 2, 10, 3, 5, 5, 4, 3]
        )[0].message,
        'WE ARE FACED WITH THE VERY GRAVEST OF CHALLENGES THE BIBLE CALLS THIS DAY'
    );
});
test('rearrangementWithIncompleteLengths', () => {
    assert.equal(
        pregexSolver.solve('<(AR)(EL)(EM)(EN)(EN)(ET)(GT)(HI)(HS)(IT)(NC)(NG)(OM)(PL)(RA)(RE)(TW)>', [13, 4])[0].message,
        'REARRANGEMENT WITH'
    );
});
test('rearrangementWithQuestionMarks', () => {
    assert.equal(
        pregexSolver.solve('<(MEN)?(NGE)?(NMA)?(REA)?(RKS)?(RRA)?(THQ)?(TIO)?(TWI)?(UES)?>')[0].message,
        'REARRANGEMENT WITH QUESTION MARKS'
    );
});
test('multipleAnagrams', () => {
    assert.equal(
        pregexSolver.solve('<HET><RAL><SEG><TAN><RUT><BLA><OODY><AFL><NDI><CIN><AWE><TER>')[0].message,
        'THE LARGEST NATURAL BODY OF LAND IN ICE WATER'
    );
});
test('interleave', () => {
    assert.equal(pregexSolver.solve('(TREVE~INELA)')[0].message, 'INTERLEAVE');
});
test('and', () => {
    assert.equal(pregexSolver.solve('(A[NOP].)&(.[MNO]D)')[0].message, 'AND');
});
test('wordBoundary', () => {
    assert.equal(pregexSolver.solve('BOUND\\bARY')[0].message, 'BOUND AR Y');
});
test('chain', () => {
    assert.deepEqual(
        pregexSolver.solve('\\chain((TE)(..)(LI)<DR>(LO)(..)(NA)))')[0].message.split(' ').sort(),
        ['LIEUTENANT', 'LORD']
    );
});
test('noDuplicates', () => {
    const msgs = pregexSolver.solve('[BC][AA]T').map(r => r.message);
    assert.ok(msgs.includes('BAT') && msgs.includes('CAT'));
    assert.equal(new Set(msgs).size, msgs.length);
});

const mem = process.memoryUsage();
console.log(`\nSummary: ${passed} passed, ${failed} failed`);
console.log(`Peak/Final Memory: RSS = ${(mem.rss / 1024 / 1024).toFixed(1)} MB, HeapUsed = ${(mem.heapUsed / 1024 / 1024).toFixed(1)} MB`);
if (failed > 0) process.exit(1);
