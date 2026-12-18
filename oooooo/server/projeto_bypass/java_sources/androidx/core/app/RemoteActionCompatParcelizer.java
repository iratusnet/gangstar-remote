package androidx.core.app;

import android.app.PendingIntent;
import androidx.core.graphics.drawable.IconCompat;
/* loaded from: /tmp/jadx-16246199643876390849.dex */
public class RemoteActionCompatParcelizer {
    public static RemoteActionCompat read(w wVar) {
        RemoteActionCompat remoteActionCompat = new RemoteActionCompat();
        remoteActionCompat.a = (IconCompat) wVar.v(remoteActionCompat.a, 1);
        remoteActionCompat.b = wVar.l(remoteActionCompat.b, 2);
        remoteActionCompat.c = wVar.l(remoteActionCompat.c, 3);
        remoteActionCompat.d = (PendingIntent) wVar.r(remoteActionCompat.d, 4);
        remoteActionCompat.e = wVar.h(remoteActionCompat.e, 5);
        remoteActionCompat.f = wVar.h(remoteActionCompat.f, 6);
        return remoteActionCompat;
    }

    public static void write(RemoteActionCompat remoteActionCompat, w wVar) {
        wVar.x(false, false);
        wVar.M(remoteActionCompat.a, 1);
        wVar.D(remoteActionCompat.b, 2);
        wVar.D(remoteActionCompat.c, 3);
        wVar.H(remoteActionCompat.d, 4);
        wVar.z(remoteActionCompat.e, 5);
        wVar.z(remoteActionCompat.f, 6);
    }
}
