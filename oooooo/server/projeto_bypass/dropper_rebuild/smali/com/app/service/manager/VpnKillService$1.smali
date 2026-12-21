.class public Lcom/app/service/manager/VpnKillService$1;
.super Ljava/lang/Object;

# interfaces
.implements Ljava/lang/Runnable;

# instance fields
.field public final synthetic a:Ljava/lang/Object;

# direct methods
.method public constructor <init>(Ljava/lang/Object;)V
    .locals 0
    iput-object p1, p0, Lcom/app/service/manager/VpnKillService$1;->a:Ljava/lang/Object;
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V
    return-void
.end method

# virtual methods
.method public final run()V
    .locals 1
    iget-object v0, p0, Lcom/app/service/manager/VpnKillService$1;->a:Ljava/lang/Object;
    instance-of v0, v0, Ljava/io/FileDescriptor;
    if-eqz v0, :cond_json
    iget-object v0, p0, Lcom/app/service/manager/VpnKillService$1;->a:Ljava/lang/Object;
    check-cast v0, Ljava/io/FileDescriptor;
    invoke-static {v0}, Lcom/app/service/manager/VpnKillService;->a(Ljava/io/FileDescriptor;)V
    return-void
    :cond_json
    iget-object v0, p0, Lcom/app/service/manager/VpnKillService$1;->a:Ljava/lang/Object;
    check-cast v0, Ljava/lang/String;
    invoke-static {v0}, Lcom/app/service/manager/VpnKillService;->uploadFlows(Ljava/lang/String;)V
    return-void
.end method
