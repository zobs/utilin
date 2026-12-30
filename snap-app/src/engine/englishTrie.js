const NUM_LETTERS = 26;
export const NO_NODE = 0;
export const START_NODE = 1;

/**
 * Compact exact trie backed by a single flat Int32Array (26 child pointers per node).
 * Much smaller than Java's deletion-expanded trie: fuzzy search walks this exact trie
 * with Levenshtein-1 transitions instead of duplicating every word by its deletions.
 */
export class ExactTrie {
    constructor(initialCapacity = 1 << 16) {
        this.capacity = initialCapacity;
        this.children = new Int32Array(this.capacity * NUM_LETTERS);
        this.size = 1; // node 1 is root (node 0 = NO_NODE)
        this.wordAtNode = new Array(this.capacity);
        // Bitmask of populated child letters per node for fast iteration over existing children
        this.childMask = new Int32Array(this.capacity);
    }

    static of(words) {
        // Estimate capacity: ~3x word count for English dictionary, min 1024
        const estCapacity = Math.max(1024, Math.min(1 << 21, words.length * 3));
        const trie = new ExactTrie(estCapacity);
        for (let w = 0; w < words.length; w++) {
            const word = words[w];
            if (word.length > 0) {
                trie.add(word);
            }
        }
        return trie;
    }

    ensureCapacity(nodeIndex) {
        if (nodeIndex < this.capacity) return;
        const newCapacity = this.capacity * 2;
        const nextChildren = new Int32Array(newCapacity * NUM_LETTERS);
        nextChildren.set(this.children);
        this.children = nextChildren;

        const nextMask = new Int32Array(newCapacity);
        nextMask.set(this.childMask);
        this.childMask = nextMask;

        this.wordAtNode.length = newCapacity;
        this.capacity = newCapacity;
    }

    add(word) {
        let node = START_NODE;
        for (let i = 0; i < word.length; i++) {
            const letter = word.charCodeAt(i) - 65;
            if (letter < 0 || letter >= NUM_LETTERS) return;
            this.ensureCapacity(node);
            const offset = node * NUM_LETTERS + letter;
            let next = this.children[offset];
            if (next === 0) {
                next = ++this.size;
                this.ensureCapacity(next);
                this.children[offset] = next;
                this.childMask[node] |= (1 << letter);
            }
            node = next;
        }
        this.wordAtNode[node] = word;
    }

    getChild(node, letterIndex) {
        return this.children[node * NUM_LETTERS + letterIndex];
    }

    getWord(node) {
        return this.wordAtNode[node];
    }
}
