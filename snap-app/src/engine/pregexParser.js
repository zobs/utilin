/**
 * Recursive-descent / Pratt parser matching snap-server/src/main/antlr/Pregex.g4
 *
 * Precedence (highest to lowest, matching Pregex.g4 alternative order):
 *   50: term '&' term       (left-assoc binary)
 *   40: term '{' COUNT '}'  (postfix)
 *   30: term '?'            (postfix)
 *   20: term '+'            (postfix)
 *   10: term '|' term       (left-assoc binary)
 */

function tokenize(input) {
    const tokens = [];
    let i = 0;
    const n = input.length;
    while (i < n) {
        const ch = input[i];
        if (ch === '\\') {
            if (input.startsWith('\\chain(', i)) {
                tokens.push({ type: 'CHAIN_OPEN', value: '\\chain(' });
                i += 7;
                continue;
            }
            if (input.startsWith('\\b', i)) {
                tokens.push({ type: 'WORD_BOUNDARY', value: '\\b' });
                i += 2;
                continue;
            }
            throw new Error(`Unexpected escape at position ${i}: ${input.slice(i, i + 8)}`);
        }
        if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '*' || ch === '.') {
            tokens.push({ type: 'SYMBOL', value: ch });
            i++;
            continue;
        }
        if (ch >= '0' && ch <= '9') {
            let j = i + 1;
            while (j < n && input[j] >= '0' && input[j] <= '9') j++;
            tokens.push({ type: 'COUNT', value: input.slice(i, j) });
            i = j;
            continue;
        }
        switch (ch) {
            case '<':
            case '>':
            case '&':
            case '[':
            case ']':
            case '{':
            case '}':
            case '(':
            case ')':
            case '~':
            case '?':
            case '+':
            case '|':
            case '"':
                tokens.push({ type: ch, value: ch });
                i++;
                break;
            default:
                throw new Error(`Unexpected character '${ch}' at position ${i}`);
        }
    }
    return tokens;
}

function canStartTerm(tok, inQuote) {
    if (!tok) return false;
    return (
        tok.type === 'SYMBOL' ||
        tok.type === '<' ||
        tok.type === 'CHAIN_OPEN' ||
        tok.type === '[' ||
        tok.type === '(' ||
        (!inQuote && tok.type === '"') ||
        tok.type === 'WORD_BOUNDARY'
    );
}

export function parsePregex(input) {
    const tokens = tokenize(input);
    let pos = 0;

    function peek() {
        return pos < tokens.length ? tokens[pos] : null;
    }

    function consume(expectedType) {
        const tok = peek();
        if (!tok || tok.type !== expectedType) {
            throw new Error(`Expected '${expectedType}' but found ${tok ? `'${tok.value}'` : 'end of input'}`);
        }
        pos++;
        return tok;
    }

    function parseTerms(inQuote = false) {
        const list = [];
        while (canStartTerm(peek(), inQuote)) {
            list.push(parseTerm(0, inQuote));
        }
        if (list.length === 0) {
            const tok = peek();
            throw new Error(`Expected term but found ${tok ? `'${tok.value}'` : 'end of input'}`);
        }
        return list;
    }

    function parseAtom(inQuote) {
        const tok = peek();
        if (!tok) {
            throw new Error('Unexpected end of input');
        }
        if (tok.type === 'SYMBOL') {
            pos++;
            return { type: 'Symbol', c: tok.value };
        }
        if (tok.type === 'WORD_BOUNDARY') {
            pos++;
            return { type: 'WordBoundary' };
        }
        if (tok.type === '<') {
            pos++;
            const terms = parseTerms(inQuote);
            consume('>');
            return { type: 'Anagram', terms };
        }
        if (tok.type === 'CHAIN_OPEN') {
            pos++;
            const terms = parseTerms(inQuote);
            consume(')');
            return { type: 'Chain', terms };
        }
        if (tok.type === '[') {
            pos++;
            const terms = parseTerms(inQuote);
            consume(']');
            return { type: 'Choice', terms };
        }
        if (tok.type === '(') {
            pos++;
            const terms1 = parseTerms(inQuote);
            if (peek() && peek().type === '~') {
                pos++;
                const terms2 = parseTerms(inQuote);
                consume(')');
                return { type: 'Interleave', terms1, terms2 };
            }
            consume(')');
            return { type: 'List', terms: terms1 };
        }
        if (tok.type === '"') {
            pos++;
            const terms = parseTerms(true);
            consume('"');
            return { type: 'Quote', terms };
        }
        throw new Error(`Unexpected token '${tok.value}'`);
    }

    function parseTerm(minPrec, inQuote) {
        let left = parseAtom(inQuote);
        while (true) {
            const tok = peek();
            if (!tok) break;

            if (tok.type === '&' && minPrec <= 50) {
                pos++;
                const right = parseTerm(51, inQuote); // left-associative
                left = { type: 'And', left, right };
                continue;
            }
            if (tok.type === '{' && minPrec <= 40) {
                pos++;
                const countTok = consume('COUNT');
                consume('}');
                left = { type: 'Count', term: left, count: parseInt(countTok.value, 10) };
                continue;
            }
            if (tok.type === '?' && minPrec <= 30) {
                pos++;
                left = { type: 'Maybe', term: left };
                continue;
            }
            if (tok.type === '+' && minPrec <= 20) {
                pos++;
                left = { type: 'OneOrMore', term: left };
                continue;
            }
            if (tok.type === '|' && minPrec <= 10) {
                pos++;
                const right = parseTerm(11, inQuote); // left-associative
                left = { type: 'Or', left, right };
                continue;
            }
            break;
        }
        return left;
    }

    return parseTerms(false);
}
