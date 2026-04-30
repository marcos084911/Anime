# ============================================================
#  MAL TODDY - Servidor Flask
#  Substitui o js.js — Python busca os dados da API e serve
#  para o HTML via rotas /api/...
# ============================================================
#
#  COMO USAR:
#  1. Instale as dependências:
#     pip install flask requests flask-cors
#
#  2. Coloque os arquivos assim:
#     pasta/
#     ├── app.py          ← este arquivo
#     ├── templates/
#     │   └── 404.html    ← o HTML do site
#     └── static/
#         └── style.css   ← o CSS do site
#
#  3. Execute:
#     python app.py
#
#  4. Abra no browser:
#     http://localhost:5000
# ============================================================

from flask import Flask, jsonify, render_template
from flask_cors import CORS
import requests
import time

app = Flask(__name__)
CORS(app)  # permite que o HTML acesse as rotas da API

USUARIO  = "XxT0DDyxX"
JIKAN    = "https://api.jikan.moe/v4"
MAL_USER = "XxT0DDyxX"
MAL_ID   = "0510ab17ffde4ea35cef456934e37b06"


# ── HELPER ────────────────────────────────────────────────

def jikan_get(endpoint, params=None):
    """
    Faz requisição para a API Jikan com retry automático.
    Equivalente ao tryFetch() do js.js
    """
    url = f"{JIKAN}/{endpoint}"
    for tentativa in range(4):
        try:
            r = requests.get(url, params=params, timeout=10)
            if r.status_code == 200:
                return r.json()
            elif r.status_code == 429:
                time.sleep(1.5 * (tentativa + 1))
                continue
        except requests.RequestException:
            time.sleep(1)
    return None


def mal_get(endpoint, params=None):
    """
    Faz requisição para a API oficial do MAL.
    Usa o Client ID do seu app registrado.
    """
    url = f"https://api.myanimelist.net/v2/{endpoint}"
    headers = {"X-MAL-CLIENT-ID": MAL_ID}
    try:
        r = requests.get(url, headers=headers, params=params, timeout=10)
        if r.status_code == 200:
            return r.json()
    except requests.RequestException:
        pass
    return None


def mal_list_get(path, params=None):
    """
    Busca lista pública do MAL via load.json (sem auth).
    Equivalente ao fallback do tryFetch() no js.js
    """
    url = f"https://myanimelist.net/animelist/{MAL_USER}/{path}"
    try:
        r = requests.get(url, params=params, timeout=10,
                         headers={"User-Agent": "Mozilla/5.0"})
        if r.status_code == 200:
            return r.json()
    except requests.RequestException:
        pass
    return None


# ── ROTAS DA PÁGINA ───────────────────────────────────────

@app.route("/")
def index():
    """Serve a página principal (o HTML do site)"""
    return render_template("404.html")


# ── ROTAS DA API ──────────────────────────────────────────
# Cada rota abaixo substitui uma função do js.js
# O HTML chama /api/... em vez de chamar o Jikan diretamente


@app.route("/api/perfil")
def api_perfil():
    """
    Retorna dados do perfil MAL.
    Equivalente ao loadMalOverview() do js.js
    """
    dados = jikan_get(f"users/{USUARIO}")
    stats = jikan_get(f"users/{USUARIO}/statistics")

    if not dados or not stats:
        return jsonify({"erro": "Não foi possível carregar o perfil"}), 500

    usuario = dados.get("data", {})
    anime_stats = stats.get("data", {}).get("anime", {})

    return jsonify({
        "username":   usuario.get("username"),
        "avatar":     usuario.get("images", {}).get("jpg", {}).get("image_url"),
        "joined":     usuario.get("joined"),
        "stats": {
            "watching":        anime_stats.get("watching", 0),
            "completed":       anime_stats.get("completed", 0),
            "on_hold":         anime_stats.get("on_hold", 0),
            "dropped":         anime_stats.get("dropped", 0),
            "plan_to_watch":   anime_stats.get("plan_to_watch", 0),
            "mean_score":      anime_stats.get("mean_score", 0),
            "episodes_watched":anime_stats.get("episodes_watched", 0),
            "days_watched":    anime_stats.get("days_watched", 0),
        }
    })


@app.route("/api/assistindo")
def api_assistindo():
    """
    Retorna lista de animes assistindo.
    Equivalente ao fetchAllWatching() do js.js
    """
    todos = []
    pagina = 1

    # Tenta Jikan primeiro
    while True:
        dados = jikan_get(f"users/{USUARIO}/animelist",
                          params={"status": "watching", "page": pagina})
        if not dados or not dados.get("data"):
            break

        for item in dados["data"]:
            anime  = item.get("anime", {})
            ls     = item.get("list_status", {})
            todos.append({
                "id":       anime.get("mal_id"),
                "titulo":   anime.get("title"),
                "imagem":   anime.get("images", {}).get("jpg", {}).get("image_url"),
                "episodios":anime.get("num_episodes", 0),
                "tipo":     anime.get("type"),
                "score":    ls.get("score", 0),
                "vistos":   ls.get("num_episodes_watched", 0),
                "rewatching": ls.get("is_rewatching", False),
                "atualizado": ls.get("updated_at"),
            })

        if not dados.get("pagination", {}).get("has_next_page"):
            break
        pagina += 1
        time.sleep(0.6)

    # Fallback: load.json do MAL se Jikan falhar
    if not todos:
        offset = 0
        while True:
            dados = mal_list_get("load.json", params={"status": 1, "offset": offset})
            if not dados or not isinstance(dados, list):
                break
            for x in dados:
                todos.append({
                    "id":        x.get("anime_id"),
                    "titulo":    x.get("anime_title"),
                    "imagem":    x.get("anime_image_path"),
                    "episodios": x.get("anime_num_episodes", 0),
                    "tipo":      x.get("anime_media_type_string"),
                    "score":     x.get("score", 0),
                    "vistos":    x.get("num_watched_episodes", 0),
                    "rewatching":bool(x.get("is_rewatching")),
                    "atualizado": str(x.get("last_updated", "")),
                })
            if len(dados) < 300:
                break
            offset += 300
            time.sleep(0.5)

    return jsonify(todos)


@app.route("/api/completos")
def api_completos():
    """
    Retorna lista de animes completos ordenados por score.
    Equivalente ao loadTopScores() + fetchAllWatching(completed) do js.js
    """
    todos = []
    offset = 0

    while True:
        dados = mal_list_get("load.json",
                             params={"status": 2, "order": 4,
                                     "sort": "desc", "offset": offset})
        if not dados or not isinstance(dados, list):
            break

        for x in dados:
            todos.append({
                "id":        x.get("anime_id"),
                "titulo":    x.get("anime_title"),
                "imagem":    x.get("anime_image_path"),
                "episodios": x.get("anime_num_episodes", 0),
                "tipo":      x.get("anime_media_type_string"),
                "score":     x.get("score", 0),
                "ano":       str(x.get("anime_start_date_string", ""))[-4:],
            })

        if len(dados) < 300:
            break
        offset += 300
        time.sleep(0.5)

    # Ordena por score decrescente (como .sort() do JS)
    todos.sort(key=lambda a: a["score"], reverse=True)

    return jsonify(todos)


@app.route("/api/sinopse/<int:anime_id>")
def api_sinopse(anime_id):
    """
    Retorna sinopse de um anime pelo ID.
    Usado pelo botão surpresa no js.js
    """
    dados = jikan_get(f"anime/{anime_id}")
    if not dados:
        return jsonify({"sinopse": ""}), 404

    sinopse = dados.get("data", {}).get("synopsis", "")
    # Remove "(Source: ...)" do fim
    import re
    sinopse = re.sub(r'\(Source:.*?\)', '', sinopse).strip()

    return jsonify({"sinopse": sinopse})


@app.route("/api/scores")
def api_scores():
    """
    Calcula distribuição de scores (1-10) da lista completa.
    Equivalente ao renderScoreChart() do js.js
    """
    contagem = {str(i): 0 for i in range(1, 11)}
    offset = 0

    while True:
        dados = mal_list_get("load.json", params={"status": 2, "offset": offset})
        if not dados or not isinstance(dados, list):
            break

        for x in dados:
            score = x.get("score", 0)
            if 1 <= score <= 10:
                contagem[str(score)] += 1

        if len(dados) < 300:
            break
        offset += 300
        time.sleep(0.5)

    total  = sum(contagem.values())
    scored = [v for v in contagem.values() if v > 0]
    media  = round(sum(i * contagem[str(i)] for i in range(1, 11)) / total, 2) if total else 0
    mais_dado = max(contagem, key=contagem.get) if total else "0"

    return jsonify({
        "contagem":  contagem,
        "total":     total,
        "media":     media,
        "mais_dado": mais_dado,
    })


# ── INICIALIZAÇÃO ─────────────────────────────────────────

if __name__ == "__main__":
    print("╔══════════════════════════════════════╗")
    print("║   MAL TODDY - Servidor Flask         ║")
    print("║   http://localhost:5000              ║")
    print("╚══════════════════════════════════════╝")
    app.run(debug=True, port=5000)