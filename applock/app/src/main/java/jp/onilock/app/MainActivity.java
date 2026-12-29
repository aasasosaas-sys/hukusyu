package jp.onilock.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private Ui ui;
    private Store store;
    private Device device;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        ui = new Ui(this);
        store = new Store(this);
        device = new Device(this);
    }

    @Override protected void onResume() {
        super.onResume();
        if (!store.chosen()) store.setAllowed(device.defaults());
        render();
    }

    private void render() {
        LinearLayout col = ui.column(24);
        TextView title = ui.text("鬼ロック", 34, R.color.kinari);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        ui.add(col, title, 8);
        if (store.locked()) renderLocked(col); else renderSetup(col);
        ScrollView s = new ScrollView(this);
        s.addView(col);
        setContentView(s);
    }

    private void renderLocked(LinearLayout col) {
        ui.add(col, ui.text("制限中", 22, R.color.oni), 4);
        ui.add(col, ui.text(DateFormat.format("M月d日 kk:mm", store.since()) + " から。許可したアプリ "
                + store.allowed().size() + "個と電話だけが使えます。", 16, R.color.usui), 8);
        if (!device.guardOn()) {
            ui.add(col, ui.text("監視がオフになっています。ユーザー補助で鬼ロックをオンに戻してください。",
                    16, R.color.kin), 24);
            ui.add(col, ui.button("ユーザー補助を開く", true, this::openAccessibility), 12);
        }
        ui.add(col, ui.button("円周率300桁で解除する", false,
                () -> startActivity(new Intent(this, UnlockActivity.class))), 32);
    }

    private void renderSetup(LinearLayout col) {
        ui.add(col, ui.text("選んだアプリ以外を使えなくします。解除には円周率300桁が必要です。",
                16, R.color.usui), 8);

        boolean guard = device.guardOn(), admin = device.adminOn();
        int n = store.allowed().size();
        step(col, "使えるアプリ", n + "個を許可中。電話はいつでも使えます。", n > 0, "選ぶ",
                () -> startActivity(new Intent(this, PickActivity.class)));
        step(col, "監視", guard ? "オン" : "許可していないアプリを閉じるために必要です。", guard,
                "オンにする", this::explainAccessibility);
        step(col, "アンインストール防止", admin ? "オン" : "制限中にアプリを消せなくします。", admin,
                "オンにする", this::requestAdmin);
        boolean bat = device.batteryOk();
        step(col, "電池の最適化から除外", bat ? "済み" : "任意。機種によっては監視が止められるのを防ぎます。", bat,
                "除外する", this::requestBattery);
        if (device.owner()) {
            ui.add(col, ui.text("最強モード: OSレベルの制限も有効です。", 15, R.color.kin), 16);
        }

        boolean ready = guard && admin;
        TextView start = ui.button("制限を開始する", true, this::confirmLock);
        start.setEnabled(ready);
        start.setAlpha(ready ? 1f : .4f);
        ui.add(col, start, 28);
        if (!ready) ui.add(col, ui.text("監視とアンインストール防止をオンにすると開始できます。",
                14, R.color.usui), 8);
        ui.add(col, ui.button("このアプリを消す", false, this::uninstall), 12);
    }

    private void step(LinearLayout col, String name, String note, boolean done, String act, Runnable r) {
        LinearLayout card = ui.column(16);
        card.setBackgroundResource(R.drawable.panel);
        TextView h = ui.text(name + (done ? "  ✓" : ""), 18, done ? R.color.kin : R.color.kinari);
        h.setTypeface(null, Typeface.BOLD);
        card.addView(h);
        ui.add(card, ui.text(note, 15, R.color.usui), 2);
        // アプリ選びだけは、済んだあとも変えられる
        if (!done || act.equals("選ぶ")) ui.add(card, ui.button(act, false, r), 12);
        ui.add(col, card, 14);
    }

    private void explainAccessibility() {
        String msg = "鬼ロックは「ユーザー補助」を使い、いま開いているアプリの名前を確認します。"
                + "画面の内容は保存せず、通信もしません。\n\n次の画面で「鬼ロック」を選び、オンにしてください。"
                + "ショートカットはオフのままにします。";
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle("監視をオンにする")
                .setPositiveButton("設定を開く", (d, w) -> openAccessibility());
        if (Build.VERSION.SDK_INT >= 33) {
            msg += "\n\n「制限付き設定」と出てオンにできないときは、一度その画面を出したあとで"
                    + "「アプリ情報」を開き、右上の︙から「制限付き設定を許可」を選んでください。";
            b.setNeutralButton("アプリ情報", (d, w) -> open(new Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self())));
        }
        b.setMessage(msg).show();
    }

    private void openAccessibility() { open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); }

    private void requestAdmin() {
        open(new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
                .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, device.admin())
                .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, getString(R.string.admin_desc)));
    }

    private void requestBattery() {
        open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, self()));
    }

    private void confirmLock() {
        new AlertDialog.Builder(this).setTitle("本当に開始しますか？")
                .setMessage("・許可した" + store.allowed().size() + "個のアプリと電話以外は開けません\n"
                        + "・「設定」も開けません\n"
                        + "・鬼ロックは消せません\n"
                        + "・許可するアプリはあとから変えられません\n\n"
                        + "解除するには、円周率の小数点以下300桁を1つも間違えずに入力します。"
                        + "ほかの解除方法は用意していません。")
                .setNegativeButton("やめる", null)
                .setPositiveButton("開始する", (d, w) -> {
                    if (!device.lock(store)) toast("開始できませんでした。設定を確認してください。");
                    render();
                }).show();
    }

    private void uninstall() {
        if (device.releaseForUninstall(store)) deleteWhenFree(20);
    }

    /** 管理者権限の取り消しは少し遅れて効くので、外れるのを待ってから削除画面を出す。 */
    private void deleteWhenFree(int tries) {
        if (device.adminOn() && tries > 0) {
            getWindow().getDecorView().postDelayed(() -> deleteWhenFree(tries - 1), 150);
        } else {
            open(new Intent(Intent.ACTION_DELETE, self()));
        }
    }

    private Uri self() { return Uri.fromParts("package", getPackageName(), null); }

    private void open(Intent i) {
        try {
            startActivity(i);
        } catch (RuntimeException e) {
            toast("この画面を開けませんでした。端末の「設定」から操作してください。");
        }
    }

    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
}
