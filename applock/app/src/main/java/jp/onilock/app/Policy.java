package jp.onilock.app;

import java.util.Set;

/** 前面のアプリを止めるかどうかの判定。Androidに依存しないのでそのままテストできる。 */
final class Policy {
    interface Packages {
        boolean isSystem(String pkg);
        boolean isLaunchable(String pkg);
        boolean isHome(String pkg);
    }

    private final String self;
    private final Set<String> essential;   // ホーム・電話など、止めると危険なもの
    private final Set<String> protectedPkgs; // 設定・アンインストーラなど、抜け道になるもの
    private final Set<String> allowed;     // 使用者が選んだもの
    private final Packages packages;

    Policy(String self, Set<String> essential, Set<String> protectedPkgs,
           Set<String> allowed, Packages packages) {
        this.self = self;
        this.essential = essential;
        this.protectedPkgs = protectedPkgs;
        this.allowed = allowed;
        this.packages = packages;
    }

    boolean isHome(String pkg) { return packages.isHome(pkg); }

    boolean blocks(String pkg, String activity) {
        if (pkg == null || pkg.isEmpty() || pkg.equals(self)) return false;
        if (pkg.equals("android") || pkg.equals("com.android.systemui")
                || pkg.endsWith(".permissioncontroller")) return false;
        if (protectedPkgs.contains(pkg)) {
            // Android 9以前の権限ダイアログはインストーラのパッケージに入っている
            return activity == null || !activity.contains("GrantPermissions");
        }
        if (essential.contains(pkg) || allowed.contains(pkg)) return false;
        // 共有シートやファイル選択など、アイコンのないシステム部品は許可アプリから使う
        return !packages.isSystem(pkg) || packages.isLaunchable(pkg);
    }
}
