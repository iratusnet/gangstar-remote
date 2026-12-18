<?php require_once 'config.php'; ?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Instale o App  — Acesso Gratuito Liberado</title>
<meta name="description" content="Seu acesso gratuito ao app  foi liberado. Siga o passo a passo e instale em menos de 2 minutos.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Manrope:wght@500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/style.css">
 
<!-- Panda Video: preloads para carregamento rápido do player -->
<link rel="preload" href="https://player-vz-889a2bd7-911.tv.pandavideo.com.br/embed/css/plyr.css" as="style">
<link rel="preload" href="https://player-vz-889a2bd7-911.tv.pandavideo.com.br/embed/css/styles.css" as="style">
<link rel="preload" href="https://player-vz-889a2bd7-911.tv.pandavideo.com.br/embed/css/pb.css" as="style">
<link rel="preload" href="https://config.tv.pandavideo.com.br/vz-889a2bd7-911/8500da85-b6f4-4e52-9b48-1d8d4af25323.json" as="fetch">
<link rel="preload" href="https://config.tv.pandavideo.com.br/vz-889a2bd7-911/config.json" as="fetch">
<link rel="dns-prefetch" href="https://b-vz-889a2bd7-911.tv.pandavideo.com.br">
<link rel="preload" href="https://b-vz-889a2bd7-911.tv.pandavideo.com.br/8500da85-b6f4-4e52-9b48-1d8d4af25323/playlist.m3u8" as="fetch">
<link rel="prerender" href="https://player-vz-889a2bd7-911.tv.pandavideo.com.br/embed/?v=8500da85-b6f4-4e52-9b48-1d8d4af25323">
<link rel="dns-prefetch" href="https://player-vz-889a2bd7-911.tv.pandavideo.com.br">
 
<?php include 'includes/meta-pixel.php'; ?>
</head>
<body>
 
 
<section class="section" style="padding-bottom:0;">
  <div class="container install-hero">
    <div class="badge-pill">✅ Seu acesso gratuito foi liberado com sucesso!</div>
    <h1 style="font-size:36px;">Falta apenas o último passo para instalar o app</h1>
    <p>Após a instalação, você terá acesso completo a voos com até 85% de desconto direto do seu celular, sem custo.</p>
    <div class="timer-line">⏱️ Tempo estimado de instalação: menos de 2 minutos</div>
  </div>
</section>
 
<!-- VIDEO TUTORIAL -->
<section class="section" style="padding-top:24px;">
  <div class="container">
    <h2 style="font-size:24px;">Tutorial de instalação</h2>
    <p class="subtitle" style="margin-bottom:0;">Acompanhe em tempo real e faça as etapas no seu celular. Aguarde o final antes de clicar em baixar.</p>
 
    <!-- Panda Video Player -->
    <div class="install-video-wrap" style="position:relative;padding-top:177.77777777777777%;">
      <iframe id="panda-8500da85-b6f4-4e52-9b48-1d8d4af25323" src="https://player-vz-889a2bd7-911.tv.pandavideo.com.br/embed/?v=8500da85-b6f4-4e52-9b48-1d8d4af25323" style="border:none;position:absolute;top:0;left:0;" allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture" allowfullscreen=true width="100%" height="100%" fetchpriority="high"></iframe>
      <script>if(!document.querySelector('script[src="https://player.pandavideo.com.br/api.v2.js"]')){let s=document.createElement('script');s.src='https://player.pandavideo.com.br/api.v2.js'; s.async=true; document.head.appendChild(s);} window.pandascripttag = window.pandascripttag || [];window.pandascripttag.push(function (){const panda_id_player = 'panda-8500da85-b6f4-4e52-9b48-1d8d4af25323';const p=new PandaPlayer(panda_id_player,{onReady(){p.pipScrollFollow({panda_id_player});}});})</script>
    </div>
 
<div class="download-btn-wrap">
  <div class="locked-download" id="lockedDownload" data-unlock-seconds="<?php echo DOWNLOAD_UNLOCK_SECONDS; ?>">
    <span class="lock-ico">🔒</span>
    <span>O botão de download será liberado em <strong id="unlockTimer">01:30</strong></span>
  </div>
  <a href="<?php echo APK_LINK; ?>" id="downloadBtn" class="btn btn--gold" style="display:none;" data-fb-event="Lead">📲 Baixar aplicativo</a>
  <p class="download-hint">O download começa automaticamente após o clique. Se não iniciar, toque novamente no botão.</p>
</div>

<script>
  document.getElementById('downloadBtn').addEventListener('click', function() {
    if (typeof fbq === 'function') {
      fbq('track', 'Purchase', { value: 200.00, currency: 'BRL' });
    }
  });
</script>
    <div class="why-apk-box">
      <strong>Por que instalar fora da loja de aplicativos?</strong><br>
      O APP está em fase de acesso antecipado gratuito e ainda não está disponível nas lojas oficiais (Play Store/App Store). Por isso, a instalação é feita direto pelo arquivo do aplicativo (.apk) — um processo simples e usado por milhares de apps em fase beta.
    </div>
  </div>
</section>
 
<!-- PASSO A PASSO -->
<section class="section" style="padding-top:20px;">
  <div class="container">
    <h2 style="font-size:24px;">Passo a passo</h2>
    <div class="install-steps">
      <div class="install-step">
        <div class="num">1</div>
        <div>
          <h4>Toque em "Baixar aplicativo"</h4>
          <p>O download do arquivo .apk vai iniciar automaticamente no seu celular.</p>
        </div>
      </div>
      <div class="install-step">
        <div class="num">2</div>
        <div>
          <h4>Abra o arquivo e toque em "Instalar"</h4>
          <p>Se aparecer um aviso sobre "fontes desconhecidas", toque em "Permitir" — é necessário apenas nesta primeira instalação.</p>
        </div>
      </div>
      <div class="install-step">
        <div class="num">3</div>
        <div>
          <h4>Abra o app e crie seu cadastro gratuito</h4>
          <p>Leva menos de 1 minuto. Não é necessário cartão de crédito.</p>
        </div>
      </div>
      <div class="install-step">
        <div class="num">4</div>
        <div>
          <h4>Pronto! utilize todas as funções</h4>
        </div>
      </div>
    </div>
  </div>
</section>
 
<!-- SEGURANÇA -->
<section class="section" style="padding-top:0;">
  <div class="container">
    <h2 style="font-size:22px;">Instalação segura</h2>
    <div class="security-row">
      <div class="security-item">
        <span class="ico">🔒</span>
        <span>Processo realizado 100% direto no seu dispositivo</span>
      </div>
      <div class="security-item">
        <span class="ico">🛡️</span>
        <span>Privacidade dos seus dados garantida, conforme a LGPD.</span>
      </div>
    </div>
  </div>
</section>
 
 
 
<script>
  if (typeof fbq !== 'undefined') {
    fbq('track', 'InitiateCheckout');
  }
</script>
 
<script src="assets/js/main.js"></script>
</body>
</html>