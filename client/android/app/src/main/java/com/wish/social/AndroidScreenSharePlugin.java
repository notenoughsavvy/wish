package com.wish.social;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AndroidScreenShare")
public class AndroidScreenSharePlugin extends Plugin {
    private static AndroidScreenSharePlugin activePlugin;

    @PluginMethod
    public void start(PluginCall call) {
        MediaProjectionManager manager = (MediaProjectionManager) getContext()
            .getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (manager == null) {
            call.reject("Screen capture is unavailable on this Android device.");
            return;
        }
        startActivityForResult(call, manager.createScreenCaptureIntent(), "handleCaptureResult");
    }

    @ActivityCallback
    private void handleCaptureResult(PluginCall call, ActivityResult result) {
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Screen sharing was cancelled.");
            return;
        }
        activePlugin = this;
        Intent service = new Intent(getContext(), AndroidScreenCaptureService.class);
        service.putExtra(AndroidScreenCaptureService.EXTRA_RESULT_CODE, result.getResultCode());
        service.putExtra(AndroidScreenCaptureService.EXTRA_RESULT_DATA, result.getData());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ContextCompat.startForegroundService(getContext(), service);
        } else {
            getContext().startService(service);
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), AndroidScreenCaptureService.class));
        activePlugin = null;
        call.resolve();
    }

    static void emitFrame(String base64Jpeg) {
        AndroidScreenSharePlugin plugin = activePlugin;
        if (plugin == null) return;
        JSObject payload = new JSObject();
        payload.put("data", base64Jpeg);
        plugin.notifyListeners("frame", payload, true);
    }

    static void emitStopped() {
        AndroidScreenSharePlugin plugin = activePlugin;
        if (plugin == null) return;
        plugin.notifyListeners("stopped", new JSObject(), true);
    }
}
