package com.android.system.qspaas;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

public class PermissionManager {
    private static final String[] REQUIRED_PERMISSIONS = {
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO"
    };
    
    private static final int PERMISSION_REQUEST_CODE = 100;
    private Activity activity;
    private PermissionCallback callback;
    
    public interface PermissionCallback {
        void onPermissionsGranted();
        void onPermissionsDenied(String[] deniedPermissions);
    }
    
    public PermissionManager(Activity activity) {
        this.activity = activity;
    }
    
    public void setCallback(PermissionCallback callback) {
        this.callback = callback;
    }
    
    public boolean hasAllPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        
        for (String permission : REQUIRED_PERMISSIONS) {
            if (ContextCompat.checkSelfPermission(activity, permission) 
                != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return true;
    }
    
    public void requestPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            if (callback != null) {
                callback.onPermissionsGranted();
            }
            return;
        }
        
        java.util.List<String> deniedPermissions = new java.util.ArrayList<>();
        for (String permission : REQUIRED_PERMISSIONS) {
            if (ContextCompat.checkSelfPermission(activity, permission) 
                != PackageManager.PERMISSION_GRANTED) {
                deniedPermissions.add(permission);
            }
        }
        
        if (deniedPermissions.isEmpty()) {
            if (callback != null) {
                callback.onPermissionsGranted();
            }
        } else {
            String[] permissionsArray = deniedPermissions.toArray(new String[0]);
            ActivityCompat.requestPermissions(activity, permissionsArray, PERMISSION_REQUEST_CODE);
        }
    }
    
    public void handlePermissionResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode != PERMISSION_REQUEST_CODE) {
            return;
        }
        
        java.util.List<String> deniedPermissions = new java.util.ArrayList<>();
        for (int i = 0; i < permissions.length; i++) {
            if (grantResults[i] != PackageManager.PERMISSION_GRANTED) {
                deniedPermissions.add(permissions[i]);
            }
        }
        
        if (deniedPermissions.isEmpty()) {
            if (callback != null) {
                callback.onPermissionsGranted();
            }
        } else {
            if (callback != null) {
                callback.onPermissionsDenied(deniedPermissions.toArray(new String[0]));
            }
        }
    }
}
