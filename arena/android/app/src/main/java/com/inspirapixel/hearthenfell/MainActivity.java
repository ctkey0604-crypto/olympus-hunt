package com.inspirapixel.hearthenfell;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

/**
 * Hearthenfell for Android: the game, full screen, held sideways.
 *
 * It plays the live game at olympushunt.com/hearthenfell/, so signing in (the InspiraPixel account, on Olympus Hunt's
 * page), friends and online play work as on the web, and every update of the game reaches the app at once. With no
 * connection it plays the copy of the game bundled in the app (solo, against bots), served from a private https
 * address so its saved progress works.
 *
 * Around the game: the screen stays on, the system bars stay hidden (a swipe from the edge shows them for a moment),
 * the game keeps clear of a camera cutout, the Back button asks the game first (it pauses a match, closes a panel), and
 * leaving the app pauses the match. Links to anywhere but the game's own site open in the browser.
 */
public class MainActivity extends ComponentActivity {
    static final String SITE = "olympushunt.com";
    static final String HOME = "https://" + SITE + "/hearthenfell/";
    static final String LOCAL = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN + "/assets/index.html";

    private WebView web;
    private boolean offline;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        // The game sits in a frame that keeps it clear of a camera cutout (the frame shows the game's dark there).
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xFF130D0B);
        web = new WebView(this);
        web.setBackgroundColor(0xFF130D0B);
        frame.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(frame);
        ViewCompat.setOnApplyWindowInsetsListener(frame, (v, insets) -> {
            Insets cut = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
            v.setPadding(cut.left, cut.top, cut.right, cut.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        hideBars();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                       // saved settings, progress and the sign-in
        s.setMediaPlaybackRequiresUserGesture(false);       // (the game's sounds start after the first tap anyway)
        s.setUserAgentString(s.getUserAgentString() + " HearthenfellApp/" + BuildConfig.VERSION_NAME);   // the game hides its full screen button for this

        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return assets.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String host = u.getHost();
                if (SITE.equals(host) || WebViewAssetLoader.DEFAULT_DOMAIN.equals(host)) return false;   // the game's own site: here
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* nowhere to open it */ }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap icon) {
                if (url != null && url.startsWith(HOME)) offline = false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame() && !offline) goOffline();   // no connection: the bundled game
            }
        });

        // Back: the game decides first; then back a page (from Olympus Hunt's sign-in, say); else the app steps aside.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript("(function(){try{return window.hfBack?String(window.hfBack()):'none'}catch(e){return 'none'}})()", r -> {
                    if ("\"true\"".equals(r)) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });

        if (state != null) web.restoreState(state);
        else if (online()) web.loadUrl(HOME);
        else goOffline();
    }

    private void goOffline() {
        offline = true;
        web.loadUrl(LOCAL);
    }

    private boolean online() {
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        if (cm == null) return true;
        NetworkCapabilities c = cm.getNetworkCapabilities(cm.getActiveNetwork());
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void hideBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("window.hfPause&&window.hfPause()", null);   // a match pauses when you leave
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        hideBars();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
