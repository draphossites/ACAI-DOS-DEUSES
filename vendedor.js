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
  let key = '';
  let timer;
  let reference = '';
  let checking = false;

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
    key = '';
    clearInterval(timer);
    queue.replaceChildren();
    signin.hidden = false;
    queueActions.hidden = true;
    queueMessage.textContent = 'Entre com a chave do vendedor para ver as comandas.';
    if (reference) preview();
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
        queueMessage.textContent = 'Chave do vendedor inválida.';
        return;
      }
      if (!response.ok) throw new Error();
      const { orders } = await response.json();
      if (currentKey !== key) return;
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
  signin.addEventListener('submit', (event) => {
    event.preventDefault();
    key = get('key').value.trim();
    get('key').value = '';
    if (!key) return;
    clearInterval(timer);
    void loadOrders();
    timer = setInterval(loadOrders, 8000);
  });
  get('signout').addEventListener('click', signOut);
  get('refresh').addEventListener('click', loadOrders);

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
