(() => {
  'use strict';
  const api = (window.ACAI_ORDERS_URL ?? '').trim().replace(/\/$/, '');
  const get = (id) => document.getElementById(id);
  const signin = get('signin');
  const queue = get('queue');
  const queueMessage = get('queue-message');
  const queueActions = get('queue-actions');
  const ticket = get('ticket');
  const ticketText = get('ticket-text');
  const printed = get('printed');
  const printStatus = get('print-status');
  const pushStatus = get('push-status');
  const enablePush = get('enable-push');
  const disablePush = get('disable-push');
  const testPush = get('test-push');
  const soundButton = get('order-sound');
  const soundStatus = get('sound-status');
  const soundAudio = get('order-sound-audio');
  const appPanel = get('app-panel');
  const installApp = get('install-app');
  const installHelp = get('install-help');
  const sessionStorageKey = 'acai-dos-deuses:seller-device-session';
  let key = '';
  let timer;
  let reference = '';
  let checking = false;
  let pushRegistration;
  let pushCheckKey = '';
  let pushPublicKey;
  let pushSubscription;
  let pushBusy = false;
  let soundEnabled = false;
  let seenOrders;
  let sellerVerified = false;
  let installManifest;
  let installPrompt;
  let signingIn = false;

  function savedSession() {
    try {
      return window.localStorage.getItem(sessionStorageKey) || '';
    } catch {
      return '';
    }
  }

  function isDeviceSession(value) {
    return /^device-(?:[0-9a-f-]{36}){2}$/.test(value);
  }

  function preview(text = '', id = '') {
    reference = id;
    ticketText.textContent = text;
    ticket.hidden = !text;
    get('empty').hidden = Boolean(text);
    get('print-actions').hidden = !text;
    printed.hidden = !id;
    printStatus.textContent = '';
  }

  function signOut() {
    const currentKey = key;
    if (isDeviceSession(currentKey) && savedSession() === currentKey) {
      try { window.localStorage.removeItem(sessionStorageKey); } catch { /* Storage is unavailable. */ }
    }
    key = '';
    clearInterval(timer);
    queue.replaceChildren();
    signin.hidden = false;
    queueActions.hidden = true;
    queueMessage.textContent = 'Entre com a chave do vendedor para ver as comandas.';
    if (reference) preview();
    seenOrders = undefined;
    setAppAccess(false);
    pushCheckKey = '';
    updatePushControls('Entre na fila para gerenciar os avisos neste aparelho.');
  }

  async function loadOrders() {
    if (!key || checking) return;
    checking = true;
    const currentKey = key;
    try {
      const response = await fetch(`${api}/seller/orders`, { headers: { Authorization: `Bearer ${currentKey}` } });
      if (currentKey !== key) return;
      if (response.status === 401) {
        signOut();
        queueMessage.textContent = isDeviceSession(currentKey)
          ? 'A sessão deste aparelho expirou. Entre com a chave do vendedor.'
          : 'Chave do vendedor inválida.';
        return;
      }
      if (!response.ok) throw new Error();
      const { orders } = await response.json();
      if (currentKey !== key) return;
      if (soundEnabled && !document.hidden && seenOrders && orders.some((order) => !seenOrders.has(order.reference))) {
        void playOrderAlert();
      }
      seenOrders ??= new Set();
      for (const order of orders) seenOrders.add(order.reference);
      const links = orders.map((order) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = `Abrir ${order.reference}`;
        button.addEventListener('click', () => preview(order.ticket, order.reference));
        return button;
      });
      queue.replaceChildren(...links);
      queueMessage.textContent = orders.length ? `${orders.length} comanda(s) pendente(s).` : 'Nenhuma comanda pendente.';
      signin.hidden = true;
      queueActions.hidden = false;
      if (!sellerVerified) setAppAccess(true);
      if (pushCheckKey !== currentKey) {
        pushCheckKey = currentKey;
        void preparePush(currentKey);
      }
    } catch {
      if (currentKey === key) queueMessage.textContent = 'A fila está indisponível. Tentando novamente.';
    } finally {
      checking = false;
    }
  }

  if (api) {
    signin.hidden = false;
    queueMessage.textContent = 'Entre com a chave do vendedor para ver as comandas.';
  }
  signin.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (signingIn || checking) return;
    const enteredKey = get('key').value.trim();
    get('key').value = '';
    if (!enteredKey) return;
    signingIn = true;
    let deviceSaved = false;
    const remember = get('remember-device').checked;
    key = enteredKey;
    if (remember) {
      try {
        const res = await fetch(`${api}/seller/session`, { method: 'POST', headers: { Authorization: `Bearer ${enteredKey}` } });
        if (res.status === 401) {
          signOut();
          queueMessage.textContent = 'Chave do vendedor inválida.';
          signingIn = false;
          return;
        }
        if (!res.ok) throw new Error();
        const { token } = await res.json();
        if (!isDeviceSession(token)) throw new Error();
        window.localStorage.setItem(sessionStorageKey, token);
        key = token;
        deviceSaved = true;
      } catch {
        // The seller can still use the key for the current visit.
      }
    }
    seenOrders = undefined;
    clearInterval(timer);
    await loadOrders();
    signingIn = false;
    if (!key) return;
    timer = setInterval(loadOrders, 8000);
    if (remember && !deviceSaved && sellerVerified) queueMessage.textContent += ' A sessão não pôde ser salva neste aparelho.';
  });
  get('signout').addEventListener('click', () => {
    const currentKey = key;
    signOut();
    if (isDeviceSession(currentKey)) {
      void fetch(`${api}/seller/session/logout`, { method: 'POST', headers: { Authorization: `Bearer ${currentKey}` } }).catch(() => {});
    }
  });
  get('refresh').addEventListener('click', loadOrders);

  async function playOrderAlert() {
    try {
      soundAudio.currentTime = 0;
      await soundAudio.play();
    } catch {
      if (soundEnabled) soundStatus.textContent = 'O áudio não pôde tocar. Desligue e ligue o som para testar novamente.';
    }
  }

  if (api && soundButton && soundAudio?.play) {
    soundButton.hidden = false;
    soundStatus.hidden = false;
    soundButton.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      soundButton.setAttribute('aria-pressed', String(soundEnabled));
      soundStatus.textContent = soundEnabled
        ? 'Som ativado enquanto o painel estiver aberto.'
        : 'Som desativado. Toque no botão para ligar e ouvir o teste.';
      if (soundEnabled) void playOrderAlert();
      else soundAudio.pause();
    });
  }

  function updatePushControls(message) {
    pushStatus.textContent = message;
    const ready = Boolean(sellerVerified && pushPublicKey);
    enablePush.hidden = !ready || Boolean(pushSubscription);
    disablePush.hidden = !ready || !pushSubscription;
    testPush.hidden = disablePush.hidden;
    enablePush.disabled = pushBusy;
    disablePush.disabled = pushBusy;
    testPush.disabled = pushBusy;
  }

  async function pushRequest(action, authKey, data) {
    const headers = { Authorization: `Bearer ${authKey}` };
    if (data) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${api}/seller/push/${action}`, {
      method: data ? 'POST' : 'GET', headers, body: data ? JSON.stringify(data) : undefined,
    });
    if (!response.ok) throw new Error(`Push ${response.status}`);
    if (action === 'key') return response.json();
  }

  function setAppAccess(allowed) {
    sellerVerified = allowed;
    if (!appPanel || !window.isSecureContext) return;
    appPanel.hidden = !allowed;
    if (!allowed) {
      installManifest?.remove();
      installManifest = undefined;
      installPrompt = undefined;
      installApp.hidden = true;
      soundEnabled = false;
      soundAudio?.pause();
      soundButton.setAttribute('aria-pressed', 'false');
      soundStatus.textContent = 'Ative o som para ouvir “Chegou pedido” com o painel aberto.';
      return;
    }
    installManifest = document.createElement('link');
    installManifest.rel = 'manifest';
    installManifest.href = 'comandas.webmanifest';
    document.head.append(installManifest);
    if ('serviceWorker' in navigator) {
      pushRegistration = navigator.serviceWorker.register('comandas-sw.js').then(() => navigator.serviceWorker.ready).catch(() => null);
    }
  }

  function initApp() {
    if (!api || !window.isSecureContext) return;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    installHelp.hidden = Boolean(standalone);
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      if (!sellerVerified) return;
      installPrompt = event;
      installApp.hidden = false;
    });
    installApp.addEventListener('click', async () => {
      if (!sellerVerified || !installPrompt) return;
      const prompt = installPrompt;
      installPrompt = undefined;
      installApp.hidden = true;
      try { await prompt.prompt(); } catch { installHelp.hidden = false; }
    });
    window.addEventListener('appinstalled', () => {
      installApp.hidden = true;
      installHelp.hidden = true;
    });
  }

  async function preparePush(authKey) {
    if (!pushRegistration || !('PushManager' in window) || !('Notification' in window)) {
      updatePushControls('Para receber avisos, abra o app instalado em um aparelho compatível.');
      return;
    }
    try {
      const [registration, { publicKey }] = await Promise.all([pushRegistration, pushRequest('key', authKey)]);
      if (!registration) throw new Error();
      const subscription = await registration.pushManager.getSubscription();
      if (authKey !== key) return;
      pushPublicKey = { registration, bytes: Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0)) };
      pushSubscription = subscription;
      updatePushControls(subscription ? 'Notificações ativadas neste aparelho.' : 'Ative os avisos para receber novos pedidos neste aparelho.');
    } catch {
      if (authKey === key) {
        pushCheckKey = '';
        updatePushControls('Os avisos estão indisponíveis. Atualize a fila para tentar de novo.');
      }
    }
  }

  async function changePush(action) {
    if (!sellerVerified || !key || !pushPublicKey || pushBusy) return;
    const authKey = key;
    let message = '';
    pushBusy = true;
    updatePushControls('Aguarde…');
    try {
      if (action === 'subscribe') {
        const subscription = await pushPublicKey.registration.pushManager.subscribe({
          userVisibleOnly: true, applicationServerKey: pushPublicKey.bytes,
        });
        try {
          await pushRequest(action, authKey, subscription.toJSON());
        } catch (error) {
          await subscription.unsubscribe().catch(() => {});
          throw error;
        }
        pushSubscription = subscription;
        message = 'Notificações ativadas neste aparelho.';
      } else {
        await pushRequest(action, authKey, { endpoint: pushSubscription.endpoint });
        if (action === 'unsubscribe') {
          await pushSubscription.unsubscribe();
          pushSubscription = null;
          message = 'Notificações desativadas neste aparelho.';
        } else {
          message = 'Aviso de teste enviado. Confira as notificações do aparelho.';
        }
      }
    } catch {
      message = Notification.permission === 'denied'
        ? 'Permita as notificações nas configurações do aparelho e tente de novo.'
        : 'Não foi possível concluir. Confira a conexão e tente de novo.';
    } finally {
      pushBusy = false;
      if (key === authKey) updatePushControls(message);
      else updatePushControls('Entre na fila para gerenciar os avisos neste aparelho.');
    }
  }

  if (pushStatus) {
    enablePush.addEventListener('click', () => void changePush('subscribe'));
    disablePush.addEventListener('click', () => void changePush('unsubscribe'));
    testPush.addEventListener('click', () => void changePush('test'));
    initApp();
  }

  if (api && isDeviceSession(savedSession())) {
    key = savedSession();
    signin.hidden = true;
    queueMessage.textContent = 'Reconectando à fila deste aparelho…';
    void loadOrders();
    timer = setInterval(loadOrders, 8000);
  }

  get('manual').addEventListener('submit', (event) => {
    event.preventDefault();
    const order = get('manual-text').value.trim()
      .replace(/^[ \t]*(?:(?:\p{Extended_Pictographic}|[\uFE0F\u200D])[ \t]*)+/gmu, '')
      .replace(/\*([^*\n]+)\*/g, '$1');
    if (order) preview(order);
    else get('manual-text').focus();
  });
  get('paper').addEventListener('change', (event) => { ticket.dataset.paper = event.target.value; });
  get('print').addEventListener('click', () => { if (!ticket.hidden) window.print(); });

  printed.addEventListener('click', async () => {
    if (!key || !reference) return;
    const currentKey = key;
    const id = reference;
    printed.disabled = true;
    try {
      const response = await fetch(`${api}/seller/printed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentKey}` },
        body: JSON.stringify({ reference: id }),
      });
      if (!response.ok) throw new Error();
      if (key === currentKey && reference === id) {
        preview();
        printStatus.textContent = `Comanda ${id} marcada como impressa.`;
      }
      await loadOrders();
    } catch {
      if (key === currentKey) printStatus.textContent = 'Falha ao atualizar a fila. Tente de novo.';
    } finally {
      printed.disabled = false;
    }
  });
})();
