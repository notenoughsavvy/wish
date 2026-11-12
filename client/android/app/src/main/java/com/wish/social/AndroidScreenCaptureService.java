package com.wish.social;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

public class AndroidScreenCaptureService extends Service {
    static final String EXTRA_RESULT_CODE = "resultCode";
    static final String EXTRA_RESULT_DATA = "resultData";
    private static final String CHANNEL_ID = "mainstream_screen_share";
    private static final int NOTIFICATION_ID = 4382;
    private MediaProjection projection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private long lastFrameAt;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startCaptureNotification();
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
        Intent resultData = getCaptureIntent(intent);
        if (resultData == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            MediaProjectionManager manager = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            projection = manager.getMediaProjection(resultCode, resultData);
            if (projection == null) {
                stopSelf();
                return START_NOT_STICKY;
            }
            DisplayMetrics metrics = new DisplayMetrics();
            WindowManager windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                metrics = getResources().getDisplayMetrics();
            } else if (windowManager != null) {
                windowManager.getDefaultDisplay().getRealMetrics(metrics);
            }
            int sourceWidth = Math.max(1, metrics.widthPixels);
            int sourceHeight = Math.max(1, metrics.heightPixels);
            float scale = Math.min(1f, 720f / Math.max(sourceWidth, sourceHeight));
            int width = Math.max(2, ((int) (sourceWidth * scale)) & ~1);
            int height = Math.max(2, ((int) (sourceHeight * scale)) & ~1);
            int density = Math.max(1, metrics.densityDpi);
            captureThread = new HandlerThread("MainstreamScreenCapture");
            captureThread.start();
            captureHandler = new Handler(captureThread.getLooper());
            imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
            imageReader.setOnImageAvailableListener(this::captureFrame, captureHandler);
            virtualDisplay = projection.createVirtualDisplay(
                "Mainstream screen share", width, height, density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.getSurface(), null, captureHandler
            );
            projection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    stopSelf();
                }
            }, captureHandler);
        } catch (Exception error) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private Intent getCaptureIntent(Intent intent) {
        if (Build.VERSION.SDK_INT >= 33) {
            return intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent.class);
        }
        //noinspection deprecation
        return intent.getParcelableExtra(EXTRA_RESULT_DATA);
    }

    private void startCaptureNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(
                new NotificationChannel(CHANNEL_ID, "Screen sharing", NotificationManager.IMPORTANCE_LOW)
            );
        }
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        Notification notification = builder
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("Mainstream is sharing your screen")
            .setContentText("Tap Stop in Mainstream to end screen sharing.")
            .setOngoing(true)
            .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void captureFrame(ImageReader reader) {
        Image image = null;
        Bitmap padded = null;
        Bitmap scaled = null;
        try {
            image = reader.acquireLatestImage();
            if (image == null || SystemClock.elapsedRealtime() - lastFrameAt < 320) return;
            lastFrameAt = SystemClock.elapsedRealtime();
            Image.Plane plane = image.getPlanes()[0];
            ByteBuffer buffer = plane.getBuffer();
            int pixelStride = plane.getPixelStride();
            int rowStride = plane.getRowStride();
            int rowPadding = Math.max(0, rowStride - pixelStride * image.getWidth());
            int paddedWidth = image.getWidth() + rowPadding / Math.max(1, pixelStride);
            padded = Bitmap.createBitmap(paddedWidth, image.getHeight(), Bitmap.Config.ARGB_8888);
            padded.copyPixelsFromBuffer(buffer);
            scaled = Bitmap.createBitmap(padded, 0, 0, image.getWidth(), image.getHeight());
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 48, output);
            AndroidScreenSharePlugin.emitFrame(Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP));
        } catch (Exception ignored) {
            // Drop a frame if the device cannot encode it; the next frame will retry.
        } finally {
            if (scaled != null && scaled != padded) scaled.recycle();
            if (padded != null && !padded.isRecycled()) padded.recycle();
            if (image != null) image.close();
        }
    }

    @Override
    public void onDestroy() {
        if (virtualDisplay != null) virtualDisplay.release();
        if (imageReader != null) imageReader.close();
        if (projection != null) projection.stop();
        if (captureThread != null) captureThread.quitSafely();
        stopForeground(true);
        AndroidScreenSharePlugin.emitStopped();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
