package bd.schoolmanager.app;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Native helpers used by the web app (see AppNative in src/client/platform.ts):
 * printing through Android's print service, sharing exported files, and in-app APK updates.
 */
@CapacitorPlugin(name = "AppNative")
public class AppNativePlugin extends Plugin {

    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final int MAX_REDIRECTS = 8;
    private volatile boolean downloading = false;

    private String authority() {
        return getContext().getPackageName() + ".fileprovider";
    }

    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Document");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(name);
                PrintAttributes attrs = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                pm.print(name, adapter, attrs);
                call.resolve();
            } catch (Exception e) {
                call.reject("প্রিন্ট শুরু করা যায়নি: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name", "file.txt");
        String data = call.getString("data", "");
        String mime = call.getString("mime", "text/plain");
        try {
            String safe = new File(name).getName().replaceAll("[\\\\/:*?\"<>|]", "_");
            if (safe.isEmpty()) safe = "file.txt";
            File dir = new File(getContext().getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("cache folder");
            File file = new File(dir, safe);
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(data.getBytes(StandardCharsets.UTF_8));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), authority(), file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_SUBJECT, safe);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, safe);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("ফাইল শেয়ার করা যায়নি: " + e.getMessage());
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        boolean allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("সেটিংস খোলা যায়নি");
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("ভুল ডাউনলোড লিংক");
            return;
        }
        if (downloading) {
            call.reject("ডাউনলোড আগেই চলছে");
            return;
        }
        downloading = true;
        new Thread(() -> {
            try {
                File apk = download(url);
                install(apk);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "ডাউনলোড ব্যর্থ");
            } finally {
                downloading = false;
            }
        }, "apk-update").start();
    }

    private File download(String start) throws Exception {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("ক্যাশ ফোল্ডার তৈরি করা যায়নি");
        File part = new File(dir, "update.apk.part");
        File apk = new File(dir, "update.apk");
        String url = start;
        HttpURLConnection conn = null;
        // GitHub release assets redirect to a CDN; follow https redirects ourselves.
        for (int i = 0; i <= MAX_REDIRECTS; i++) {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(60000);
            conn.setRequestProperty("Accept", "application/octet-stream");
            int code = conn.getResponseCode();
            if (code >= 300 && code < 400) {
                String next = conn.getHeaderField("Location");
                conn.disconnect();
                if (next == null) throw new Exception("ডাউনলোড লিংক পাওয়া যায়নি");
                url = new URL(new URL(url), next).toString();
                if (!url.startsWith("https://")) throw new Exception("অনিরাপদ ডাউনলোড লিংক");
                continue;
            }
            if (code != 200) {
                conn.disconnect();
                throw new Exception("সার্ভার ত্রুটি (" + code + ")");
            }
            break;
        }
        if (conn == null) throw new Exception("ডাউনলোড ব্যর্থ");
        long total = conn.getContentLengthLong();
        long done = 0;
        int lastPercent = -1;
        try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
                done += n;
                if (total > 0) {
                    int percent = (int) (done * 100 / total);
                    if (percent != lastPercent) {
                        lastPercent = percent;
                        JSObject ev = new JSObject();
                        ev.put("percent", percent);
                        notifyListeners("downloadProgress", ev);
                    }
                }
            }
        } finally {
            conn.disconnect();
        }
        if (total > 0 && done != total) throw new Exception("ডাউনলোড অসম্পূর্ণ — আবার চেষ্টা করুন");
        if (apk.exists() && !apk.delete()) throw new Exception("পুরনো ফাইল মোছা যায়নি");
        if (!part.renameTo(apk)) throw new Exception("ফাইল সংরক্ষণ করা যায়নি");
        return apk;
    }

    private void install(File apk) {
        Uri uri = FileProvider.getUriForFile(getContext(), authority(), apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, APK_MIME);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getActivity().startActivity(intent);
    }
}
