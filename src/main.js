import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const app = document.querySelector('#app');

const supabase = url && anonKey ? createClient(url, anonKey) : null;
const params = new URLSearchParams(location.search);
const qrToken = params.get('qr');

function shell(content) {
  app.innerHTML = `
    <main class="page">
      <header class="brand">
        <img src="/logo-posto-ouro.webp" alt="Posto Ouro" class="brand-logo">
        <div><span>Qualidade e confiança em cada parada.</span></div>
      </header>
      ${content}
      <footer>Time Ouro, juntos por um ambiente melhor.</footer>
    </main>
  `;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
}

function setupError() {
  shell(`
    <section class="panel">
      <h1>Estamos preparando tudo!</h1>
      <p>O sistema ainda precisa ser configurado para receber avaliações. Tente novamente mais tarde.</p>
    </section>
  `);
}

async function customerPage() {
  const generalQR = params.get('geral') === '1';

  if (!supabase) {
    setupError();
    return;
  }

  // AVALIAÇÃO PELO QR CODE GERAL
  if (generalQR) {
    const { data: attendants, error } = await supabase.rpc(
      'listar_frentistas_para_avaliacao'
    );

    if (error || !attendants?.length) {
      shell(`
        <section class="panel center customer-panel">
          <div class="customer-kicker">POSTO OURO</div>
          <h1 class="customer-title">Não foi possível carregar a lista</h1>
          <p class="customer-subtitle">
            Tente novamente mais tarde ou solicite ajuda a um colaborador.
          </p>
        </section>
      `);
      console.error(error);
      return;
    }

    shell(`
      <section class="panel center customer-panel">
        <div class="customer-kicker">POSTO OURO</div>
        <h1 class="customer-title">Como foi seu atendimento?</h1>
        <p class="customer-subtitle">Sua opinião faz a diferença!</p>

        <label class="field-label" for="general-attendant">
          Qual frentista realizou seu atendimento?
        </label>

        <select id="general-attendant" required>
          <option value="">Selecione o frentista</option>
          ${attendants.map(person => `
            <option value="${escapeHtml(person.id)}">
              ${escapeHtml(person.nome)}
            </option>
          `).join('')}
        </select>

        <p class="customer-question">Como você avalia o atendimento?</p>

        <div class="stars customer-stars" role="group" aria-label="Nota do atendimento">
          ${[1,2,3,4,5].map(n => `
            <button class="star customer-star" type="button"
              data-rating="${n}"
              aria-label="${n} estrela${n > 1 ? 's' : ''}">★</button>
          `).join('')}
        </div>

        <div id="rating-label" class="rating-label customer-rating-label">
          Toque nas estrelas para escolher sua nota.
        </div>

        <label class="field-label" for="comment">
          Quer deixar um comentário? (opcional)
        </label>

        <textarea id="comment" class="customer-comment-box"
          maxlength="500"
          placeholder="Conte como foi sua experiência..."></textarea>

        <button id="send" class="primary customer-submit" disabled>
          Enviar avaliação
        </button>

        <p id="feedback" class="feedback" aria-live="polite"></p>

        <small class="privacy customer-privacy">
          Sua avaliação é anônima. Não solicitamos seu nome ou dados pessoais.
        </small>
      </section>
    `);

    let rating = 0;
    const labels = [
      '',
      'Precisamos melhorar',
      'Regular',
      'Bom',
      'Muito bom',
      'Excelente!'
    ];

    const stars = [...document.querySelectorAll('.customer-star')];

    stars.forEach(button => {
      button.addEventListener('click', () => {
        rating = Number(button.dataset.rating);

        stars.forEach(star => {
          star.classList.toggle(
            'selected',
            Number(star.dataset.rating) <= rating
          );
        });

        document.querySelector('#rating-label').textContent = labels[rating];
        document.querySelector('#send').disabled = false;
      });
    });

    document.querySelector('#send').addEventListener('click', async () => {
      const send = document.querySelector('#send');
      const feedback = document.querySelector('#feedback');
      const attendantId = document.querySelector('#general-attendant').value;

      if (!attendantId) {
        feedback.textContent = 'Selecione o frentista que realizou seu atendimento.';
        return;
      }

      if (!rating) {
        feedback.textContent = 'Escolha uma nota de 1 a 5 estrelas.';
        return;
      }

      send.disabled = true;
      send.textContent = 'Enviando avaliação...';

      const comment =
        document.querySelector('#comment').value.trim() || null;

      const { error: sendError } = await supabase.rpc(
        'enviar_avaliacao_geral',
        {
          p_frentista_id: attendantId,
          p_estrelas: rating,
          p_comentario: comment
        }
      );

      if (sendError) {
        feedback.textContent =
          'Não foi possível enviar agora. Tente novamente.';
        send.disabled = false;
        send.textContent = 'Enviar avaliação';
        console.error(sendError);
        return;
      }

      shell(`
        <section class="panel center customer-panel customer-success">
          <div class="customer-kicker">POSTO OURO</div>
          <div class="success-icon">✓</div>
          <h1 class="customer-title">Muito obrigado!</h1>
          <div class="customer-thanks">
            <p>Sua avaliação foi enviada com sucesso.</p>
            <div class="customer-final-stars">${'★'.repeat(rating)}</div>
          </div>
          <p class="customer-subtitle">
            Sua opinião ajuda o Posto Ouro a oferecer um atendimento cada vez melhor.
          </p>
          <p class="customer-footer-message">
            Volte sempre. Será um prazer receber você!
          </p>
        </section>
      `);
    });

    return;
  }

  // AVALIAÇÃO PELO QR CODE INDIVIDUAL
  if (!qrToken) {
    shell(`
      <section class="panel center customer-panel">
        <div class="customer-kicker">POSTO OURO</div>
        <h1 class="customer-title">Sua opinião é importante!</h1>
        <p class="customer-subtitle">
          Queremos saber como foi sua experiência conosco.
        </p>
        <div class="customer-attendant">
          <p>Para avaliar, utilize o QR Code disponibilizado pelo posto.</p>
        </div>
      </section>
    `);
    return;
  }

  shell(`
    <section class="panel center customer-panel">
      <div class="customer-kicker">POSTO OURO</div>
      <h1 class="customer-title">Como foi seu atendimento?</h1>
      <p class="customer-subtitle">Estamos sempre buscando oferecer a melhor experiência.</p>
      <p>Carregando...</p>
    </section>
  `);

  const { data: attendant, error } = await supabase.rpc(
    'buscar_frentista_por_qr',
    { p_token: qrToken }
  );

  if (error || !attendant?.length) {
    shell(`
      <section class="panel center customer-panel">
        <div class="customer-kicker">POSTO OURO</div>
        <h1 class="customer-title">QR Code não encontrado</h1>
        <p class="customer-subtitle">Confira se o código está correto ou solicite ajuda a um colaborador.</p>
      </section>
    `);
    return;
  }

  const person = attendant[0];

  shell(`
    <section class="panel center customer-panel">
      <div class="customer-kicker">POSTO OURO</div>
      <h1 class="customer-title">Como foi seu atendimento?</h1>
      <p class="customer-subtitle">Sua opinião faz a diferença!</p>

      <div class="customer-attendant">
        <small>VOCÊ ESTÁ AVALIANDO</small>
        <strong>${escapeHtml(person.nome)}</strong>
      </div>

      <p class="customer-question">Como você avalia o atendimento?</p>

      <div class="stars customer-stars" role="group" aria-label="Nota do atendimento">
        ${[1,2,3,4,5].map(n => `
          <button class="star customer-star" type="button"
            data-rating="${n}"
            aria-label="${n} estrela${n > 1 ? 's' : ''}">★</button>
        `).join('')}
      </div>

      <div id="rating-label" class="rating-label customer-rating-label">
        Toque nas estrelas para escolher sua nota.
      </div>

      <label class="field-label" for="comment">
        Quer deixar um comentário? (opcional)
      </label>

      <textarea id="comment" class="customer-comment-box"
        maxlength="500"
        placeholder="Conte como foi sua experiência..."></textarea>

      <button id="send" class="primary customer-submit" disabled>
        Enviar avaliação
      </button>

      <p id="feedback" class="feedback" aria-live="polite"></p>

      <small class="privacy customer-privacy">
        Sua avaliação é anônima. Não solicitamos seu nome ou dados pessoais.
      </small>
    </section>
  `);

  let rating = 0;
  const labels = [
    '',
    'Precisamos melhorar',
    'Regular',
    'Bom',
    'Muito bom',
    'Excelente!'
  ];

  const stars = [...document.querySelectorAll('.customer-star')];

  stars.forEach(button => {
    button.addEventListener('click', () => {
      rating = Number(button.dataset.rating);

      stars.forEach(star => {
        star.classList.toggle(
          'selected',
          Number(star.dataset.rating) <= rating
        );
      });

      document.querySelector('#rating-label').textContent = labels[rating];
      document.querySelector('#send').disabled = false;
    });
  });

  document.querySelector('#send').addEventListener('click', async () => {
    const send = document.querySelector('#send');
    const feedback = document.querySelector('#feedback');

    if (!rating) {
      feedback.textContent = 'Escolha uma nota de 1 a 5 estrelas.';
      return;
    }

    send.disabled = true;
    send.textContent = 'Enviando avaliação...';

    const comment =
      document.querySelector('#comment').value.trim() || null;

    const { error: sendError } = await supabase.rpc('enviar_avaliacao', {
      p_token: qrToken,
      p_estrelas: rating,
      p_comentario: comment
    });

    if (sendError) {
      feedback.textContent =
        'Não foi possível enviar agora. Tente novamente.';
      send.disabled = false;
      send.textContent = 'Enviar avaliação';
      console.error(sendError);
      return;
    }

    shell(`
      <section class="panel center customer-panel customer-success">
        <div class="customer-kicker">POSTO OURO</div>
        <div class="success-icon">✓</div>
        <h1 class="customer-title">Muito obrigado!</h1>
        <div class="customer-thanks">
          <p>Sua avaliação foi enviada com sucesso.</p>
          <div class="customer-final-stars">${'★'.repeat(rating)}</div>
        </div>
        <p class="customer-subtitle">
          Sua opinião ajuda o Posto Ouro a oferecer um atendimento cada vez melhor.
        </p>
        <p class="customer-footer-message">
          Volte sempre. Será um prazer receber você!
        </p>
      </section>
    `);
  });
}

async function adminPage() {
  if (!supabase) return setupError();

  shell(`
    <section class="panel">
      <div class="eyebrow">ÁREA RESTRITA</div>
      <h1>Painel administrativo</h1>
      <p>Entre com o usuário e a senha cadastrados no Supabase.</p>
      <form id="login" class="login-form">
        <label class="field-label">E-mail</label>
        <input id="email" type="email" required autocomplete="username" placeholder="seu e-mail">
        <label class="field-label">Senha</label>
        <input id="password" type="password" required autocomplete="current-password" placeholder="Sua senha">
        <button class="primary">Entrar</button>
        <p id="feedback" class="feedback"></p>
      </form>
    </section>
  `);

  document.querySelector('#login').addEventListener('submit', async e => {
    e.preventDefault();
    const feedback = document.querySelector('#feedback');
    feedback.textContent = 'Verificando acesso...';

    const { error } = await supabase.auth.signInWithPassword({
      email: document.querySelector('#email').value,
      password: document.querySelector('#password').value
    });

    if (error) {
      feedback.textContent = 'Não foi possível entrar. Confira o e-mail e a senha.';
      return;
    }

    await renderDashboard();
  });
}

async function renderDashboard() {
  shell(`
    <section class="panel">
      <div class="dashboard-head">
        <div><div class="eyebrow">GESTÃO DE ATENDIMENTO</div><h1>Dashboard</h1></div>
        <button id="logout" class="secondary">Sair</button>
      </div>
      <div class="admin-tabs">
        <button class="admin-tab active" id="tab-results">Resultados</button>
        <button class="admin-tab" id="tab-ranking">Ranking mensal</button>
        <button class="admin-tab" id="tab-evolution">Evolução individual</button>
        <button class="admin-tab" id="tab-reports">Relatórios mensais</button>
        <button class="admin-tab" id="tab-qrs">QR Codes</button>
        <button class="admin-tab" id="tab-register">Cadastrar colaborador</button>
        <button class="admin-tab" id="tab-manage">Gerenciar frentistas</button>
      </div>
      <p id="dashboard-status">Carregando avaliações...</p>
      <div id="dashboard"></div>
    </section>
  `);

  document.querySelector('#logout').addEventListener('click', async () => {
    await supabase.auth.signOut();
    adminPage();
  });

  const [{ data: attendants, error: aError }, { data: reviews, error: rError }] = await Promise.all([
    supabase.rpc('listar_frentistas_com_qr'),
    supabase.from('avaliacoes')
      .select('frentista_id,estrelas,comentario,criada_em')
      .order('criada_em', { ascending: false })
  ]);

  if (aError || rError) {
    document.querySelector('#dashboard-status').textContent =
      'Não foi possível carregar os dados. Confira se este usuário está autorizado como administrador no Supabase.';
    console.error(aError || rError);
    return;
  }

  const total = reviews.length;
  const avg = total ? (reviews.reduce((s, r) => s + r.estrelas, 0) / total).toFixed(1) : '—';

  const rows = attendants.map(person => {
    const own = reviews.filter(r => r.frentista_id === person.id);
    const average = own.length
      ? (own.reduce((s, r) => s + r.estrelas, 0) / own.length).toFixed(1)
      : '—';
    return { ...person, count: own.length, average };
  }).sort((a, b) => (Number(b.average) || 0) - (Number(a.average) || 0));

  document.querySelector('#dashboard-status').textContent = '';

  document.querySelector('#dashboard').innerHTML = `
    <div class="stats">
      <div class="stat"><span>Total de avaliações</span><strong>${total}</strong></div>
      <div class="stat"><span>Média geral</span><strong>${avg} ★</strong></div>
      <div class="stat"><span>Frentistas ativos</span><strong>${attendants.filter(a => a.ativo).length}</strong></div>
    </div>
    <h2>Resultado por frentista</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Frentista</th><th>Média</th><th>Avaliações</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${escapeHtml(r.nome)}</td><td>${r.average}</td><td>${r.count}</td></tr>`).join('')}</tbody>
    </table></div>
    <h2>Comentários recentes</h2>
    <div class="comments">
      ${reviews.filter(r => r.comentario).slice(0, 30).map(r => `
        <article>
          <div class="comment-stars">${'★'.repeat(r.estrelas)}${'☆'.repeat(5-r.estrelas)}</div>
          <p>${escapeHtml(r.comentario)}</p>
          <small>${new Date(r.criada_em).toLocaleString('pt-BR')}</small>
        </article>`).join('') || '<p>Ainda não há comentários.</p>'}
    </div>`;

  document.querySelector('#tab-results').addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
    document.querySelector('#tab-results').classList.add('active');
    document.querySelector('#dashboard-status').style.display = '';
    document.querySelector('#dashboard-status').textContent = '';
    document.querySelector('#dashboard').style.display = '';

    document.querySelector('#dashboard').innerHTML = `
      <div class="stats">
        <div class="stat"><span>Total de avaliações</span><strong>${total}</strong></div>
        <div class="stat"><span>Média geral</span><strong>${avg} ★</strong></div>
        <div class="stat"><span>Frentistas ativos</span><strong>${attendants.filter(a => a.ativo).length}</strong></div>
      </div>
      <h2>Resultado por frentista</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Frentista</th><th>Média</th><th>Avaliações</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td>${escapeHtml(r.nome)}</td><td>${r.average}</td><td>${r.count}</td></tr>`).join('')}</tbody>
      </table></div>
      <h2>Comentários recentes</h2>
      <div class="comments">
        ${reviews.filter(r => r.comentario).slice(0, 30).map(r => `
          <article>
            <div class="comment-stars">${'★'.repeat(r.estrelas)}${'☆'.repeat(5-r.estrelas)}</div>
            <p>${escapeHtml(r.comentario)}</p>
            <small>${new Date(r.criada_em).toLocaleString('pt-BR')}</small>
          </article>`).join('') || '<p>Ainda não há comentários.</p>'}
      </div>`;
  });

  document.querySelector('#tab-ranking').addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
    document.querySelector('#tab-ranking').classList.add('active');
    document.querySelector('#dashboard-status').style.display = 'none';

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    renderRanking(attendants, reviews, currentMonth);
  });

  document.querySelector('#tab-evolution').addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
    document.querySelector('#tab-evolution').classList.add('active');
    document.querySelector('#dashboard-status').style.display = 'none';

    const activeAttendants = attendants.filter(person => person.ativo);
    renderEvolution(activeAttendants, reviews, activeAttendants[0]?.id || '');
  });

  document.querySelector('#tab-reports').addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
    document.querySelector('#tab-reports').classList.add('active');
    document.querySelector('#dashboard-status').style.display = 'none';

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    renderMonthlyReport(attendants, reviews, currentMonth);
  });

  document.querySelector('#tab-qrs').addEventListener('click', async () => {
    document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
    document.querySelector('#tab-qrs').classList.add('active');
    document.querySelector('#dashboard-status').style.display = 'none';
    await renderQrCodes(attendants);
  });

  document.querySelector('#tab-register').addEventListener('click', renderRegistration);

  // NOVA ABA: GERENCIAR FRENTISTAS
  document.querySelector('#tab-manage').addEventListener('click', () => {
    renderManagement(attendants);
  });
}

function renderRanking(attendants, reviews, monthValue) {
  const dashboard = document.querySelector('#dashboard');
  const [year, month] = monthValue.split('-').map(Number);

  const monthlyReviews = reviews.filter(review => {
    const date = new Date(review.criada_em);
    return date.getFullYear() === year && date.getMonth() + 1 === month;
  });

  const ranking = attendants
    .filter(person => person.ativo)
    .map(person => {
      const own = monthlyReviews.filter(r => r.frentista_id === person.id);
      const average = own.length
        ? own.reduce((sum, r) => sum + r.estrelas, 0) / own.length
        : 0;

      return { ...person, count: own.length, average };
    })
    .filter(person => person.count > 0)
    .sort((a, b) => b.average - a.average || b.count - a.count);

  const averageMonth = monthlyReviews.length
    ? (monthlyReviews.reduce((sum, r) => sum + r.estrelas, 0) / monthlyReviews.length).toFixed(1)
    : '—';

  dashboard.style.display = '';

  dashboard.innerHTML = `
    <div class="ranking-header">
      <div>
        <h2>Ranking mensal</h2>
        <p>Veja a classificação dos frentistas conforme as avaliações recebidas.</p>
      </div>
      <label class="field-label" for="ranking-month">Mês de referência</label>
      <input type="month" id="ranking-month" value="${monthValue}">
    </div>

    <div class="stats">
      <div class="stat"><span>Avaliações no mês</span><strong>${monthlyReviews.length}</strong></div>
      <div class="stat"><span>Frentistas avaliados</span><strong>${ranking.length}</strong></div>
      <div class="stat"><span>Média do mês</span><strong>${averageMonth} ★</strong></div>
    </div>

    <h2>Classificação dos frentistas</h2>

    ${ranking.length ? `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Posição</th><th>Frentista</th><th>Média</th><th>Avaliações</th></tr></thead>
          <tbody>
            ${ranking.map((person, index) => `
              <tr>
                <td>${index + 1}º</td>
                <td>${escapeHtml(person.nome)}</td>
                <td><strong>${person.average.toFixed(1)} ★</strong></td>
                <td>${person.count}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '<p>Ainda não existem avaliações registradas neste mês.</p>'}

    <p class="qr-note">Em caso de empate na média, aparece primeiro quem recebeu mais avaliações.</p>
  `;

  document.querySelector('#ranking-month').addEventListener('change', event => {
    if (event.target.value) renderRanking(attendants, reviews, event.target.value);
  });
}

function renderEvolution(attendants, reviews, attendantId) {
  const dashboard = document.querySelector('#dashboard');
  dashboard.style.display = '';

  if (!attendants.length) {
    dashboard.innerHTML = `<h2>Evolução individual</h2><p>Não há colaboradores ativos cadastrados.</p>`;
    return;
  }

  const selected = attendants.find(person => person.id === attendantId) || attendants[0];
  const ownReviews = reviews.filter(review => review.frentista_id === selected.id);

  const overallAverage = ownReviews.length
    ? (ownReviews.reduce((sum, review) => sum + review.estrelas, 0) / ownReviews.length).toFixed(1)
    : '—';

  const now = new Date();
  const monthlyData = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const year = date.getFullYear();
    const month = date.getMonth();

    const monthReviews = ownReviews.filter(review => {
      const reviewDate = new Date(review.criada_em);
      return reviewDate.getFullYear() === year && reviewDate.getMonth() === month;
    });

    const average = monthReviews.length
      ? monthReviews.reduce((sum, review) => sum + review.estrelas, 0) / monthReviews.length
      : 0;

    monthlyData.push({
      label: date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }),
      average,
      count: monthReviews.length
    });
  }

  const monthsWithReviews = monthlyData.filter(item => item.count > 0).length;

  dashboard.innerHTML = `
    <div class="ranking-header">
      <div>
        <h2>Evolução individual</h2>
        <p>Acompanhe o histórico de avaliações de cada frentista nos últimos 12 meses.</p>
      </div>
      <div>
        <label class="field-label" for="evolution-attendant">Selecionar frentista</label>
        <select id="evolution-attendant">
          ${attendants.map(person => `
            <option value="${escapeHtml(person.id)}" ${person.id === selected.id ? 'selected' : ''}>
              ${escapeHtml(person.nome)}
            </option>
          `).join('')}
        </select>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><span>Total de avaliações</span><strong>${ownReviews.length}</strong></div>
      <div class="stat"><span>Média geral</span><strong>${overallAverage} ★</strong></div>
      <div class="stat"><span>Meses com avaliações</span><strong>${monthsWithReviews}</strong></div>
    </div>

    <h2>Histórico mensal de ${escapeHtml(selected.nome)}</h2>
    <p>A média mensal é apresentada em uma escala de 0 a 5 estrelas.</p>

    <div class="evolution-chart">
      ${monthlyData.map(item => `
        <div class="evolution-row">
          <div class="evolution-month">${escapeHtml(item.label)}</div>
          <div class="evolution-track">
            <div class="evolution-bar" style="width: ${item.average ? (item.average / 5 * 100) : 0}%"></div>
          </div>
          <div class="evolution-value">${item.count ? `${item.average.toFixed(1)} ★` : '—'}</div>
          <div class="evolution-count">${item.count} ${item.count === 1 ? 'avaliação' : 'avaliações'}</div>
        </div>
      `).join('')}
    </div>

    <p class="qr-note">
      ${ownReviews.length
        ? 'O histórico considera as avaliações recebidas nos últimos 12 meses. Meses sem avaliações aparecem sem média.'
        : 'Este colaborador ainda não recebeu avaliações. Quando os clientes avaliarem o atendimento, o histórico aparecerá aqui.'}
    </p>
  `;

  document.querySelector('#evolution-attendant').addEventListener('change', event => {
    renderEvolution(attendants, reviews, event.target.value);
  });
}

function renderMonthlyReport(attendants, reviews, monthValue) {
  const dashboard = document.querySelector('#dashboard');
  dashboard.style.display = '';

  const [year, month] = monthValue.split('-').map(Number);
  const previousDate = new Date(year, month - 2, 1);
  const previousMonthValue = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, '0')}`;

  const selectedReviews = reviews.filter(review => {
    const date = new Date(review.criada_em);
    return date.getFullYear() === year && date.getMonth() + 1 === month;
  });

  const previousReviews = reviews.filter(review => {
    const date = new Date(review.criada_em);
    return date.getFullYear() === previousDate.getFullYear() &&
      date.getMonth() === previousDate.getMonth();
  });

  const average = selectedReviews.length
    ? selectedReviews.reduce((sum, review) => sum + review.estrelas, 0) / selectedReviews.length
    : 0;

  const previousAverage = previousReviews.length
    ? previousReviews.reduce((sum, review) => sum + review.estrelas, 0) / previousReviews.length
    : null;

  let comparison = 'Sem dados no mês anterior';

  if (previousAverage !== null) {
    const difference = average - previousAverage;

    if (!selectedReviews.length) {
      comparison = 'Ainda sem avaliações neste mês';
    } else if (Math.abs(difference) < 0.05) {
      comparison = 'Sem alteração na média';
    } else {
      comparison = `${difference > 0 ? '+' : ''}${difference.toFixed(1)} ★ em relação ao mês anterior`;
    }
  }

  const evaluatedCount = new Set(selectedReviews.map(review => review.frentista_id)).size;

  const attendantRows = attendants
    .filter(person => person.ativo)
    .map(person => {
      const ownReviews = selectedReviews.filter(review => review.frentista_id === person.id);
      const ownAverage = ownReviews.length
        ? (ownReviews.reduce((sum, review) => sum + review.estrelas, 0) / ownReviews.length).toFixed(1)
        : '—';

      return {
        nome: person.nome,
        count: ownReviews.length,
        average: ownAverage
      };
    })
    .sort((a, b) => (Number(b.average) || 0) - (Number(a.average) || 0));

  const attendantNames = new Map(attendants.map(person => [person.id, person.nome]));

  const comments = selectedReviews
    .filter(review => review.comentario && review.comentario.trim())
    .slice(0, 50);

  const monthLabel = new Date(year, month - 1, 1)
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  const generatedAt = new Date().toLocaleString('pt-BR');

  dashboard.innerHTML = `
    <div class="ranking-header report-controls">
      <div>
        <h2>Relatórios mensais</h2>
        <p>Consulte os resultados e acompanhe a qualidade do atendimento.</p>
      </div>
      <div>
        <label class="field-label" for="report-month">Mês de referência</label>
        <input type="month" id="report-month" value="${monthValue}">
      </div>
    </div>

    <section id="monthly-report-print" class="monthly-report-print">
      <div class="report-heading">
        <h2>POSTO OURO</h2>
        <h3>Relatório mensal de avaliações</h3>
        <p class="report-period">${escapeHtml(monthLabel)}</p>
        <small>Relatório gerado em ${escapeHtml(generatedAt)}</small>
      </div>

      <div class="stats">
        <div class="stat">
          <span>Total de avaliações</span>
          <strong>${selectedReviews.length}</strong>
        </div>
        <div class="stat">
          <span>Média do mês</span>
          <strong>${selectedReviews.length ? average.toFixed(1) : '—'} ★</strong>
        </div>
        <div class="stat">
          <span>Frentistas avaliados</span>
          <strong>${evaluatedCount}</strong>
        </div>
      </div>

      <div class="report-comparison">
        <strong>Comparação com o mês anterior</strong>
        <p>${escapeHtml(comparison)}</p>
        <small>
          ${previousAverage === null
            ? 'Não há avaliações registradas no mês anterior.'
            : `Média anterior: ${previousAverage.toFixed(1)} ★ (${previousReviews.length} avaliações).`}
        </small>
      </div>

      <h2>Resultado por frentista</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Frentista</th><th>Média</th><th>Avaliações</th></tr>
          </thead>
          <tbody>
            ${attendantRows.map(person => `
              <tr>
                <td>${escapeHtml(person.nome)}</td>
                <td>${person.average === '—' ? '—' : `${person.average} ★`}</td>
                <td>${person.count}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <h2>Comentários do mês</h2>
      <div class="comments">
        ${comments.length ? comments.map(review => `
          <article>
            <div class="comment-stars">${'★'.repeat(review.estrelas)}${'☆'.repeat(5 - review.estrelas)}</div>
            <p>${escapeHtml(review.comentario)}</p>
            <small>
              ${escapeHtml(attendantNames.get(review.frentista_id) || 'Frentista')}
              • ${new Date(review.criada_em).toLocaleDateString('pt-BR')}
            </small>
          </article>
        `).join('') : '<p>Não há comentários registrados neste mês.</p>'}
      </div>
    </section>

    <div class="report-controls no-print">
      <button id="print-report" class="primary">Imprimir / Salvar em PDF</button>
      <p class="qr-note">Ao abrir a impressão, escolha “Salvar como PDF” para guardar o relatório.</p>
    </div>
  `;

  document.querySelector('#report-month').addEventListener('change', event => {
    if (event.target.value) {
      renderMonthlyReport(attendants, reviews, event.target.value);
    }
  });

  document.querySelector('#print-report').addEventListener('click', () => {
    document.body.classList.add('report-print-mode');
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('report-print-mode');
    }, { once: true });
    window.print();
  });
}

async function renderRegistration() {
  const dashboard = document.querySelector('#dashboard');

  document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
  document.querySelector('#tab-register').classList.add('active');
  document.querySelector('#dashboard-status').style.display = 'none';

  dashboard.style.display = '';
  dashboard.innerHTML = `
    <h2>Cadastrar colaborador</h2>
    <p>Informe o nome completo do novo frentista.</p>
    <form id="register-form" class="login-form">
      <label class="field-label" for="new-name">Nome completo</label>
      <input id="new-name" type="text" required minlength="3" maxlength="150" placeholder="Nome do colaborador">
      <button class="primary" type="submit">Cadastrar colaborador</button>
      <p id="register-feedback" class="feedback" aria-live="polite"></p>
    </form>
  `;

  document.querySelector('#register-form').addEventListener('submit', async e => {
    e.preventDefault();

    const button = e.currentTarget.querySelector('button');
    const feedback = document.querySelector('#register-feedback');
    const nome = document.querySelector('#new-name').value.trim();

    if (nome.length < 3) {
      feedback.textContent = 'Informe o nome completo do colaborador.';
      return;
    }

    button.disabled = true;
    button.textContent = 'Cadastrando...';

    const { data, error } = await supabase.rpc('cadastrar_frentista', {
      p_nome: nome
    });

    if (error || !data?.length) {
      feedback.textContent = error?.message || 'Não foi possível confirmar o cadastro. Atualize a página e confira a lista antes de tentar novamente.';
      button.disabled = false;
      button.textContent = 'Cadastrar colaborador';
      console.error(error);
      return;
    }

    feedback.textContent = 'Cadastro realizado! Atualizando os QR Codes...';

    await renderDashboard();
    document.querySelector('#tab-qrs').click();
  });
}

// NOVA FUNÇÃO: GERENCIAR FRENTISTAS
function renderManagement(attendants) {
  const dashboard = document.querySelector('#dashboard');

  document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
  document.querySelector('#tab-manage').classList.add('active');
  document.querySelector('#dashboard-status').style.display = 'none';

  dashboard.style.display = '';

  const activeAttendants = attendants.filter(person => person.ativo);
  const inactiveAttendants = attendants.filter(person => !person.ativo);

  dashboard.innerHTML = `
    <h2>Gerenciar frentistas</h2>
    <p>
      Nesta área você pode inativar colaboradores desligados.
      O histórico de avaliações será preservado.
    </p>

    <div class="stats">
      <div class="stat">
        <span>Colaboradores ativos</span>
        <strong>${activeAttendants.length}</strong>
      </div>
      <div class="stat">
        <span>Colaboradores inativos</span>
        <strong>${inactiveAttendants.length}</strong>
      </div>
    </div>

    <h2>Colaboradores ativos</h2>

    ${activeAttendants.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Status</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            ${activeAttendants.map(person => `
              <tr>
                <td>${escapeHtml(person.nome)}</td>
                <td>Ativo</td>
                <td>
                  <button
                    type="button"
                    class="secondary deactivate-attendant"
                    data-id="${escapeHtml(person.id)}"
                    data-name="${escapeHtml(person.nome)}">
                    Inativar
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '<p>Não há colaboradores ativos cadastrados.</p>'}

    <h2>Colaboradores inativos</h2>

    ${inactiveAttendants.length ? `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${inactiveAttendants.map(person => `
              <tr>
                <td>${escapeHtml(person.nome)}</td>
                <td>Inativo</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '<p>Ainda não há colaboradores inativos.</p>'}

    <p id="manage-feedback" class="feedback" aria-live="polite"></p>

    <p class="qr-note">
      Ao inativar um colaborador, ele deixa de aparecer nas opções de avaliação
      e seus QR Codes individuais deixam de funcionar. As avaliações antigas
      continuam armazenadas.
    </p>
  `;

  document.querySelectorAll('.deactivate-attendant').forEach(button => {
    button.addEventListener('click', async () => {
      const id = button.dataset.id;
      const name = button.dataset.name;

      const confirmed = window.confirm(
        `Deseja realmente inativar ${name}?\n\nO colaborador deixará de aparecer para novas avaliações, mas o histórico será mantido.`
      );

      if (!confirmed) return;

      button.disabled = true;
      button.textContent = 'Inativando...';

      const { error } = await supabase.rpc('inativar_frentista', {
        p_frentista_id: id
      });

      if (error) {
        const feedback = document.querySelector('#manage-feedback');
        feedback.textContent = 'Não foi possível inativar o colaborador. Tente novamente.';
        button.disabled = false;
        button.textContent = 'Inativar';
        console.error(error);
        return;
      }

      // Atualiza os dados e retorna à aba de gerenciamento.
      await renderDashboard();
      document.querySelector('#tab-manage').click();
    });
  });
}

async function renderQrCodes(attendants) {
  const dashboard = document.querySelector('#dashboard');
  dashboard.style.display = '';
  dashboard.innerHTML = '<p>Gerando QR Codes...</p>';

  try {
    const activeAttendants = attendants.filter(person => person.ativo);

    // QR CODE GERAL
    const generalLink = `${location.origin}/?geral=1`;

    const generalImage = await QRCode.toDataURL(generalLink, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#092d50', light: '#ffffff' }
    });

    // QR CODES INDIVIDUAIS
    const cards = await Promise.all(activeAttendants.map(async person => {
      const link = `${location.origin}/?qr=${encodeURIComponent(person.qr_token)}`;

      const image = await QRCode.toDataURL(link, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#092d50', light: '#ffffff' }
      });

      return { nome: person.nome, image, link };
    }));

    dashboard.innerHTML = `
      <div class="qr-toolbar no-print">
        <div>
          <h2>QR Codes de avaliação</h2>
          <p>Utilize o código geral ou os códigos individuais dos frentistas.</p>
        </div>
        <button id="print-qrs" class="primary print-button">Imprimir todos</button>
      </div>

      <div id="qr-print-area" class="qr-grid">

        <article class="qr-card">
          <img src="${generalImage}" alt="QR Code geral de avaliação do Posto Ouro">
          <h3>QR Code geral</h3>
          <p>CLIENTE ESCOLHE O FRENTISTA</p>
          <a class="download-qr no-print"
            href="${generalImage}"
            download="QR-Code-Geral-Posto-Ouro.png">
            Baixar PNG
          </a>
        </article>

        ${cards.map(card => `
          <article class="qr-card">
            <img src="${card.image}" alt="QR Code de ${escapeHtml(card.nome)}">
            <h3>${escapeHtml(card.nome)}</h3>
            <p>APONTE A CÂMERA E AVALIE</p>
            <a class="download-qr no-print"
              href="${card.image}"
              download="QR-${escapeHtml(card.nome.replace(/[^a-z0-9]/gi, '-'))}.png">
              Baixar PNG
            </a>
          </article>
        `).join('')}

      </div>

      <p class="qr-note no-print">
        O QR Code geral permite que o cliente selecione o frentista.
        Os códigos individuais identificam automaticamente cada atendimento.
      </p>
    `;

    document.querySelector('#print-qrs').addEventListener('click', () => {
      window.print();
    });

  } catch (error) {
    dashboard.innerHTML = '<p class="feedback">Não foi possível gerar os QR Codes. Atualize a página e tente novamente.</p>';
    console.error(error);
  }
}

if (location.pathname.startsWith('/admin')) adminPage();
else customerPage();
