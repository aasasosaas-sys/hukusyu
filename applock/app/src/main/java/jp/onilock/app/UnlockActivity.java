package jp.onilock.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

/** 円周率300桁の入力。専用キーなので貼り付けはできない。 */
public class UnlockActivity extends Activity {
    private final Pi pi = new Pi();
    private Ui ui;
    private TextView digits, status;
    private ProgressBar bar;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (!new Store(this).locked()) { finish(); return; }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        ui = new Ui(this);
        LinearLayout col = ui.column(20);
        ui.add(col, ui.text("円周率を300桁", 26, R.color.kinari), 4);
        ui.add(col, ui.text("「3.」の続きから。間違えるか、この画面を離れると最初からです。",
                15, R.color.usui), 4);

        LinearLayout mid = ui.column(0);
        mid.setGravity(Gravity.CENTER);
        digits = ui.text("", 34, R.color.kinari);
        digits.setTypeface(Typeface.MONOSPACE);
        digits.setGravity(Gravity.CENTER);
        digits.setSingleLine();
        ui.add(mid, digits, 0);
        status = ui.text("", 17, R.color.usui);
        status.setGravity(Gravity.CENTER);
        status.setAccessibilityLiveRegion(TextView.ACCESSIBILITY_LIVE_REGION_POLITE);
        ui.add(mid, status, 12);
        col.addView(mid, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(Pi.LENGTH);
        ui.add(col, bar, 0);

        for (String keys : new String[] {"123", "456", "789", "0"}) {
            LinearLayout row = new LinearLayout(this);
            row.setGravity(Gravity.CENTER);
            for (char k : keys.toCharArray()) {
                TextView key = ui.button(String.valueOf(k), false, () -> press(k));
                key.setTextSize(26);
                key.setBackgroundResource(R.drawable.key);
                LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ui.dp(96), ui.dp(64));
                p.setMargins(ui.dp(6), ui.dp(5), ui.dp(6), ui.dp(5));
                row.addView(key, p);
            }
            ui.add(col, row, 0);
        }
        ScrollView scroll = new ScrollView(this); // 分割画面や小さい端末でもキーに届くように
        scroll.setFillViewport(true);
        scroll.addView(col);
        setContentView(scroll);
        show(null);
    }

    private void press(char k) {
        digits.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        int before = pi.count();
        switch (pi.enter(k)) {
            case OK: show(null); break;
            case WRONG: show((before + 1) + "桁目で間違い。最初からやり直しです。"); break;
            case COMPLETE: unlocked(); break;
        }
    }

    private void show(String error) {
        int n = pi.count();
        String done = "3." + Pi.DIGITS.substring(0, n);
        digits.setText(done.length() <= 12 ? done : "…" + done.substring(done.length() - 11));
        status.setText(error != null ? error : n + " / " + Pi.LENGTH + "桁");
        status.setTextColor(getColor(error != null ? R.color.oni : R.color.usui));
        bar.setProgress(n);
    }

    private void unlocked() {
        new Device(this).unlock(new Store(this));
        new AlertDialog.Builder(this).setTitle("解除しました")
                .setMessage("300桁、間違いなしです。すべてのアプリが使えます。鬼ロックも消せるようになりました。")
                .setPositiveButton("閉じる", null)
                .setOnDismissListener(d -> finish()).show();
    }

    @Override protected void onStop() {
        super.onStop();
        if (ui == null || pi.count() == Pi.LENGTH) return;
        pi.reset();
        show(null);
    }
}
