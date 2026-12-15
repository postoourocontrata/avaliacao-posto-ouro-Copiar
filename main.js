import { createClient } from '@supabase/supabase-js';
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
        <div>
          <strong>POSTO OURO</strong>
          <span>Atendimento que faz a diferença</span>
        </div>
      </header>
      ${content}
      <footer>Time Ouro, juntos por um ambiente melhor.</footer>
    </main>
  `;
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function setupError() {
  shell(`<section class="panel"><h1>Estamos preparando tudo!</h1><p>O sistema ainda precisa ser configurado para receber avaliações. Tente novamente mais tarde.</p></section>`);
}

async function customerPage() {
  if (!supabase || !qrToken) {
    shell(`<section class="panel center"><div class="eyebrow">SUA OPINIÃO É IMPORTANTE</div><h1>Como foi seu atendimento?</h1><p>Para avaliar, utilize o QR Code individual disponibilizado pelo frentista.</p></section>`);
    return;
  }
  shell(`<section class="panel center"><div class="eyebrow">AVALIAÇÃO DE ATENDIMENTO</div><h1>Carregando...</h1></section>`);
  const { data: attendant, error } = await supabase.rpc('buscar_frentista_por_qr', { p_token: qrToken });
  if (error || !attendant?.length) {
    shell(`<section class="panel center"><h1>QR Code não encontrado</h1><p>Confira se o código está correto ou solicite ajuda a um colaborador.</p></section>`);
    return;
  }
  const person = attendant[0];
  shell(`
    <section class="panel center">
      <div class="eyebrow">SUA OPINIÃO É MUITO IMPORTANTE</div>
      <h1>Como foi seu atendimento?</h1>
      <p class="person">Você está avaliando <strong>${escapeHtml(person.nome)}</strong></p>
      <p>Escolha uma nota de 1 a 5 estrelas:</p>
      <div class="stars" role="group" aria-label="Nota do atendimento">
        ${[1,2,3,4,5].map(n => `<button class="star" type="button" data-rating="${n}" aria-label="${n} estrela${n>1?'s':''}">★</button>`).join('')}
      </div>
      <div id="rating-label" class="rating-label">Toque nas estrelas para escolher sua nota.</div>
      <label class="field-label" for="comment">Quer deixar um comentário? (opcional)</label>
      <textarea id="comment" maxlength="500" placeholder="Conte como foi sua experiência..."></textarea>
      <button id="send" class="primary" disabled>Enviar avaliação</button>
      <p id="feedback" class="feedback" aria-live="polite"></p>
      <small class="privacy">Sua avaliação não solicita seu nome ou dados pessoais.</small>
    </section>`);
  let rating = 0;
  const labels = ['', 'Precisamos melhorar', 'Regular', 'Bom', 'Muito bom', 'Excelente'];
  const stars = [...document.querySelectorAll('.star')];
  stars.forEach(button => button.addEventListener('click', () => {
    rating = Number(button.dataset.rating);
    stars.forEach(s => s.classList.toggle('selected', Number(s.dataset.rating) <= rating));
    document.querySelector('#rating-label').textContent = labels[rating];
    document.querySelector('#send').disabled = false;
  }));
  document.querySelector('#send').addEventListener('click', async () => {
    const send = document.querySelector('#send');
    const feedback = document.querySelector('#feedback');
    send.disabled = true;
    send.textContent = 'Enviando...';
    const comment = document.querySelector('#comment').value.trim() || null;
    const { error: sendError } = await supabase.rpc('enviar_avaliacao', {
      p_token: qrToken, p_estrelas: rating, p_comentario: comment
    });
    if (sendError) {
      feedback.textContent = 'Não foi possível enviar agora. Tente novamente.';
      send.disabled = false;
      send.textContent = 'Enviar avaliação';
      return;
    }
    shell(`<section class="panel center success"><div class="success-icon">✓</div><h1>Obrigado pela avaliação!</h1><p>Sua opinião ajuda o Posto Ouro a oferecer um atendimento cada vez melhor.</p></section>`);
  });
}

async function adminPage() {
  if (!supabase) return setupError();
  shell(`<section class="panel"><div class="eyebrow">ÁREA RESTRITA</div><h1>Painel administrativo</h1><p>Entre com o usuário e a senha cadastrados no Supabase.</p>
    <form id="login" class="login-form"><label class="field-label">E-mail</label><input id="email" type="email" required autocomplete="username" placeholder="seu e-mail"><label class="field-label">Senha</label><input id="password" type="password" required autocomplete="current-password" placeholder="Sua senha"><button class="primary">Entrar</button><p id="feedback" class="feedback"></p></form></section>`);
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
  shell(`<section class="panel"><div class="dashboard-head"><div><div class="eyebrow">GESTÃO DE ATENDIMENTO</div><h1>Dashboard</h1></div><button id="logout" class="secondary">Sair</button></div><p id="dashboard-status">Carregando avaliações...</p><div id="dashboard"></div></section>`);
  document.querySelector('#logout').addEventListener('click', async () => {
    await supabase.auth.signOut();
    adminPage();
  });
  const [{ data: attendants, error: aError }, { data: reviews, error: rError }] = await Promise.all([
    supabase.from('frentistas').select('id,nome,ativo').order('nome'),
    supabase.from('avaliacoes').select('frentista_id,estrelas,comentario,criada_em').order('criada_em', { ascending: false })
  ]);
  if (aError || rError) {
    document.querySelector('#dashboard-status').textContent = 'O acesso aos dados ainda precisa ser liberado nas políticas de segurança do Supabase. Não altere essas permissões sem configurar o perfil de administrador.';
    return;
  }
  const total = reviews.length;
  const avg = total ? (reviews.reduce((s,r) => s + r.estrelas, 0) / total).toFixed(1) : '—';
  const rows = attendants.map(person => {
    const own = reviews.filter(r => r.frentista_id === person.id);
    const average = own.length ? (own.reduce((s,r) => s + r.estrelas, 0) / own.length).toFixed(1) : '—';
    return { ...person, count: own.length, average };
  }).sort((a,b) => (Number(b.average)||0) - (Number(a.average)||0));
  document.querySelector('#dashboard-status').textContent = '';
  document.querySelector('#dashboard').innerHTML = `
    <div class="stats"><div class="stat"><span>Total de avaliações</span><strong>${total}</strong></div><div class="stat"><span>Média geral</span><strong>${avg} ★</strong></div><div class="stat"><span>Frentistas ativos</span><strong>${attendants.filter(a=>a.ativo).length}</strong></div></div>
    <h2>Resultado por frentista</h2><div class="table-wrap"><table><thead><tr><th>Frentista</th><th>Média</th><th>Avaliações</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${escapeHtml(r.nome)}</td><td>${r.average}</td><td>${r.count}</td></tr>`).join('')}</tbody></table></div>
    <h2>Comentários recentes</h2><div class="comments">${reviews.filter(r=>r.comentario).slice(0,30).map(r=>`<article><div class="comment-stars">${'★'.repeat(r.estrelas)}${'☆'.repeat(5-r.estrelas)}</div><p>${escapeHtml(r.comentario)}</p><small>${new Date(r.criada_em).toLocaleString('pt-BR')}</small></article>`).join('') || '<p>Ainda não há comentários.</p>'}</div>`;
}

if (location.pathname.startsWith('/admin')) adminPage();
else customerPage();
