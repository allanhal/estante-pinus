# Rodar no seu próprio servidor

O site é estático: `vite build` gera `dist/` e um servidor devolve os arquivos.
Não tem banco, não tem função serverless, não tem variável de ambiente — o
`.env` da raiz é resto de outro projeto e o build ignora. Isso faz o self-host
ser bem mais simples que o do cs2stats, mas a forma é a mesma: `Dockerfile`,
`compose.yaml`, e Cloudflare Tunnel para pôr na internet.

São quatro arquivos no repositório: `Dockerfile` (imagem), `nginx.conf`
(o servidor dentro dela), `compose.yaml` (o serviço) e `.dockerignore`.

## Subir

```sh
GIT_COMMIT=$(git rev-parse --short HEAD) docker compose up -d --build
```

O site responde em <http://localhost:3081>. Para outra porta, `PORT=8080` num
`.env` na pasta do projeto (ele é gitignorado).

Nenhuma variável é obrigatória. `PORT` e `GIT_COMMIT` têm padrão, e
`TUNNEL_TOKEN` só é lido no profile `tunnel`.

## A imagem

`Dockerfile` em três estágios: instala as dependências com pnpm, roda
`pnpm build` e copia **só o `dist/`** para um nginx limpo. A imagem final não
tem Node, nem `node_modules`, nem o código-fonte.

O runner é `nginxinc/nginx-unprivileged`, não o `nginx` oficial: ele roda como
usuário comum e por isso escuta na **8080** dentro do container, não na 80. O
`compose.yaml` publica `${PORT:-3081}:8080`.

`GIT_COMMIT` é gravado em `dist/version.txt` no build, então
`curl .../version.txt` diz qual commit está no ar — é o que substitui o commit
no rodapé do cs2stats, já que aqui não tem servidor para ler variável em
runtime.

### O que o `nginx.conf` faz

Três coisas, e a primeira é a que importa:

- **`try_files $uri $uri/ /index.html`**: as rotas do React Router
  (`/estante-reforcada`, `/luminaria`…) não existem em disco. Sem esse fallback
  elas dariam 404 quando abertas direto. É exatamente o que o
  `rewrites` do `vercel.json` fazia — o `vercel.json` continua no repositório e
  não incomoda; é ignorado fora da Vercel.
- **`/assets/` com `max-age=31536000, immutable`**: o Vite põe hash no nome do
  arquivo, então o conteúdo nunca muda sem o nome mudar. O `index.html` sai com
  `no-cache` porque é ele que aponta para os nomes novos. Cuidado ao mexer:
  `expires 1y` junto com `add_header Cache-Control` manda **dois** headers
  `Cache-Control` na resposta.
- **gzip** para html, css, js e svg.

## Pôr na internet

O `compose.yaml` tem um serviço `tunnel` no profile `tunnel`, igual ao do
cs2stats. Crie o túnel no painel (Zero Trust → Networks → Tunnels), aponte o
public hostname para `http://web:8080` — o nome do serviço dentro do compose,
e a porta *de dentro* do container, não a publicada — guarde o token em
`TUNNEL_TOKEN` no `.env` e suba:

```sh
docker compose --profile tunnel up -d --build
```

Com o túnel o `ports:` do `web` deixa de ser necessário; mantenha só se quiser
acessar pela LAN também.

Qualquer proxy reverso serve igual, já que não tem nada que dependa do host:

```
estante.seudominio.com {
  reverse_proxy localhost:3081
}
```

### Cache na borda

Aqui é mais fácil que no cs2stats: não existe página dinâmica nem cookie, então
**o site todo pode ser cacheado na borda** e não há nada para purgar quando
muda — o deploy troca o hash dos arquivos em `/assets/` e o `index.html` sai
com `no-cache`. Uma Cache Rule na Cloudflare marcando o hostname como elegível
já resolve, sem exclusões de rota e sem token de purga.

## A instalação que está rodando

Numa NAS caseira (OpenMediaVault, Debian 13, Docker 29.8.1), em `~/estante-pinus`:

- **Porta 3081**: as 3000, 3080 e 8080 já estão ocupadas por outros
  containers da mesma máquina. Acessível pela LAN em `http://<ip-da-nas>:3081`.
- **Sem `git` na NAS.** O código foi como tarball, não por clone. Para
  atualizar, repita isso em vez de `git pull`:

  ```sh
  COPYFILE_DISABLE=1 tar czf /tmp/estante-pinus.tar.gz --exclude='.DS_Store' \
    package.json pnpm-lock.yaml index.html vite.config.js src public \
    Dockerfile nginx.conf compose.yaml .dockerignore .node-version
  scp /tmp/estante-pinus.tar.gz <usuario>@<ip-da-nas>:/tmp/
  ssh <usuario>@<ip-da-nas> 'tar xzf /tmp/estante-pinus.tar.gz -C ~/estante-pinus && cd ~/estante-pinus && docker compose up -d --build'
  ```

  O `COPYFILE_DISABLE=1` não é decoração: sem ele o `tar` do macOS leva um
  arquivo `._nome` ao lado de cada arquivo, e eles aparecem na NAS.
  (Com os arquivos commitados, `git archive HEAD` faz o mesmo trabalho e é o
  que o cs2stats usa.)
- `restart: unless-stopped`, então volta sozinho depois de um reboot da NAS.

## Upgrade

```sh
docker compose up -d --build
```

Não tem backup para fazer: não há estado nenhum no servidor. O que existe é o
que está no git.
