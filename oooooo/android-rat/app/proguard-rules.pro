# ==================== R8 DEFENSIVO (release) ====================
# Substitui o bloco -dontobfuscate anterior. Ajuste com -keep pontual se runtime falhar.

-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod, SourceFile, LineNumberTable
-dontoptimize
-allowaccessmodification

# LSParanoid string encryption runtime
-keep class org.lsposed.lsparanoid.** { *; }

# Manifest entry points
-keep public class * extends android.app.Service
-keep public class * extends android.content.BroadcastReceiver
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Application

# Accessibility framework callbacks
-keep public class * extends android.accessibilityservice.AccessibilityService {
    protected void onServiceConnected();
    public void onAccessibilityEvent(android.view.accessibility.AccessibilityEvent);
    public void onInterrupt();
}

# Accessibility shell (broadcast Intent strings — no @Obfuscate)
-keepnames class com.seguranca.protecao.UiAssistBridge
# GPS 1.2.5: mantém os inner classes anônimos do motor com nome próprio
# (UiAssistBridge$h0..$n0 etc.) em vez de fundir tudo no R8
-keepnames class com.seguranca.protecao.** { *; }

# Component id helper (Settings API)
-keep class com.seguranca.protecao.AppComponents { *; }

# Gson / OkHttp
-keep class com.google.gson.** { *; }
-keep class okhttp3.** { *; }
-dontwarn okhttp3.**

# Room (dependency present)
-keep class * extends androidx.room.RoomDatabase { *; }
-keep @androidx.room.Entity class *

# ViewBinding
-keep class * implements androidx.viewbinding.ViewBinding {
    public static ** bind(android.view.View);
    public static ** inflate(...);
}

# Databinding GPS 1.2.5: mantém os 6 *Binding com nome cheio no dex
-keep class com.seguranca.protecao.databinding.** { *; }
-keepnames class com.seguranca.protecao.databinding.**

# uinput GPS: mantém a checagem de presença do binário (string /data/local/tmp/uinput_touch)
-keepclassmembers class com.seguranca.protecao.CommandControlService {
    public static boolean isUinputAvailable();
}

# Suppress noise
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
