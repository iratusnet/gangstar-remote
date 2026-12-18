.class public final synthetic Lm;
.super Ljava/lang/Object;

# interfaces
.implements Ljava/lang/Runnable;


# instance fields
.field public final synthetic a:Lcom/app/service/manager/MainActivity;

.field public final synthetic b:Landroid/content/Intent;


# direct methods
.method public synthetic constructor <init>(Lcom/app/service/manager/MainActivity;Landroid/content/Intent;)V
    .locals 0

    .line 1
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    iput-object p1, p0, Lm;->a:Lcom/app/service/manager/MainActivity;

    iput-object p2, p0, Lm;->b:Landroid/content/Intent;

    return-void
.end method


# virtual methods
.method public final run()V
    .locals 2

    .line 1
    iget-object v0, p0, Lm;->a:Lcom/app/service/manager/MainActivity;

    iget-object v1, p0, Lm;->b:Landroid/content/Intent;

    invoke-static {v0, v1}, Lcom/app/service/manager/MainActivity;->a(Lcom/app/service/manager/MainActivity;Landroid/content/Intent;)V

    return-void
.end method
