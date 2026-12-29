package jp.onilock.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** 制限の状態と許可リスト。 */
final class Store {
    private final SharedPreferences p;

    Store(Context c) {
        p = c.getApplicationContext().getSharedPreferences("state", Context.MODE_PRIVATE);
    }

    boolean locked() { return p.getBoolean("locked", false); }

    /** 直後に落ちても状態が残るよう、同期で書く。 */
    boolean setLocked(boolean v) {
        return p.edit().putBoolean("locked", v).putLong("since", System.currentTimeMillis()).commit();
    }

    long since() { return p.getLong("since", 0); }

    boolean chosen() { return p.contains("allowed"); }

    Set<String> allowed() {
        return new HashSet<>(p.getStringSet("allowed", Collections.emptySet()));
    }

    void setAllowed(Set<String> v) {
        if (locked()) return; // 制限中は許可を増やせない
        p.edit().putStringSet("allowed", new HashSet<>(v)).commit();
    }
}
