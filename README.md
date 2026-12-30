Snap
====

Snap provides advanced tooling for puzzle hunts.

This is an AI-assisted fork of [kevinychen/snap2](https://github.com/kevinychen/snap2) in order to self-host as a static site (with the word solvers ported to run client-side in a browser Web Worker).

Features
--------

### Heavy duty anagram solver

Snap has a powerful solver engine with a deep understanding of English. This allows it to solve for phrases and even sentences, which traditional tools cannot do.

![Anagram](docs/anagram.gif)

### Wordsearch solver

Find words in a grid, with a nice visual UI and without needing a word bank. Both straight words and boggle mode are supported.

![Word search](docs/wordsearch.gif)

### Find words

Find words matching length, frequency, regex, subsequence, or letter-containment constraints.


Instructions
------------

Instructions for the anagram solver [here](https://github.com/kevinychen/snap2/wiki/Heavy-duty-anagram-solver).


Development
-----------

In the [snap-app](snap-app) directory:

- Run `npm install` (or `yarn install`) to install dependencies.
- Run `npm start` (or `yarn start`) for local development.
- Run `npm run build` (or `yarn build`) to produce a static production build in `snap-app/build/`.
- Run `node src/engine/engine.test.mjs` to run the solver test suite.

