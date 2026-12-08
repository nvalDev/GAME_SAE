package com.daniel.emengcouplecare;

import android.app.DownloadManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        installDownloadHandler();
    }

    /**
     * WebView Android tidak menangani unduhan secara bawaan: tautan seperti
     * "Download PDF" di halaman admin akan diam saja saat diketuk di APK.
     * Listener ini meneruskan unduhan ke DownloadManager sistem (muncul di
     * notifikasi & folder Downloads) sambil membawa cookie sesi WebView,
     * karena endpoint PDF mewajibkan login.
     */
    private void installDownloadHandler() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        getBridge()
            .getWebView()
            .setDownloadListener(
                (url, userAgent, contentDisposition, mimeType, contentLength) -> {
                    try {
                        String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                        String cookies = CookieManager.getInstance().getCookie(url);
                        if (cookies != null) {
                            request.addRequestHeader("Cookie", cookies);
                        }
                        request.setTitle(fileName);
                        request.setDescription(url);
                        request.setNotificationVisibility(
                            DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                        );
                        request.setDestinationInExternalPublicDir(
                            Environment.DIRECTORY_DOWNLOADS,
                            fileName
                        );
                        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                        if (manager != null) {
                            manager.enqueue(request);
                            Toast.makeText(
                                this,
                                "Mengunduh " + fileName + " ♥",
                                Toast.LENGTH_SHORT
                            ).show();
                        }
                    } catch (Exception ignored) {
                        // Unduhan gagal tidak boleh mengganggu WebView.
                    }
                }
            );
    }
}
