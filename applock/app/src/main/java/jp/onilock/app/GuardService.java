package jp.onilock.app;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.HashMap;
import java.util.Map;

/** 制限中、許可されていないアプリが画面に出たら閉じる。 */
public class GuardService extends AccessibilityService {
    private static final long POLL_MS = 1500, POLICY_TTL_MS = 60_000, CURTAIN_MS = 5000;
    private static GuardService running;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Map<String, String> lastActivity = new HashMap<>();
    private Store store;
    private Device device;
    private Policy policy;
    private long policyAt, expelledAt;
    private View curtain;
    private final Runnable check = this::inspect;
    private final Runnable hide = this::hideCurtain;
    private final Runnable poll = new Runnable() {
        @Override public void run() {
            if (!store.locked()) return;
            if (getSystemService(PowerManager.class).isInteractive()) {
                inspect();
                // 標準のホームや電話アプリの変更に追従する。判定を待たせないようここで更新する
                if (SystemClock.uptimeMillis() - policyAt > POLICY_TTL_MS) policy = null;
                policy();
            }
            handler.postDelayed(this, POLL_MS);
        }
    };

    /** 制限の開始・解除を監視側へ伝える(同じプロセス、メインスレッドから呼ぶ)。 */
    static void refresh() {
        if (running != null) running.restart();
    }

    @Override protected void onServiceConnected() {
        store = new Store(this);
        device = new Device(this);
        running = this;
        restart();
    }

    private void restart() {
        policy = null;
        handler.removeCallbacksAndMessages(null);
        hideCurtain();
        if (store.locked()) handler.post(poll);
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        if (store == null || !store.locked()) return;
        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
                && e.getPackageName() != null && e.getClassName() != null) {
            String pkg = e.getPackageName().toString(), cls = e.getClassName().toString();
            // キーボードやポップアップも同じイベントを出すので、画面(Activity)だけを見る
            if (isActivity(pkg, cls)) {
                lastActivity.put(pkg, cls);
                if (policy().blocks(pkg, cls)) {
                    expel(pkg);
                    return;
                }
                // 着信や緊急速報を覆い隠さない。ホームは自分で戻した結果なので残す
                if (!policy().isHome(pkg)) hideCurtain();
            }
        }
        handler.removeCallbacks(check);
        handler.postDelayed(check, 120);
    }

    /** 分割画面やイベントの取りこぼしも拾えるよう、いま見えている窓を直接調べる。 */
    private void inspect() {
        if (!store.locked()) return;
        for (AccessibilityWindowInfo w : getWindows()) {
            if (w.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
            AccessibilityNodeInfo root = w.getRoot();
            if (root == null || root.getPackageName() == null) continue;
            String pkg = root.getPackageName().toString();
            if (!policy().blocks(pkg, lastActivity.get(pkg))) continue;
            if (w.isInPictureInPictureMode()) {
                root.performAction(AccessibilityNodeInfo.ACTION_DISMISS); // 小窓はホームに戻しても残る
            } else {
                expel(pkg);
                return;
            }
        }
    }

    /** 幕で覆ってから、下のアプリをホームへ戻す。 */
    private void expel(String pkg) {
        showCurtain(pkg);
        long now = SystemClock.uptimeMillis();
        if (now - expelledAt > 500) { // 1回の起動で何度も届くイベントをまとめる
            expelledAt = now;
            for (AccessibilityWindowInfo w : getWindows()) {
                // 分割画面はホームに戻しても片側が残るので、先に解く
                if (w.getType() == AccessibilityWindowInfo.TYPE_SPLIT_SCREEN_DIVIDER) {
                    performGlobalAction(GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN);
                    break;
                }
            }
            performGlobalAction(GLOBAL_ACTION_HOME);
        }
        handler.removeCallbacks(check);
        handler.postDelayed(check, 1000);
    }

    // ---- ブロック画面 ----

    private void showCurtain(String pkg) {
        handler.removeCallbacks(hide);
        handler.postDelayed(hide, CURTAIN_MS); // 何があっても出たままにはしない
        if (curtain != null) return;
        Ui ui = new Ui(new ContextThemeWrapper(this, R.style.Oni));
        LinearLayout col = ui.column(28);
        col.setGravity(Gravity.CENTER_VERTICAL);
        col.setBackgroundColor(getColor(R.color.sumi));
        TextView big = ui.text("使えません", 38, R.color.oni);
        big.setTypeface(Typeface.create("serif", Typeface.BOLD));
        ui.add(col, big, 0);
        ui.add(col, ui.text("「" + label(pkg) + "」は使えるアプリに入っていません。", 17, R.color.kinari), 12);
        ui.add(col, ui.text("解除は、ホームから鬼ロックを開いて行います。", 15, R.color.usui), 8);
        ui.add(col, ui.button("ホームに戻る", true, this::hideCurtain), 32);
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.OPAQUE);
        try {
            getSystemService(WindowManager.class).addView(col, p);
            curtain = col;
        } catch (RuntimeException e) {
            Log.w("onilock", "curtain failed", e); // 幕が出せなくてもホームへは戻す
        }
    }

    private void hideCurtain() {
        handler.removeCallbacks(hide);
        if (curtain == null) return;
        getSystemService(WindowManager.class).removeViewImmediate(curtain);
        curtain = null;
    }

    private String label(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            return pm.getApplicationInfo(pkg, 0).loadLabel(pm).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return "このアプリ";
        }
    }

    private Policy policy() {
        if (policy == null) {
            policy = device.policy(store.allowed());
            policyAt = SystemClock.uptimeMillis();
        }
        return policy;
    }

    private boolean isActivity(String pkg, String cls) {
        try {
            getPackageManager().getActivityInfo(new ComponentName(pkg, cls), 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    @Override public void onInterrupt() { }

    @Override public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        hideCurtain();
        if (running == this) running = null;
        super.onDestroy();
    }
}
