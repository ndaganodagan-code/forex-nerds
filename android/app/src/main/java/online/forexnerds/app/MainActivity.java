package online.forexnerds.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Message;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Set;

/** Shows forexnerds.online as an app. What the app changes on its pages is in shared/app-mode.js. */
public class MainActivity extends Activity {
    private static final String SITE = "https://forexnerds.online";
    private static final Set<String> SITE_ONLY = Collections.singleton(SITE);
    /** The website's Google login, so members keep the same account in the app. A public value. */
    private static final String GOOGLE_CLIENT = "868121661385-a1hom10dguk4j10ggorkk69dve5hj5sc.apps.googleusercontent.com";
    private static final int PICK_FILES = 1;

    private FrameLayout root;
    private WebView web;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenDone;
    private ValueCallback<Uri[]> files;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        setContentView(root);
        // Android 15+ draws apps under the status bar and buttons, so keep the page clear of them and of the keyboard
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets i = fullscreen != null ? Insets.NONE : insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(insets);
        });
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) root.setFitsSystemWindows(true);
        paintBars();
        openWeb(saved);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        }
    }

    private void openWeb(Bundle saved) {
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.page));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Without these the app couldn't hide the payments, so it asks for an update instead of opening
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            web.loadDataWithBaseURL(null, page("Please update your phone's web view",
                    "Open Google Play, search for Android System WebView and tap Update. Then open ForexNerds again.", null),
                    "text/html", "utf-8", null);
            return;
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(true);          // links that open a new tab go to openOutside
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " ForexNerdsApp/android");
        WebView.setWebContentsDebuggingEnabled(getResources().getBoolean(R.bool.inspect));

        WebViewCompat.addDocumentStartJavaScript(web, script(), SITE_ONLY);
        WebViewCompat.addWebMessageListener(web, "FNNative", SITE_ONLY, (view, message, origin, mainFrame, reply) -> {
            if (mainFrame && "google".equals(message.getData())) googleLogin(reply);
        });
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Windows());
        web.setDownloadListener((url, agent, disposition, type, size) -> {
            if (url.startsWith("https:")) openOutside(Uri.parse(url));
            else Toast.makeText(this, "To save this file, open forexnerds.online in your browser.", Toast.LENGTH_LONG).show();
        });
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(SITE + "/");
    }

    private String script() {
        try (InputStream in = getAssets().open("app-mode.js")) {
            byte[] all = new byte[in.available()];
            int at = 0, n;
            while (at < all.length && (n = in.read(all, at, all.length - at)) > 0) at += n;
            return new String(all, 0, at, StandardCharsets.UTF_8);
        } catch (IOException e) { throw new IllegalStateException(e); }
    }

    /** Pages of the website stay in the app. Telegram, WhatsApp, the broker and other sites open outside it. */
    private static boolean ours(Uri u) {
        String host = u.getHost();
        return "https".equals(u.getScheme()) && ("forexnerds.online".equals(host) || "www.forexnerds.online".equals(host));
    }

    private void openOutside(Uri u) {
        String scheme = u.getScheme();
        if (scheme == null || !Set.of("https", "http", "mailto", "tel", "tg", "whatsapp").contains(scheme)) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "No app on this phone can open that link.", Toast.LENGTH_LONG).show(); }
    }

    private static String page(String title, String text, String retry) {
        return "<meta name=viewport content='width=device-width'><meta name=color-scheme content='light dark'>"
                + "<style>body{font:17px/1.5 sans-serif;background:#f4f4f2;color:#111;display:grid;place-content:center;min-height:90vh;padding:0 28px;text-align:center}"
                + "a{display:block;background:#1e8e4e;color:#fff;padding:13px;border-radius:12px;text-decoration:none;font-weight:600}"
                + "@media(prefers-color-scheme:dark){body{background:#000;color:#eee}}</style>"
                + "<h2>" + title + "</h2><p>" + text + "</p>" + (retry == null ? "" : "<a href='" + retry + "'>Try again</a><script>setInterval(()=>{const u=document.querySelector('a').href;fetch(u,{method:'HEAD',cache:'no-store'}).then(()=>{location=u}).catch(()=>{})},4000)</script>");
    }

    private class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
            if (!r.isForMainFrame() || ours(r.getUrl())) return false;
            openOutside(r.getUrl());
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            String back = ours(r.getUrl()) ? r.getUrl().toString().replace("'", "%27").replace("<", "%3C") : SITE + "/";
            view.loadDataWithBaseURL(null, page("No internet", "ForexNerds needs a connection. Check yours, then try again.", back), "text/html", "utf-8", back);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail d) {   // Android closed the page to free memory
            root.removeView(view);
            view.destroy();
            openWeb(null);
            return true;
        }
    }

    private class Windows extends WebChromeClient {
        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean byTap, Message result) {
            if (!byTap) return false;
            WebView catcher = new WebView(MainActivity.this);      // only finds out where the new tab was going
            catcher.setWebViewClient(new WebViewClient() {
                private boolean done;
                private void go(WebView v, Uri u) {
                    if (done || "about".equals(u.getScheme())) return;
                    done = true;
                    if (ours(u)) web.loadUrl(u.toString()); else openOutside(u);
                    v.post(v::destroy);
                }
                @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { go(v, r.getUrl()); return true; }
                @Override public void onPageStarted(WebView v, String url, Bitmap icon) { v.stopLoading(); go(v, Uri.parse(url)); }
            });
            ((WebView.WebViewTransport) result.obj).setWebView(catcher);
            result.sendToTarget();
            return true;
        }

        /** Chart screenshots for the AI analysis */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (files != null) files.onReceiveValue(null);
            files = callback;
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(pick, PICK_FILES); return true; }
            catch (ActivityNotFoundException e) { files = null; return false; }
        }

        /** Full screen charts */
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreen != null) { callback.onCustomViewHidden(); return; }
            fullscreen = view;
            fullscreenDone = callback;
            view.setBackgroundColor(Color.BLACK);
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            showBars(false);
        }

        @Override
        public void onHideCustomView() {
            if (fullscreen == null) return;
            root.removeView(fullscreen);
            fullscreen = null;
            showBars(true);
            fullscreenDone.onCustomViewHidden();
        }
    }

    /* ---------- Google login ---------- */
    private void googleLogin(JavaScriptReplyProxy reply) {
        GetCredentialRequest ask = new GetCredentialRequest.Builder()
                .addCredentialOption(new GetSignInWithGoogleOption.Builder(GOOGLE_CLIENT).build()).build();
        CredentialManager.create(this).getCredentialAsync(this, ask, new CancellationSignal(), getMainExecutor(),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse r) {
                        Credential c = r.getCredential();
                        if (GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                            answer(reply, "token", GoogleIdTokenCredential.createFrom(c.getData()).getIdToken());
                        } else answer(reply, "error", "unexpected-credential");
                    }
                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        // These words pick the message the website shows
                        answer(reply, "error", e instanceof GetCredentialCancellationException ? "user-cancelled" : "google: " + e.getType());
                    }
                });
    }

    private static void answer(JavaScriptReplyProxy reply, String key, String value) {
        try { reply.postMessage(new JSONObject().put(key, value).toString()); }
        catch (JSONException e) { throw new IllegalStateException(e); }
    }

    /* ---------- The phone's bars, Back, and coming and going ---------- */
    private void showBars(boolean show) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (show) c.show(WindowInsets.Type.systemBars()); else c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(show ? (isDark() ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR)
                    : View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
        root.requestApplyInsets();
    }

    private boolean isDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private void paintBars() {
        int color = isDark() ? Color.BLACK : Color.rgb(0xF4, 0xF4, 0xF2);
        root.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(Color.BLACK);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && getWindow().getInsetsController() != null) {
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) light |= WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(isDark() ? 0 : light, light);
        }
    }

    @Override
    public void onConfigurationChanged(@NonNull Configuration c) { super.onConfigurationChanged(c); paintBars(); }

    private void goBack() {
        if (fullscreen != null) web.evaluateJavascript("document.exitFullscreen()", null);
        else if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    @Override
    @SuppressWarnings("deprecation")   // still what Android 12 and older call
    public void onBackPressed() { goBack(); }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILES || files == null) return;
        Uri[] picked = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                picked = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < picked.length; i++) picked[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) picked = new Uri[]{data.getData()};
        }
        files.onReceiveValue(picked);
        files = null;
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
