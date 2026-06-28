# AI Assistant — Multi-Agent Platform

Interface multi-agent propriétaire avec support Anthropic et OpenAI.

---

## Structure du projet

```
AI-Assistant/
├── backend/                  # Serveur FastAPI (Python)
│   ├── main.py               # Point d'entrée API + WebSocket
│   ├── agents/
│   │   └── definitions.py    # Définition des agents métier
│   ├── providers/
│   │   ├── base.py           # Interface abstraite provider
│   │   ├── anthropic.py      # Provider Anthropic (streaming)
│   │   └── openai.py         # Provider OpenAI (streaming)
│   └── requirements.txt
│
├── frontend/                 # Application React (TypeScript + Vite)
│   └── src/
│       ├── App.tsx           # Composant racine
│       ├── types.ts          # Types partagés
│       ├── hooks/
│       │   └── useChat.ts    # WebSocket + gestion des messages
│       └── components/
│           ├── Sidebar.tsx   # Provider / Clé API / Modèle / Agents
│           ├── MessageList.tsx
│           └── ChatInput.tsx
│
└── .venv/                    # Environnement Python virtuel
```

---

## Lancement

### Backend (FastAPI)

```powershell
.venv\Scripts\uvicorn.exe backend\main:app --host 0.0.0.0 --port 8000 --reload
```

API disponible sur `http://localhost:8000`
Documentation auto : `http://localhost:8000/docs`

### Frontend (React)

```powershell
cd frontend
npm run dev
```

Interface disponible sur `http://localhost:5173`

---

## Providers supportés

| Provider | Modèles disponibles |
|---|---|
| Anthropic | Claude Sonnet 4.6, Claude Opus 4.5, Claude Haiku 4.5 |
| OpenAI | GPT-4o, GPT-4o Mini, o3 |

Les clés API sont saisies par l'utilisateur dans l'interface — elles ne sont **jamais** stockées côté serveur.

---

## Agents métier

| Agent | Usage |
|---|---|
| 📄 Analyste de documents | Résumé, extraction d'infos clés, rapports |
| 🛠️ Support Service | Résolution de problèmes, guide utilisateur |
| ⚙️ Guide Technique | Standards, best practices, guidelines tech |

### Ajouter un agent

Dans [backend/agents/definitions.py](backend/agents/definitions.py), ajouter une entrée au dictionnaire `AGENTS` :

```python
"mon_agent": AgentDefinition(
    id="mon_agent",
    name="Nom affiché",
    description="Description courte",
    icon="🎯",
    system_prompt="Tu es un expert en ...",
),
```

---

## Architecture

- Communication frontend ↔ backend via **WebSocket** (`/ws/chat`)
- Réponses en **streaming** — les tokens arrivent en temps réel
- Chaque agent a son propre `system_prompt` — pas de prompt partagé
- Les providers sont instanciés une fois par clé API (cache en mémoire)

---

## Conventions

- Tout nouveau code backend en Python dans `backend/`
- Tout nouveau composant UI en TypeScript dans `frontend/src/components/`
- Pas de stockage de clés API côté serveur
- Un agent = un fichier ou une entrée dans `definitions.py`
- Nommage snake_case pour les IDs d'agents, PascalCase pour les composants React
