
package com.kyc.snap;

import org.junit.Test;

import com.kyc.snap.solver.EnglishModel;
import com.kyc.snap.solver.PregexSolver;
import com.kyc.snap.words.EnglishDictionary;

public class SnapTest {

    EnglishDictionary dictionary = new EnglishDictionary();
    PregexSolver pregex = new PregexSolver(new EnglishModel(dictionary));

    @Test
    public void test() throws Exception {
    }
}
