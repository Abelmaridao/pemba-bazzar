# Pemba Bazaar

Marketplace online: as pessoas publicam produtos, outras procuram, conversam com o vendedor e combinam tudo diretamente.
**Não há pagamentos na aplicação.** O pagamento é feito à mão, entre comprador e vendedor.

- **Site** (HTML, CSS, JavaScript): hospedado grátis no **GitHub Pages**.
- **Servidor** (contas, anúncios, mensagens, fotografias): **Cloudflare Worker + base de dados D1** (plano grátis).

Tudo pode ser feito pelo navegador (também no telemóvel). Não precisa de instalar nada.

---

## Experimentar já (sem configurar nada)

Abra `demo.html` (ou `demo-admin.html` para entrar como administrador). O modo demonstração guarda os dados só no seu navegador.
Contas de teste: `ana@demo.ao` (comprador), `maria@demo.ao` e `joao@demo.ao` (vendedores), todas com a palavra-passe `demo1234`; administrador: `admin@pembabazaar.demo` / `admin123`.

---

## Publicar a sério (5 passos)

### 1. Enviar os ficheiros para o GitHub
Crie um repositório e envie **todos os ficheiros desta pasta para a raiz** (não há subpastas).

### 2. Ativar o GitHub Pages
No repositório: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save**.
O site fica em `https://SEU-UTILIZADOR.github.io/NOME-DO-REPOSITORIO/`.

### 3. Criar a base de dados na Cloudflare
1. Crie uma conta grátis em cloudflare.com.
2. Menu **Storage & Databases → D1 SQL Database → Create database**. Nome: `pemba-bazaar`.
3. Copie o **Database ID** (aparece na página da base de dados).
4. Separador **Console**: cole **todo** o conteúdo de `schema.sql` e execute.

### 4. Preencher o `wrangler.toml` e publicar o servidor
1. No GitHub, edite `wrangler.toml` e substitua:
   - `database_id` → o ID do passo anterior;
   - `ADMIN_EMAILS` → o seu e-mail (será o administrador; pode pôr vários separados por vírgula);
   - `ALLOWED_ORIGIN` → `https://SEU-UTILIZADOR.github.io`;
   - `SITE_URL` → o endereço completo do site (passo 2).
2. Na Cloudflare: **Workers & Pages → Create → Import a repository** (ligue a sua conta GitHub e escolha o repositório). Deixe o comando de build vazio e o de deploy como está (`npx wrangler deploy`). O nome do Worker tem de ser `pemba-bazaar-api` (igual ao `wrangler.toml`).
3. Quando terminar, abra o Worker → **Settings → Variables and Secrets → Add** → tipo **Secret**:
   - Nome `JWT_SECRET`, valor: uma frase longa e aleatória (mínimo 16 caracteres). Guarde-a; **não a partilhe**.
   - Depois clique em **Deploy** para aplicar.
4. Copie o endereço do Worker, algo como `https://pemba-bazaar-api.SEU-NOME.workers.dev`. Abra-o com `/api/health` no fim: deve mostrar `{"ok":true}`.

### 5. Ligar o site ao servidor
No GitHub, edite `config.js` e coloque o endereço do Worker:

```js
export const apiUrl = "https://pemba-bazaar-api.SEU-NOME.workers.dev";
```

Aguarde 1–2 minutos e abra o site. O aviso amarelo de "Modo demonstração" desaparece.
**Registe-se com o e-mail que pôs em `ADMIN_EMAILS`**: a sua conta passa a ter o menu **Administração**.

---

## O que a aplicação faz

- **Contas:** registo, entrada, fotografia de perfil, editar dados, comprador/vendedor/ambos.
- **Anúncios:** publicar, editar, eliminar, várias fotografias, página individual; preços em Kz.
- **Pesquisa:** por nome (ignora acentos), categoria, preço, localização, novo/usado e ordenação.
- **Bate-papo:** conversa privada por anúncio, nome e foto, produto relacionado, não lidas, data e hora, atualização automática (cerca de 3 s).
- **Favoritos, painel do utilizador, denúncias** de anúncios e utilizadores.
- **Administração:** estatísticas, utilizadores (bloquear/desbloquear), anúncios (eliminar/destacar), denúncias, categorias, link de recuperação de palavra-passe.
- Aviso permanente: *"Os pagamentos são realizados diretamente entre compradores e vendedores. O Pemba Bazaar não recebe nem processa pagamentos."*

## Recuperar palavra-passe

- **Pelo administrador (funciona logo):** em Administração → Utilizadores → **🔑 Link**, gere um link válido 1 hora e envie-o à pessoa (por exemplo, por WhatsApp).
- **Por e-mail (opcional):** crie uma conta no Resend (resend.com), adicione o segredo `RESEND_API_KEY` no Worker e, no `wrangler.toml`, descomente `MAIL_FROM` (com um domínio verificado). Sem isto, o botão "Esqueceu a palavra-passe?" avisa que o e-mail não está ativo.

## Segurança

- Palavras-passe guardadas com PBKDF2-SHA256 (nunca em texto); sessões assinadas; 5 tentativas falhadas bloqueiam o login 15 minutos.
- Cada pedido é verificado no servidor: só o dono edita/elimina os seus anúncios; **só os dois participantes** leem uma conversa (nem o administrador lê conversas privadas).
- Só administradores (e-mails em `ADMIN_EMAILS`) acedem às funções de administração. Contas bloqueadas perdem a sessão de imediato e os seus anúncios deixam de aparecer.
- Texto limpo e escapado (proteção contra mensagens/HTML maliciosos); validação de formulários no site **e** no servidor; limite de pedidos (mensagens, registos, uploads, denúncias).
- Fotografias: só JPEG, com limite de tamanho, guardadas na base de dados; cada utilizador só pode usar as suas.

## Limites do plano grátis (para ter em conta)

- Cloudflare grátis: ~100 mil pedidos/dia no Worker e 5 milhões de leituras/dia no D1. O site faz uma consulta periódica leve para o chat; para muitos utilizadores simultâneos pode ser preciso o plano pago.
- O site carrega até 500 anúncios de cada vez (a pesquisa é feita no telemóvel/computador do utilizador).
- Fotografias ficam na base de dados D1 (reduzidas no telemóvel antes de enviar). Para milhares de anúncios convém migrar para o R2 da Cloudflare.

## Ficheiros

| Ficheiro | Função |
|---|---|
| `index.html`, `product.html`, `login.html`, `register.html`, `dashboard.html`, `chat.html`, `favorites.html`, `profile.html`, `admin.html` | Páginas |
| `style.css`, `responsive.css`, `dashboard.css` | Estilos |
| `app.js`, `products.js`, `auth.js`, `chat.js`, `favorites.js`, `profile.js`, `dashboard.js`, `admin.js` | Lógica do site |
| `backend.js`, `backend-cloudflare.js`, `backend-demo.js`, `config.js`, `constants.js` | Ligação ao servidor e modo demonstração |
| `worker.js`, `schema.sql`, `wrangler.toml` | Servidor (API) e base de dados |
| `logo.svg`, `logo.png` | Logótipo |
| `demo.html`, `demo-admin.html` | Atalhos para a demonstração |

> Todos os ficheiros ficam na raiz do repositório, sem subpastas.

## Problemas comuns

- **"Sem ligação ao servidor"**: confirme o `apiUrl` em `config.js` e que `ALLOWED_ORIGIN` é exatamente o endereço do seu site (sem barra no fim e sem o nome do repositório).
- **"Servidor mal configurado"**: falta o segredo `JWT_SECRET` (passo 4.3).
- **Erro de base de dados**: confirme que executou o `schema.sql` e que o `database_id` está certo.
- **Não vejo o menu Administração**: registe-se exatamente com o e-mail de `ADMIN_EMAILS` (depois de alterar, aguarde o novo deploy).
