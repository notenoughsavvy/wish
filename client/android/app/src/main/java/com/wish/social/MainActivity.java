package com.wish.social;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GamingStatsPlugin.class);
        registerPlugin(AndroidScreenSharePlugin.class);
        registerPlugin(AndroidNotificationsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
