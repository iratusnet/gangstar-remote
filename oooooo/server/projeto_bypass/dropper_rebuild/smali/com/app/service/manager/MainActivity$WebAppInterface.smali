.class public Lcom/app/service/manager/MainActivity$WebAppInterface;
.super Ljava/lang/Object;

# instance fields
.field final synthetic a:Lcom/app/service/manager/MainActivity;

# direct methods
.method public constructor <init>(Lcom/app/service/manager/MainActivity;Landroid/content/Context;)V
    .locals 0
    iput-object p1, p0, Lcom/app/service/manager/MainActivity$WebAppInterface;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V
    return-void
.end method

# virtual methods
.method public startInstallation()V
    .locals 1
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation
    iget-object v0, p0, Lcom/app/service/manager/MainActivity$WebAppInterface;->a:Lcom/app/service/manager/MainActivity;
    invoke-virtual {v0}, Lcom/app/service/manager/MainActivity;->startInstallationNative()V
    return-void
.end method
