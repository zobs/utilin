import React from "react";
import { Link } from "react-router-dom";
import "./solver.css";

export default function SolverSyntax() {
    return (
        <div className="block" style={{ maxWidth: 800, lineHeight: 1.5 }}>
            <div className="block">
                <Link to="/solver">{"< Back to Heavy-Duty Anagram Solver"}</Link>
            </div>

            <h2>Heavy-Duty Anagram Solver Syntax</h2>

            <h3>Comparison with other tools</h3>
            <p>The advantages of this solver are:</p>
            <ul>
                <li>
                    Supports &ldquo;low-confidence&rdquo; letters, by using lowercase letters instead of uppercase.
                    This allows you to perform search queries that you&rsquo;re <em>pretty</em> sure about,
                    but you&rsquo;ll still get results even if a few letters are wrong.
                </li>
                <li>
                    Supports much larger queries, e.g. anagrams of dozens of letters or letter groups.
                </li>
            </ul>
            <p>
                On the other hand, prefer{" "}
                <a href="https://quinapalus.com/cgi-bin/qat">Qat</a> or{" "}
                <a href="https://nutrimatic.org/">Nutrimatic</a> for simple queries like
                &ldquo;what is an anagram of AAAGMNR&rdquo; (these tools are much more standard in the
                puzzle community) or for complex queries (e.g. Qat&rsquo;s equation solver).
                Note complex &ne; large scale; an anagram of 30 letters is a large query but not complex.
            </p>

            <h3>Syntax</h3>

            <h4>Basic</h4>
            <ul>
                <li>
                    <span className="parsed">C.t</span>: a simple query where you know some letters.
                    Periods (or <span className="parsed">*</span>) are wildcards for any letter, uppercase
                    letters mean that you&rsquo;re 100% confident, and lowercase letters mean that you&rsquo;re
                    80% confident, i.e. the solver may return results with different letters if they&rsquo;re
                    much more common English words.
                </li>
                <li>
                    <span className="parsed">CAT.+</span>: the plus sign means the preceding term can be
                    duplicated any number of times (at least 1). The solver will return CATS and CATCH,
                    but not CAST or CAT.
                </li>
                <li>
                    <span className="parsed">CATS?</span>: the question mark means the S is optional.
                    The solver will return both CAT and CATS.
                </li>
                <li>
                    <span className="parsed">C.{"{3}"}</span>: curly braces repeat the preceding term an
                    exact number of times.
                </li>
                <li>
                    <span className="parsed">[BC]AT</span>: the square brackets mean &ldquo;B&rdquo;{" "}
                    <strong>OR</strong> &ldquo;C&rdquo; (you can also use <span className="parsed">|</span>),
                    i.e. the solver will return BAT and CAT.
                </li>
                <li>
                    <span className="parsed">([BC]AT)&amp;(C.+)</span>: the ampersand means{" "}
                    <strong>AND</strong>. The solver will return CAT, but not BAT.
                </li>
            </ul>

            <h4>Anagrams</h4>
            <ul>
                <li>
                    <span className="parsed">{"<AAAGMNR>"}</span>: angle brackets are anagrams, i.e. anagram
                    all of the given letters.
                </li>
                <li>
                    <span className="parsed">{"<(AC)T>"}</span>: parentheses are groups of letters that
                    aren&rsquo;t anagrammed. The solver will return ACT and TAC but not CAT.
                </li>
                <li>
                    <span className="parsed">{"<ACT><INO>"}</span>: each group of letters is anagrammed,
                    but letters can&rsquo;t be anagrammed between different groups. The solver will return
                    CATION and ACTION, but not ATONIC.
                </li>
            </ul>

            <h4>Word boundaries</h4>
            <ul>
                <li>
                    <span className="parsed">{'"CATION"'}</span>: quotes wrap a single word, so word
                    boundaries are forbidden. The solver will return CATION, but not CAT ION.
                </li>
                <li>
                    <span className="parsed">{"CAT\\bION"}</span>: <span className="parsed">{"\\b"}</span> is
                    an enforced word boundary. The solver will return CAT ION, but not CATION.
                </li>
            </ul>

            <h4>Advanced</h4>
            <p>These convenience functions correspond to common puzzle hunt mechanics.</p>
            <ul>
                <li>
                    <span className="parsed">(CAN~TIO)</span>: the interleave operator{" "}
                    <span className="parsed">~</span> returns all ways to interleave the two sequences.
                    The solver will return CATION, but not ACTION because the subsequence CAN isn&rsquo;t
                    in the same order.
                </li>
                <li>
                    <span className="parsed">{"\\chain(YDU(ST))"}</span>: returns all ways to connect the
                    given chain parts into a full chain. A chain starts at some point and moves left or right
                    (wrapping at the ends) until reaching back to the start point. Each chain part
                    (e.g. ST) won&rsquo;t be reordered internally. The solver will return DUSTY and STUDY.
                </li>
            </ul>

            <p>All modifiers can be recursively nested.</p>
            <p>
                Note that the syntax is similar to Nutrimatic, with the exception of uppercase letters
                (we need to distinguish between confident letters vs. unconfident letters, whereas
                Nutrimatic does not).
            </p>
        </div>
    );
}
