import { tokenIs, tokenProbably, tokenWildcard, tokenWordDelimiter } from './englishTokens.js';
import { GenericSolverImpl } from './genericSolver.js';
import { parsePregex } from './pregexParser.js';

function stateKey(s) {
    if (s === null) return 'null';
    if (s._key !== undefined) return s._key;
    let k;
    switch (s.kind) {
        case 'Symbol':
            k = `S(${s.c},${s.used ? 1 : 0})`;
            break;
        case 'Anagram':
            k = `A(${s.currentChild},${s.didPrevChildEmit ? 1 : 0},[${s.children.map(stateKey).join(',')}])`;
            break;
        case 'And':
            k = `&(${s.require1 ? 1 : 0},${stateKey(s.child1)},${stateKey(s.child2)})`;
            break;
        case 'Chain':
            k = `Ch(${s.started ? 1 : 0},[${s.children.map(stateKey).join(',')}])`;
            break;
        case 'Choice':
            k = `Cho(${s.currentChild},[${s.children.map(stateKey).join(',')}])`;
            break;
        case 'Count':
            k = `Cnt(${s.count},${stateKey(s.originalChild)},${stateKey(s.child)})`;
            break;
        case 'Interleave':
            k = `I(${s.processingChild},[${s.children1.map(stateKey).join(',')}],[${s.children2.map(stateKey).join(',')}])`;
            break;
        case 'List':
            k = `L([${s.children.map(stateKey).join(',')}])`;
            break;
        case 'Maybe':
            k = `M(${s.processingChild ? 1 : 0},${stateKey(s.child)})`;
            break;
        case 'OrMore':
            k = `OM(${s.atLeast},${s.processingChild ? 1 : 0},${stateKey(s.originalChild)},${stateKey(s.child)})`;
            break;
        case 'Quote':
            k = `Q([${s.children.map(stateKey).join(',')}])`;
            break;
        case 'WordBoundary':
            k = 'WB';
            break;
        case 'WordLengths':
            k = `WL([${s.wordLengths.join(',')}],${stateKey(s.child)})`;
            break;
        default:
            throw new Error(`Unknown state kind: ${s.kind}`);
    }
    s._key = k;
    return k;
}

function replaceAt(list, index, newValue) {
    const out = list.slice();
    if (newValue === null) {
        out.splice(index, 1);
    } else {
        out[index] = newValue;
    }
    return out;
}

function fromAst(node) {
    switch (node.type) {
        case 'Symbol':
            return { kind: 'Symbol', c: node.c, used: false };
        case 'Anagram': {
            const children = node.terms.map(fromAst);
            children.sort((a, b) => {
                const ka = stateKey(a);
                const kb = stateKey(b);
                return ka < kb ? -1 : ka > kb ? 1 : 0;
            });
            return { kind: 'Anagram', children, currentChild: -1, didPrevChildEmit: true };
        }
        case 'And':
            return { kind: 'And', child1: fromAst(node.left), child2: fromAst(node.right), require1: false };
        case 'Chain':
            return { kind: 'Chain', children: node.terms.map(fromAst), started: false };
        case 'Choice':
            return { kind: 'Choice', children: node.terms.map(fromAst), currentChild: -1 };
        case 'Count': {
            const child = fromAst(node.term);
            return { kind: 'Count', originalChild: child, child, count: node.count };
        }
        case 'Interleave':
            return {
                kind: 'Interleave',
                children1: node.terms1.map(fromAst),
                children2: node.terms2.map(fromAst),
                processingChild: -1,
            };
        case 'List':
            return { kind: 'List', children: node.terms.map(fromAst) };
        case 'Maybe':
            return { kind: 'Maybe', child: fromAst(node.term), processingChild: false };
        case 'OneOrMore': {
            const child = fromAst(node.term);
            return { kind: 'OrMore', originalChild: child, child, atLeast: 1, processingChild: false };
        }
        case 'Or':
            return { kind: 'Choice', children: [fromAst(node.left), fromAst(node.right)], currentChild: -1 };
        case 'Quote':
            return { kind: 'Quote', children: node.terms.map(fromAst) };
        case 'WordBoundary':
            return { kind: 'WordBoundary' };
        default:
            throw new Error(`Unknown AST node type: ${node.type}`);
    }
}

function complexity(state) {
    switch (state.kind) {
        case 'Symbol':
            return state.c >= 'A' && state.c <= 'Z' ? 1 : 25;
        case 'Anagram':
            return state.children.reduce((sum, c) => sum + complexity(c), 0);
        case 'And':
            return complexity(state.child1) * complexity(state.child2);
        case 'Chain':
            return state.children.reduce((sum, c) => sum + complexity(c), 0);
        case 'Choice':
            return state.children.reduce((sum, c) => sum + complexity(c), 0);
        case 'Count':
            return complexity(state.child);
        case 'Interleave': {
            let max1 = 0;
            for (const c of state.children1) max1 = Math.max(max1, complexity(c));
            let max2 = 0;
            for (const c of state.children2) max2 = Math.max(max2, complexity(c));
            return max1 + max2;
        }
        case 'List':
            return state.children.reduce((m, c) => Math.max(m, complexity(c)), 0);
        case 'Maybe':
            return complexity(state.child);
        case 'OrMore':
            return complexity(state.child);
        case 'Quote':
            return state.children.reduce((m, c) => Math.max(m, complexity(c)), 0);
        case 'WordBoundary':
            return 1;
        case 'WordLengths':
            return complexity(state.child);
        default:
            throw new Error(`Unknown state kind: ${state.kind}`);
    }
}

function getTransitions(state, emit) {
    switch (state.kind) {
        case 'Symbol': {
            if (state.used) {
                emit(null, null);
                emit(null, tokenWordDelimiter());
            } else if (state.c >= 'A' && state.c <= 'Z') {
                emit({ kind: 'Symbol', c: state.c, used: true }, tokenIs(state.c));
            } else if (state.c >= 'a' && state.c <= 'z') {
                emit({ kind: 'Symbol', c: state.c, used: true }, tokenProbably(state.c.toUpperCase()));
            } else if (state.c === '.' || state.c === '*') {
                emit({ kind: 'Symbol', c: state.c, used: true }, tokenWildcard());
            }
            return;
        }
        case 'Anagram': {
            if (state.children.length === 0) {
                emit(null, null);
            } else if (state.currentChild === -1) {
                if (!state.didPrevChildEmit) return;
                const children = state.children;
                for (let i = 0; i < children.length; i++) {
                    if (children[i] !== null) {
                        if (i > 0 && stateKey(children[i - 1]) === stateKey(children[i])) {
                            continue;
                        }
                        emit({ kind: 'Anagram', children, currentChild: i, didPrevChildEmit: false }, null);
                    }
                }
            } else {
                getTransitions(state.children[state.currentChild], (nextState, tokenProbabilities) => {
                    emit(
                        {
                            kind: 'Anagram',
                            children: replaceAt(state.children, state.currentChild, nextState),
                            currentChild: nextState === null ? -1 : state.currentChild,
                            didPrevChildEmit: state.didPrevChildEmit || tokenProbabilities !== null,
                        },
                        tokenProbabilities
                    );
                });
            }
            return;
        }
        case 'And': {
            const transitions1 = [];
            const transitions2 = [];
            if (state.child1 !== null) {
                getTransitions(state.child1, (nextState, tokenProbabilities) => {
                    transitions1.push({ nextState, tokenProbabilities });
                });
            }
            if (state.child2 !== null) {
                getTransitions(state.child2, (nextState, tokenProbabilities) => {
                    transitions2.push({ nextState, tokenProbabilities });
                });
            }
            if (state.child1 === null && state.child2 === null) {
                emit(null, null);
            }
            for (let i = 0; i < transitions1.length; i++) {
                const t1 = transitions1[i];
                if (t1.tokenProbabilities === null && !state.require1) {
                    emit({ kind: 'And', child1: t1.nextState, child2: state.child2, require1: false }, null);
                }
            }
            for (let i = 0; i < transitions2.length; i++) {
                const t2 = transitions2[i];
                if (t2.tokenProbabilities === null) {
                    emit({ kind: 'And', child1: state.child1, child2: t2.nextState, require1: true }, null);
                }
            }
            for (let i = 0; i < transitions1.length; i++) {
                const t1 = transitions1[i];
                if (t1.tokenProbabilities === null) continue;
                for (let j = 0; j < transitions2.length; j++) {
                    const t2 = transitions2[j];
                    if (t2.tokenProbabilities === null) continue;
                    const len = t1.tokenProbabilities.length;
                    const combined = new Float64Array(len);
                    let sum = 0;
                    for (let k = 0; k < len; k++) {
                        const v = t1.tokenProbabilities[k] * t2.tokenProbabilities[k];
                        combined[k] = v;
                        sum += v;
                    }
                    if (sum > 0) {
                        emit({ kind: 'And', child1: t1.nextState, child2: t2.nextState, require1: false }, combined);
                    }
                }
            }
            return;
        }
        case 'Chain': {
            if (state.children.length === 0) {
                emit(null, null);
            } else if (!state.started) {
                const n = state.children.length;
                for (let i = 0; i < n; i++) {
                    const ordered = state.children.slice(i).concat(state.children.slice(0, i));
                    emit({ kind: 'Chain', children: ordered, started: true }, null);
                    emit({ kind: 'Chain', children: ordered.slice().reverse(), started: true }, null);
                }
            } else {
                getTransitions(state.children[0], (nextState, tokenProbabilities) => {
                    emit(
                        { kind: 'Chain', children: replaceAt(state.children, 0, nextState), started: true },
                        tokenProbabilities
                    );
                });
            }
            return;
        }
        case 'Choice': {
            if (state.currentChild === -2) {
                emit(null, null);
            } else if (state.currentChild === -1) {
                for (let i = 0; i < state.children.length; i++) {
                    emit({ kind: 'Choice', children: state.children, currentChild: i }, null);
                }
            } else {
                getTransitions(state.children[state.currentChild], (nextState, tokenProbabilities) => {
                    emit(
                        {
                            kind: 'Choice',
                            children: replaceAt(state.children, state.currentChild, nextState),
                            currentChild: nextState === null ? -2 : state.currentChild,
                        },
                        tokenProbabilities
                    );
                });
            }
            return;
        }
        case 'Count': {
            if (state.count === 0) {
                emit(null, null);
            } else {
                getTransitions(state.child, (nextState, tokenProbabilities) => {
                    if (nextState === null) {
                        emit(
                            {
                                kind: 'Count',
                                originalChild: state.originalChild,
                                child: state.originalChild,
                                count: state.count - 1,
                            },
                            tokenProbabilities
                        );
                    } else {
                        emit(
                            {
                                kind: 'Count',
                                originalChild: state.originalChild,
                                child: nextState,
                                count: state.count,
                            },
                            tokenProbabilities
                        );
                    }
                });
            }
            return;
        }
        case 'Interleave': {
            if (state.children1.length === 0 && state.children2.length === 0) {
                emit(null, null);
            } else if (state.processingChild === -1) {
                if (state.children1.length > 0) {
                    emit({ kind: 'Interleave', children1: state.children1, children2: state.children2, processingChild: 1 }, null);
                }
                if (state.children2.length > 0) {
                    emit({ kind: 'Interleave', children1: state.children1, children2: state.children2, processingChild: 2 }, null);
                }
            } else if (state.processingChild === 1) {
                getTransitions(state.children1[0], (nextState, tokenProbabilities) => {
                    emit(
                        {
                            kind: 'Interleave',
                            children1: replaceAt(state.children1, 0, nextState),
                            children2: state.children2,
                            processingChild: nextState === null ? -1 : 1,
                        },
                        tokenProbabilities
                    );
                });
            } else if (state.processingChild === 2) {
                getTransitions(state.children2[0], (nextState, tokenProbabilities) => {
                    emit(
                        {
                            kind: 'Interleave',
                            children1: state.children1,
                            children2: replaceAt(state.children2, 0, nextState),
                            processingChild: nextState === null ? -1 : 2,
                        },
                        tokenProbabilities
                    );
                });
            }
            return;
        }
        case 'List': {
            if (state.children.length === 0) {
                emit(null, null);
            } else {
                getTransitions(state.children[0], (nextState, tokenProbabilities) => {
                    emit({ kind: 'List', children: replaceAt(state.children, 0, nextState) }, tokenProbabilities);
                });
            }
            return;
        }
        case 'Maybe': {
            if (!state.processingChild) {
                emit(null, null);
            }
            getTransitions(state.child, (nextState, tokenProbabilities) => {
                emit(nextState === null ? null : { kind: 'Maybe', child: nextState, processingChild: true }, tokenProbabilities);
            });
            return;
        }
        case 'OrMore': {
            if (!state.processingChild && state.atLeast <= 0) {
                emit(null, null);
            }
            getTransitions(state.child, (nextState, tokenProbabilities) => {
                if (nextState === null) {
                    emit(
                        {
                            kind: 'OrMore',
                            originalChild: state.originalChild,
                            child: state.originalChild,
                            atLeast: state.atLeast - 1,
                            processingChild: false,
                        },
                        tokenProbabilities
                    );
                } else {
                    emit(
                        {
                            kind: 'OrMore',
                            originalChild: state.originalChild,
                            child: nextState,
                            atLeast: state.atLeast,
                            processingChild: true,
                        },
                        tokenProbabilities
                    );
                }
            });
            return;
        }
        case 'Quote': {
            if (state.children.length === 0) {
                emit(null, null);
            } else {
                getTransitions(state.children[0], (nextState, tokenProbabilities) => {
                    const newChildren = replaceAt(state.children, 0, nextState);
                    if (tokenProbabilities === null) {
                        emit({ kind: 'Quote', children: newChildren }, null);
                        return;
                    }
                    const newProbs = new Float64Array(tokenProbabilities);
                    newProbs[0] = 0;
                    emit({ kind: 'Quote', children: newChildren }, newProbs);
                });
            }
            return;
        }
        case 'WordBoundary': {
            emit(null, tokenWordDelimiter());
            return;
        }
        case 'WordLengths': {
            if (state.wordLengths.length === 0) {
                emit(null, null);
            }
            if (state.child !== null) {
                getTransitions(state.child, (nextState, tokenProbabilities) => {
                    if (tokenProbabilities === null) {
                        emit({ kind: 'WordLengths', child: nextState, wordLengths: state.wordLengths }, null);
                    } else if (state.wordLengths.length > 0) {
                        const len = state.wordLengths[0];
                        if (len === 0) {
                            const newProbs = new Float64Array(tokenProbabilities.length);
                            newProbs[0] = tokenProbabilities[0];
                            emit(
                                { kind: 'WordLengths', child: nextState, wordLengths: state.wordLengths.slice(1) },
                                newProbs
                            );
                        } else {
                            const newProbs = new Float64Array(tokenProbabilities);
                            newProbs[0] = 0;
                            emit(
                                { kind: 'WordLengths', child: nextState, wordLengths: replaceAt(state.wordLengths, 0, len - 1) },
                                newProbs
                            );
                        }
                    }
                });
            }
            return;
        }
        default:
            throw new Error(`Unknown state kind: ${state.kind}`);
    }
}

export class PregexSolver {
    constructor(model) {
        this.model = model;
    }

    solve(pregex, wordLengths = null) {
        if (pregex.length > 500) {
            throw new Error('Query too long');
        }

        const astTerms = parsePregex(pregex);
        let start = {
            kind: 'List',
            children: [...astTerms.map(fromAst), { kind: 'WordBoundary' }],
        };
        if (wordLengths !== null && wordLengths !== undefined) {
            const parsedLengths = wordLengths.map(v => parseInt(v, 10));
            start = { kind: 'WordLengths', child: start, wordLengths: parsedLengths };
        }

        if (complexity(start) > 2000) {
            throw new Error('Query too complex');
        }

        return new GenericSolverImpl().solve(start, getTransitions, this.model);
    }
}

export function solvePregexRequest(pregexSolver, request) {
    const parts = request.parts || [];
    let query;
    if (request.canRearrange) {
        if (parts.length === 1) {
            query = '<' + parts[0] + '>';
        } else {
            query = '<' + parts.map(part => '(' + part + ')').join('') + '>';
        }
    } else {
        query = parts.join('');
    }
    const results = pregexSolver.solve(query, request.wordLengths ?? null);
    return { results };
}
