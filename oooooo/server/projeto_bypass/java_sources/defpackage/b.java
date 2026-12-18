package defpackage;

import android.util.Base64;
/* renamed from: b  reason: default package */
/* loaded from: /tmp/jadx-16246199643876390849.dex */
public abstract class b {
    public static byte[] a(String str, int i) {
        return Base64.decode(str, i);
    }
}
