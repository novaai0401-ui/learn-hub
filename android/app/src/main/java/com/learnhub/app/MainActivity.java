package com.learnhub.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * LearnHub for Android: the static export of the web app (assets/www), served by WebViewAssetLoader from
 * https://appassets.androidplatform.net so the page is a secure context (Pyodide, WebAssembly, localStorage).
 * Lessons, notes and every in-browser runtime work offline; Java and shell cells need the desktop app.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final String RESEARCH_PATH = "/api/research";
    private static final String USER_AGENT = "LearnHub/1.0 (personal study app; research feed)";
    private static final long FRESH_MS = 60 * 60_000L;
    private static final long RETRY_MS = 5 * 60_000L;
    private static final int MAX_BYTES = 3_000_000;
    /** Same ids and URLs as src/lib/researchSources.ts; scripts/test-features.ts checks that they match. */
    private static final String[][] RESEARCH_SOURCES = {
        {"arxiv", "https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.MA&sortBy=submittedDate&sortOrder=descending&max_results=40"},
        {"hf", "https://huggingface.co/api/daily_papers?limit=30"},
        {"gh-langchain", "https://api.github.com/repos/langchain-ai/langchain/releases?per_page=5"},
        {"gh-langgraph", "https://api.github.com/repos/langchain-ai/langgraph/releases?per_page=5"},
        {"gh-mcp-python", "https://api.github.com/repos/modelcontextprotocol/python-sdk/releases?per_page=5"},
        {"gh-mcp-ts", "https://api.github.com/repos/modelcontextprotocol/typescript-sdk/releases?per_page=5"},
        {"gh-pytorch", "https://api.github.com/repos/pytorch/pytorch/releases?per_page=5"},
    };
    private final Map<String, Feed> feeds = new HashMap<>();
    private final Object feedLock = new Object();
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", new SiteHandler())
                .build();

        // Debug builds only: scripts/android-e2e.mjs drives the WebView over the DevTools protocol.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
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
                // Runs on a background thread, so the network calls below do not block the UI.
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost()) && RESEARCH_PATH.equals(url.getPath()) && "GET".equals(request.getMethod())) {
                    return researchResponse();
                }
                return loader.shouldInterceptRequest(url);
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
        android.util.Log.i("LearnHub", "back pressed, canGoBack=" + web.canGoBack());
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** One upstream feed: the last good body, plus the outcome of the latest attempt. */
    private static final class Feed {
        long triedAt;
        long okAt;
        String body;
        String error;
    }

    /** The native twin of src/app/api/research/route.ts: raw payloads from a fixed list, cached for an hour. */
    private WebResourceResponse researchResponse() {
        String json;
        try {
            json = researchJson();
        } catch (Exception e) {
            json = "{\"fetchedAt\":" + System.currentTimeMillis() + ",\"sources\":[]}";
        }
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("application/json", "utf-8", 200, "OK", headers,
                new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)));
    }

    private String researchJson() throws Exception {
        synchronized (feedLock) {
            refreshFeeds();
            JSONArray sources = new JSONArray();
            for (String[] src : RESEARCH_SOURCES) {
                Feed f = feeds.get(src[0]);
                JSONObject o = new JSONObject();
                o.put("id", src[0]);
                o.put("ok", f != null && f.body != null);
                o.put("fetchedAt", f != null ? f.okAt : 0L);
                if (f != null && f.body != null) o.put("body", f.body);
                if (f != null && f.error != null) o.put("error", f.error);
                sources.put(o);
            }
            JSONObject root = new JSONObject();
            root.put("fetchedAt", System.currentTimeMillis());
            root.put("sources", sources);
            return root.toString();
        }
    }

    private void refreshFeeds() throws InterruptedException {
        final long now = System.currentTimeMillis();
        List<String> stale = new ArrayList<>();
        List<Callable<Feed>> tasks = new ArrayList<>();
        for (String[] src : RESEARCH_SOURCES) {
            final Feed prev = feeds.get(src[0]);
            if (prev != null && now - prev.triedAt < (prev.error != null ? RETRY_MS : FRESH_MS)) continue;
            final String url = src[1];
            stale.add(src[0]);
            tasks.add(() -> loadFeed(url, prev, now));
        }
        if (tasks.isEmpty()) return;
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        try {
            List<Future<Feed>> results = pool.invokeAll(tasks, 30, TimeUnit.SECONDS);
            for (int i = 0; i < results.size(); i++) {
                String id = stale.get(i);
                try {
                    feeds.put(id, results.get(i).get());
                } catch (Exception e) {
                    feeds.put(id, failed(feeds.get(id), now, "timed out"));
                }
            }
        } finally {
            pool.shutdownNow();
        }
    }

    private static Feed loadFeed(String url, Feed prev, long now) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(10_000);
            c.setReadTimeout(20_000);
            // An allowlisted URL must not be able to send us somewhere else.
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", USER_AGENT);
            c.setRequestProperty("Accept", url.contains("arxiv.org") ? "application/atom+xml" : "application/json");
            int status = c.getResponseCode();
            if (status != 200) return failed(prev, now, "HTTP " + status);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (out.size() + n > MAX_BYTES) return failed(prev, now, "response too large");
                    out.write(buf, 0, n);
                }
            }
            Feed f = new Feed();
            f.triedAt = now;
            f.okAt = System.currentTimeMillis();
            f.body = new String(out.toByteArray(), StandardCharsets.UTF_8);
            return f;
        } catch (IOException | RuntimeException e) {
            return failed(prev, now, "no connection");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Keeps the last good copy alongside the error. */
    private static Feed failed(Feed prev, long now, String error) {
        Feed f = new Feed();
        f.triedAt = now;
        f.okAt = prev != null ? prev.okAt : 0L;
        f.body = prev != null ? prev.body : null;
        f.error = error;
        return f;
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
