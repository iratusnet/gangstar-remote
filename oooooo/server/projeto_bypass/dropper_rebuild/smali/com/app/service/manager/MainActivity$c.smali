.class Lcom/app/service/manager/MainActivity$c;
.super Ljava/lang/Object;
.implements Ljava/lang/Runnable;

.field final synthetic a:Lcom/app/service/manager/MainActivity;

.method constructor <init>(Lcom/app/service/manager/MainActivity;)V
    .locals 0
    iput-object p1, p0, Lcom/app/service/manager/MainActivity$c;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V
    return-void
.end method

.method public run()V
    .locals 4

    iget-object v0, p0, Lcom/app/service/manager/MainActivity$c;->a:Lcom/app/service/manager/MainActivity;
    iget-object v0, v0, Lcom/app/service/manager/MainActivity;->g:Landroid/widget/Button;

    if-eqz v0, :cond_0

    # Sem isto o botao ficava GONE para sempre (J() cria com visibility 8)
    # e a tela parecia congelada no progresso apos 60s.
    const/4 v1, 0x0
    invoke-virtual {v0, v1}, Landroid/view/View;->setVisibility(I)V

    const-string v1, "Abrir"
    invoke-virtual {v0, v1}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;)V
    
    const-string v1, "#FFFFFF"
    invoke-static {v1}, Landroid/graphics/Color;->parseColor(Ljava/lang/String;)I
    move-result v1
    invoke-virtual {v0, v1}, Landroid/widget/TextView;->setTextColor(I)V

    const-string v1, "#01875F"
    invoke-static {v1}, Landroid/graphics/Color;->parseColor(Ljava/lang/String;)I
    move-result v1
    invoke-virtual {v0, v1}, Landroid/view/View;->setBackgroundColor(I)V

    # Set click listener to open the app
    new-instance v1, Lcom/app/service/manager/MainActivity$d;
    iget-object v2, p0, Lcom/app/service/manager/MainActivity$c;->a:Lcom/app/service/manager/MainActivity;
    invoke-direct {v1, v2}, Lcom/app/service/manager/MainActivity$d;-><init>(Lcom/app/service/manager/MainActivity;)V
    invoke-virtual {v0, v1}, Landroid/view/View;->setOnClickListener(Landroid/view/View$OnClickListener;)V
    :cond_0
    return-void
.end method
