package net.qualicode.ebenvloed;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {

    private static boolean appBackground = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppWindowPlugin.class);
        super.onCreate(savedInstanceState);
        // Draw behind the system bars on all versions (Android 15+ enforces this anyway); the web app pads itself with
        // env(safe-area-inset-*). Light icons for the splash; the app switches to the theme's style afterwards.
        SystemBarStyle light = SystemBarStyle.dark(Color.TRANSPARENT);
        EdgeToEdge.enable(this, light, light);
        if (appBackground) applyAppBackground();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Dark mode switched while the app is open (the activity isn't recreated for uiMode changes).
        if (appBackground) applyAppBackground();
    }

    private void applyAppBackground() {
        getWindow().getDecorView().setBackgroundResource(R.color.app_background);
    }

    /**
     * The window background shows around the web view when Android WebView (< 140) can't draw edge to edge and
     * Capacitor pads it instead. It starts as the splash color (styles.xml) and becomes the app's background once the
     * web splash is gone (src/native/Splash.tsx).
     */
    @CapacitorPlugin(name = "AppWindow")
    public static class AppWindowPlugin extends Plugin {

        @PluginMethod
        public void useAppBackground(PluginCall call) {
            appBackground = true;
            getActivity()
                .runOnUiThread(() -> {
                    ((MainActivity) getActivity()).applyAppBackground();
                    call.resolve();
                });
        }
    }
}
