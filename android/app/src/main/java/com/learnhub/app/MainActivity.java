package com.learnhub.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.io.InputStream;

/**
 * LearnHub for Android: the static export of the web app (assets/www), served by WebViewAssetLoader from
 * https://appassets.androidplatform.net so the page is a secure context (Pyodide, WebAssembly, localStorage).
 * Lessons, notes and every in-browser runtime work offline; Java and shell cells need the desktop app.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", new SiteHandler())
                .build();

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost())) return false;
                // Links to other sites open in the phone's browser, not inside the app.
                startActivity(new Intent(Intent.ACTION_VIEW, url));
                return true;
            }
        });
        setContentView(web);
        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Maps a URL path to a file in assets/www the way a static host does: "/x/" and "/x" serve "x/index.html". */
    private class SiteHandler implements WebViewAssetLoader.PathHandler {
        @Override
        public WebResourceResponse handle(String path) {
            String p = path.startsWith("/") ? path.substring(1) : path;
            String[] candidates = p.isEmpty() || p.endsWith("/")
                    ? new String[] {p + "index.html"}
                    : new String[] {p, p + "/index.html", p + ".html"};
            for (String c : candidates) {
                try {
                    InputStream in = getAssets().open("www/" + c);
                    return new WebResourceResponse(mimeType(c), null, in);
                } catch (IOException ignored) {
                    // try the next candidate
                }
            }
            try {
                return new WebResourceResponse("text/html", "utf-8", 404, "Not Found", new java.util.HashMap<>(), getAssets().open("www/404.html"));
            } catch (IOException e) {
                return null;
            }
        }
    }

    private static String mimeType(String file) {
        String ext = MimeTypeMap.getFileExtensionFromUrl(file);
        switch (ext) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": case "webmanifest": return "application/json";
            case "txt": return "text/plain";
            case "wasm": return "application/wasm";
            case "svg": return "image/svg+xml";
            case "data": return "application/octet-stream";
            default:
                String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return m != null ? m : "application/octet-stream";
        }
    }
}
