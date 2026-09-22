# Plan — Ajout du provider "Abonnement Claude" (Agent SDK)

## Contexte
Projet AI Assistant : backend FastAPI (`backend/`) + frontend React/TypeScript/Vite (`frontend/`).

Architecture actuelle (voir `backend/main.py`, `backend/providers/`) :
- Auth multi-utilisateurs via `fastapi_users` (JWT), routes `/auth/*`, `/users/*`
- Chat via WebSocket `/ws/chat` — le client envoie `provider` + `api_key` à chaque message
- Providers existants : `AnthropicProvider` (SDK `anthropic`, clé API fournie par l'utilisateur) et un équivalent OpenAI
- Aucune clé n'est stockée côté serveur — modèle "bring your own key", 100% facturé au token
- Aucun usage actuel de l'abonnement Claude ni du Agent SDK

## Objectif
Ajouter un provider "abonnement Claude" qui utilise le Claude Agent SDK avec un token OAuth local (lié à l'abonnement Pro/Max de David, payé pour 1 an), plutôt qu'une clé API facturée au token. Ce provider vit uniquement côté serveur — il ne doit jamais demander de clé au frontend.

Bonus : le Agent SDK donne accès natif aux capacités agentiques (lecture/écriture fichiers, exécution de commandes) — contrairement à `AnthropicProvider` qui ne fait que du chat brut. C'était la motivation d'origine du projet.

## Prérequis (une fois, sur la machine)
```bash
pip install claude-agent-sdk
claude setup-token   # ouvre le flow d'auth navigateur lié à l'abonnement, donne un token sk-ant-oat01-...
```
Ajouter dans `backend/.env` :
```
CLAUDE_CODE_OAUTH_TOKEN=sk-ant-oat01-...
```

## Tâches

1. **`backend/requirements.txt`** — ajouter `claude-agent-sdk`

2. **`backend/providers/anthropic_subscription.py`** (nouveau fichier) :
```python
from typing import AsyncIterator
from claude_agent_sdk import ClaudeSDKClient, ClaudeAgentOptions, AssistantMessage, TextBlock
from .base import BaseProvider


class AnthropicSubscriptionProvider(BaseProvider):
    """Utilise l'abonnement Claude (token OAuth local) au lieu d'une clé API payée au token."""

    def __init__(self):
        self._client: ClaudeSDKClient | None = None

    async def start_session(self, system: str, model: str):
        options = ClaudeAgentOptions(
            system_prompt=system,
            model=model,
            allowed_tools=[],  # vide = chat pur ; retirer cette ligne pour l'aspect agentique complet
        )
        self._client = ClaudeSDKClient(options=options)
        await self._client.__aenter__()

    async def stream(self, message: str) -> AsyncIterator[str]:
        await self._client.query(message)
        async for msg in self._client.receive_response():
            if isinstance(msg, AssistantMessage):
                for block in msg.content:
                    if isinstance(block, TextBlock):
                        yield block.text

    async def close(self):
        if self._client:
            await self._client.__aexit__(None, None, None)
```

3. **`backend/providers/factory.py`** — ajouter le nom `"anthropic_subscription"` au routage, sans exiger de `api_key`. Lire le fichier existant en premier pour respecter le pattern déjà en place (pas encore vu dans la conversation d'origine avec Claude).

4. **`backend/main.py`, endpoint `/ws/chat`** — deux changements :
   - Ne plus exiger `api_key` quand `provider == "anthropic_subscription"`.
   - Restructurer pour que le provider soit instancié **une fois à la connexion** (via `start_session`) plutôt qu'à chaque message reçu dans la boucle `while True` — `ClaudeSDKClient` maintient son propre historique de session en interne, donc plus besoin de renvoyer `messages` en entier à chaque tour pour ce provider spécifique.

5. **`frontend/src/components/Sidebar.tsx`** — ajouter une option "Claude (mon abonnement)" dans le sélecteur de provider, qui masque le champ clé API et envoie `provider: "anthropic_subscription"` sans `api_key`.

## Ouvert / à trancher
- Le système multi-utilisateurs (`fastapi_users`, JWT, `routers/oauth.py`) est-il voulu pour un usage produit futur, ou à simplifier pour un usage perso ? Contenu de `routers/oauth.py` pas encore vérifié — à relire avant de trancher.
- Empaquetage desktop : garder le frontend React tel quel, ajouter une coquille **Tauri** par-dessus (décision déjà prise, pas encore exécutée) — sujet séparé, à traiter après que le provider abonnement fonctionne.

## Note politique Anthropic
L'auth par abonnement (token OAuth) est prévue pour un usage personnel/interne, pas pour être offerte à d'autres utilisateurs d'un produit distribué. Si ce projet devient multi-utilisateurs un jour, seul David (l'opérateur) peut utiliser son abonnement ainsi — les autres utilisateurs devront fournir leur propre clé API ou abonnement.
