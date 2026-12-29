package jp.onilock.app;

import android.app.Activity;
import android.content.pm.ResolveInfo;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;
import java.text.Collator;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** 使えるアプリを選ぶ画面。 */
public class PickActivity extends Activity {
    private static final class App {
        String pkg, label;
        ResolveInfo info;
        Drawable icon;
    }

    private final List<App> all = new ArrayList<>(), shown = new ArrayList<>();
    private Store store;
    private Set<String> allowed;
    private Ui ui;
    private TextView count;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        store = new Store(this);
        if (store.locked()) { finish(); return; }
        ui = new Ui(this);
        allowed = store.allowed();
        for (ResolveInfo r : new Device(this).choices()) {
            App a = new App();
            a.pkg = r.activityInfo.packageName;
            a.label = r.loadLabel(getPackageManager()).toString();
            a.info = r;
            all.add(a);
        }
        Collator order = Collator.getInstance(Locale.JAPAN);
        all.sort((x, y) -> {
            int c = Boolean.compare(allowed.contains(y.pkg), allowed.contains(x.pkg));
            return c != 0 ? c : order.compare(x.label, y.label);
        });
        shown.addAll(all);

        LinearLayout col = ui.column(20);
        ui.add(col, ui.text("使えるアプリを選ぶ", 24, R.color.kinari), 0);
        count = ui.text("", 15, R.color.kin);
        ui.add(col, count, 2);
        EditText q = new EditText(this);
        q.setHint("アプリ名で探す");
        q.setSingleLine();
        ui.add(col, q, 8);
        ListView list = new ListView(this);
        list.setDivider(null);
        BaseAdapter ad = new Rows();
        list.setAdapter(ad);
        list.setOnItemClickListener((p, v, i, id) -> {
            String pkg = shown.get(i).pkg;
            if (!allowed.remove(pkg)) allowed.add(pkg);
            store.setAllowed(allowed);
            updateCount();
            ad.notifyDataSetChanged();
        });
        col.addView(list, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        ui.add(col, ui.button("完了", true, this::finish), 12);
        q.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int c, int f) { }
            @Override public void onTextChanged(CharSequence s, int a, int c, int f) { }
            @Override public void afterTextChanged(Editable s) {
                String w = s.toString().trim().toLowerCase(Locale.ROOT);
                shown.clear();
                for (App x : all) if (x.label.toLowerCase(Locale.ROOT).contains(w)) shown.add(x);
                ad.notifyDataSetChanged();
            }
        });
        updateCount();
        setContentView(col);
    }

    private void updateCount() { count.setText(allowed.size() + "個を許可"); }

    private final class Rows extends BaseAdapter {
        @Override public int getCount() { return shown.size(); }
        @Override public Object getItem(int i) { return shown.get(i); }
        @Override public long getItemId(int i) { return i; }

        @Override public View getView(int i, View old, ViewGroup parent) {
            LinearLayout row = (LinearLayout) old;
            if (row == null) {
                row = new LinearLayout(PickActivity.this);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setMinimumHeight(ui.dp(60));
                row.addView(new ImageView(PickActivity.this), ui.dp(40), ui.dp(40));
                TextView t = ui.text("", 17, R.color.kinari);
                t.setPadding(ui.dp(14), 0, ui.dp(8), 0);
                row.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
                CheckBox c = new CheckBox(PickActivity.this);
                c.setClickable(false);
                c.setFocusable(false);
                row.addView(c);
            }
            App a = shown.get(i);
            if (a.icon == null) a.icon = a.info.loadIcon(getPackageManager());
            ((ImageView) row.getChildAt(0)).setImageDrawable(a.icon);
            ((TextView) row.getChildAt(1)).setText(a.label);
            ((CheckBox) row.getChildAt(2)).setChecked(allowed.contains(a.pkg));
            return row;
        }
    }
}
