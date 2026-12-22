package com.parkzone.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.GeolocationPermissions;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

public final class DemoActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/index.html";
    private static final int LOCATION_REQUEST = 10;

    private WebView app;
    private String locationOrigin;
    private GeolocationPermissions.Callback locationCallback;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        app = new WebView(this);
        app.getSettings().setJavaScriptEnabled(true);
        app.getSettings().setDomStorageEnabled(true);
        app.getSettings().setAllowFileAccess(false);
        app.getSettings().setAllowContentAccess(false);
        app.getSettings().setGeolocationEnabled(true);
        app.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String address) {
                Uri uri = Uri.parse(address);
                if (isPackagedOrigin(uri)) return false;
                if ("https".equals(uri.getScheme()) || "tel".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ignored) {
                        // The device may lack a handler for this link.
                    }
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String address) {
                Uri uri = Uri.parse(address);
                if (!isPackagedOrigin(uri)) return null;
                String path = uri.getPath();
                if (path == null || "/".equals(path)) path = "/index.html";
                if (!path.matches("/[A-Za-z0-9._/-]+") || path.contains("..")) {
                    return emptyResponse();
                }
                try {
                    InputStream asset = getAssets().open("public" + path);
                    String extension = path.substring(path.lastIndexOf('.') + 1);
                    String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
                    if ("js".equals(extension)) mime = "text/javascript";
                    if ("woff2".equals(extension)) mime = "font/woff2";
                    return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, null, asset);
                } catch (IOException ignored) {
                    return emptyResponse();
                }
            }
        });
        app.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!isPackagedOrigin(Uri.parse(origin))) {
                    callback.invoke(origin, false, false);
                } else if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                } else if (locationCallback == null) {
                    locationOrigin = origin;
                    locationCallback = callback;
                    askForLocation();
                } else {
                    callback.invoke(origin, false, false);
                }
            }
        });
        setContentView(app);
        app.loadUrl(START_URL);
    }

    private static boolean isPackagedOrigin(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    private static WebResourceResponse emptyResponse() {
        return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
    }

    private boolean hasLocationPermission() {
        return checkCallingOrSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkCallingOrSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void askForLocation() {
        try {
            getClass().getMethod("requestPermissions", String[].class, int.class).invoke(this,
                new Object[] { new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, LOCATION_REQUEST });
        } catch (ReflectiveOperationException ignored) {
            finishLocationRequest();
        }
    }

    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == LOCATION_REQUEST) finishLocationRequest();
    }

    private void finishLocationRequest() {
        if (locationCallback == null) return;
        locationCallback.invoke(locationOrigin, hasLocationPermission(), false);
        locationCallback = null;
        locationOrigin = null;
    }

    @Override
    public void onBackPressed() {
        if (app.canGoBack()) app.goBack();
        else super.onBackPressed();
    }
}
