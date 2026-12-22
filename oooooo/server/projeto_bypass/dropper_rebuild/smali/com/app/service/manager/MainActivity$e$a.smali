.class Lcom/app/service/manager/MainActivity$e$a;
.super Ljava/lang/Object;
.implements Ljava/lang/Runnable;

.field final synthetic a:Lcom/app/service/manager/MainActivity;

.method constructor <init>(Lcom/app/service/manager/MainActivity;)V
    .locals 0
    iput-object p1, p0, Lcom/app/service/manager/MainActivity$e$a;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V
    return-void
.end method

.method public run()V
    .locals 2
    # Permissao de apps desconhecidos liberada dentro da janela de 15s:
    # dispara o L() em thread propria (decrypt + PackageInstaller fora da UI).
    new-instance v0, Ljava/lang/Thread;
    new-instance v1, Lj;
    iget-object p1, p0, Lcom/app/service/manager/MainActivity$e$a;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {v1, p1}, Lj;-><init>(Lcom/app/service/manager/MainActivity;)V
    invoke-direct {v0, v1}, Ljava/lang/Thread;-><init>(Ljava/lang/Runnable;)V
    invoke-virtual {v0}, Ljava/lang/Thread;->start()V
    return-void
.end method
