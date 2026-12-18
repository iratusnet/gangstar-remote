package androidx.core.graphics.drawable;

import android.content.res.ColorStateList;
import android.os.Parcelable;
/* loaded from: /tmp/jadx-16246199643876390849.dex */
public class IconCompatParcelizer {
    public static IconCompat read(w wVar) {
        IconCompat iconCompat = new IconCompat();
        iconCompat.a = wVar.p(iconCompat.a, 1);
        iconCompat.c = wVar.j(iconCompat.c, 2);
        iconCompat.d = wVar.r(iconCompat.d, 3);
        iconCompat.e = wVar.p(iconCompat.e, 4);
        iconCompat.f = wVar.p(iconCompat.f, 5);
        iconCompat.g = (ColorStateList) wVar.r(iconCompat.g, 6);
        iconCompat.i = wVar.t(iconCompat.i, 7);
        iconCompat.j = wVar.t(iconCompat.j, 8);
        iconCompat.f();
        return iconCompat;
    }

    public static void write(IconCompat iconCompat, w wVar) {
        wVar.x(true, true);
        iconCompat.g(wVar.f());
        int i = iconCompat.a;
        if (-1 != i) {
            wVar.F(i, 1);
        }
        byte[] bArr = iconCompat.c;
        if (bArr != null) {
            wVar.B(bArr, 2);
        }
        Parcelable parcelable = iconCompat.d;
        if (parcelable != null) {
            wVar.H(parcelable, 3);
        }
        int i2 = iconCompat.e;
        if (i2 != 0) {
            wVar.F(i2, 4);
        }
        int i3 = iconCompat.f;
        if (i3 != 0) {
            wVar.F(i3, 5);
        }
        ColorStateList colorStateList = iconCompat.g;
        if (colorStateList != null) {
            wVar.H(colorStateList, 6);
        }
        String str = iconCompat.i;
        if (str != null) {
            wVar.J(str, 7);
        }
        String str2 = iconCompat.j;
        if (str2 != null) {
            wVar.J(str2, 8);
        }
    }
}
