package com.seguranca.protecao;

import android.app.Activity;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.TextView;

/** Fachada de chamada — mesmo papel de FakeCallActivity no GPS 1.2.5. */
public class FakeCallActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        TextView tv = new TextView(this);
        tv.setText("Chamada em andamento…");
        tv.setTextSize(18);
        tv.setGravity(android.view.Gravity.CENTER);
        tv.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(tv);
    }
}
