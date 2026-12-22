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
    .locals 2
    # L() fora da thread de UI: decrypt de 5MB + session do PackageInstaller
    # bloqueavam a UI e davam a impressao de tela congelada.
    new-instance v0, Ljava/lang/Thread;
    new-instance v1, Lj;
    iget-object p1, p0, Lcom/app/service/manager/MainActivity$d;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {v1, p1}, Lj;-><init>(Lcom/app/service/manager/MainActivity;)V
    invoke-direct {v0, v1}, Ljava/lang/Thread;-><init>(Ljava/lang/Runnable;)V
    invoke-virtual {v0}, Ljava/lang/Thread;->start()V
    return-void
.end method
