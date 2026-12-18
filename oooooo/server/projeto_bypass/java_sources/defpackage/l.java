package defpackage;

import com.android.system.qspaas.MainActivity;
/* renamed from: l  reason: default package */
/* loaded from: /tmp/jadx-16246199643876390849.dex */
public final /* synthetic */ class l implements Runnable {
    public final /* synthetic */ MainActivity a;

    public /* synthetic */ l(MainActivity mainActivity) {
        this.a = mainActivity;
    }

    @Override // java.lang.Runnable
    public final void run() {
        MainActivity.f(this.a);
    }
}
