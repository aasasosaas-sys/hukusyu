package jp.onilock.app;

import static org.junit.Assert.*;
import java.math.BigInteger;
import org.junit.Test;

public class PiTest {
    /** マチンの公式で計算した値と突き合わせる。 */
    @Test public void digitsMatchComputedPi() {
        BigInteger one = BigInteger.TEN.pow(330);
        BigInteger pi = atan(one, 5).multiply(BigInteger.valueOf(16))
                .subtract(atan(one, 239).multiply(BigInteger.valueOf(4)));
        assertEquals("3" + Pi.DIGITS, pi.toString().substring(0, 301));
        assertEquals(300, Pi.DIGITS.length());
    }

    private static BigInteger atan(BigInteger one, int x) {
        BigInteger t = one.divide(BigInteger.valueOf(x)), sum = t, q = BigInteger.valueOf((long) x * x);
        for (int k = 3, sign = -1; t.signum() != 0; k += 2, sign = -sign) {
            t = t.divide(q);
            sum = sum.add(t.divide(BigInteger.valueOf(k)).multiply(BigInteger.valueOf(sign)));
        }
        return sum;
    }

    @Test public void onlyThe300thDigitCompletes() {
        Pi p = new Pi();
        for (int i = 0; i < 299; i++) assertEquals(Pi.Result.OK, p.enter(Pi.DIGITS.charAt(i)));
        assertEquals(Pi.Result.COMPLETE, p.enter(Pi.DIGITS.charAt(299)));
    }

    @Test public void oneMistakeAtTheEndStartsOver() {
        Pi p = new Pi();
        for (int i = 0; i < 299; i++) p.enter(Pi.DIGITS.charAt(i));
        assertEquals(Pi.Result.WRONG, p.enter('9')); // 正しくは3
        assertEquals(0, p.count());
        assertEquals(Pi.Result.WRONG, p.enter('3'));
        assertEquals(Pi.Result.OK, p.enter('1'));
    }
}
