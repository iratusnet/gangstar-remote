# Diagnóstico senior — por que o chat travou >24h (26/12/2026)

## Resumo em uma frase

Não é um bug só. É um cache Gradle em disco efêmero sendo "curado" com
heurísticas sem teste, dentro de uma arquitetura com **três donos** para o
mesmo build — e uma barra de progresso inventada que escondia onde o build
realmente estava. Cada commit novo tratava o sintoma do commit anterior.

## Evidências (o que os arquivos dizem, não opinião)

| Evidência | O que mostra |
|---|---|
| `git log -20`: 15+ commits de 8–16 linhas, todos sobre disco/AGP/--offline/409/fila | Loop de correção de sintoma. Nenhum commit muda a estrutura. |
| `_final_proof_b8cbabd.log` | 312s esperando 409 repetindo `POST runs`, depois fallback in-process, depois `Plugin [id: 'com.android.application', 8.2.0] was not found` |
| `git show HEAD` (2fba57b8) | 409 passou a valer `ok=True` — mas a prova ainda fazia POST em loop em vez de anexar ao run vivo |
| `apk_builder.py:1050-1110` (antes) | 4 regras `if/elif` espalhadas: marker, jar, seed, disco 1200 — sem teste travando nenhuma |
| `apk_builder.py:550-650` | `_ensure_disk_space` derruba `caches/` inteiro < 600 MB → próximo build re-semeia → próximo build fura no plugin → commit novo |
| `main.py:6810-6848` | Claim da fila é `SELECT` + `commit` separados; stale usa `created_at`, não último progresso |
| `models.py:86-108` | `APKBuild` **não tem** `updated_at`, `claimed_by` nem `lease_until` |
| `apk_job.py:74-104` | Progresso 30→95% é `time.sleep(1.2)` + `pct += 2` — não é tarefa do Gradle |
| `_e2e46.txt` / `_probe_final.txt` | Barra presa em 30% e 88% por minutos/horas — parecia travado, era o ticker |
| 62× `_deploy_<sha>.js` (diff = só o SHA), 46× `_e2e*.txt`, 30× `_probe_*.js`, 269 untracked | Ferramenta de prova recriada a cada rodada, sem template fixo; ruído vira "novo problema" |
| `main.py` 8.734 linhas, `UiAssistBridge.java` 8.752, `apk_builder.py` 1.246 | Monólitos sem costura para testar a regra do cache isoladamente |

## Onde o chat da esquerda errou (e por quê)

1. **Tratou sintoma, não causa.** Marker → jar → metadata → disco 600 → 800 → 1200.
   Cada fix revelava que o critério anterior era necessário mas insuficiente.
   Sem uma função pura `decide(cache, disco)`, o chat não tinha onde travar a regra.
2. **Confiou no marker.** `has_plugin_marker` sozinho parecia "pronto". O Gradle
   precisa marker + jar + `metadata-2.x` no `modules-2`. Marker sem metadata =
   `--offline` fura em ~3s. Era o erro do `_final_proof`: busca em Google/MavenRepo
   com `--offline` ainda presente.
3. **Progresso falso virou diagnóstico falso.** Como o ticker sobe por tempo,
   "preso em 88%" não significava Gradle parado — significava que o ticker
   chegou no teto. O chat caçou OOM/heap por horas quando parte do tempo o
   Gradle ainda estava rodando (ou já tinha caído e a barra não sabia).
4. **409 tratado como erro.** O run vivo é a resposta certa; esperar 312s com
   POST repetido e cair pro in-process duplica o build no C&C de 0,2 vCPU,
   que reinicia ~3 min e mata o Gradle frio antes do dex. HEAD corrigiu o
   `_trigger_apk_job`, mas a prova ainda não anexava ao run existente.
5. **Claim da fila não é atômico e stale usa `created_at`.** Dois polls na mesma
   janela pegam as mesmas linhas (`SELECT` depois `commit`). E um build vivo
   com `created_at` > 45 min volta a ser re-agarrado — o comentário diz
   "builds vivos atualizam o progresso", mas o filtro não olha progresso/heartbeat.
   20→45 min moveu o furo, não fechou.
6. **Três caminhos, zero dono único:** buildbox HTTP, fila no volume + job,
   in-process. `_buildbox_resume`, `_resubmit_orphan`, sweep do boot e
   `/api/build-apk` todos re-disparam. Restart/redeploy re-enfileira órfão
   enquanto outro caminho já estava no build — duplicata, disco disputado,
   `caches/` derrubado no meio.

## O que foi feito nesta rodada (a correção estrutural)

- Novo `oooooo/server/gradle_mode.py`: `decide_gradle_offline(...)` puro,
  sem I/O, com motivo logável. Ordem: sem marker → sem jar → sem metadata →
  seed recém-feito → disco < 1200 MB → senão offline. Limiar único nomeado
  (`OFFLINE_MIN_FREE_MB`), fim dos 600/800/1200 espalhados.
- `apk_builder.py::_compile_apk`: só coleta os fatos (marker/jar/metadata/disco)
  e chama a decisão. Retry de plugin passa por `is_plugin_resolution_error`
  (case-insensitive), não por substring solta.
- `oooooo/server/tests/test_gradle_mode.py`: 11 testes stdlib
  (`python -m unittest discover -s oooooo/server/tests -v`) — todos verdes,
  `py_compile` OK. Cada furo dos 12 commits anteriores virou um teste.

## Próximos passos — um por vez, nesta ordem

1. **Lease na fila (próximo commit):** adicionar `claimed_by` + `lease_until`
   (ou `updated_at` com `onupdate`); claim com um único
   `UPDATE ... WHERE status='queued' AND (lease_until IS NULL OR lease_until < now)`
   e heartbeat a cada `build-report`. Stale = lease vencida, nunca `created_at`.
   Sem migration automática no SQLite atual: adicionar coluna com `ALTER TABLE`
   no boot (checando `PRAGMA table_info`) antes de usar o campo.
2. **Dono único do build:** `_trigger_apk_job` retorna enum
   (`STARTED` / `ALREADY_RUNNING` / `FAILED`); só `FAILED` cai pro in-process.
   Em `ALREADY_RUNNING`, anexar ao run (GET), não esperar 312s com POST.
   Manter um caminho por padrão (`GANGSTAR_BUILD_MODE=job`), buildbox/in-process
   só explícitos.
3. **Progresso honesto:** ou parse de saída do Gradle (`--console=plain`,
   última linha) ou trocar % por "elapsed + última etapa real". Ticker por tempo
   mente — e mente demais para um build de 600s.
4. **Higiene:** um `deploy.js <sha>` e um `probe.js` fixos; `.gitignore` para
   `_deploy_*`, `_e2e*`, `_probe_*`, `*.apk`, `build/` — 269 untracked não é
   "trabalho em andamento", é falta de fronteira.
5. **Cache fora do efêmero:** `SHARED_CACHE_DIR` vive em `.apk_build_cache`
   dentro do `/app` — some no restart. Seed de `/root/.gradle` cobre o AGP,
   mas Transforms voltam a baixar. Se o job ficar, mover `GRADLE_USER_HOME`
   para volume ou aceitar 1 build online "frio" por deploy (decisão já codificada).

## Regra que o chat deve seguir daqui pra frente

Nenhum commit de "furo no plugin/disco/fila" sem um teste ou uma repro limpa
(`rm -rf .apk_build_cache` → um build → `gradle-failed.log` completo) antes
de trocar threshold. Se a regra não cabe num teste de 5 linhas, ela ainda
não foi entendida.
