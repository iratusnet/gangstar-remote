package com.seguranca.protecao;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;

/**
 * Perfil GPS 1.2.5: esta é a activity de consentimento de captura
 * (no motor anterior era ScreenCaptureActivity, ausente no GPS).
 * API < 30: takeScreenshot (AccessibilityService) só existe a partir da API 30.
 * Abre o consentimento do MediaProjection uma única vez e sobe o
 * ScreenCaptureService, que captura via VirtualDisplay + ImageReader e envia
 * os frames pelo mesmo pipeline binário (0x01) do takeScreenshot.
 */
public class CaptureConsentActivity extends Activity {

    private static final String TAG = "ScreenCapture";
    private static final int REQ_MEDIA_PROJECTION = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getIntent() != null && getIntent().getBooleanExtra("start_capture", false)) {
            MediaProjectionManager mpm =
                    (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            if (mpm != null) {
                startActivityForResult(mpm.createScreenCaptureIntent(), REQ_MEDIA_PROJECTION);
                return;
            }
        }
        finish();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_MEDIA_PROJECTION && resultCode == RESULT_OK && data != null) {
            try {
                // Persiste o desejo: sem isso o sticky restart achava active=false
                // e fazia stopSelf sem re-prompt — painel preso em "Aguardando frames".
                UiAssistBridge.rememberSilentVnc(this, true, 0);
                Intent svc = new Intent(this, ScreenCaptureService.class);
                svc.putExtra("projection_result", data);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(svc);
                } else {
                    startService(svc);
                }
                Log.d(TAG, "MediaProjection consentido, ScreenCaptureService iniciado");
            } catch (Exception e) {
                Log.e(TAG, "Falha ao subir ScreenCaptureService: " + e.getMessage());
            }
        } else {
            Log.w(TAG, "Consentimento MediaProjection negado/cancelado");
        }
        UiAssistBridge.clearMediaProjectionPrompt();
        finish();
    }
}
