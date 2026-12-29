package jp.onilock.app;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.PowerManager;
import android.os.UserManager;
import android.provider.AlarmClock;
import android.provider.Settings;
import android.telecom.TelecomManager;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 端末への問い合わせと、制限の開始・解除。 */
final class Device {
    private static final String[] KNOWN_PROTECTED = {
        "com.android.settings", "com.android.settings.intelligence",
        "com.google.android.settings.intelligence",
        "com.android.packageinstaller", "com.google.android.packageinstaller",
        "com.samsung.accessibility", "com.samsung.android.lool", "com.samsung.android.sm",
        "com.miui.securitycenter", "com.miui.packageinstaller",
        "com.coloros.safecenter", "com.oplus.safecenter", "com.coloros.phonemanager",
        "com.oplus.battery", "com.huawei.systemmanager", "com.vivo.permissionmanager",
        "com.iqoo.secure",
    };
    private static final String[] KNOWN_ESSENTIAL = {
        "com.android.phone", "com.android.server.telecom", "com.android.incallui",
        "com.samsung.android.incallui", "com.android.emergency",
        "com.google.android.apps.safetyhub",
        "com.android.cellbroadcastreceiver", "com.google.android.cellbroadcastreceiver",
    };
    private static final String[] RESTRICTIONS = {
        UserManager.DISALLOW_SAFE_BOOT, UserManager.DISALLOW_ADD_USER,
        "no_user_switch", // UserManager.DISALLOW_USER_SWITCH (API 28)
    };

    private final Context c;
    private final PackageManager pm;
    private final DevicePolicyManager dpm;
    private final ComponentName admin;

    Device(Context context) {
        c = context.getApplicationContext();
        pm = c.getPackageManager();
        dpm = c.getSystemService(DevicePolicyManager.class);
        admin = new ComponentName(c, AdminReceiver.class);
    }

    ComponentName admin() { return admin; }

    boolean adminOn() { return dpm.isAdminActive(admin); }

    boolean owner() { return dpm.isDeviceOwnerApp(c.getPackageName()); }

    boolean guardOn() {
        String on = Settings.Secure.getString(c.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (on == null) return false;
        ComponentName me = new ComponentName(c, GuardService.class);
        for (String s : on.split(":")) if (me.equals(ComponentName.unflattenFromString(s))) return true;
        return false;
    }

    boolean batteryOk() {
        return c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName());
    }

    // ---- 判定に使う一覧 ----

    Policy policy(Set<String> allowed) {
        Set<String> prot = protectedPackages();
        Set<String> launchable = launchable();
        String home = home();
        Map<String, Boolean> system = new HashMap<>();
        return new Policy(c.getPackageName(), essential(prot), prot, allowed, new Policy.Packages() {
            @Override public boolean isSystem(String pkg) {
                return system.computeIfAbsent(pkg, Device.this::isSystem);
            }
            @Override public boolean isLaunchable(String pkg) { return launchable.contains(pkg); }
            @Override public boolean isHome(String pkg) { return pkg.equals(home); }
        });
    }

    Set<String> protectedPackages() {
        Set<String> s = new HashSet<>(Arrays.asList(KNOWN_PROTECTED));
        Uri me = Uri.fromParts("package", c.getPackageName(), null);
        Intent[] doors = {
            new Intent(Settings.ACTION_SETTINGS),
            new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS),
            new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me),
            new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN),
            new Intent(Intent.ACTION_DELETE, me),
        };
        for (Intent i : doors) {
            for (ResolveInfo r : pm.queryIntentActivities(i, 0)) {
                if (isSystem(r.activityInfo.packageName)) s.add(r.activityInfo.packageName);
            }
        }
        s.remove("com.android.systemui");
        s.remove("android");
        return s;
    }

    private Set<String> essential(Set<String> prot) {
        Set<String> s = new HashSet<>(Arrays.asList(KNOWN_ESSENTIAL));
        String home = home();
        if (home != null) s.add(home);
        TelecomManager t = c.getSystemService(TelecomManager.class);
        String dialer = t == null ? null : t.getDefaultDialerPackage();
        if (dialer != null) s.add(dialer);
        for (ResolveInfo r : pm.queryIntentActivities(
                new Intent(Intent.ACTION_DIAL, Uri.parse("tel:110")), 0)) {
            if (isSystem(r.activityInfo.packageName)) s.add(r.activityInfo.packageName);
        }
        s.removeAll(prot);
        return s;
    }

    private String home() {
        ResolveInfo r = pm.resolveActivity(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME),
                PackageManager.MATCH_DEFAULT_ONLY);
        return r == null ? null : r.activityInfo.packageName;
    }

    private Set<String> launchable() {
        Set<String> s = new HashSet<>();
        for (ResolveInfo r : pm.queryIntentActivities(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),
                PackageManager.MATCH_DISABLED_COMPONENTS)) s.add(r.activityInfo.packageName);
        return s;
    }

    private boolean isSystem(String pkg) {
        try {
            return (pm.getApplicationInfo(pkg, PackageManager.MATCH_DISABLED_COMPONENTS).flags
                    & ApplicationInfo.FLAG_SYSTEM) != 0;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** 選択画面に出すアプリ。常に使えるものと、許可できないものは出さない。 */
    List<ResolveInfo> choices() {
        Set<String> hide = protectedPackages();
        hide.addAll(essential(hide));
        hide.add(c.getPackageName());
        List<ResolveInfo> out = new ArrayList<>();
        for (ResolveInfo r : pm.queryIntentActivities(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            if (hide.add(r.activityInfo.packageName)) out.add(r);
        }
        return out;
    }

    /** 初期状態で許可しておくもの。鳴っているアラームを止められないと困るので時計だけ入れる。 */
    Set<String> defaults() {
        Set<String> s = new HashSet<>();
        for (ResolveInfo r : pm.queryIntentActivities(new Intent(AlarmClock.ACTION_SHOW_ALARMS), 0)) {
            if (isSystem(r.activityInfo.packageName)) s.add(r.activityInfo.packageName);
        }
        return s;
    }

    // ---- 開始と解除 ----

    boolean lock(Store store) {
        if (!guardOn() || !adminOn() || !store.setLocked(true)) return false;
        if (owner()) applyOwnerPolicy(store);
        GuardService.refresh();
        return true;
    }

    /** デバイスオーナーのときだけ使える、OSレベルの制限。 */
    private void applyOwnerPolicy(Store store) {
        dpm.setUninstallBlocked(admin, c.getPackageName(), true);
        for (String r : RESTRICTIONS) attempt(() -> dpm.addUserRestriction(admin, r));
        Policy policy = policy(store.allowed());
        Set<String> prot = protectedPackages();
        List<String> stop = new ArrayList<>();
        for (String pkg : launchable()) {
            if (!prot.contains(pkg) && policy.blocks(pkg, null)) stop.add(pkg);
        }
        attempt(() -> dpm.setPackagesSuspended(admin, stop.toArray(new String[0]), true));
    }

    void unlock(Store store) {
        store.setLocked(false);
        GuardService.refresh();
        if (owner()) {
            for (String r : RESTRICTIONS) attempt(() -> dpm.clearUserRestriction(admin, r));
            attempt(() -> dpm.setPackagesSuspended(admin, launchable().toArray(new String[0]), false));
            attempt(() -> dpm.setUninstallBlocked(admin, c.getPackageName(), false));
        } else if (adminOn()) {
            dpm.removeActiveAdmin(admin); // これで普通に消せるアプリに戻る
        }
    }

    /** 消せる状態にする。制限中は何もしない。 */
    @SuppressWarnings("deprecation")
    boolean releaseForUninstall(Store store) {
        if (store.locked()) return false;
        if (owner()) dpm.clearDeviceOwnerApp(c.getPackageName());
        if (adminOn()) dpm.removeActiveAdmin(admin);
        return true;
    }

    /** 機種によって使えない項目があっても、残りの処理は続ける。 */
    private static void attempt(Runnable r) {
        try {
            r.run();
        } catch (RuntimeException e) {
            android.util.Log.w("onilock", "policy step failed", e);
        }
    }
}
