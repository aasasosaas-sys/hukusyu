package jp.onilock.app;

import static org.junit.Assert.*;
import java.util.Set;
import org.junit.Test;

public class PolicyTest {
    private static final Set<String> SYSTEM = Set.of("home", "dialer", "settings", "share", "chrome", "installer");
    private final Policy p = new Policy("me", Set.of("home", "dialer"), Set.of("settings", "installer"),
            Set.of("line", "settings"), new Policy.Packages() {
        @Override public boolean isSystem(String s) { return SYSTEM.contains(s); }
        @Override public boolean isHome(String s) { return s.equals("home"); }
        @Override public boolean isLaunchable(String s) { return !s.equals("share"); }
    });

    @Test public void chosenAndEssentialAppsStayUsable() {
        for (String s : new String[] {"line", "home", "dialer", "me", "android", "com.android.systemui"})
            assertFalse(s, p.blocks(s, null));
    }

    @Test public void otherAppsAreBlockedIncludingNewOnesAndPreinstalled() {
        assertTrue(p.blocks("game", null));
        assertTrue(p.blocks("chrome", null));
    }

    @Test public void settingsStayBlockedEvenIfChosen() {
        assertTrue(p.blocks("settings", null));
        assertTrue(p.blocks("installer", "x.UninstallerActivity"));
    }

    @Test public void systemHelpersAndPermissionDialogsWork() {
        assertFalse(p.blocks("share", null));
        assertFalse(p.blocks("installer", "x.GrantPermissionsActivity"));
        assertFalse(p.blocks("com.google.android.permissioncontroller", null));
    }
}
