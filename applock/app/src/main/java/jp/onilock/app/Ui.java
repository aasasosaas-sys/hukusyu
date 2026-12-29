package jp.onilock.app;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

/** 画面をコードで組むための小さな部品。 */
final class Ui {
    final Context a;

    Ui(Context a) { this.a = a; }

    int dp(float v) { return Math.round(v * a.getResources().getDisplayMetrics().density); }

    LinearLayout column(int pad) {
        LinearLayout l = new LinearLayout(a);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(pad), dp(pad), dp(pad), dp(pad));
        return l;
    }

    TextView text(CharSequence s, float sp, int color) {
        TextView t = new TextView(a);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(a.getColor(color));
        t.setLineSpacing(0, 1.2f);
        return t;
    }

    TextView button(CharSequence s, boolean main, Runnable click) {
        TextView b = text(s, 17, R.color.kinari);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(56));
        b.setPadding(dp(16), dp(12), dp(16), dp(12));
        b.setBackgroundResource(main ? R.drawable.btn_main : R.drawable.btn_sub);
        if (main) b.setTypeface(null, android.graphics.Typeface.BOLD);
        b.setOnClickListener(v -> click.run());
        b.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(
                    View v, android.view.accessibility.AccessibilityNodeInfo i) {
                super.onInitializeAccessibilityNodeInfo(v, i);
                i.setClassName(android.widget.Button.class.getName());
            }
        });
        return b;
    }

    void add(LinearLayout to, View v, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        to.addView(v, p);
    }
}
