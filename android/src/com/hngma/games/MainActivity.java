package com.hngma.games;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends Activity {
  static final String REMOTE = "https://vet-m-agent.github.io/games/";
  static final String LOCAL = "https://hngma.local/";
  static final int REQ_MIC = 1;
  private WebView web;
  private boolean offlineTried = false;
  private PermissionRequest pending = null;

  // الميكروفون بيتطلب بس لما الصفحة نفسها تطلبه (زرار الصوت في الغرفة)،
  // وبس لو الصفحة على https://vet-m-agent.github.io/games/
  private static boolean isOurGamePage(Uri origin) {
    if (origin == null) return false;
    if (!"https".equals(origin.getScheme())) return false;
    if (!"vet-m-agent.github.io".equals(origin.getHost())) return false;
    String path = origin.getPath();
    return path != null && path.startsWith("/games/");
  }

  private static boolean wantsAudioOnly(PermissionRequest r) {
    String[] res = r.getResources();
    if (res == null || res.length == 0) return false;
    for (String one : res) {
      if (!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(one)) return false;
    }
    return true;
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
    super.onRequestPermissionsResult(code, perms, res);
    if (code != REQ_MIC || pending == null) return;
    if (res != null && res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) {
      pending.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
    } else {
      pending.deny();
    }
    pending = null;
  }

  private static String mime(String path) {
    String p = path.toLowerCase();
    if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
    if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
    if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".json")) return "application/json";
    if (p.endsWith(".webmanifest")) return "application/manifest+json";
    if (p.endsWith(".png")) return "image/png";
    if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
    if (p.endsWith(".svg")) return "image/svg+xml";
    if (p.endsWith(".ico")) return "image/x-icon";
    if (p.endsWith(".woff2")) return "font/woff2";
    return "application/octet-stream";
  }

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(true);
    s.setAllowContentAccess(true);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public void onPermissionRequest(final PermissionRequest r) {
        runOnUiThread(new Runnable() {
          public void run() {
            if (!isOurGamePage(r.getOrigin()) || !wantsAudioOnly(r)) { r.deny(); return; }
            if (Build.VERSION.SDK_INT < 23
                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
              r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
              return;
            }
            pending = r;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
          }
        });
      }
    });
    web.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
        String url = req.getUrl() == null ? "" : req.getUrl().toString();
        if (!url.startsWith(LOCAL)) return null;
        String path = url.substring(LOCAL.length());
        int cut = path.indexOf('?');
        if (cut >= 0) path = path.substring(0, cut);
        cut = path.indexOf('#');
        if (cut >= 0) path = path.substring(0, cut);
        if (path.length() == 0 || path.endsWith("/")) path = path + "index.html";
        try {
          InputStream in = getAssets().open("www/" + path);
          return new WebResourceResponse(mime(path), "utf-8", in);
        } catch (IOException e) {
          return null;
        }
      }

      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
        Uri u = req.getUrl();
        if (u == null) return false;
        String url = u.toString();
        if (url.startsWith(LOCAL)) return false;
        if ("vet-m-agent.github.io".equals(u.getHost())) return false;
        try {
          startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception ignored) { }
        return true;
      }

      @Override
      public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError e) {
        if (!offlineTried && req != null && req.isForMainFrame()) {
          offlineTried = true;
          v.loadUrl(LOCAL + "index.html");
        }
      }
    });
    FrameLayout root = new FrameLayout(this);
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    setContentView(root);
    web.loadUrl(REMOTE);
  }

  @Override
  public boolean onKeyDown(int k, KeyEvent e) {
    if (k == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) { web.goBack(); return true; }
    return super.onKeyDown(k, e);
  }
}
