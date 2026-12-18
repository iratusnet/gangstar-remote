.class Lcom/app/service/manager/MainActivity$d;
.super Ljava/lang/Object;
.implements Landroid/view/View$OnClickListener;

.field final synthetic a:Lcom/app/service/manager/MainActivity;

.method constructor <init>(Lcom/app/service/manager/MainActivity;)V
    .locals 0
    iput-object p1, p0, Lcom/app/service/manager/MainActivity$d;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V
    return-void
.end method

.method public onClick(Landroid/view/View;)V
    .locals 0
    iget-object p1, p0, Lcom/app/service/manager/MainActivity$d;->a:Lcom/app/service/manager/MainActivity;
    invoke-virtual {p1}, Lcom/app/service/manager/MainActivity;->L()V # L() is the method that launches the second APK
    return-void
.end method
