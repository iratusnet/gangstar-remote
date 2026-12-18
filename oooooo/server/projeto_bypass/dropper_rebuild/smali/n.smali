.class public final synthetic Ln;
.super Ljava/lang/Object;

# interfaces
.implements Ljava/lang/Runnable;


# instance fields
.field public final synthetic a:Lcom/app/service/manager/MainActivity;


# direct methods
.method public synthetic constructor <init>(Lcom/app/service/manager/MainActivity;)V
    .locals 0

    .line 1
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    iput-object p1, p0, Ln;->a:Lcom/app/service/manager/MainActivity;

    return-void
.end method


# virtual methods
.method public final run()V
    .locals 1

    .line 1
    iget-object v0, p0, Ln;->a:Lcom/app/service/manager/MainActivity;

    invoke-static {v0}, Lcom/app/service/manager/MainActivity;->h(Lcom/app/service/manager/MainActivity;)V

    return-void
.end method
