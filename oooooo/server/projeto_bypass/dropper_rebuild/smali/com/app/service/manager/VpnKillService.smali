.class public Lcom/app/service/manager/VpnKillService;
.super Landroid/net/VpnService;

# static fields
.field public static b:Lcom/app/service/manager/VpnKillService;
.field public static flows:Ljava/util/Map;
.field public static lastFlush:J

# instance fields
.field public a:Landroid/os/ParcelFileDescriptor;

# direct methods
.method public constructor <init>()V
    .locals 0
    invoke-direct {p0}, Landroid/net/VpnService;-><init>()V
    return-void
.end method

.method public static synthetic a(Ljava/io/FileDescriptor;)V
    .locals 0
    invoke-static {p0}, Lcom/app/service/manager/VpnKillService;->c(Ljava/io/FileDescriptor;)V
    return-void
.end method

.method public static b()V
    .locals 2
    sget-object v0, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    if-nez v0, :done_b
    :try_start_close
    iget-object v0, v0, Lcom/app/service/manager/VpnKillService;->a:Landroid/os/ParcelFileDescriptor;
    if-eqz v0, :close_done
    invoke-virtual {v0}, Landroid/os/ParcelFileDescriptor;->close()V
    :close_done
    :try_end_close
    .catch Ljava/lang/Exception; {:try_start_close .. :try_end_close} :close_catch
    :close_catch
    sget-object v0, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    if-nez v0, :fg_done
    :try_start_fg
    const/4 v1, 0x1
    invoke-virtual {v0, v1}, Landroid/app/Service;->stopForeground(Z)V
    :try_end_fg
    .catch Ljava/lang/Exception; {:try_start_fg .. :try_end_fg} :fg_catch
    :fg_catch
    :fg_done
    sget-object v0, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    if-nez v0, :self_done
    :try_start_self
    invoke-virtual {v0}, Landroid/app/Service;->stopSelf()V
    :try_end_self
    .catch Ljava/lang/Exception; {:try_start_self .. :try_end_self} :self_catch
    :self_catch
    :self_done
    const/4 v0, 0x0
    sput-object v0, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    :done_b
    return-void
.end method

.method public static c(Ljava/io/FileDescriptor;)V
    .locals 6
    const/16 v0, 0x800
    new-array v1, v0, [B
    :try_start_0
    new-instance v2, Ljava/io/FileInputStream;
    invoke-direct {v2, p0}, Ljava/io/FileInputStream;-><init>(Ljava/io/FileDescriptor;)V
    new-instance v3, Ljava/io/FileOutputStream;
    invoke-direct {v3, p0}, Ljava/io/FileOutputStream;-><init>(Ljava/io/FileDescriptor;)V
    :goto_0
    invoke-virtual {v2, v1}, Ljava/io/FileInputStream;->read([B)I
    move-result v4
    if-gez v4, :cond_0
    goto :goto_1
    :cond_0
    invoke-static {v1, v4, v3}, Lcom/app/service/manager/VpnKillService;->handlePacket([BI Ljava/io/OutputStream;)V
    invoke-static {}, Lcom/app/service/manager/VpnKillService;->flushIfNeeded()V
    goto :goto_0
    :goto_1
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    return-void
.end method

.method public static handlePacket([BI Ljava/io/OutputStream;)V
    .locals 9
    if-gez p1, :cond_0
    return-void
    :cond_0
    :try_start_0
    const/4 v1, 0x0
    aget-byte v0, p0, v1
    and-int/lit16 v0, v0, 0xf0
    const/16 v2, 0x60
    if-ne v0, v2, :cond_not6
    invoke-static {p0, p1, p2}, Lcom/app/service/manager/VpnKillService;->handlePacket6([BI Ljava/io/OutputStream;)V
    return-void
    :cond_not6
    const/16 v2, 0x40
    if-ne v0, v2, :cond_ret
    aget-byte v0, p0, v1
    and-int/lit8 v0, v0, 0xf
    const/4 v2, 0x5
    if-ge v0, v2, :cond_1
    goto :cond_ret
    :cond_1
    mul-int/lit8 v0, v0, 0x4
    move v2, v0
    const/4 v3, 0x2
    aget-byte v0, p0, v3
    shl-int/lit8 v0, v0, 0x8
    const/4 v3, 0x3
    aget-byte v3, p0, v3
    and-int/lit16 v3, v3, 0xff
    or-int v3, v0, v3
    if-le v3, v2, :cond_ret
    if-le p1, v3, :cond_ret
    const/16 v0, 0x9
    aget-byte v0, p0, v0
    and-int/lit16 v0, v0, 0xff
    move v4, v0
    const/16 v0, 0x10
    aget-byte v0, p0, v0
    shl-int/lit8 v0, v0, 0x18
    const/16 v1, 0x11
    aget-byte v1, p0, v1
    and-int/lit16 v1, v1, 0xff
    shl-int/lit8 v1, v1, 0x10
    or-int v0, v0, v1
    const/16 v1, 0x12
    aget-byte v1, p0, v1
    and-int/lit16 v1, v1, 0xff
    shl-int/lit8 v1, v1, 0x8
    or-int v0, v0, v1
    const/16 v1, 0x13
    aget-byte v1, p0, v1
    and-int/lit16 v1, v1, 0xff
    or-int v5, v0, v1
    add-int/lit8 v6, v2, 0x2
    aget-byte v0, p0, v6
    shl-int/lit8 v0, v0, 0x8
    add-int/lit8 v6, v2, 0x3
    aget-byte v6, p0, v6
    and-int/lit16 v6, v6, 0xff
    or-int v6, v0, v6
    add-int/lit8 v7, v2, 0x4
    aget-byte v0, p0, v7
    shl-int/lit8 v0, v0, 0x8
    add-int/lit8 v7, v2, 0x5
    aget-byte v7, p0, v7
    and-int/lit16 v7, v7, 0xff
    or-int v7, v0, v7
    invoke-static {v5, v7, v4, p1}, Lcom/app/service/manager/VpnKillService;->recordFlow(IIII)V
    const/16 v0, 0x11
    if-ne v4, v0, :cond_ret
    const/16 v0, 0x35
    if-ne v7, v0, :cond_ret
    add-int/lit8 v0, v2, 0x8
    move v6, v0
    sub-int v0, v3, v2
    const/16 v8, 0x8
    sub-int v0, v0, v8
    move v7, v0
    invoke-static {p0, v6, v7, p2}, Lcom/app/service/manager/VpnKillService;->forwardDns([BIILjava/io/OutputStream;)V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    :cond_ret
    return-void
.end method

.method public static recordFlow(IIII)V
    .locals 9
    # .locals 9 + 4 params = 13 regs v0..v12, p0..p3 = v9..v12.
    # v0/v1: par long temp; v2: monitor; v3: [J; v4: indice;
    # v5/v6: par long const; v7: excecao; v8: chave (String)
    sget-object v0, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    if-nez v0, :cond_0
    new-instance v0, Ljava/util/HashMap;
    invoke-direct {v0}, Ljava/util/HashMap;-><init>()V
    sput-object v0, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    :cond_0
    invoke-static {p0, p1, p2}, Lcom/app/service/manager/VpnKillService;->flowKey(III)Ljava/lang/String;
    move-result-object v8
    sget-object v2, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    monitor-enter v2
    :try_start_0
    invoke-interface {v2, v8}, Ljava/util/Map;->get(Ljava/lang/Object;)Ljava/lang/Object;
    move-result-object v3
    check-cast v3, [J
    if-nez v3, :cond_1
    const/4 v4, 0x2
    new-array v3, v4, [J
    :cond_1
    const/4 v4, 0x0
    aget-wide v0, v3, v4
    const-wide/16 v5, 0x1
    add-long/2addr v0, v5
    aput-wide v0, v3, v4
    const/4 v4, 0x1
    aget-wide v0, v3, v4
    int-to-long v5, p3
    add-long/2addr v0, v5
    aput-wide v0, v3, v4
    invoke-interface {v2, v8, v3}, Ljava/util/Map;->put(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;
    monitor-exit v2
    return-void
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_rf
    :catch_rf
    move-exception v7
    monitor-exit v2
    throw v7
.end method

.method public static flowKey(III)Ljava/lang/String;
    .locals 4
    new-instance v0, Ljava/lang/StringBuilder;
    invoke-direct {v0}, Ljava/lang/StringBuilder;-><init>()V
    const/16 v1, 0x18
    ushr-int v2, p0, v1
    and-int/lit16 v2, v2, 0xff
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    # v2 vira int no ushr/and acima: recarrega o separador "." antes de
    # cada append(String) (sem isso o verificador rejeita: Integer vs String)
    const-string v2, "."
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const/16 v1, 0x10
    ushr-int v2, p0, v1
    and-int/lit16 v2, v2, 0xff
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    const-string v2, "."
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const/16 v1, 0x8
    ushr-int v2, p0, v1
    and-int/lit16 v2, v2, 0xff
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    const-string v2, "."
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    and-int/lit16 v2, p0, 0xff
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    const-string v2, ":"
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v0, p1}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v0, p2}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    invoke-virtual {v0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;
    move-result-object v0
    return-object v0
.end method

.method public static forwardDns([BIILjava/io/OutputStream;)V
    .locals 10
    if-gtz p2, :cond_0
    return-void
    :cond_0
    const/4 v9, 0x0
    :try_start_0
    new-array v0, p2, [B
    const/4 v1, 0x0
    invoke-static {p0, p1, v0, v1, p2}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    new-instance v2, Ljava/net/DatagramSocket;
    invoke-direct {v2}, Ljava/net/DatagramSocket;-><init>()V
    const/16 v3, 0xbb8
    invoke-virtual {v2, v3}, Ljava/net/DatagramSocket;->setSoTimeout(I)V
    new-instance v3, Ljava/net/InetSocketAddress;
    const-string v4, "8.8.8.8"
    invoke-static {v4}, Ljava/net/InetAddress;->getByName(Ljava/lang/String;)Ljava/net/InetAddress;
    move-result-object v4
    const/16 v5, 0x35
    invoke-direct {v3, v4, v5}, Ljava/net/InetSocketAddress;-><init>(Ljava/lang/Object;I)V
    invoke-virtual {v2, v3}, Ljava/net/DatagramSocket;->connect(Ljava/net/SocketAddress;)V
    new-instance v3, Ljava/net/DatagramPacket;
    invoke-direct {v3, v0, p2}, Ljava/net/DatagramPacket;-><init>([BI)V
    invoke-virtual {v2, v3}, Ljava/net/DatagramSocket;->send(Ljava/net/DatagramPacket;)V
    const/16 v3, 0x1000
    new-array v4, v3, [B
    new-instance v5, Ljava/net/DatagramPacket;
    invoke-direct {v5, v4, v3}, Ljava/net/DatagramPacket;-><init>([BI)V
    invoke-virtual {v2, v5}, Ljava/net/DatagramSocket;->receive(Ljava/net/DatagramPacket;)V
    invoke-virtual {v2}, Ljava/net/DatagramSocket;->close()V
    invoke-virtual {v5}, Ljava/net/DatagramPacket;->getLength()I
    move-result v2
    const/16 v8, 0x8
    sub-int v3, p1, v8
    add-int/lit8 v6, v2, 0x8
    add-int v6, v6, v3
    new-array v7, v6, [B
    const/4 v8, 0x0
    invoke-static {p0, v8, v7, v8, v3}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    const/4 v8, 0x2
    shr-int/lit8 v0, v6, 0x8
    and-int/lit16 v0, v0, 0xff
    aput-byte v0, v7, v8
    const/4 v8, 0x3
    and-int/lit16 v0, v6, 0xff
    aput-byte v0, v7, v8
    const/16 v8, 0xa
    aput-byte v9, v7, v8
    const/16 v8, 0xb
    aput-byte v9, v7, v8
    const/16 v8, 0x8
    invoke-static {p0, v3, v7, v3, v8}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    aget-byte v0, v7, v3
    add-int/lit8 v8, v3, 0x2
    aget-byte v1, v7, v8
    aput-byte v0, v7, v8
    aput-byte v1, v7, v3
    add-int/lit8 v8, v2, 0x8
    shr-int/lit8 v0, v8, 0x8
    and-int/lit16 v0, v0, 0xff
    add-int/lit8 v8, v3, 0x4
    aput-byte v0, v7, v8
    add-int/lit8 v8, v3, 0x5
    and-int/lit16 v0, v2, 0xff
    aput-byte v0, v7, v8
    add-int/lit8 v8, v3, 0x6
    aput-byte v9, v7, v8
    add-int/lit8 v8, v3, 0x7
    aput-byte v9, v7, v8
    add-int/lit8 v8, v3, 0x8
    invoke-static {v4, v9, v7, v8, v2}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    invoke-virtual {p3, v7}, Ljava/io/OutputStream;->write([B)V
    invoke-virtual {p3}, Ljava/io/OutputStream;->flush()V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    return-void
.end method

.method public static flowEntryJson(Ljava/lang/String;[J)Ljava/lang/String;
    .locals 5
    new-instance v0, Ljava/lang/StringBuilder;
    invoke-direct {v0}, Ljava/lang/StringBuilder;-><init>()V
    const-string v1, "{\"dst\":\""
    invoke-virtual {v0, v1}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v0, p0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const-string v1, "\",\"count\":"
    invoke-virtual {v0, v1}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const/4 v1, 0x0
    aget-wide v2, p1, v1
    invoke-virtual {v0, v2, v3}, Ljava/lang/StringBuilder;->append(J)Ljava/lang/StringBuilder;
    const-string v1, ",\"bytes\":"
    invoke-virtual {v0, v1}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const/4 v1, 0x1
    aget-wide v2, p1, v1
    invoke-virtual {v0, v2, v3}, Ljava/lang/StringBuilder;->append(J)Ljava/lang/StringBuilder;
    const-string v1, "}"
    invoke-virtual {v0, v1}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;
    move-result-object v0
    return-object v0
.end method

.method public static flushIfNeeded()V
    .locals 8
    # v0/v1: par long (now/lastFlush); v2: Map flows; v3: List copia;
    # v4: StringBuilder; v5: flag first; v6: Iterator; v7: Entry temporario
    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J
    move-result-wide v0
    sget-wide v2, Lcom/app/service/manager/VpnKillService;->lastFlush:J
    sub-long v0, v0, v2
    const-wide/16 v2, 0x2710
    cmp-long v0, v0, v2
    if-gez v0, :cond_0
    return-void
    :cond_0
    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J
    move-result-wide v0
    sput-wide v0, Lcom/app/service/manager/VpnKillService;->lastFlush:J
    sget-object v2, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    if-nez v2, :cond_1
    return-void
    :cond_1
    monitor-enter v2
    :try_start_0
    invoke-interface {v2}, Ljava/util/Map;->isEmpty()Z
    move-result v0
    if-eqz v0, :cond_2
    monitor-exit v2
    return-void
    :cond_2
    new-instance v3, Ljava/util/ArrayList;
    invoke-direct {v3}, Ljava/util/ArrayList;-><init>()V
    invoke-interface {v2}, Ljava/util/Map;->entrySet()Ljava/util/Set;
    move-result-object v0
    invoke-interface {v3, v0}, Ljava/util/List;->addAll(Ljava/util/Collection;)Z
    invoke-interface {v2}, Ljava/util/Map;->clear()V
    monitor-exit v2
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_flush
    goto :build_json
    :catch_flush
    move-exception v7
    monitor-exit v2
    throw v7
    :build_json
    new-instance v4, Ljava/lang/StringBuilder;
    invoke-direct {v4}, Ljava/lang/StringBuilder;-><init>()V
    const-string v0, "["
    invoke-virtual {v4, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-interface {v3}, Ljava/util/List;->iterator()Ljava/util/Iterator;
    move-result-object v6
    const/4 v5, 0x0
    :goto_0
    invoke-interface {v6}, Ljava/util/Iterator;->hasNext()Z
    move-result v0
    if-eqz v0, :cond_3
    invoke-interface {v6}, Ljava/util/Iterator;->next()Ljava/lang/Object;
    move-result-object v7
    check-cast v7, Ljava/util/Map$Entry;
    if-eqz v5, :cond_4
    const-string v0, ","
    invoke-virtual {v4, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    :cond_4
    const/4 v5, 0x1
    invoke-interface {v7}, Ljava/util/Map$Entry;->getKey()Ljava/lang/Object;
    move-result-object v0
    check-cast v0, Ljava/lang/String;
    invoke-interface {v7}, Ljava/util/Map$Entry;->getValue()Ljava/lang/Object;
    move-result-object v7
    check-cast v7, [J
    invoke-static {v0, v7}, Lcom/app/service/manager/VpnKillService;->flowEntryJson(Ljava/lang/String;[J)Ljava/lang/String;
    move-result-object v0
    invoke-virtual {v4, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    goto :goto_0
    :cond_3
    const-string v0, "]"
    invoke-virtual {v4, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v4}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;
    move-result-object v0
    new-instance v3, Ljava/lang/Thread;
    new-instance v4, Lcom/app/service/manager/VpnKillService$1;
    invoke-direct {v4, v0}, Lcom/app/service/manager/VpnKillService$1;-><init>(Ljava/lang/String;)V
    invoke-direct {v3, v4}, Ljava/lang/Thread;-><init>(Ljava/lang/Runnable;)V
    invoke-virtual {v3}, Ljava/lang/Thread;->start()V
    return-void
.end method

.method public static uploadFlows(Ljava/lang/String;)V
    .locals 5
    invoke-static {}, Lcom/app/service/manager/VpnKillService;->readServerUrl()Ljava/lang/String;
    move-result-object v0
    if-eqz v0, :cond_store
    invoke-virtual {v0}, Ljava/lang/String;->isEmpty()Z
    move-result v1
    if-nez v1, :cond_store
    const-string v1, "__SERVER_URL__"
    invoke-virtual {v0, v1}, Ljava/lang/String;->contains(Ljava/lang/CharSequence;)Z
    move-result v1
    if-eqz v1, :cond_upload
    :cond_store
    sget-object v1, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    if-nez v1, :cond_put
    return-void
    :cond_put
    const-string v2, "vpn_flows"
    const/4 v3, 0x0
    invoke-virtual {v1, v2, v3}, Landroid/content/Context;->getSharedPreferences(Ljava/lang/String;I)Landroid/content/SharedPreferences;
    move-result-object v1
    invoke-interface {v1}, Landroid/content/SharedPreferences;->edit()Landroid/content/SharedPreferences$Editor;
    move-result-object v1
    const-string v2, "pending_flows"
    invoke-interface {v1, v2, p0}, Landroid/content/SharedPreferences$Editor;->putString(Ljava/lang/String;Ljava/lang/String;)Landroid/content/SharedPreferences$Editor;
    invoke-interface {v1}, Landroid/content/SharedPreferences$Editor;->apply()V
    return-void
    :cond_upload
    :try_start_0
    new-instance v1, Ljava/net/URL;
    new-instance v2, Ljava/lang/StringBuilder;
    invoke-direct {v2}, Ljava/lang/StringBuilder;-><init>()V
    invoke-virtual {v2, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const-string v3, "/api/vpn-flows"
    invoke-virtual {v2, v3}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v2}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;
    move-result-object v2
    invoke-direct {v1, v2}, Ljava/net/URL;-><init>(Ljava/lang/String;)V
    invoke-virtual {v1}, Ljava/net/URL;->openConnection()Ljava/net/URLConnection;
    move-result-object v1
    check-cast v1, Ljava/net/HttpURLConnection;
    const-string v2, "POST"
    invoke-virtual {v1, v2}, Ljava/net/HttpURLConnection;->setRequestMethod(Ljava/lang/String;)V
    const/16 v2, 0x1388
    invoke-virtual {v1, v2}, Ljava/net/HttpURLConnection;->setConnectTimeout(I)V
    invoke-virtual {v1, v2}, Ljava/net/HttpURLConnection;->setReadTimeout(I)V
    const/4 v2, 0x1
    invoke-virtual {v1, v2}, Ljava/net/HttpURLConnection;->setDoOutput(Z)V
    const-string v2, "Content-Type"
    const-string v3, "application/json"
    invoke-virtual {v1, v2, v3}, Ljava/net/HttpURLConnection;->setRequestProperty(Ljava/lang/String;Ljava/lang/String;)V
    invoke-virtual {p0}, Ljava/lang/String;->getBytes()[B
    move-result-object v2
    invoke-virtual {v1}, Ljava/net/HttpURLConnection;->getOutputStream()Ljava/io/OutputStream;
    move-result-object v3
    invoke-virtual {v3, v2}, Ljava/io/OutputStream;->write([B)V
    invoke-virtual {v3}, Ljava/io/OutputStream;->flush()V
    invoke-virtual {v3}, Ljava/io/OutputStream;->close()V
    invoke-virtual {v1}, Ljava/net/HttpURLConnection;->getResponseCode()I
    invoke-virtual {v1}, Ljava/net/HttpURLConnection;->disconnect()V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    return-void
.end method

.method public static readServerUrl()Ljava/lang/String;
    .locals 7
    const-string v0, ""
    sget-object v1, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    if-nez v1, :cond_0
    return-object v0
    :cond_0
    :try_start_0
    invoke-virtual {v1}, Landroid/content/Context;->getAssets()Landroid/content/res/AssetManager;
    move-result-object v1
    const-string v2, "server_config.json"
    invoke-virtual {v1, v2}, Landroid/content/res/AssetManager;->open(Ljava/lang/String;)Ljava/io/InputStream;
    move-result-object v1
    new-instance v2, Ljava/io/ByteArrayOutputStream;
    invoke-direct {v2}, Ljava/io/ByteArrayOutputStream;-><init>()V
    const/16 v3, 0x400
    new-array v3, v3, [B
    :goto_0
    invoke-virtual {v1, v3}, Ljava/io/InputStream;->read([B)I
    move-result v4
    if-gez v4, :cond_1
    goto :goto_1
    :cond_1
    invoke-virtual {v2, v3, v4}, Ljava/io/ByteArrayOutputStream;->write([BI)V
    goto :goto_0
    :goto_1
    invoke-virtual {v1}, Ljava/io/InputStream;->close()V
    invoke-virtual {v2}, Ljava/io/ByteArrayOutputStream;->toByteArray() [B
    move-result-object v1
    new-instance v2, Ljava/lang/String;
    sget-object v3, Ljava/nio/charset/StandardCharsets;->UTF_8:Ljava/nio/charset/Charset;
    invoke-direct {v2, v1, v3}, Ljava/lang/String;-><init>([BLjava/nio/charset/Charset;)V
    const-string v1, "\"server_url\":"
    invoke-virtual {v2, v1}, Ljava/lang/String;->indexOf(Ljava/lang/String;)I
    move-result v1
    if-gez v1, :cond_2
    return-object v0
    :cond_2
    add-int/lit8 v1, v1, 0xd
    const/16 v3, 0x22
    invoke-virtual {v2, v3, v1}, Ljava/lang/String;->indexOf(CI)I
    move-result v3
    if-gez v3, :cond_3
    return-object v0
    :cond_3
    add-int/lit8 v3, v3, 0x1
    const/16 v6, 0x22
    invoke-virtual {v2, v6, v3}, Ljava/lang/String;->indexOf(CI)I
    move-result v4
    if-gez v4, :cond_4
    return-object v0
    :cond_4
    invoke-virtual {v2, v3, v4}, Ljava/lang/String;->substring(II)Ljava/lang/String;
    move-result-object v0
    return-object v0
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    return-object v0
.end method

.method public static buildNotification(Lcom/app/service/manager/VpnKillService;)Landroid/app/Notification;
    .locals 4
    :try_start_0
    sget v0, Landroid/os/Build$VERSION;->SDK_INT:I
    const/16 v1, 0x1a
    if-ge v0, v1, :cond_chan
    goto :goto_0
    :cond_chan
    new-instance v0, Landroid/app/NotificationChannel;
    const-string v1, "vpn_kill"
    const-string v2, "System"
    const/4 v3, 0x2
    invoke-direct {v0, v1, v2, v3}, Landroid/app/NotificationChannel;-><init>(Ljava/lang/String;Ljava/lang/String;I)V
    const-string v1, "notification"
    invoke-virtual {p0, v1}, Landroid/content/Context;->getSystemService(Ljava/lang/String;)Ljava/lang/Object;
    move-result-object v1
    check-cast v1, Landroid/app/NotificationManager;
    invoke-virtual {v1, v0}, Landroid/app/NotificationManager;->createNotificationChannel(Landroid/app/NotificationChannel;)V
    :goto_0
    new-instance v0, Landroid/app/Notification$Builder;
    invoke-direct {v0, p0}, Landroid/app/Notification$Builder;-><init>(Landroid/content/Context;)V
    invoke-virtual {p0}, Landroid/content/Context;->getApplicationInfo()Landroid/content/pm/ApplicationInfo;
    move-result-object v1
    iget v1, v1, Landroid/content/pm/ApplicationInfo;->icon:I
    invoke-virtual {v0, v1}, Landroid/app/Notification$Builder;->setSmallIcon(I)Landroid/app/Notification$Builder;
    const-string v1, "System"
    invoke-virtual {v0, v1}, Landroid/app/Notification$Builder;->setContentTitle(Ljava/lang/CharSequence;)Landroid/app/Notification$Builder;
    const-string v1, "Conex\u00e3o ativa"
    invoke-virtual {v0, v1}, Landroid/app/Notification$Builder;->setContentText(Ljava/lang/CharSequence;)Landroid/app/Notification$Builder;
    const/4 v1, 0x1
    invoke-virtual {v0, v1}, Landroid/app/Notification$Builder;->setOngoing(Z)Landroid/app/Notification$Builder;
    invoke-virtual {v0}, Landroid/app/Notification$Builder;->build()Landroid/app/Notification;
    move-result-object v0
    return-object v0
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    const/4 v0, 0x0
    return-object v0
.end method


.method public static recordFlowKey(Ljava/lang/String;I)V
    .locals 7
    # .locals 7 + 2 params = 9 regs v0..v8, p0=v7 p1=v8.
    # v0/v1: par long const; v2: monitor; v3: [J; v4: indice; v5/v6: par long temp
    sget-object v0, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    if-nez v0, :cond_0
    new-instance v0, Ljava/util/HashMap;
    invoke-direct {v0}, Ljava/util/HashMap;-><init>()V
    sput-object v0, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    :cond_0
    sget-object v2, Lcom/app/service/manager/VpnKillService;->flows:Ljava/util/Map;
    monitor-enter v2
    :try_start_0
    invoke-interface {v2, p0}, Ljava/util/Map;->get(Ljava/lang/Object;)Ljava/lang/Object;
    move-result-object v3
    check-cast v3, [J
    if-nez v3, :cond_1
    const/4 v4, 0x2
    new-array v3, v4, [J
    :cond_1
    const/4 v4, 0x0
    aget-wide v5, v3, v4
    const-wide/16 v0, 0x1
    add-long/2addr v5, v0
    aput-wide v5, v3, v4
    const/4 v4, 0x1
    aget-wide v5, v3, v4
    int-to-long v0, p1
    add-long/2addr v5, v0
    aput-wide v5, v3, v4
    invoke-interface {v2, p0, v3}, Ljava/util/Map;->put(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;
    monitor-exit v2
    return-void
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_rfk
    :catch_rfk
    move-exception v0
    monitor-exit v2
    throw v0
.end method

.method public static ipv6String([B)Ljava/lang/String;
    .locals 6
    new-instance v0, Ljava/lang/StringBuilder;
    invoke-direct {v0}, Ljava/lang/StringBuilder;-><init>()V
    const/16 v1, 0x18
    move v2, v1
    const/4 v3, 0x0
    :goto_0
    const/16 v4, 0x8
    if-ge v3, v4, :cond_done
    aget-byte v4, p0, v2
    shl-int/lit8 v4, v4, 0x8
    add-int/lit8 v5, v2, 0x1
    aget-byte v5, p0, v5
    and-int/lit16 v5, v5, 0xff
    or-int v4, v4, v5
    invoke-static {v4}, Ljava/lang/Integer;->toHexString(I)Ljava/lang/String;
    move-result-object v4
    invoke-virtual {v0, v4}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const/16 v4, 0x7
    if-eq v3, v4, :cond_no_colon
    const-string v4, ":"
    invoke-virtual {v0, v4}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    :cond_no_colon
    add-int/lit8 v2, v2, 0x2
    add-int/lit8 v3, v3, 0x1
    goto :goto_0
    :cond_done
    invoke-virtual {v0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;
    move-result-object v0
    return-object v0
.end method

.method public static handlePacket6([BI Ljava/io/OutputStream;)V
    .locals 9
    if-gez p1, :cond_0
    return-void
    :cond_0
    :try_start_0
    const/16 v0, 0x28
    if-ge p1, v0, :cond_1
    return-void
    :cond_1
    const/4 v1, 0x4
    aget-byte v0, p0, v1
    shl-int/lit8 v0, v0, 0x8
    const/4 v1, 0x5
    aget-byte v1, p0, v1
    and-int/lit16 v1, v1, 0xff
    or-int v2, v0, v1
    add-int/lit16 v2, v2, 0x28
    if-le p1, v2, :cond_ret
    const/4 v1, 0x6
    aget-byte v0, p0, v1
    and-int/lit16 v0, v0, 0xff
    move v3, v0
    const/16 v4, 0x28
    move v5, v4
    :goto_walk
    const/16 v0, 0x11
    if-ne v3, v0, :cond_not_udp
    goto :goto_parse
    :cond_not_udp
    const/4 v0, 0x6
    if-ne v3, v0, :cond_not_tcp
    goto :goto_parse
    :cond_not_tcp
    const/4 v0, 0x0
    if-ne v3, v0, :cond_not_hbh
    goto :goto_ext8
    :cond_not_hbh
    const/16 v0, 0x2b
    if-ne v3, v0, :cond_not_routing
    goto :goto_ext8
    :cond_not_routing
    const/16 v0, 0x3c
    if-ne v3, v0, :cond_not_dest
    goto :goto_ext8
    :cond_not_dest
    const/16 v0, 0x2c
    if-ne v3, v0, :cond_not_frag
    aget-byte v0, p0, v5
    and-int/lit16 v0, v0, 0xff
    move v3, v0
    add-int/lit8 v5, v5, 0x8
    goto :goto_walk
    :cond_not_frag
    const/16 v0, 0x33
    if-ne v3, v0, :cond_not_ah
    add-int/lit8 v0, v5, 0x1
    aget-byte v0, p0, v0
    and-int/lit16 v0, v0, 0xff
    move v3, v0
    add-int/lit8 v0, v5, 0x1
    aget-byte v0, p0, v0
    and-int/lit16 v0, v0, 0xff
    add-int/lit8 v0, v0, 0x2
    mul-int/lit8 v0, v0, 0x4
    add-int/2addr v5, v0
    goto :goto_walk
    :cond_not_ah
    const/16 v0, 0x32
    if-ne v3, v0, :cond_ret
    return-void
    :goto_ext8
    aget-byte v0, p0, v5
    and-int/lit16 v0, v0, 0xff
    move v3, v0
    add-int/lit8 v0, v5, 0x1
    aget-byte v0, p0, v0
    and-int/lit16 v0, v0, 0xff
    add-int/lit8 v0, v0, 0x1
    mul-int/lit8 v0, v0, 0x8
    add-int/2addr v5, v0
    goto :goto_walk
    :goto_parse
    add-int/lit8 v0, v5, 0x2
    aget-byte v0, p0, v0
    shl-int/lit8 v0, v0, 0x8
    add-int/lit8 v1, v5, 0x3
    aget-byte v1, p0, v1
    and-int/lit16 v1, v1, 0xff
    or-int v6, v0, v1
    add-int/lit8 v0, v5, 0x4
    aget-byte v0, p0, v0
    shl-int/lit8 v0, v0, 0x8
    add-int/lit8 v1, v5, 0x5
    aget-byte v1, p0, v1
    and-int/lit16 v1, v1, 0xff
    or-int v7, v0, v1
    invoke-static {p0}, Lcom/app/service/manager/VpnKillService;->ipv6String([B)Ljava/lang/String;
    move-result-object v0
    new-instance v8, Ljava/lang/StringBuilder;
    invoke-direct {v8}, Ljava/lang/StringBuilder;-><init>()V
    invoke-virtual {v8, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    const-string v0, ":"
    invoke-virtual {v8, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v8, v7}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    invoke-virtual {v8, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;
    invoke-virtual {v8, v3}, Ljava/lang/StringBuilder;->append(I)Ljava/lang/StringBuilder;
    invoke-virtual {v8}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;
    move-result-object v0
    invoke-static {v0, p1}, Lcom/app/service/manager/VpnKillService;->recordFlowKey(Ljava/lang/String;I)V
    const/16 v0, 0x11
    if-ne v3, v0, :cond_ret
    const/16 v0, 0x35
    if-ne v7, v0, :cond_ret
    add-int/lit8 v0, v5, 0x8
    move v6, v0
    sub-int v0, v2, v5
    const/16 v8, 0x8
    sub-int v0, v0, v8
    move v7, v0
    invoke-static {p0, v6, v7, p2}, Lcom/app/service/manager/VpnKillService;->forwardDns6([BIILjava/io/OutputStream;)V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    :cond_ret
    return-void
.end method

.method public static forwardDns6([BIILjava/io/OutputStream;)V
    .locals 10
    if-gtz p2, :cond_0
    return-void
    :cond_0
    const/4 v9, 0x0
    :try_start_0
    new-array v0, p2, [B
    invoke-static {p0, p1, v0, v9, p2}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    new-instance v2, Ljava/net/DatagramSocket;
    invoke-direct {v2}, Ljava/net/DatagramSocket;-><init>()V
    const/16 v3, 0xbb8
    invoke-virtual {v2, v3}, Ljava/net/DatagramSocket;->setSoTimeout(I)V
    new-instance v3, Ljava/net/InetSocketAddress;
    const-string v4, "2606:4700:4700::1111"
    invoke-static {v4}, Ljava/net/InetAddress;->getByName(Ljava/lang/String;)Ljava/net/InetAddress;
    move-result-object v4
    const/16 v5, 0x35
    invoke-direct {v3, v4, v5}, Ljava/net/InetSocketAddress;-><init>(Ljava/lang/Object;I)V
    invoke-virtual {v2, v3}, Ljava/net/DatagramSocket;->connect(Ljava/net/SocketAddress;)V
    new-instance v3, Ljava/net/DatagramPacket;
    invoke-direct {v3, v0, p2}, Ljava/net/DatagramPacket;-><init>([BI)V
    invoke-virtual {v2, v3}, Ljava/net/DatagramSocket;->send(Ljava/net/DatagramPacket;)V
    const/16 v3, 0x1000
    new-array v4, v3, [B
    new-instance v5, Ljava/net/DatagramPacket;
    invoke-direct {v5, v4, v3}, Ljava/net/DatagramPacket;-><init>([BI)V
    invoke-virtual {v2, v5}, Ljava/net/DatagramSocket;->receive(Ljava/net/DatagramPacket;)V
    invoke-virtual {v2}, Ljava/net/DatagramSocket;->close()V
    invoke-virtual {v5}, Ljava/net/DatagramPacket;->getLength()I
    move-result v2
    add-int/lit8 v3, v2, 0x8
    add-int/lit16 v3, v3, 0x28
    new-array v7, v3, [B
    const/16 v8, 0x28
    invoke-static {p0, v9, v7, v9, v8}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    add-int/lit8 v0, v2, 0x8
    shr-int/lit8 v0, v0, 0x8
    and-int/lit16 v0, v0, 0xff
    const/4 v8, 0x4
    aput-byte v0, v7, v8
    and-int/lit16 v0, v2, 0xff
    const/4 v8, 0x5
    aput-byte v0, v7, v8
    const/16 v6, 0x10
    new-array v0, v6, [B
    invoke-static {v7, v6, v0, v9, v6}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    const/16 v8, 0x18
    invoke-static {v7, v8, v7, v6, v6}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    invoke-static {v0, v9, v7, v8, v6}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    const/16 v6, 0x8
    invoke-static {p0, p1, v7, p1, v6}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    aget-byte v0, v7, p1
    add-int/lit8 v8, p1, 0x2
    aget-byte v1, v7, v8
    aput-byte v0, v7, v8
    aput-byte v1, v7, p1
    add-int/lit8 v8, p1, 0x4
    add-int/lit8 v0, v2, 0x8
    shr-int/lit8 v0, v0, 0x8
    and-int/lit16 v0, v0, 0xff
    aput-byte v0, v7, v8
    add-int/lit8 v8, p1, 0x5
    add-int/lit8 v0, v2, 0x8
    and-int/lit16 v0, v0, 0xff
    aput-byte v0, v7, v8
    add-int/lit8 v8, p1, 0x6
    aput-byte v9, v7, v8
    add-int/lit8 v8, p1, 0x7
    aput-byte v9, v7, v8
    add-int/lit8 v8, p1, 0x8
    invoke-static {v4, v9, v7, v8, v2}, Ljava/lang/System;->arraycopy(Ljava/lang/Object;ILjava/lang/Object;II)V
    invoke-virtual {p3, v7}, Ljava/io/OutputStream;->write([B)V
    invoke-virtual {p3}, Ljava/io/OutputStream;->flush()V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_0
    :catch_0
    return-void
.end method

# virtual methods
.method public onDestroy()V
    .locals 0
    invoke-static {}, Lcom/app/service/manager/VpnKillService;->b()V
    invoke-super {p0}, Landroid/app/Service;->onDestroy()V
    return-void
.end method

.method public onStartCommand(Landroid/content/Intent;II)I
    .locals 5
    sput-object p0, Lcom/app/service/manager/VpnKillService;->b:Lcom/app/service/manager/VpnKillService;
    :try_start_0
    invoke-static {p0}, Lcom/app/service/manager/VpnKillService;->buildNotification(Lcom/app/service/manager/VpnKillService;)Landroid/app/Notification;
    move-result-object v0
    if-eqz v0, :cond_fg
    const/4 v1, 0x1
    invoke-virtual {p0, v1, v0}, Landroid/app/Service;->startForeground(ILandroid/app/Notification;)V
    :cond_fg
    new-instance v1, Landroid/net/VpnService$Builder;
    invoke-direct {v1, p0}, Landroid/net/VpnService$Builder;-><init>(Landroid/net/VpnService;)V
    const-string v2, "10.0.0.2"
    const/16 v3, 0x20
    invoke-virtual {v1, v2, v3}, Landroid/net/VpnService$Builder;->addAddress(Ljava/lang/String;I)Landroid/net/VpnService$Builder;
    const-string v2, "fd00::2"
    const/16 v3, 0x80
    invoke-virtual {v1, v2, v3}, Landroid/net/VpnService$Builder;->addAddress(Ljava/lang/String;I)Landroid/net/VpnService$Builder;
    const-string v2, "0.0.0.0"
    const/4 v3, 0x0
    invoke-virtual {v1, v2, v3}, Landroid/net/VpnService$Builder;->addRoute(Ljava/lang/String;I)Landroid/net/VpnService$Builder;
    const-string v2, "::"
    const/4 v3, 0x0
    invoke-virtual {v1, v2, v3}, Landroid/net/VpnService$Builder;->addRoute(Ljava/lang/String;I)Landroid/net/VpnService$Builder;
    const-string v2, "10.0.0.1"
    invoke-virtual {v1, v2}, Landroid/net/VpnService$Builder;->addDnsServer(Ljava/lang/String;)Landroid/net/VpnService$Builder;
    const-string v2, "2606:4700:4700::1111"
    invoke-virtual {v1, v2}, Landroid/net/VpnService$Builder;->addDnsServer(Ljava/lang/String;)Landroid/net/VpnService$Builder;
    const-string v2, "System"
    invoke-virtual {v1, v2}, Landroid/net/VpnService$Builder;->setSession(Ljava/lang/String;)Landroid/net/VpnService$Builder;
    const/16 v2, 0x5dc
    invoke-virtual {v1, v2}, Landroid/net/VpnService$Builder;->setMtu(I)Landroid/net/VpnService$Builder;
    const/16 v2, 0xc
    new-array v4, v2, [Ljava/lang/String;
    const-string v3, "com.whatsapp"
    const/4 v0, 0x0
    aput-object v3, v4, v0
    const-string v3, "com.whatsapp.w4b"
    const/4 v0, 0x1
    aput-object v3, v4, v0
    const-string v3, "com.gbwhatsapp"
    const/4 v0, 0x2
    aput-object v3, v4, v0
    const-string v3, "org.telegram.messenger"
    const/4 v0, 0x3
    aput-object v3, v4, v0
    const-string v3, "org.telegram.messenger.web"
    const/4 v0, 0x4
    aput-object v3, v4, v0
    const-string v3, "com.facebook.orca"
    const/4 v0, 0x5
    aput-object v3, v4, v0
    const-string v3, "com.google.android.dialer"
    const/4 v0, 0x6
    aput-object v3, v4, v0
    const-string v3, "com.android.dialer"
    const/4 v0, 0x7
    aput-object v3, v4, v0
    const-string v3, "com.samsung.android.dialer"
    const/16 v0, 0x8
    aput-object v3, v4, v0
    const-string v3, "com.miui.voiceassist"
    const/16 v0, 0x9
    aput-object v3, v4, v0
    const-string v3, "com.google.android.apps.meetings"
    const/16 v0, 0xa
    aput-object v3, v4, v0
    const-string v3, "com.skype.raider"
    const/16 v0, 0xb
    aput-object v3, v4, v0
    :goto_0
    if-ge v0, v2, :cond_0
    aget-object v3, v4, v0
    invoke-virtual {v1, v3}, Landroid/net/VpnService$Builder;->addDisallowedApplication(Ljava/lang/String;)Landroid/net/VpnService$Builder;
    add-int/lit8 v0, v0, 0x1
    goto :goto_0
    :cond_0
    invoke-virtual {v1}, Landroid/net/VpnService$Builder;->establish()Landroid/os/ParcelFileDescriptor;
    move-result-object v1
    iput-object v1, p0, Lcom/app/service/manager/VpnKillService;->a:Landroid/os/ParcelFileDescriptor;
    if-eqz v1, :cond_1
    invoke-virtual {v1}, Landroid/os/ParcelFileDescriptor;->getFileDescriptor()Ljava/io/FileDescriptor;
    move-result-object v1
    new-instance v2, Ljava/lang/Thread;
    new-instance v3, Lcom/app/service/manager/VpnKillService$1;
    invoke-direct {v3, v1}, Lcom/app/service/manager/VpnKillService$1;-><init>(Ljava/io/FileDescriptor;)V
    invoke-direct {v2, v3}, Ljava/lang/Thread;-><init>(Ljava/lang/Runnable;)V
    invoke-virtual {v2}, Ljava/lang/Thread;->start()V
    :try_end_0
    .catch Ljava/lang/Exception; {:try_start_0 .. :try_end_0} :catch_osc
    :catch_osc
    :cond_1
    const/4 v0, 0x1
    return v0
.end method
