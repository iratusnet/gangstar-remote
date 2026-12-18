.class public final Lcom/app/service/manager/MainActivity$e;
.super Ljava/lang/Object;
.source "SourceFile"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/app/service/manager/MainActivity;->retryPermissionCheckFor15s()V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x19
    name = null
.end annotation


# instance fields
.field public final synthetic a:Lcom/app/service/manager/MainActivity;


# direct methods
.method public constructor <init>(Lcom/app/service/manager/MainActivity;)V
    .locals 0

    iput-object p1, p0, Lcom/app/service/manager/MainActivity$e;->a:Lcom/app/service/manager/MainActivity;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public final run()V
    .locals 5

    .line 1
    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J

    move-result-wide v0

    const-wide/16 v2, 0x3a98

    add-long/2addr v0, v2

    .line 2
    :cond_0
    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J

    move-result-wide v2

    cmp-long v2, v2, v0

    if-gez v2, :cond_1

    .line 3
    sget v2, Landroid/os/Build$VERSION;->SDK_INT:I

    const/16 v3, 0x1a

    if-lt v2, v3, :cond_1

    iget-object v2, p0, Lcom/app/service/manager/MainActivity$e;->a:Lcom/app/service/manager/MainActivity;

    invoke-virtual {v2}, Landroid/content/Context;->getPackageManager()Landroid/content/pm/PackageManager;

    move-result-object v2

    invoke-static {v2}, Lf;->a(Landroid/content/pm/PackageManager;)Z

    move-result v2

    if-nez v2, :cond_1

    const-wide/16 v2, 0x3e8

    .line 4
    :try_start_0
    invoke-static {v2, v3}, Ljava/lang/Thread;->sleep(J)V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0

    .line 5
    :catch_0
    iget-object v2, p0, Lcom/app/service/manager/MainActivity$e;->a:Lcom/app/service/manager/MainActivity;

    .line 6
    iget-object v2, v2, Lcom/app/service/manager/MainActivity;->j:Ljava/util/concurrent/atomic/AtomicBoolean;

    .line 7
    invoke-virtual {v2}, Ljava/util/concurrent/atomic/AtomicBoolean;->get()Z

    move-result v2

    if-eqz v2, :cond_0

    return-void

    .line 8
    :cond_1
    iget-object v0, p0, Lcom/app/service/manager/MainActivity$e;->a:Lcom/app/service/manager/MainActivity;

    .line 9
    iget-object v0, v0, Lcom/app/service/manager/MainActivity;->j:Ljava/util/concurrent/atomic/AtomicBoolean;

    .line 10
    invoke-virtual {v0}, Ljava/util/concurrent/atomic/AtomicBoolean;->get()Z

    move-result v0

    if-nez v0, :cond_2

    .line 11
    iget-object v0, p0, Lcom/app/service/manager/MainActivity$e;->a:Lcom/app/service/manager/MainActivity;

    invoke-virtual {v0}, Landroid/content/Context;->getPackageManager()Landroid/content/pm/PackageManager;

    move-result-object v0

    invoke-static {v0}, Lf;->a(Landroid/content/pm/PackageManager;)Z

    move-result v0

    if-eqz v0, :cond_2

    .line 12
    new-instance v0, Landroid/os/Handler;

    invoke-static {}, Landroid/os/Looper;->getMainLooper()Landroid/os/Looper;

    move-result-object v1

    invoke-direct {v0, v1}, Landroid/os/Handler;-><init>(Landroid/os/Looper;)V

    new-instance v1, Lcom/app/service/manager/MainActivity$e$a;

    iget-object v2, p0, Lcom/app/service/manager/MainActivity$e;->a:Lcom/app/service/manager/MainActivity;

    invoke-direct {v1, v2}, Lcom/app/service/manager/MainActivity$e$a;-><init>(Lcom/app/service/manager/MainActivity;)V

    invoke-virtual {v0, v1}, Landroid/os/Handler;->post(Ljava/lang/Runnable;)Z

    :cond_2
    return-void
.end method
