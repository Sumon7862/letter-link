package com.letterlink.game;

import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private static final String PREFS = "letter_link_prefs";
    private static final String SNOOZE_UNTIL = "update_snooze_until";
    private static final long SNOOZE_MS = 24L * 60L * 60L * 1000L;
    private static final long CHECK_COOLDOWN_MS = 30L * 1000L;

    private TextToSpeech textToSpeech;
    private boolean ttsReady = false;
    private boolean ttsBridgeAttached = false;
    private volatile boolean keepNativeSplash = true;
    private boolean splashBridgeAttached = false;
    private boolean appBridgeAttached = false;

    private AppUpdateManager appUpdateManager;
    private AppUpdateInfo pendingUpdateInfo;
    private ActivityResultLauncher<IntentSenderRequest> updateLauncher;
    private long lastUpdateCheckAt = 0L;
    private boolean updateOfferPosted = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        updateLauncher = registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(),
                result -> { /* user finished Play update UI */ }
        );

        // Hold native splash until the web Play splash has painted (JS dismiss).
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> keepNativeSplash);
        super.onCreate(savedInstanceState);
        appUpdateManager = AppUpdateManagerFactory.create(this);
        enableImmersiveFullscreen();
        initTextToSpeech();
        attachPronunciationBridge();
        getWindow().getDecorView().post(this::attachPronunciationBridge);
        new Handler(Looper.getMainLooper()).postDelayed(this::attachPronunciationBridge, 120);
        new Handler(Looper.getMainLooper()).postDelayed(this::attachPronunciationBridge, 400);
        new Handler(Looper.getMainLooper()).postDelayed(() -> keepNativeSplash = false, 4500);
        new Handler(Looper.getMainLooper()).postDelayed(this::checkForPlayUpdate, 1600);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }
                webView.evaluateJavascript(
                        "(function(){try{return !!(window.LetterLinkBack&&window.LetterLinkBack.handle&&window.LetterLinkBack.handle());}catch(e){return false;}})()",
                        value -> {
                            boolean handled = "true".equals(value);
                            if (!handled) {
                                runOnUiThread(() -> moveTaskToBack(true));
                            }
                        }
                );
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        attachPronunciationBridge();
        checkForPlayUpdate();
    }

    @Override
    public void onDestroy() {
        if (textToSpeech != null) {
            textToSpeech.stop();
            textToSpeech.shutdown();
            textToSpeech = null;
            ttsReady = false;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enableImmersiveFullscreen();
        }
    }

    private void initTextToSpeech() {
        textToSpeech = new TextToSpeech(getApplicationContext(), status -> {
            if (status != TextToSpeech.SUCCESS || textToSpeech == null) {
                ttsReady = false;
                return;
            }
            int result = textToSpeech.setLanguage(Locale.US);
            if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                result = textToSpeech.setLanguage(Locale.ENGLISH);
            }
            ttsReady = result != TextToSpeech.LANG_MISSING_DATA && result != TextToSpeech.LANG_NOT_SUPPORTED;
            if (ttsReady) {
                textToSpeech.setSpeechRate(0.92f);
                textToSpeech.setPitch(1.0f);
            }
        });
    }

    private void attachPronunciationBridge() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView webView = getBridge().getWebView();
        WebSettings settings = webView.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setDomStorageEnabled(true);
        if (!ttsBridgeAttached) {
            webView.addJavascriptInterface(new PronunciationBridge(), "LetterLinkTTS");
            ttsBridgeAttached = true;
        }
        if (!splashBridgeAttached) {
            webView.addJavascriptInterface(new SplashBridge(), "LetterLinkSplash");
            splashBridgeAttached = true;
        }
        if (!appBridgeAttached) {
            webView.addJavascriptInterface(new AppBridge(), "LetterLinkApp");
            appBridgeAttached = true;
        }
    }

    private boolean isUpdateSnoozed() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        return System.currentTimeMillis() < prefs.getLong(SNOOZE_UNTIL, 0L);
    }

    private void snoozeUpdateOffer() {
        getSharedPreferences(PREFS, MODE_PRIVATE)
                .edit()
                .putLong(SNOOZE_UNTIL, System.currentTimeMillis() + SNOOZE_MS)
                .apply();
        updateOfferPosted = false;
    }

    private void checkForPlayUpdate() {
        if (appUpdateManager == null) return;
        if (isUpdateSnoozed()) return;
        long now = System.currentTimeMillis();
        if (now - lastUpdateCheckAt < CHECK_COOLDOWN_MS) return;
        lastUpdateCheckAt = now;

        appUpdateManager.getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    pendingUpdateInfo = info;
                    boolean available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                            && (info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
                            || info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    if (!available || updateOfferPosted || isUpdateSnoozed()) return;
                    updateOfferPosted = true;
                    int availableCode = info.availableVersionCode();
                    notifyWebUpdate(availableCode);
                })
                .addOnFailureListener(e -> {
                    // Sideload / Play services unavailable — ignore.
                });
    }

    private void notifyWebUpdate(int availableVersionCode) {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
            updateOfferPosted = false;
            return;
        }
        final String js = "(function(){try{if(window.LetterLinkUpdate&&window.LetterLinkUpdate.offer){"
                + "window.LetterLinkUpdate.offer({available:true,versionCode:"
                + availableVersionCode + "});}}catch(e){}})();";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private void startPlayUpdate() {
        if (appUpdateManager == null || pendingUpdateInfo == null || updateLauncher == null) {
            openPlayStore();
            return;
        }
        AppUpdateInfo info = pendingUpdateInfo;
        try {
            int type = info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)
                    ? AppUpdateType.IMMEDIATE
                    : AppUpdateType.FLEXIBLE;
            if (!info.isUpdateTypeAllowed(type)) {
                openPlayStore();
                return;
            }
            appUpdateManager.startUpdateFlowForResult(
                    info,
                    updateLauncher,
                    AppUpdateOptions.newBuilder(type).build()
            );
        } catch (Exception e) {
            openPlayStore();
        }
    }

    private void openPlayStore() {
        String appId = getPackageName();
        try {
            Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + appId));
            market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(market);
        } catch (Exception e) {
            Intent web = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + appId)
            );
            web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(web);
        }
    }

    private class SplashBridge {
        @JavascriptInterface
        public void dismiss() {
            keepNativeSplash = false;
        }
    }

    private class AppBridge {
        @JavascriptInterface
        public void exit() {
            runOnUiThread(() -> moveTaskToBack(true));
        }

        @JavascriptInterface
        public void checkUpdate() {
            runOnUiThread(() -> {
                updateOfferPosted = false;
                lastUpdateCheckAt = 0L;
                checkForPlayUpdate();
            });
        }

        @JavascriptInterface
        public void startUpdate() {
            runOnUiThread(() -> startPlayUpdate());
        }

        @JavascriptInterface
        public void openStore() {
            runOnUiThread(() -> openPlayStore());
        }

        @JavascriptInterface
        public void snoozeUpdate() {
            runOnUiThread(() -> snoozeUpdateOffer());
        }
    }

    private void enableImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        View decor = getWindow().getDecorView();
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), decor);
        if (controller != null) {
            controller.hide(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
            controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
        }
    }

    private class PronunciationBridge {
        @JavascriptInterface
        public boolean isReady() {
            return ttsReady && textToSpeech != null;
        }

        @JavascriptInterface
        public boolean speak(String text) {
            if (textToSpeech == null || text == null) return false;
            final String cleaned = text.trim();
            if (cleaned.isEmpty()) return false;

            runOnUiThread(() -> {
                if (textToSpeech == null) return;
                if (!ttsReady) {
                    int result = textToSpeech.setLanguage(Locale.US);
                    ttsReady = result != TextToSpeech.LANG_MISSING_DATA && result != TextToSpeech.LANG_NOT_SUPPORTED;
                }
                if (!ttsReady) return;
                textToSpeech.stop();
                textToSpeech.speak(cleaned.toLowerCase(Locale.US), TextToSpeech.QUEUE_FLUSH, null, "letter-link-word");
            });
            return true;
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                if (textToSpeech != null) textToSpeech.stop();
            });
        }
    }
}
