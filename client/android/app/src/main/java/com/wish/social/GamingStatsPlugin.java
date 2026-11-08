package com.wish.social;

import android.app.AppOpsManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Process;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(name = "GamingStats")
public class GamingStatsPlugin extends Plugin {
    private boolean hasUsageAccess() {
        AppOpsManager appOps = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode = appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            getContext().getPackageName()
        );
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void hasUsageAccess(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", hasUsageAccess());
        call.resolve(result);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open Android Usage Access settings.", error);
        }
    }

    @PluginMethod
    public void getRecentGames(PluginCall call) {
        if (!hasUsageAccess()) {
            JSObject result = new JSObject();
            result.put("permissionGranted", false);
            result.put("games", new JSArray());
            call.resolve(result);
            return;
        }

        try {
            long end = System.currentTimeMillis();
            long start = end - 7L * 24L * 60L * 60L * 1000L;
            UsageStatsManager manager = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
            List<UsageStats> records = manager == null ? null :
                manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end);

            Map<String, UsageStats> merged = new HashMap<>();
            if (records != null) {
                for (UsageStats record : records) {
                    if (record.getTotalTimeInForeground() <= 0) continue;
                    UsageStats existing = merged.get(record.getPackageName());
                    if (existing == null) {
                        merged.put(record.getPackageName(), record);
                    } else {
                        existing.add(record);
                    }
                }
            }

            PackageManager packageManager = getContext().getPackageManager();
            List<Map.Entry<String, UsageStats>> games = new ArrayList<>();
            for (Map.Entry<String, UsageStats> entry : merged.entrySet()) {
                if (entry.getKey().equals(getContext().getPackageName())) continue;
                try {
                    ApplicationInfo appInfo = packageManager.getApplicationInfo(entry.getKey(), 0);
                    if (appInfo.category == ApplicationInfo.CATEGORY_GAME) games.add(entry);
                } catch (PackageManager.NameNotFoundException ignored) {
                    // The app may have been uninstalled after its usage was recorded.
                }
            }

            Collections.sort(games, new Comparator<Map.Entry<String, UsageStats>>() {
                @Override
                public int compare(Map.Entry<String, UsageStats> first, Map.Entry<String, UsageStats> second) {
                    return Long.compare(second.getValue().getLastTimeUsed(), first.getValue().getLastTimeUsed());
                }
            });

            JSArray gameArray = new JSArray();
            int count = 0;
            for (Map.Entry<String, UsageStats> entry : games) {
                if (count++ >= 8) break;
                JSObject game = new JSObject();
                game.put("packageName", entry.getKey());
                game.put("name", packageManager.getApplicationLabel(
                    packageManager.getApplicationInfo(entry.getKey(), 0)
                ).toString());
                game.put("playtimeMinutes", Math.round(entry.getValue().getTotalTimeInForeground() / 60000.0));
                game.put("lastPlayedAt", entry.getValue().getLastTimeUsed());
                game.put("status", "recent");
                gameArray.put(game);
            }

            JSObject result = new JSObject();
            result.put("permissionGranted", true);
            result.put("periodDays", 7);
            result.put("games", gameArray);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not read Android game usage. Check Usage Access permission.", error);
        }
    }
}
