package com.zhc.companionlite;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private EditText serverInput;
    private TextView status;
    private TextView output;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        SharedPreferences prefs = getSharedPreferences("zhc", MODE_PRIVATE);
        String savedServer = prefs.getString("server", "http://192.168.50.71:4788");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(18), dp(16), dp(16));
        root.setBackgroundColor(0xfff6f7fb);

        TextView title = new TextView(this);
        title.setText("ZHC Companion");
        title.setTextSize(26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(0xff111827);
        root.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Local project browser");
        subtitle.setTextColor(0xff64748b);
        subtitle.setTextSize(14);
        root.addView(subtitle);

        serverInput = new EditText(this);
        serverInput.setSingleLine(true);
        serverInput.setText(savedServer);
        serverInput.setTextSize(14);
        serverInput.setSelectAllOnFocus(false);
        root.addView(serverInput, new LinearLayout.LayoutParams(-1, dp(48)));

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.CENTER);
        buttons.setPadding(0, dp(8), 0, dp(8));
        root.addView(buttons);

        Button health = new Button(this);
        health.setText("Health");
        buttons.addView(health, new LinearLayout.LayoutParams(0, dp(44), 1));

        Button projects = new Button(this);
        projects.setText("Projects");
        buttons.addView(projects, new LinearLayout.LayoutParams(0, dp(44), 1));

        status = new TextView(this);
        status.setText("Set server URL, then tap Health or Projects.");
        status.setTextColor(0xff0f766e);
        status.setTextSize(13);
        status.setPadding(0, dp(8), 0, dp(8));
        root.addView(status);

        ScrollView scroll = new ScrollView(this);
        output = new TextView(this);
        output.setTextColor(0xff111827);
        output.setTextSize(13);
        output.setTypeface(Typeface.MONOSPACE);
        output.setTextIsSelectable(true);
        output.setPadding(dp(12), dp(12), dp(12), dp(12));
        scroll.addView(output);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        setContentView(root);

        health.setOnClickListener(v -> request("/health"));
        projects.setOnClickListener(v -> request("/projects"));
    }

    private void request(String path) {
        String base = serverInput.getText().toString().trim();
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        getSharedPreferences("zhc", MODE_PRIVATE).edit().putString("server", base).apply();
        String target = base + path;
        status.setText("Requesting " + target);
        output.setText("");
        executor.execute(() -> {
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(target).openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(10000);
                conn.setRequestMethod("GET");
                int code = conn.getResponseCode();
                BufferedReader reader = new BufferedReader(new InputStreamReader(
                    code >= 400 ? conn.getErrorStream() : conn.getInputStream(),
                    StandardCharsets.UTF_8
                ));
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line).append('\n');
                }
                main.post(() -> {
                    status.setText("HTTP " + code);
                    output.setText(body.toString());
                });
            } catch (Exception error) {
                main.post(() -> {
                    status.setText("Request failed");
                    output.setText(error.toString());
                });
            }
        });
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }
}

