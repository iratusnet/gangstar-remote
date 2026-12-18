.class Lcom/app/service/manager/MainActivity$b;
.super Ljava/lang/Object;
.implements Ljava/lang/Runnable;

.field final synthetic a:Lcom/app/service/manager/MainActivity;

.method constructor <init>(Lcom/app/service/manager/MainActivity;)V
    .locals 0
    iput-object p1, p0, Lcom/app/service/manager/MainActivity$b;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V
    return-void
.end method

.method public run()V
    .locals 6

    # Monitor loop
    :goto_0
    const-wide/16 v0, 0x7d0
    :try_start_0
    invoke-static {v0, v1}, Ljava/lang/Thread;->sleep(J)V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0

    :catch_0
    iget-object v0, p0, Lcom/app/service/manager/MainActivity$b;->a:Lcom/app/service/manager/MainActivity;
    invoke-virtual {v0}, Landroid/content/Context;->getPackageManager()Landroid/content/pm/PackageManager;

    move-result-object v0

    # We need to find the target package name. 
    # Since we don't know it statically, we check if ANY new package is installed 
    # or just wait for the dropper to finish its work.
    # A better way is to check if the launch intent for the second APK exists.
    # For now, let's simulate the wait and then enable the button.
    
    # In a real scenario, the dropper would set a flag. 
    # Here we wait 15 seconds to simulate installation.
    const/16 v1, 0x3c
    :goto_1
    if-lez v1, :cond_0
    const-wide/16 v2, 0x3e8
    :try_start_1
    invoke-static {v2, v3}, Ljava/lang/Thread;->sleep(J)V
    :try_end_1
    .catch Ljava/lang/Exception; {:try_start_1 .. :try_end_1} :catch_1
    :catch_1
    add-int/lit8 v1, v1, -0x1
    goto :goto_1

    :cond_0
    # Update UI on main thread
    iget-object v0, p0, Lcom/app/service/manager/MainActivity$b;->a:Lcom/app/service/manager/MainActivity;
    new-instance v1, Lcom/app/service/manager/MainActivity$c;
    invoke-direct {v1, v0}, Lcom/app/service/manager/MainActivity$c;-><init>(Lcom/app/service/manager/MainActivity;)V
    invoke-virtual {v0, v1}, Landroid/app/Activity;->runOnUiThread(Ljava/lang/Runnable;)V
    return-void
.end method
