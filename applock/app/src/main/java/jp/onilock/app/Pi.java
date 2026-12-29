package jp.onilock.app;

/** 円周率の小数点以下300桁と、1桁ずつの照合。 */
final class Pi {
    static final String DIGITS =
            "14159265358979323846264338327950288419716939937510"
          + "58209749445923078164062862089986280348253421170679"
          + "82148086513282306647093844609550582231725359408128"
          + "48111745028410270193852110555964462294895493038196"
          + "44288109756659334461284756482337867831652712019091"
          + "45648566923460348610454326648213393607260249141273";
    static final int LENGTH = 300;

    enum Result { OK, WRONG, COMPLETE }

    private int count;

    int count() { return count; }

    /** 間違えたら必ず0桁目に戻る。 */
    Result enter(char digit) {
        if (count >= LENGTH) return Result.COMPLETE;
        if (DIGITS.charAt(count) != digit) {
            count = 0;
            return Result.WRONG;
        }
        count++;
        return count == LENGTH ? Result.COMPLETE : Result.OK;
    }

    void reset() { count = 0; }
}
